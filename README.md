<h1 align="center">米家 Desktop · Windows 原生预览版</h1>

<p align="center">全屋设备放在一页，灯光、空调和窗帘随手可调。WinUI 3 负责显示，Rust 后台保持设备连接。</p>

<p align="center"><strong>简体中文</strong> · <a href="README.en.md" lang="en">English</a></p>

<p align="center">
  <a href="https://github.com/Dy1an-Zou/mijia-desktop/releases/download/native-0.1.8-preview.1/Mijia-Desktop-Native-0.1.8-preview.1-windows-x64.zip"><strong>下载原生预览版 ZIP（Windows x64）</strong></a> ·
  <a href="docs/native-windows.md">原生版构建和实测</a> ·
  <a href="https://github.com/Dy1an-Zou/mijia-desktop/releases/latest">下载全屋版便携包（WebView2）</a> ·
  <a href="https://github.com/Dy1an-Zou/mijia-desktop/tree/main">全屋版主页</a> ·
  <a href="https://github.com/ALittlePandaMan/mijia-desktop">原项目</a>
</p>

这是基于 [ALittlePandaMan 的米家 Desktop 0.1.8](https://github.com/ALittlePandaMan/mijia-desktop/tree/6afeb5758f61e5aaf6c5937d38feb8b1ac6e4372) 制作的个人改版。感谢原作者开源。截图里的家庭和设备全部为模拟数据。

![原生全屋页，左侧选房间，右侧可直接调整灯光、空调和窗帘](docs/screenshots/native-overview.png)

## 和原版比，改了什么？

- **先看还开着什么。** 原版按房间浏览设备。这里把房间放在左侧，右侧先列正在运行的设备，摄像头、待机和离线设备单独分组。出门前扫一眼就能找到漏关的灯。
- **切房间，卡片不用从头加载。** 在全屋和客厅之间来回切换，设备卡片会复用。房间名旁的绿点和「正在运行」用同一个判断，摄像头单独统计。
- **调一盏灯，其他卡片保持原样。** 拖亮度条时数字随手指变化，松手才提交。窗帘会区分当前开度和目标开度，取消拖动后显示设备实际位置。
- **点叉收进系统托盘。** 单击米家图标或再次启动程序，就能回到原来的页面。WinUI 3 负责界面，无需 WebView2。独立的 Rust 进程负责设备连接和 MCP。

### 两个版本实测差多少？

在同一台电脑上用 17 台模拟设备各跑 5 次，取中位数。对照组是本仓库的 WebView2 全屋版，未对上游原版做性能测试。

| 指标 | WebView2 全屋版 | 原生预览版 |
| --- | ---: | ---: |
| 专用内存合计 | 454.4 MiB | 143.6 MiB |
| 进程数 | 7 | 2 |
| 从启动到全屋页就绪 | 588 ms | 500 ms |
| 100 次亮度预览的本地处理时间 | 1.7 ms | 4.0 ms |

**专用内存下降约 68%。** 这轮测试里，原生版更早显示全屋页，连续调光的本地处理仍比全屋版慢。5 次重开都保留了已确认的亮度，其中一次模拟了界面异常退出。测试没有连接真实家庭。

原生版这次也优化了切房间。连续测了 60 次「全屋 → 客厅 → 全屋」，界面处理和布局的中位耗时从 **74.0 ms 降到 11.9 ms**，回到全屋时 17 张卡片都保留了下来。[测试方法和限制](docs/native-windows.md)

![原生全屋页深色主题](docs/screenshots/native-overview-dark.png)

## 下载与使用

在 **Windows x64** 上安装 [.NET 10 运行时（x64）](https://dotnet.microsoft.com/download/dotnet/10.0)。下载[原生预览版便携包](https://github.com/Dy1an-Zou/mijia-desktop/releases/tag/native-0.1.8-preview.1)，完整解压后运行 `Mijia.Native.exe`。请保留同目录的后台程序和运行库。

1. 想先体验界面，可运行 `Mijia.Native.exe --demo`。旧版正在运行时也会自动进入模拟家庭。
2. 接入自己的设备前，请先从托盘退出旧版。打开原生版，或在模拟模式下点 **设置 → 连接真实家庭**。程序会尝试沿用本机登录，必要时重新扫码。
3. 切回旧版前，右键单击米家托盘图标，选择 **退出并关闭后台**。设置里也有同名按钮。两版共用登录信息，换版本无需退出账号。

需要视频监控、桌面小组件或插件时，请用 [Windows 全屋版便携 ZIP](https://github.com/Dy1an-Zou/mijia-desktop/releases/latest)。完整解压后运行 `mijia-desktop.exe`。该版本需要 WebView2。原生版目前只显示摄像头的连接状态。

## 设备与 MCP

原生版支持切换家庭、按房间浏览、执行场景、切换主题和常用设备卡片。实际可用的控制项取决于设备和账号权限。后台沿用本机的 MCP 授权，原生版设置里可以查看服务状态。更改端口或授权请使用全屋版。[MCP 指南](docs/MCP.md)

## 插件

[全屋版](https://github.com/Dy1an-Zou/mijia-desktop/tree/main) 支持插件。在 **设置 → 插件 → 商店** 搜索并安装，在 **已安装** 启用，点击齿轮配置。[插件开发](docs/PLUGIN_DEVELOPMENT.md) · [发布与商店收录](docs/PLUGIN_PUBLISHING.md)

## 从源码运行

准备 Git、Node.js、Rust、Windows C++ 构建工具、Windows SDK 和 .NET 10 SDK。在 PowerShell 运行以下命令。

```powershell
git clone --branch native/windows https://github.com/Dy1an-Zou/mijia-desktop.git
cd mijia-desktop
npm ci
npm run native:windows -- release
.\src-tauri\target\native\app\Mijia.Native.exe --demo
```

若设置了 `CARGO_TARGET_DIR`，运行该目录下的 `native\app\Mijia.Native.exe`。[完整构建说明](docs/native-windows.md)

## 反馈与许可

请在[本仓库的反馈区](https://github.com/Dy1an-Zou/mijia-desktop/issues)提供复现步骤和版本。请勿上传真实家庭截图、设备标识、日志或密钥。

本项目是第三方客户端，与小米无隶属关系。原代码采用 [MIT 许可](LICENSE)，资源、字体和依赖保留各自许可。[第三方声明](docs/THIRD_PARTY_NOTICES.md)
