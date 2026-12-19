<h1 align="center">Mijia Desktop · Home Overview</h1>

<p align="center">See what's running at home and adjust lights, air conditioning and curtains from Windows.</p>

<p align="center"><a href="README.md" lang="zh-CN">简体中文</a> · <strong>English</strong></p>

<p align="center">
  <a href="https://github.com/Dy1an-Zou/mijia-desktop/releases/latest"><strong>Download the portable Windows x64 build</strong></a> ·
  <a href="docs/MCP.md">Connect an AI assistant</a> ·
  <a href="https://github.com/ALittlePandaMan/mijia-desktop">Original project</a>
</p>

This personal fork builds on [ALittlePandaMan’s Mijia Desktop 0.1.8](https://github.com/ALittlePandaMan/mijia-desktop/tree/6afeb5758f61e5aaf6c5937d38feb8b1ac6e4372). Thanks to the original author for making it open source. All screenshots show this fork with a simulated home and devices.

![Light overview with room navigation and controls for a lamp, an air conditioner and curtains](docs/screenshots/home-overview.png)

## Download and get started

The portable build requires **Windows 10 or 11 (x64)** and Microsoft Edge WebView2 Runtime.

1. Download the [Home Overview ZIP](https://github.com/Dy1an-Zou/mijia-desktop/releases/latest), extract the entire archive and run `mijia-desktop.exe`.
2. Scan the QR code in the Xiaomi Home mobile app, confirm sign-in and choose a home. Available controls depend on device model, firmware and account permissions.
3. Choose System, Light or Dark under **Settings → Display and layout → Appearance (设置 → 显示与排列 → 外观)**. The **My account (我的账号)** menu also has a quick toggle.

This fork ships as a portable ZIP. The [upstream installer](https://github.com/ALittlePandaMan/mijia-desktop/releases/latest) includes support for the telemetry service. In-app updates still come from upstream and will replace this interface. Download updates from this repository to keep Home Overview.

[Platform support and data](docs/PLATFORMS.md) · [In-app updates](docs/APP_UPDATES.md) · [Device coverage](docs/DEVICE_COVERAGE.md)

On restricted networks, open **Settings → Network (设置 → 网络)** to configure Xiaomi Home sign-in and cloud requests. **System (跟随系统)** and **Direct (直接连接)** take effect immediately. For **Custom proxy (自定义代理)**, enter an HTTP or HTTPS proxy address with a port, add a username and password if needed, and select **Save (保存)** next to the address. The app stores proxy credentials in the system credential manager. Switching away from the custom proxy clears its settings, so you’ll need to re-enter them to use it again. Local devices still connect directly. You can open Settings from the system tray before signing in.

## Features

- **Overview and rooms.** See devices grouped by activity. Select a room to compare its device count with the number running. Use **Switch to free layout (切换到自由排列)** to resize and rearrange cards.
- **Device cards.** Adjust supported lights and air conditioners directly. The curtain card shows the current opening when a live reading is available and previews a target while dragging. Only affected cards refresh after a change.
- **Appearance.** The title bar, overview and settings share one theme. Your choice persists across launches.

| Dark overview | Display and layout |
| --- | --- |
| ![Dark overview](docs/screenshots/home-overview-dark.png) | ![Appearance settings](docs/screenshots/settings-appearance.png) |

- **Desktop widgets.** Pin device cards to the Windows desktop and configure the grid, spacing and layout separately for each monitor. [Desktop widgets guide](docs/DESKTOP_WIDGETS.md)
- **Multi-camera monitoring.** View cameras from one or more homes together in full screen. Supported models also offer playback, two-way audio, snapshots and recording. If playback fails, open **Diagnostics (脱敏诊断)** and select **Copy JSON (复制 JSON)**. [Video playback and compatibility](docs/VIDEO_PLAYBACK.md)
- **MCP integration.** Ask a compatible AI assistant to control devices, read sensors or run scenes. Xiaomi Home's cloud service matches devices and processes commands. [MCP setup](docs/MCP.md)
- **Plugin store.** Find, install and manage independent plugins.

## Plugins

1. Open **Settings → Plugins → Store** (**设置 → 插件 → 商店**), then search for a plugin and install it. To install from a GitHub repository or release link, paste it into the search box and click **View plugin** (**查看插件**). To install a release ZIP, click **Local upload** (**本地上传**) and select `mijia-plugin.zip`.
2. For a version outside the store catalog, review the requested permissions and enter the repository name or plugin ID shown. Enable the plugin under **Installed** (**已安装**). Click the gear button to configure it or manage versions.

Use the SDK and examples to build, package, and publish a plugin independently. Once the registry lists it, users can find it by name in the store. [Plugin development (Chinese)](docs/PLUGIN_DEVELOPMENT.md) · [Publishing and store listings (Chinese)](docs/PLUGIN_PUBLISHING.md)

## Run from source

The client is built with Tauri 2, Rust and TypeScript. Install Git, Node.js, Rust and the [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/), then run the following commands.

```bash
git clone https://github.com/Dy1an-Zou/mijia-desktop.git
cd mijia-desktop
npm ci
npm run tauri -- dev
```

Run `npm run build:portable` to build the portable Windows x64 edition after preparing the media decoder.

To build the Windows installer, use .NET SDK 10.0.404 and run `pwsh -File scripts/stage-windows-telemetry.ps1` to stage the telemetry service before running the Tauri bundler.

## Feedback and license

The upstream project handles the device feedback described below.

If a device displays incorrect information or a control fails, go to **Settings → About → Feedback (设置 → 关于 → 问题反馈)**. Select the device, describe the issue and attach up to three screenshots. Remove personal information from your text and images before selecting **Send feedback (点击反馈)** and **Confirm (确认反馈)**.

The app includes redacted device specifications, readings and diagnostic details. Only administrators can see the original submission. Visit the [feedback page](https://mijia.panda626.site/feedback/?lang=en) to see reports and screenshots approved for publication and track their progress.

Read the [changelog](CHANGELOG.md) or report an issue with the app version, Windows version and steps to reproduce. Remove personal information before posting. [GitHub Issues](https://github.com/ALittlePandaMan/mijia-desktop/issues)

Mijia Desktop is a third-party project unaffiliated with Xiaomi. The original code is distributed under the [MIT license](LICENSE). Assets, fonts and dependencies retain their respective licenses. [Third-party notices](docs/THIRD_PARTY_NOTICES.md)
