using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media.Imaging;
using System.Text.Json;
using Windows.Storage.Streams;
using System.Runtime.InteropServices.WindowsRuntime;
using H = Microsoft.UI.Xaml.HorizontalAlignment;
using static Mijia.Native.Ink;

namespace Mijia.Native;

internal sealed partial class MainWindow
{
    private void Settings(StackPanel list)
    {
        list.Spacing = 16;
        list.Children.Add(ink.Label("设置", 30, ink.Text, 700));
        void Setting(string title, FrameworkElement child)
        {
            var row = Row(-1, 0);
            Place(row, ink.Label(title, 15, ink.Text, 600));
            Place(row, child, 1);
            list.Children.Add(Box(row, ink.Sheet, 14, new(20, 16, 20, 16)));
        }
        list.Children.Add(ink.Label("显示与排列", 14, ink.Sub, 550));
        var themes = Stack(6, true);
        foreach (var (name, t) in new[] { ("跟随系统", ElementTheme.Default), ("浅色", ElementTheme.Light), ("深色", ElementTheme.Dark) })
        {
            var button = ink.Button(ink.Label(name, 13, preference == t ? ink.Canvas : ink.Text, 600), () => ChooseTheme(t), name,
                preference == t ? ink.Text : ink.Rail, 10, new(12, 8, 12, 8));
            themes.Children.Add(button);
        }
        Setting("外观", themes);
        list.Children.Add(ink.Label("账号和本机后台", 14, ink.Sub, 550));
        var preview = link?.Preview == true;
        Setting("当前家庭", ink.Label(SelectedHome?.Name ?? "—", 14, ink.Sub));
        Setting("MCP", ink.Label(link?.Hello.Mcp switch { "running" => "运行中", "demo" => "模拟模式 · 未连接", "error" => "服务不可用", _ => "已关闭" }, 14, ink.Sub));
        Setting("关闭窗口后", ink.Label(preview ? "预览后台空闲 3 分钟后退出" : "保留后台和 MCP 连接", 14, ink.Sub));
        if (!preview)
        {
            Setting("小米账号", ink.Action("退出登录", () => _ = SignOut()));
        }
        else if (!verifying)
        {
            Setting("模拟家庭", ink.Action("连接真实家庭", () => _ = UseLive()));
        }
        Setting("米家原生版", ink.Action("退出并关闭后台", () => _ = Quit()));
    }
    private async Task SignOut()
    {
        if (link == null || link.Preview || busy) return;
        var dialog = new ContentDialog
        {
            XamlRoot = root.XamlRoot,
            RequestedTheme = preference,
            Title = "退出小米账号？",
            Content = "此电脑上的米家和 MCP 将失去当前账号的访问权限。",
            PrimaryButtonText = "退出登录",
            CloseButtonText = "取消"
        };
        if (await dialog.ShowAsync() != ContentDialogResult.Primary) return;
        busy = true;
        try
        {
            await link.Read<JsonElement>(new { op = "logout" }, Token);
            busy = false;
            await Start();
        }
        catch (Exception ex) { Failure(ex, epoch); }
        finally { busy = false; }
    }
    private async Task UseLive()
    {
        if (busy || link == null || !link.Preview || verifying) return;
        requestedMode = "live";
        await Start();
        if (link?.LegacyRunning == true && root.XamlRoot != null)
        {
            var d = new ContentDialog
            {
                XamlRoot = root.XamlRoot,
                RequestedTheme = preference,
                Title = "旧版米家正在运行",
                Content = "从系统托盘退出旧版后，再连接真实家庭。",
                CloseButtonText = "知道了"
            };
            await d.ShowAsync();
        }
    }
    private CancellationTokenSource? loginPoll;
    private bool quitAfterScan;
    private void LoginPage()
    {
        var box = Stack(18);
        box.Width = 302;
        box.Children.Add(ink.Label("登录米家", 29, ink.Text, 700));
        var regions = new[]{("cn","中国大陆"),("de","欧洲"),("us","美国"),("ru","俄罗斯"),
            ("tw","中国台湾"),("sg","新加坡"),("in","印度"),("i2","印度（i2）")};
        var combo = new ComboBox { ItemsSource = regions.Select(r => r.Item2).ToArray(), SelectedIndex = 0, HorizontalAlignment = H.Stretch };
        box.Children.Add(combo);
        var message = ink.Label("用米家 App 扫码登录", 14, ink.Sub);
        var qr = new Image { Width = 225, Height = 225 };
        box.Children.Add(Box(qr, ink.White, 14, new(16)));
        box.Children.Add(message);
        var button = ink.Action("获取二维码", () => { }, true);
        button.Click += async (_, _) =>
        {
            if (loginPoll != null) { loginPoll.Cancel(); return; }
            if (busy || link == null || combo.SelectedIndex < 0) return;
            busy = true;
            combo.IsEnabled = false;
            using var current = CancellationTokenSource.CreateLinkedTokenSource(Token);
            loginPoll = current;
            var scanToken = current.Token;
            var service = link;
            if (button.Content is TextBlock scanning) scanning.Text = "取消扫码";
            string? attemptId = null;
            try
            {
                message.Text = "正在获取二维码…";
                qr.Source = null;
                var region = regions[combo.SelectedIndex].Item1;
                var scan = await service.Read<Login>(new { op = "startLogin", region }, scanToken);
                attemptId = scan.AttemptId;
                var bytes = Convert.FromBase64String(scan.QrDataUrl[(scan.QrDataUrl.IndexOf(',') + 1)..]);
                using var stream = new InMemoryRandomAccessStream();
                await stream.WriteAsync(bytes.AsBuffer());
                stream.Seek(0);
                var image = new BitmapImage();
                await image.SetSourceAsync(stream);
                scanToken.ThrowIfCancellationRequested();
                qr.Source = image;
                message.Text = "用米家 App 扫码登录";
                while (!scanToken.IsCancellationRequested && scan.ExpiresAt > DateTimeOffset.UtcNow.ToUnixTimeSeconds())
                {
                    var result = await service.Read<Poll>(new { op = "pollLogin", attemptId }, scanToken);
                    scanToken.ThrowIfCancellationRequested();
                    if (result.Status == "success")
                    {
                        attemptId = null;
                        busy = false;
                        await Start();
                        return;
                    }
                    if (result.Status != "pending") break;
                    await Task.Delay(900, scanToken);
                }
                message.Text = "二维码已过期，请重新获取";
            }
            catch (OperationCanceledException) when (scanToken.IsCancellationRequested)
            {
                if (!Token.IsCancellationRequested) message.Text = "用米家 App 扫码登录";
            }
            catch (Exception) { if (!Token.IsCancellationRequested) message.Text = "二维码暂时不可用，请重试"; }
            finally
            {
                if (!Token.IsCancellationRequested) qr.Source = null;
                if (attemptId != null && !Token.IsCancellationRequested)
                {
                    try { await service.Read<JsonElement>(new { op = "cancelLogin", attemptId }, Token); }
                    catch (Exception) { }
                }
                loginPoll = null;
                busy = false;
                if (!Token.IsCancellationRequested)
                {
                    if (button.Content is TextBlock label) label.Text = "获取二维码";
                    combo.IsEnabled = true;
                    if (quitAfterScan) { quitAfterScan = false; await Quit(); }
                }
            }
        };
        box.Children.Add(button);
        box.Children.Add(ink.Action("退出并关闭后台", () => _ = Quit()));
        Center(box);
    }
}
