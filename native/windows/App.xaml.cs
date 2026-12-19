using Microsoft.UI.Xaml;
namespace Mijia.Native;

public partial class App : Application
{
    private MainWindow? window;
    public App() => InitializeComponent();
    protected override async void OnLaunched(LaunchActivatedEventArgs args)
    {
        var argv = Environment.GetCommandLineArgs().Skip(1).ToArray();
#if NATIVE_VERIFY
        if(argv.Length==2 && argv[0]=="--verify" && Guid.TryParseExact(argv[1],"N",out var fixture))
        {
            await NativeChecks.Run(this,fixture.ToString("N"));
            return;
        }
#endif
        if (argv.Length != 0 && !(argv.Length == 1 && argv[0] == "--demo")) { Exit(); return; }
        window = MainWindow.Create(argv.Length == 0 ? "live" : "demo");
        window.Activate();
        await window.Start();
    }
}
