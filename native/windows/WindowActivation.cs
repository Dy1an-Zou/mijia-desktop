using Microsoft.UI.Dispatching;

namespace Mijia.Native;

// A second Start menu launch asks the existing UI to show, before it can
// start a new connection or interfere with the current household.
internal sealed class WindowActivation : IDisposable
{
    private readonly EventWaitHandle signal;
    private RegisteredWaitHandle? listener;

    internal WindowActivation(string mode)
    {
        signal = new(false, EventResetMode.AutoReset, "Mijia.Native.Show." + mode,
            new NamedWaitHandleOptions { CurrentSessionOnly = true, CurrentUserOnly = true }, out var first);
        IsPrimary = first;
        if (!first) signal.Set();
    }

    internal bool IsPrimary { get; }

    internal void Listen(DispatcherQueue dispatcher, Action show)
    {
        listener = ThreadPool.RegisterWaitForSingleObject(signal,
            (_, _) => dispatcher.TryEnqueue(() => show()), null, Timeout.Infinite, false);
    }

    public void Dispose()
    {
        listener?.Unregister(null);
        signal.Dispose();
    }
}
