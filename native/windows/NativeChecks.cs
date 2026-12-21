#if NATIVE_VERIFY
using System.Diagnostics;
using System.Text.Json;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Media.Imaging;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;

namespace Mijia.Native;

// Compiled only in the isolated verification build. Never activate or show a
// window and never construct a live endpoint, even on a failed fixture.
internal static class NativeChecks
{
    [System.Runtime.InteropServices.DllImport("kernel32.dll",SetLastError=true)]
    [return:System.Runtime.InteropServices.MarshalAs(System.Runtime.InteropServices.UnmanagedType.Bool)]
    internal static extern bool GetExitCodeProcess(Microsoft.Win32.SafeHandles.SafeProcessHandle handle,out uint code);

    private static readonly long Clock = Stopwatch.GetTimestamp();
    private static readonly DateTime Reference = DateTime.UtcNow;
    private static readonly Dictionary<string,double> Stages = new();
    internal static void Stamp(string name) =>
        Stages.TryAdd(name, Stopwatch.GetElapsedTime(Clock).TotalMilliseconds);
    internal static Dictionary<string,double> Measures(DateTime started)
    {
        var offsets = new Dictionary<string, double> { ["app"] = (Reference - started).TotalMilliseconds };
        double last = 0;
        foreach (var (key, time) in Stages)
        {
            offsets.Add(key, time - last);
            last = time;
        }
        return offsets;
    }

    internal static readonly string Folder=Path.Combine(AppContext.BaseDirectory,"verification");
    internal static void Trace(string line) => File.AppendAllText(Path.Combine(Folder,"steps.txt"),line+"\n");
    internal static void Require(bool value,string message)
    {
        if(!value)throw new InvalidOperationException(message);
        Trace("ok "+message);
    }
    internal static async Task Run(App app,string fixture)
    {
        Stamp("checks");
        Directory.CreateDirectory(Folder);
        var phase=Environment.GetEnvironmentVariable("MIJIA_NATIVE_PHASE")??"first";
        var trial=Environment.GetEnvironmentVariable("MIJIA_NATIVE_TRIAL")??"1";
        MainWindow? window=null;
        try
        {
            Trace("start "+phase);
            var w=window=MainWindow.Create(fixture,true);
            Trace("window created");
            await w.Exercise(phase,trial);
            Trace("checks complete "+phase);
            if(trial=="3" && phase=="first")
            {
                Trace("simulated abrupt UI exit");
                Trace("finished "+phase);
                Environment.Exit(0);
            }
            if (!w.AlreadyClosed) w.Close();
            Trace("finished "+phase);
        }
        catch(Exception ex)
        {
            Trace("failed "+ex);
            if(window!=null)await window.StopFixture(fixture);
            Environment.ExitCode=1;
        }
        finally{app.Exit();}
    }
}

internal sealed partial class TrayIcon
{
    [System.Runtime.InteropServices.DllImport("user32", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
    internal static extern nint SendMessage(nint window, uint msg, nuint wParam, nint lParam);

    internal bool Registered => data.Image != 0 && Shell_NotifyIcon(Modify, ref data);
    internal async Task CheckRecovery()
    {
        NativeChecks.Require(Registered && Shell_NotifyIcon(Delete, ref data), "hidden shell icon installed");
        SendMessage(data.Window, taskbarCreated, 0, 0);
        NativeChecks.Require(Registered, "taskbar recreation restores the icon");
        NativeChecks.Require(Shell_NotifyIcon(Delete, ref data), "remove fixture icon for delayed shell");
        retry.Start();
        for (int i = 0; i < 60 && retry.IsRunning; i++) await Task.Delay(100);
        NativeChecks.Require(Registered && !retry.IsRunning, "retry restores icon and stops polling");
    }

    internal static void CheckSelection(nint hwnd)
    {
        int opens = 0, quits = 0;
        using var probe = new TrayIcon(hwnd, () => ++opens, () => ++quits);
        NativeChecks.Require(probe.EnsureIcon() && probe.version4, "notification callback registered");
        SendMessage(hwnd, probe.callback, 0, (nint)((1 << 16) | Select));
        SendMessage(hwnd, probe.callback, 0, (nint)((1 << 16) | KeySelect));
        NativeChecks.Require(opens == 2 && quits == 0, "mouse and keyboard tray selection dispatch open");
        probe.DispatchCommand(0);
        NativeChecks.Require(opens == 2 && quits == 0, "dismissing tray menu does nothing");
        probe.DispatchCommand(Open);
        probe.DispatchCommand(Exit);
        NativeChecks.Require(opens == 3 && quits == 1, "tray menu dispatches open and quit separately");
    }
}

internal sealed partial class MainWindow
{
    internal bool AlreadyClosed => Token.IsCancellationRequested;

    private async Task CheckTray()
    {
        NativeChecks.Require(verifying && !AppWindow.IsVisible && link?.Mode == requestedMode &&
            Guid.TryParseExact(requestedMode, "N", out _), "tray checks restricted to hidden fixture");
        using var primary = new WindowActivation(requestedMode);
        var signal = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        primary.Listen(DispatcherQueue, () => signal.TrySetResult());
        using var second = new WindowActivation(requestedMode);
        NativeChecks.Require(primary.IsPrimary && !second.IsPrimary, "second launch selects original window");
        await signal.Task.WaitAsync(TimeSpan.FromSeconds(3));
        NativeChecks.Trace("ok existing UI received activation");
        var hwnd = WinRT.Interop.WindowNative.GetWindowHandle(this);
        TrayIcon.CheckSelection(hwnd);
        EnableTray();
        await tray!.CheckRecovery();
        var original = board;
        var previous = link;
        for (var i = 0; i < 2; i++)
        {
            TrayIcon.SendMessage(hwnd, 0x0010, 0, 0); // WM_CLOSE, in-process hidden fixture only
            await Task.Delay(40);
            NativeChecks.Require(!AlreadyClosed && !AppWindow.IsVisible && tray.Registered &&
                ReferenceEquals(board, original) && ReferenceEquals(previous, link) && lanes.Count == 17,
                "window close retains tray, service and cards " + i);
        }
        await RefreshCards();
        NativeChecks.Require(lanes.Count == 17 && !AlreadyClosed, "hidden window still connected");
    }

    partial void StartupStep(string stage) => NativeChecks.Stamp(stage);

    internal async Task StopFixture(string fixture)
    {
        if(!verifying || link?.Mode!=fixture || !Guid.TryParseExact(fixture,"N",out _))return;
        try{await link.Quit(Token);}catch(Exception){ }
    }

    private async Task Capture(string file,int width,int height,ElementTheme theme)
    {
        double factor=root.XamlRoot?.RasterizationScale??1;
        AppWindow.ResizeClient(new((int)(width*factor),(int)(height*factor)));
        root.Width=width;root.Height=height;
        UpdateSize(width);
        ChooseTheme(theme);
        root.Measure(new(width,height));
        root.Arrange(new(0,0,width,height));
        root.UpdateLayout();
        await Task.Delay(120);
        NativeChecks.Require(!AppWindow.IsVisible,"hidden "+file);
        NativeChecks.Trace($"capture {file} {root.ActualWidth}x{root.ActualHeight} scale {factor} loaded {root.IsLoaded} grid {boardGrid.ActualWidth}x{boardGrid.ActualHeight}");
        var bitmap=new RenderTargetBitmap();
        await bitmap.RenderAsync(root,(int)Math.Round(width/factor),(int)Math.Round(height/factor)).AsTask().WaitAsync(TimeSpan.FromSeconds(6));
        var pixels=await bitmap.GetPixelsAsync();
        var image=new byte[pixels.Length];
        using(var reader=DataReader.FromBuffer(pixels))reader.ReadBytes(image);
        var levels=image.Where((_,i)=>(i&3)==0).Distinct().Take(12).Count();
        NativeChecks.Trace($"pixels {bitmap.PixelWidth}x{bitmap.PixelHeight} levels {levels}");
        bool ratio=Math.Abs(bitmap.PixelWidth/(double)Math.Max(1,bitmap.PixelHeight)-width/(double)height)<0.01;
        if(!ratio || levels<12)NativeChecks.Trace("invalid capture "+file);
        if(image.Length==0)return;
        using var stream=new InMemoryRandomAccessStream();
        var encoder=await BitmapEncoder.CreateAsync(BitmapEncoder.PngEncoderId,stream);
        encoder.SetPixelData(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Premultiplied,(uint)bitmap.PixelWidth,(uint)bitmap.PixelHeight,96,96,image);
        await encoder.FlushAsync();
        stream.Seek(0);
        using var data=new DataReader(stream);
        await data.LoadAsync((uint)stream.Size);
        var bytes=new byte[stream.Size];
        data.ReadBytes(bytes);
        File.WriteAllBytes(Path.Combine(NativeChecks.Folder,file+".png"),bytes);
    }

    private static T? Find<T>(DependencyObject element, Func<T, bool> matches) where T : DependencyObject
    {
        if(element is T target && matches(target))return target;
        for(int i=0;i<VisualTreeHelper.GetChildrenCount(element);i++)
            if(Find(VisualTreeHelper.GetChild(element,i),matches) is {} found)return found;
        return null;
    }
    private void CheckLevelCaption(ControlLane lamp)
    {
        // A light without a tone preset repeats the level in the subtitle.
        // Both the subtitle and the primary reading must follow every sample.
        var card=lamp.Display;
        var panel=card.Panel!;
        var bare=panel with { Controls=panel.Controls.Where(f=>f.Id=="level" || f.Id==panel.HeaderControl).ToArray() };
        int writes=0;
        Tile? tile=null;
        using var lane=new ControlLane(lamp.Device,(_,_,_,_)=>{ writes++; throw new InvalidOperationException(); },key=>
        {
            if(tile!=null && (key==null || !tile.UpdateSlider(key))) tile.Update();
        });
        lane.Observe(card with { Panel=bare },0);
        tile=new Tile(lane,ink,()=>{}) { Tall=true };
        tile.Update();
        bool LabelShows(string level)=>Find<TextBlock>(tile.Root,t=>t.Text.Contains(level+"%"))!=null &&
            Find<TextBlock>(tile.Root,t=>t.FontSize==43 && t.Text==level)!=null;
        NativeChecks.Require(LabelShows("75") && lane.Set("level",Wire.Value(31),true) && LabelShows("31"),"level subtitle follows preview");
        lane.CancelPreview();
        NativeChecks.Require(LabelShows("75") && writes==0,"level subtitle returns to the reported value");
    }

    private async Task<(double[] Times,long[] Bytes,int Rebuilt)> MeasureRoomChanges()
    {
        // Six full overview -> room -> overview trips, including layout.
        // Count actual control replacement separately from elapsed time.
        var times=new double[6];
        var bytes=new long[times.Length];
        int replaced=0;
        for(int i=0;i<times.Length;i++)
        {
            var originals=tiles.ToDictionary(t=>t.Key,t=>t.Value.Root);
            long startBytes=GC.GetAllocatedBytesForCurrentThread();
            var start=Stopwatch.GetTimestamp();
            Navigate("0");
            root.UpdateLayout();
            bool inRoom=tiles.Count==5 && tiles.ContainsKey("demo-0");
            Navigate("*");
            root.UpdateLayout();
            times[i]=Stopwatch.GetElapsedTime(start).TotalMilliseconds;
            bytes[i]=GC.GetAllocatedBytesForCurrentThread()-startBytes;
            if(!inRoom || tiles.Count!=17) throw new Exception("room change lost devices");
            replaced+=originals.Count(entry=>entry.Value!=tiles[entry.Key].Root);
            await Task.Delay(20);
        }
        return (times,bytes,replaced);
    }

    private async Task VerifyRoomState(ControlLane lamp)
    {
        var original=tiles["demo-0"];
        var baseline=lamp.Display;
        var current=baseline.Panel!;
        var slider=Find<Slider>(original.Root,_=>true)!;
        slider.Value=27;
        NativeChecks.Require(lamp.Previewing("level"),"room change starts with a pending preview");
        Navigate("1");
        await Task.Delay(230);
        NativeChecks.Require(!tiles.ContainsKey("demo-0") && !lamp.Pending,"leaving a room discards a drag without submitting");
        var levels=current.Controls.Select(f=>f.Id=="level"?f with { Value=Wire.Value(37) }:f).ToArray();
        NativeChecks.Require(lamp.Observe(baseline with { Panel=current with { Controls=levels } },lamp.Revision),
            "off-screen update received");
        Navigate("*");
        var returned=tiles["demo-0"];
        NativeChecks.Require(ReferenceEquals(returned,original) && Find<Slider>(returned.Root,_=>true)?.Value==37,
            "returning to a room refreshes its existing controls");
        NativeChecks.Require(lamp.Observe(baseline,lamp.Revision) && slider.Value==75,"original live reading restored");
        Navigate("6");
        root.UpdateLayout();
        NativeChecks.Require(tiles.Count==0 && roomHeading?.Text=="厨房" && emptyRoom?.Visibility==Visibility.Visible
            && roomTiles.Values.All(t=>t.Root.Visibility==Visibility.Collapsed),"empty room hides cached controls");
        Navigate("@");
        UpdateSize(1030);
        Navigate("0");
        // Resize before the newly attached controls get a layout pass.
        UpdateSize(820);
        root.UpdateLayout();
        NativeChecks.Require(tiles.Count==5 && boardGrid.Children.Count==tiles.Count+sectionLabels.Count
            && summaryBlock?.Text.StartsWith("共 5 台")==true,"resizing after settings keeps a single copy of every card");
        Navigate("*");
        UpdateSize(1440);
        NativeChecks.Require(tiles["demo-0"]==original,"returning from settings keeps the device controls");
        ChooseTheme(ElementTheme.Dark);
        NativeChecks.Require(tiles["demo-0"]!=original,"theme changes use current resources");
        ChooseTheme(ElementTheme.Light);
        await RefreshCards();
        NativeChecks.Require(lamp.Display.Panel!.Controls[1].Value.Number()==75,"leaving the room did not change the light");
    }

    internal async Task Exercise(string phase,string trial)
    {
        using var process=Process.GetCurrentProcess();
        var started=process.StartTime.ToUniversalTime();
        NativeChecks.Require(verifying && Guid.TryParseExact(requestedMode,"N",out _),"isolated verification");
        root.Width=1440;root.Height=890;
        UpdateSize(1440);
        await Start();
        NativeChecks.Require(link is {Preview:true} && lanes.Count==17 && scenes.Length==5,"standalone demo inventory");
        using var server=Process.GetProcessById(link!.ServerId);
        root.Measure(new(1440,890));root.Arrange(new(0,0,1440,890));root.UpdateLayout();
        var readyMs=(DateTime.UtcNow-started).TotalMilliseconds;
        StartupStep("layout");
        var startup=NativeChecks.Measures(started);
        var lane=lanes["demo-0"];
        // Local display latency only; no IPC or paint included. Match the
        // legacy comparison's 100 brightness previews on a 17-device page.
        var lamp=tiles["demo-0"].Root;
        var slider=Find<Slider>(lamp,_=>true)??throw new Exception("missing slider");
        var reading=Find<TextBlock>(lamp,t=>t.FontSize==43)??throw new Exception("missing display");
        double before=slider.Value;
        var untouched=tiles.Where(k=>k.Key!="demo-0").Sum(k=>k.Value.Updates);
        double[] timings=new double[100];
        long allocated=GC.GetAllocatedBytesForCurrentThread();
        for(int i=0;i<timings.Length;i++)
        {
            var tick=Stopwatch.GetTimestamp();
            int value=1+i%99;
            slider.Value=value;
            timings[i]=Stopwatch.GetElapsedTime(tick).TotalMilliseconds;
            if(!lane.Previewing("level") || lane.Display.Panel!.Controls[1].Value.Number()!=value || reading.Text!=value.ToString())
                throw new Exception("stale preview");
        }
        long previewBytes=GC.GetAllocatedBytesForCurrentThread()-allocated;
        lane.CancelPreview();
        NativeChecks.Require(tiles.Where(k=>k.Key!="demo-0").Sum(k=>k.Value.Updates)==untouched,"100 previews without unrelated tile updates");
        var path=Path.Combine(NativeChecks.Folder,"ready-"+phase+".json");
        await Task.Delay(1200);
        NativeChecks.Require(!lane.Pending && slider.Value==before && lane.Display.Panel!.Controls[1].Value.Number()==before,
            "cancelled slider cannot commit on timer");
        process.Refresh();server.Refresh();
        var modules=process.Modules.Cast<ProcessModule>().Concat(server.Modules.Cast<ProcessModule>()).Select(m=>m.ModuleName).ToArray();
        NativeChecks.Require(!modules.Any(m=>m.Contains("WebView2",StringComparison.OrdinalIgnoreCase) || m.StartsWith("msedge",StringComparison.OrdinalIgnoreCase)),"no loaded browser modules");
        NativeChecks.Require(!AppWindow.IsVisible,"no activation");
        var uiPrivate=process.PrivateMemorySize64;
        var corePrivate=server.PrivateMemorySize64;
        var uiWorking=process.WorkingSet64;
        var coreWorking=server.WorkingSet64;
        var navigation=await MeasureRoomChanges();
        NativeChecks.Require(navigation.Rebuilt==0,"round trips reuse every device tile");
        File.WriteAllText(path,JsonSerializer.Serialize(new {timings,readyMs,startup,previewBytes,ui=process.Id,core=server.Id,
            uiWorking,uiPrivate,coreWorking,corePrivate,navigation=navigation.Times,navBytes=navigation.Bytes,rebuilt=navigation.Rebuilt}));
        if(phase=="first")
        {
            if(trial=="1")
            {
                CheckLevelCaption(lane);
                await VerifyRoomState(lane);
                var curtain=lanes["demo-2"];
                var position=curtain.Display.Panel!.Controls[0];
                NativeChecks.Require(position.Value.Number()==100 && curtain.Display.CurrentOpening==99,"distinct curtain readings");
                NativeChecks.Require(curtain.Set(position.Id,Wire.Value(45),true) && curtain.Display.CurrentOpening==99,"curtain target does not change its reading");
                var blind=tiles["demo-2"].Root;
                bool HasText(string text)=>Find<TextBlock>(blind,t=>t.Text==text)!=null;
                NativeChecks.Require(HasText("目标开度") && HasText("45"),"display previews curtain goal");
                curtain.CancelPreview();
                NativeChecks.Require(HasText("当前开度") && HasText("99"),"display restores live curtain position");
                NativeChecks.Require(!curtain.Pending && curtain.Display.CurrentOpening==99,"curtain cancel restores reading");
                await Capture("overview",1440,890,ElementTheme.Light);
                await Capture("dark",1440,890,ElementTheme.Dark);
                Navigate("@");
                await Capture("settings",1030,765,ElementTheme.Dark);
                Navigate("0");
                await Capture("room",820,900,ElementTheme.Light);
                Navigate("*");
                await Capture("narrow",610,820,ElementTheme.Light);
                var stable=lanes.Values.ToDictionary(x=>x.Device.Did,x=>x.Revision);
                await RefreshCards();
                NativeChecks.Require(lanes.Values.All(x=>x.Revision==stable[x.Device.Did]),"identical poll unchanged");
                for(int i=0;i<8;i++)
                {
                    Navigate("@");Navigate("0");Navigate("*");
                    UpdateSize(i%2==0?1300:660);
                    ChooseTheme(i%2==0?ElementTheme.Dark:ElementTheme.Light);
                    root.UpdateLayout();
                    await Task.Delay(24);
                    NativeChecks.Require(tiles.Count==17 && !AppWindow.IsVisible,"navigation cycle "+i);
                }
                var old=tiles["demo-1"].Updates;
                NativeChecks.Require(lane.Set("level",Wire.Value(43),true),"brightness preview");
                NativeChecks.Require(tiles["demo-1"].Updates==old,"unrelated tile untouched");
                lane.CancelPreview();
                NativeChecks.Require(lane.Display.Panel!.Controls[1].Value.Number()==75,"cancel restores confirmed reading");
                int adjacent=tiles["demo-1"].Updates;
                NativeChecks.Require(lane.Switch(false) && lane.Switch(true),"power reversal");
                NativeChecks.Require(tiles["demo-1"].Updates==adjacent,"reordering keeps unrelated controls mounted");
            }
            NativeChecks.Require(lane.Set("level",Wire.Value(65)) && lane.Set("level",Wire.Value(48)),"submit and reverse");
            for(int i=0;lane.Pending && i<80;i++)await Task.Delay(50);
            NativeChecks.Require(!lane.Pending && lane.Display.Panel!.Controls[1].Value.Number()==48,"live pipe confirmation");
        }
        else
        {
            NativeChecks.Require(lane.Display.Panel!.Controls[1].Value.Number()==48,"survived frontend exit");
            var previousTile=tiles["demo-0"];
            await SwitchHome("quiet");
            NativeChecks.Require(lanes.Count==0 && roomTiles.Count==0,"second household isolated");
            await SwitchHome("sample");
            NativeChecks.Require(lanes.Count==17 && tiles["demo-0"]!=previousTile,"previous home restored");
            var handle=server.SafeHandle;
            await CheckTray();
            await Quit();
            NativeChecks.Require(AlreadyClosed && tray is { Registered: false }, "explicit exit closes window and releases tray");
            await server.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(6));
            NativeChecks.Require(NativeChecks.GetExitCodeProcess(handle,out var code) && code==0,"graceful service stop");
            await link.Quit(CancellationToken.None);
            NativeChecks.Trace("ok quit also finishes when the original service has gone away");
        }
    }
}
#endif
