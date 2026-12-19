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

    internal static readonly string Folder=Path.Combine(AppContext.BaseDirectory,"verification");
    internal static void Trace(string line) => File.AppendAllText(Path.Combine(Folder,"steps.txt"),line+"\n");
    internal static void Require(bool value,string message)
    {
        if(!value)throw new InvalidOperationException(message);
        Trace("ok "+message);
    }
    internal static async Task Run(App app,string fixture)
    {
        Directory.CreateDirectory(Folder);
        var phase=Environment.GetEnvironmentVariable("MIJIA_NATIVE_PHASE")??"first";
        var trial=Environment.GetEnvironmentVariable("MIJIA_NATIVE_TRIAL")??"1";
        MainWindow? window=null;
        try
        {
            Trace("start "+phase);
            var w=window=new MainWindow(fixture,true);
            Trace("window created");
            await w.Exercise(phase,trial);
            Trace("checks complete "+phase);
            if(trial=="3" && phase=="first")
            {
                Trace("simulated abrupt UI exit");
                Trace("finished "+phase);
                Environment.Exit(0);
            }
            w.Close();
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

internal sealed partial class MainWindow
{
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
        var lane=lanes["demo-0"];
        // Local display latency only; no IPC or paint included. Match the
        // legacy comparison's 100 brightness previews on a 17-device page.
        var lamp=tiles["demo-0"].Root;
        var slider=Find<Slider>(lamp,_=>true)??throw new Exception("missing slider");
        var reading=Find<TextBlock>(lamp,t=>t.FontSize==43)??throw new Exception("missing display");
        double before=slider.Value;
        var untouched=tiles.Where(k=>k.Key!="demo-0").Sum(k=>k.Value.Updates);
        double[] timings=new double[100];
        for(int i=0;i<timings.Length;i++)
        {
            var tick=Stopwatch.GetTimestamp();
            int value=1+i%99;
            slider.Value=value;
            timings[i]=Stopwatch.GetElapsedTime(tick).TotalMilliseconds;
            if(!lane.Previewing("level") || lane.Display.Panel!.Controls[1].Value.Number()!=value || reading.Text!=value.ToString())
                throw new Exception("stale preview");
        }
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
        File.WriteAllText(path,JsonSerializer.Serialize(new {timings,readyMs,ui=process.Id,core=server.Id,
            uiWorking=process.WorkingSet64,uiPrivate=process.PrivateMemorySize64,coreWorking=server.WorkingSet64,corePrivate=server.PrivateMemorySize64}));
        if(phase=="first")
        {
            if(trial=="1")
            {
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
            await SwitchHome("quiet");
            NativeChecks.Require(lanes.Count==0,"second household isolated");
            await SwitchHome("sample");
            NativeChecks.Require(lanes.Count==17,"previous home restored");
            var handle=server.SafeHandle;
            await link.Quit(Token);
            await server.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(6));
            NativeChecks.Require(NativeChecks.GetExitCodeProcess(handle,out var code) && code==0,"graceful service stop");
        }
    }
}
#endif
