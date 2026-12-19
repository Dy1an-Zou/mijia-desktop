using System.Text.Json;
using Microsoft.UI.Windowing;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media.Imaging;
using Windows.Storage.Streams;
using H = Microsoft.UI.Xaml.HorizontalAlignment;
using V = Microsoft.UI.Xaml.VerticalAlignment;
using static Mijia.Native.Ink;
namespace Mijia.Native;

internal sealed partial class MainWindow : Window
{
    private readonly Grid root = new();
    private readonly CancellationTokenSource lifetime;
    private Task<CoreLink>? initialConnection;
    private readonly DispatcherTimer poll = new() { Interval = TimeSpan.FromSeconds(15) };
    private readonly bool verifying;
    private CancellationToken Token => lifetime.Token;
    private CoreLink? link;
    private HomeInfo[] homes = [];
    private Scene[] scenes = [];
    private Board? board;
    private string requestedMode;
    private bool busy;
    private int epoch;
    private bool refreshing;
    private bool backingOff;
    private Ink ink = new(false);
    private ElementTheme preference;
    private int failures;
    private readonly string themeFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Mijia.Native", "theme");
    // Only the isolated benchmark implements this method. The compiler
    // removes the calls (and arguments) from the production application.
    partial void StartupStep(string stage);

    internal static MainWindow Create(string mode, bool verifying = false)
    {
        if (verifying && !Guid.TryParseExact(mode, "N", out _))
            throw new InvalidOperationException("Verification requires an isolated endpoint.");
        // The pipe handshake and XAML initialization are independent. Only
        // connect here. Home selection and all UI work stay in Start/Load.
        var lifetime = new CancellationTokenSource();
        var connecting = Task.Run(() => CoreLink.Connect(mode, lifetime.Token), lifetime.Token);
        try { return new MainWindow(mode, verifying, lifetime, connecting); }
        catch { lifetime.Cancel(); throw; }
    }

    private MainWindow(string mode, bool verifying, CancellationTokenSource lifetime, Task<CoreLink> connecting)
    {
        this.lifetime = lifetime;
        initialConnection = connecting;
        requestedMode = mode;
        this.verifying = verifying;
        Title = "米家";
        Content = root;
        AppWindow.SetIcon(Path.Combine(AppContext.BaseDirectory, "icon.ico"));
        SizeForDisplay();
        if (!verifying)
        {
            root.SizeChanged += (_, e) => UpdateSize(e.NewSize.Width);
            root.ActualThemeChanged += (_, _) =>
            {
                if (preference == ElementTheme.Default && ink.Dark != (root.ActualTheme == ElementTheme.Dark)) ApplyTheme();
            };
            poll.Tick += async (_, _) =>
            {
                if (!busy && !settingsPage && !scenePage && AppWindow.IsVisible) await RefreshCards();
            };
        }
        Closed += (_, _) =>
        {
            poll.Stop(); lifetime.Cancel(); ResetLanes();
        };
        ApplyTheme();
        WaitPage("正在连接本机后台…");
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")]
    private static extern uint GetDpiForWindow(nint hwnd);

    private void SizeForDisplay()
    {
        var area = DisplayArea.GetFromWindowId(AppWindow.Id, DisplayAreaFallback.Nearest);
        if (area == null) return;
        var work = area.WorkArea;
        if (work.Width <= 0 || work.Height <= 0) return;
        double scale = Math.Max(1, GetDpiForWindow(WinRT.Interop.WindowNative.GetWindowHandle(this)) / 96d);
        if (AppWindow.Presenter is OverlappedPresenter presenter)
        {
            presenter.PreferredMinimumWidth = Math.Min(work.Width, (int)(480 * scale));
            presenter.PreferredMinimumHeight = Math.Min(work.Height, (int)(450 * scale));
        }
        int width = Math.Min((int)(1340 * scale), (int)(work.Width * 0.92));
        int height = Math.Min((int)(850 * scale), (int)(work.Height * 0.92));
        AppWindow.MoveAndResize(new(work.X + (work.Width - width) / 2, work.Y + (work.Height - height) / 2, width, height));
        UpdateSize(width / scale);
    }

    private void ApplyTheme()
    {
        root.RequestedTheme = preference;
        ink = new(preference == ElementTheme.Dark || preference == ElementTheme.Default && root.ActualTheme == ElementTheme.Dark);
        root.Background = ink.Canvas;
        var title = AppWindow.TitleBar;
        title.BackgroundColor = title.ButtonBackgroundColor = ink.Canvas.Color;
        title.ForegroundColor = title.ButtonForegroundColor = ink.Text.Color;
        title.InactiveBackgroundColor = title.ButtonInactiveBackgroundColor = ink.Canvas.Color;
        title.ButtonHoverBackgroundColor = ink.Line.Color;
        title.ButtonHoverForegroundColor = ink.Text.Color;
        title.PreferredTheme = ink.Dark ? Microsoft.UI.Windowing.TitleBarTheme.Dark : Microsoft.UI.Windowing.TitleBarTheme.Light;
        roomTiles.Clear();
        if (board != null) Render(true);
    }
    private void ChooseTheme(ElementTheme theme)
    {
        preference = theme;
        if (link?.Preview == false)
        {
            try { Directory.CreateDirectory(Path.GetDirectoryName(themeFile)!); File.WriteAllText(themeFile, theme.ToString()); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
        ApplyTheme();
    }
    internal async Task Start()
    {
        if (busy || Token.IsCancellationRequested) return;
        StartupStep("window");
        busy = true;
        int at = ++epoch;
        poll.Stop();
        ResetLanes();
        var connecting = initialConnection;
        initialConnection = null;
        if (connecting == null) WaitPage("正在连接本机后台…");
        try
        {
            var connected = await (connecting ?? CoreLink.Connect(requestedMode, Token));
            StartupStep("connection");
            if (at != epoch || Token.IsCancellationRequested) return;
            link = connected;
            requestedMode = link.Mode;
            Title = link.Preview ? (link.LegacyRunning ? "米家  ·  模拟家庭（旧版正在运行）" : "米家  ·  模拟家庭") : "米家";
            if (!link.Preview)
            {
                try
                {
                    if (File.Exists(themeFile) && Enum.TryParse<ElementTheme>(File.ReadAllText(themeFile), out var theme) && Enum.IsDefined(theme))
                        preference = theme;
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
                ApplyTheme();
            }
            if (!link.Hello.LoggedIn) { LoginPage(); return; }
            await Load(at, null, false, link.Hello.Active);
        }
        catch (Exception ex) when (!verifying) { Failure(ex, at); }
        finally { if (epoch == at) busy = false; }
    }
    private async Task Reload(bool manual, string? homeId = null)
    {
        if (link == null || busy || Token.IsCancellationRequested) return;
        busy = true;
        int at = ++epoch;
        var previous = board;
        ResetLanes();
        WaitPage("正在更新设备…");
        try
        {
            await link.Refresh(Token);
            if (!link.Hello.LoggedIn) { LoginPage(); return; }
            await Load(at, homeId ?? previous?.HomeId, manual, null);
        }
        catch (Exception ex) when (!verifying) { Failure(ex, at); }
        finally { if (epoch == at) busy = false; }
    }
    private Task SwitchHome(string id) => Reload(true, id);

    private async Task Load(int at, string? requested, bool manual, Board? cached)
    {
        if (link == null) return;
        homes = await link.Read<HomeInfo[]>(new { op = "homes", manual }, Token);
        if (at != epoch || Token.IsCancellationRequested) return;
        StartupStep("homes");
        if (homes.Length == 0) { WaitPage("这个账号下还没有可用的家庭", true); return; }
        var desired = requested ?? cached?.HomeId;
        var id = homes.FirstOrDefault(h => h.Id == desired)?.Id ?? homes[0].Id;
        var active = link.Hello.Active;
        var previous = homes.Any(h => h.Id == active?.HomeId) ? active?.Context : null;
        var home = cached?.HomeId == id ? cached : await link.Read<Board>(new { op = "open", homeId = id, previous, manual }, Token);
        if (at != epoch || Token.IsCancellationRequested) return;
        SetBoard(home);
        StartupStep("board");
        // A slow scene list must not block the light or thermostat controls.
        var scenesTask = LoadScenes(home, at);
        await RefreshCards(true);
        if (verifying) await scenesTask;
        StartupStep("cards");
        if (at != epoch || Token.IsCancellationRequested) return;
        if (requested != id || (room != "*" && !Rooms().Any(r => r.Id == room))) room = "*";
        scenePage = settingsPage = false;
        Render();
        StartupStep("controls");
        if (!verifying) poll.Start();
    }

    private async Task LoadScenes(Board home, int at)
    {
        loadingScenes = true;
        Scene[] read = [];
        try { read = await link!.Read<Scene[]>(new { op = "scenes", context = home.Context }, Token); }
        catch (Exception ex) when (!verifying)
        {
            if (at == epoch && board == home)
            {
                if (ex is ServiceError { Code: "authExpired" or "staleContext" }) _ = Reconnect();
                else HandleDisconnect(ex);
            }
        }
        if (at != epoch || board != home || Token.IsCancellationRequested) return;
        loadingScenes = false;
        scenes = read;
        if (busy || settingsPage) return;
        if (scenePage) { Render(true); return; }
        if (scenesBadge != null) scenesBadge.Text = read.Length.ToString();
        if (sceneSlot != null) { sceneSlot.Children.Clear(); SceneStrip(sceneSlot); }
    }
    private void ResetLanes()
    {
        foreach (var l in lanes.Values) l.Dispose();
        lanes.Clear();
        if (board != null && !Token.IsCancellationRequested)
        {
            boardGrid.Children.Clear();
            scroll = null;
            sceneSlot = null;
            roomHeading = emptyRoom = summaryBlock = scenesBadge = null;
        }
        tiles.Clear(); roomTiles.Clear(); roomSelections.Clear(); expanded.Clear();
        lastShapes.Clear(); dots.Clear(); sectionLabels.Clear();
        board = null;
        scenes = [];
        refreshing = false;
        failures = 0;
    }
    private void SetBoard(Board home)
    {
        board = home;
        var service = link!;
        foreach (var device in home.Devices)
        {
            var id = device.Did;
            lanes[id] = new ControlLane(device,
                async (edit, key, confirm, ct) =>
                {
                    try
                    {
                        var receipt = await service.Change(home.Context, id, edit, key, confirm, ct);
                        if (confirm && receipt.Verified && (edit.Action || device.Kind == "curtain"))
                            _ = ReadAfterMotion(home);
                        return receipt;
                    }
                    catch (Exception ex)
                    {
                        if (!ct.IsCancellationRequested && board == home) HandleDisconnect(ex);
                        throw;
                    }
                },
                slider => Changed(id, slider));
        }
    }
    private async Task ReadAfterMotion(Board home)
    {
        try
        {
            await Task.Delay(900, Token);
            if (board == home) await RefreshCards();
        }
        catch (OperationCanceledException) { }
    }
    private async Task RefreshCards(bool initial = false)
    {
        if (board == null || link == null || refreshing || (!initial && busy) || Token.IsCancellationRequested) return;
        int at = epoch;
        refreshing = true;
        var versions = lanes.ToDictionary(x => x.Key, x => x.Value.Revision);
        try
        {
            var states = await link.Read<Card[]>(new { op = "cards", context = board.Context }, Token);
            if (at != epoch || Token.IsCancellationRequested) return;
            batching = true;
            try
            {
                foreach (var card in states)
                    if (lanes.TryGetValue(card.Did, out var lane)) lane.Observe(card, versions[card.Did]);
            }
            finally { batching = false; FinishChanges(); }
            failures = 0;
        }
        catch (Exception ex) when (!initial && !verifying)
        {
            if (at != epoch || Token.IsCancellationRequested) return;
            if (++failures >= 2) foreach (var l in lanes.Values) if (!l.Pending) l.Unavailable();
            HandleDisconnect(ex);
        }
        finally { if (at == epoch) refreshing = false; }
    }

    private void HandleDisconnect(Exception e)
    {
        if (busy || Token.IsCancellationRequested || verifying) return;
        if (e is ServiceError { Code: "authExpired" or "staleContext" } || e is IOException or TimeoutException or UnauthorizedAccessException or OperationCanceledException)
            _ = Reconnect();
    }
    private async Task Reconnect()
    {
        if (backingOff) return;
        backingOff = true;
        try
        {
            int at = epoch;
            await Task.Delay(650, Token);
            if (at == epoch) await Start();
        }
        catch (OperationCanceledException) { }
        finally { backingOff = false; }
    }
    private void Failure(Exception ex, int at)
    {
        if (at != epoch || Token.IsCancellationRequested) return;
        ResetLanes();
        var text = ex switch
        {
            ServiceError { Code: "authExpired" } => "登录已失效，请重新连接",
            ServiceError { Code: "staleContext" } => "家庭信息已更新，请重新连接",
            ServiceError => "暂时无法读取米家数据",
            UnauthorizedAccessException => "无法确认本机后台的身份",
            _ => "暂时无法连接本机后台"
        };
        WaitPage(text, true);
    }
    private void Center(FrameworkElement child)
    {
        root.Children.Clear();
        child.HorizontalAlignment = H.Center; child.VerticalAlignment = V.Center;
        root.Children.Add(child);
    }
    private void WaitPage(string message, bool retry = false)
    {
        var box = Stack(16);
        if (!retry) box.Children.Add(new ProgressRing { IsActive = true, Height = 32, Width = 32, Foreground = ink.Green });
        box.Children.Add(ink.Label(message, 16, ink.Sub));
        if (retry)
        {
            box.Children.Add(ink.Action("重新连接", () => _ = Start(), true));
            if (link != null) box.Children.Add(ink.Action("退出并关闭后台", () => _ = Quit()));
        }
        Center(box);
    }

    private async Task Quit()
    {
        if (link == null || Token.IsCancellationRequested) return;
        if (loginPoll != null) { quitAfterScan = true; loginPoll.Cancel(); return; }
        if (busy) return;
        busy = true;
        try { await link.Quit(Token); Close(); }
        catch (Exception) { if (!Token.IsCancellationRequested) WaitPage("后台暂时无法退出", true); }
        finally { busy = false; }
    }
}
