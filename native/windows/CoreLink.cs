using System.Buffers.Binary;
using System.Diagnostics;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text.Json;
using Microsoft.Win32.SafeHandles;

namespace Mijia.Native;

internal sealed class ServiceError(string code) : Exception(code)
{
    internal string Code => Message;
}

internal sealed class CoreLink
{
    private readonly string name;
    private readonly string mode;
    private readonly string server = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "mijia-core.exe"));
    internal Hello Hello { get; private set; } = null!;
    internal int ServerId { get; private set; }
    internal string Mode => mode;
    internal bool Preview => mode != "live";
    internal bool LegacyRunning { get; private set; }

    [DllImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GetNamedPipeServerProcessId(SafePipeHandle pipe, out uint pid);

    internal CoreLink(string mode)
    {
        if (mode != "live" && mode != "demo" && !Guid.TryParseExact(mode, "N", out _)) throw new ArgumentException(nameof(mode));
        this.mode = mode;
        using var account = WindowsIdentity.GetCurrent();
        using var process = Process.GetCurrentProcess();
        var sid = account.User?.Value ?? throw new UnauthorizedAccessException();
        name = $"mijia-native-v1-{process.SessionId}-{sid}-{mode}";
    }

    private void Verify(NamedPipeClientStream stream, bool handshake)
    {
        if (!GetNamedPipeServerProcessId(stream.SafePipeHandle, out var pid)) throw new UnauthorizedAccessException();
        if (!handshake && ServerId != pid) throw new ServiceError("staleContext");
        using var peer = Process.GetProcessById((int)pid);
        if (!string.Equals(peer.MainModule?.FileName, server, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException();
        if (handshake) ServerId = (int)pid;
    }

    private Process Start()
    {
        var info = new ProcessStartInfo(server)
        {
            WorkingDirectory = AppContext.BaseDirectory,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden
        };
        if (mode == "demo" || mode == "live") info.ArgumentList.Add("--" + mode);
        else
        {
            info.ArgumentList.Add("--fixture");
            info.ArgumentList.Add(mode);
        }
        return Process.Start(info) ?? throw new IOException();
    }

    internal static async Task<CoreLink> Connect(string mode, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        var link = new CoreLink(mode);
        try
        {
            // An existing local pipe accepts immediately. The common cold path
            // should not spend a full frame waiting for a non-existent host.
            await link.Handshake(5, token);
            return link;
        }
        catch (TimeoutException) { }
        if (mode == "live" && LegacyOpen())
        {
            var preview = await Connect("demo", token);
            preview.LegacyRunning = true;
            return preview;
        }
        token.ThrowIfCancellationRequested();
        using var proc = link.Start();
        var started = Stopwatch.StartNew();
        while (started.Elapsed < TimeSpan.FromSeconds(15))
        {
            token.ThrowIfCancellationRequested();
            try
            {
                await link.Handshake(300, token);
                return link;
            }
            catch (TimeoutException)
            {
                if (!proc.HasExited) continue;
                if (mode == "live" && proc.ExitCode == 23 && LegacyOpen())
                {
                    var preview = await Connect("demo", token);
                    preview.LegacyRunning = true;
                    return preview;
                }
                throw new IOException("Core unavailable");
            }
        }
        throw new TimeoutException();
    }

    private static bool LegacyOpen()
    {
        using var me = Process.GetCurrentProcess();
        var processes = Process.GetProcessesByName("mijia-desktop");
        try { return processes.Any(p => !p.HasExited && p.SessionId == me.SessionId); }
        finally { foreach (var p in processes) p.Dispose(); }
    }
    private async Task Handshake(int wait, CancellationToken token)
    {
        var hello = await Request<Hello>(new { op = "hello" }, token, handshake: true, wait: wait);
        if (hello.Demo != Preview || !Guid.TryParseExact(hello.Session, "N", out _)) throw new InvalidDataException();
        Hello = hello;
    }
    internal Task Refresh(CancellationToken token) => Handshake(1500, token);
    internal Task<T> Read<T>(object command, CancellationToken token) => Request<T>(command, token);

    internal Task<Receipt> Change(string context, string did, Edit edit, string id, bool confirm, CancellationToken token)
    {
        if (confirm) return Request<Receipt>(new { op = "confirm", context, requestId = id }, token, seconds: 7);
        return Request<Receipt>(new { op = "submit", context, did, edit = edit.Command }, token, id, seconds: 10);
    }
    internal async Task Quit(CancellationToken token)
    {
        if (ServerExited()) return;
        try { await Request<JsonElement>(new { op = "quit" }, token); }
        catch (Exception ex) when ((ex is IOException or TimeoutException or ServiceError) && ServerExited())
        {
            // The original service already stopped. Do not start a replacement just to quit.
        }
    }

    private bool ServerExited()
    {
        try
        {
            using var serverProcess = Process.GetProcessById(ServerId);
            return serverProcess.HasExited;
        }
        catch (ArgumentException) { return true; }
    }

    // A new connection carries exactly one bounded request and one reply.
    // A timed-out or disconnected write is never retried.
    private async Task<T> Request<T>(object command, CancellationToken token, string? id = null,
        int seconds = 45, bool handshake = false, int wait = 1800)
    {
        id ??= Guid.NewGuid().ToString("N");
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(token);
        deadline.CancelAfter(TimeSpan.FromSeconds(seconds));
        var ct = deadline.Token;
        using var stream = new NamedPipeClientStream(".", name, PipeDirection.InOut,
            PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly, TokenImpersonationLevel.Identification);
        await stream.ConnectAsync(wait, ct).ConfigureAwait(false);
        Verify(stream, handshake);
        var frame = JsonSerializer.SerializeToUtf8Bytes(new
        {
            v = 1,
            id,
            at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            session = handshake ? null : Hello.Session,
            command
        }, Wire.Options);
        if (frame.Length > 65536) throw new InvalidDataException();
        var size = new byte[4];
        BinaryPrimitives.WriteInt32LittleEndian(size, frame.Length);
        await stream.WriteAsync(size, ct).ConfigureAwait(false);
        await stream.WriteAsync(frame, ct).ConfigureAwait(false);
        await stream.ReadExactlyAsync(size, ct).ConfigureAwait(false);
        int len = BinaryPrimitives.ReadInt32LittleEndian(size);
        if (len is < 2 or > 16 * 1024 * 1024) throw new InvalidDataException();
        var data = new byte[len];
        await stream.ReadExactlyAsync(data, ct).ConfigureAwait(false);
        using var doc = JsonDocument.Parse(data);
        var response = doc.RootElement;
        if (response.GetProperty("v").GetInt32() != 1 || response.GetProperty("id").GetString() != id)
            throw new InvalidDataException();
        if (response.TryGetProperty("error", out var err)) throw new ServiceError(err.GetString() ?? "invalid");
        return response.GetProperty("data").Deserialize<T>(Wire.Options) ?? throw new InvalidDataException();
    }
}
