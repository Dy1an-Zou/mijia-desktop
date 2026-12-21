using Microsoft.UI.Windowing;
using WinRT.Interop;

namespace Mijia.Native;

internal sealed partial class MainWindow
{
    private TrayIcon? tray;
    private bool exiting;
    private bool quitRequested;

    internal void EnableTray()
    {
        var dispatcher = DispatcherQueue;
        tray = new TrayIcon(WindowNative.GetWindowHandle(this),
            () => dispatcher.TryEnqueue(ShowFromTray),
            () => dispatcher.TryEnqueue(() => _ = Quit()));
        tray.EnsureIcon();
        AppWindow.Closing += OnClosing;
        Closed += (_, _) => tray.Dispose();
    }

    private void OnClosing(AppWindow sender, AppWindowClosingEventArgs args)
    {
        if (exiting) return;
        args.Cancel = true;
        if (tray?.EnsureIcon() == true) sender.Hide();
        else if (sender.IsVisible && sender.Presenter is OverlappedPresenter presenter) presenter.Minimize();
    }

    internal void ShowFromTray()
    {
        if (Token.IsCancellationRequested || exiting) return;
        var wasHidden = !AppWindow.IsVisible;
        if (AppWindow.Presenter is OverlappedPresenter { State: OverlappedPresenterState.Minimized } presenter)
            presenter.Restore();
        if (wasHidden) AppWindow.Show();
        Activate();
        TrayIcon.SetForegroundWindow(WindowNative.GetWindowHandle(this));
        if (wasHidden && !settingsPage && !scenePage) _ = RefreshCards();
    }

    private void FinishBusy()
    {
        busy = false;
        if (quitRequested) _ = Quit();
    }

    private async Task Quit()
    {
        if (exiting || Token.IsCancellationRequested) return;
        if (busy || loginPoll != null)
        {
            quitRequested = true;
            loginPoll?.Cancel();
            return;
        }
        quitRequested = false;
        busy = exiting = true;
        try
        {
            if (link != null) await link.Quit(Token);
            Close();
        }
        catch (Exception)
        {
            if (Token.IsCancellationRequested) return;
            exiting = false;
            WaitPage("后台暂时无法退出", true);
            if (!AppWindow.IsVisible && !verifying) ShowFromTray();
        }
        finally { busy = false; }
    }
}
