<h1 align="center">Mijia Desktop · Native Windows Preview</h1>

<p align="center">Adjust lights, AC and curtains from a single home overview. WinUI 3 draws the interface and a Rust service keeps device connections open.</p>

<p align="center"><a href="README.md" lang="zh-CN">简体中文</a> · <strong>English</strong></p>

<p align="center">
  <a href="https://github.com/Dy1an-Zou/mijia-desktop/releases/download/native-0.1.8-preview.1/Mijia-Desktop-Native-0.1.8-preview.1-windows-x64.zip"><strong>Download the native preview ZIP (Windows x64)</strong></a> ·
  <a href="docs/native-windows.md">Build and benchmark notes (Chinese)</a> ·
  <a href="https://github.com/Dy1an-Zou/mijia-desktop/releases/latest">Download Home Overview (WebView2)</a> ·
  <a href="https://github.com/Dy1an-Zou/mijia-desktop/tree/main">Home Overview</a> ·
  <a href="https://github.com/ALittlePandaMan/mijia-desktop">Original project</a>
</p>

This personal fork builds on [ALittlePandaMan’s Mijia Desktop 0.1.8](https://github.com/ALittlePandaMan/mijia-desktop/tree/6afeb5758f61e5aaf6c5937d38feb8b1ac6e4372). Thanks to the original author for making it open source. All screenshots use simulated homes and devices.

![Native overview with room navigation and controls for lights, AC and curtains](docs/screenshots/native-overview.png)

## What changes in this fork?

- **See what’s still on.** The original app lets you browse devices by room. This fork moves rooms to the sidebar and puts running devices first, with separate sections for cameras, idle devices and offline devices. Spot a light you left on before heading out.
- **Switch rooms without rebuilding the cards.** The overview and room pages share the same device controls. A green dot beside a room follows the same rules as the running count. Cameras have their own count.
- **Adjust one light without refreshing the other cards.** The brightness changes as you drag and the app sends your target on release. The curtain card distinguishes its current position from your target. Cancel the drag to restore the reported position.
- **Close to the system tray.** Click the tray icon or launch the app again to return to the same page. The WinUI 3 interface runs without WebView2. A separate Rust process handles device connections and MCP.

### How do the two builds compare?

Each figure is the median of five runs on one PC with 17 simulated devices. We compared this fork’s two builds. The original upstream app was outside the benchmark.

| Metric | WebView2 Home Overview | Native preview |
| --- | ---: | ---: |
| Total private memory | 454.4 MiB | 143.6 MiB |
| Processes | 7 | 2 |
| Launch to overview ready | 588 ms | 500 ms |
| Local handling time for 100 brightness previews | 1.7 ms | 4.0 ms |

**Private memory fell by about 68%.** In these trials the native preview reached the overview sooner. Local slider handling still took longer. All five UI relaunches retained the last confirmed brightness, including one simulated abrupt exit. The tests used no real home connections.

We also compared two revisions of the native preview over 60 round trips from the overview to the living room and back. Median UI processing and layout time fell from **74.0 ms to 11.9 ms**. All 17 cards were reused on return. [Method and limitations (Chinese)](docs/native-windows.md)

![Dark theme on the native overview](docs/screenshots/native-overview-dark.png)

## Download and get started

On **Windows x64**, install the [.NET 10 Runtime (x64)](https://dotnet.microsoft.com/download/dotnet/10.0). Download the [portable native preview](https://github.com/Dy1an-Zou/mijia-desktop/releases/tag/native-0.1.8-preview.1), extract the entire ZIP and run `Mijia.Native.exe`. Keep the service and runtime files in the same folder.

1. To try the UI, run `Mijia.Native.exe --demo`. The preview also opens a simulated home automatically when the older app is running.
2. To use your devices, quit the older app from the system tray. Launch the preview or choose **Settings → Connect a real home (设置 → 连接真实家庭)** in demo mode. The app tries to reuse your local sign-in and asks you to scan a QR code if necessary.
3. Before switching back, right-click the tray icon and choose **Quit and stop the service (退出并关闭后台)**. You can also find this command in Settings. Both apps share sign-in details, so you can switch without signing out.

For camera playback, widgets or plugins, download the [portable Windows Home Overview ZIP](https://github.com/Dy1an-Zou/mijia-desktop/releases/latest). Extract it in full and run `mijia-desktop.exe`. That build uses WebView2. The native preview currently shows camera connection status only.

## Devices and MCP

Switch homes, browse rooms, run scenes, choose a theme and use device cards. Available controls depend on device capabilities and account permissions. The service uses your existing MCP permissions. Check its status in native settings. Use Home Overview to change the port or permissions. [MCP guide](docs/MCP.md)

## Plugins

[Home Overview](https://github.com/Dy1an-Zou/mijia-desktop/tree/main) supports plugins. Search and install under **Settings → Plugins → Store (设置 → 插件 → 商店)**, enable the plugin under **Installed (已安装)** and use the gear button to configure it. [Plugin development](docs/PLUGIN_DEVELOPMENT.md) · [Publishing and store listings](docs/PLUGIN_PUBLISHING.md)

## Run from source

Install Git, Node.js, Rust, Windows C++ build tools, Windows SDK and the .NET 10 SDK. Run the following in PowerShell.

```powershell
git clone --branch native/windows https://github.com/Dy1an-Zou/mijia-desktop.git
cd mijia-desktop
npm ci
npm run native:windows -- release
.\src-tauri\target\native\app\Mijia.Native.exe --demo
```

If you set `CARGO_TARGET_DIR`, run `native\app\Mijia.Native.exe` under that directory. [Full build notes (Chinese)](docs/native-windows.md)

## Feedback and license

Report the version and reproduction steps in [this repository’s issue tracker](https://github.com/Dy1an-Zou/mijia-desktop/issues). Keep private screenshots, device identifiers, logs and secrets out of public reports.

Mijia Desktop is an independent third-party client unaffiliated with Xiaomi. The original code is distributed under the [MIT license](LICENSE). Assets, fonts and dependencies retain their respective licenses. [Third-party notices](docs/THIRD_PARTY_NOTICES.md)
