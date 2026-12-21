<h1 align="center">米家 Desktop · 全屋版</h1>

<p align="center">在 Windows 上看一眼全屋设备，调灯光、调空调、开合窗帘。</p>

<p align="center"><strong>简体中文</strong> · <a href="README.en.md" lang="en">English</a></p>

<p align="center">
  <a href="https://github.com/Dy1an-Zou/mijia-desktop/releases/latest"><strong>下载全屋版 ZIP（Windows x64）</strong></a> ·
  <a href="https://github.com/Dy1an-Zou/mijia-desktop/releases/download/native-0.1.8-preview.1/Mijia-Desktop-Native-0.1.8-preview.1-windows-x64.zip">下载原生预览版 ZIP</a> ·
  <a href="docs/MCP.md">连接 AI 助手</a> ·
  <a href="https://github.com/ALittlePandaMan/mijia-desktop">原项目</a>
</p>

这是基于 [ALittlePandaMan 的米家 Desktop 0.1.8](https://github.com/ALittlePandaMan/mijia-desktop/tree/6afeb5758f61e5aaf6c5937d38feb8b1ac6e4372) 制作的个人改版。感谢原作者开源。这里的截图来自全屋版，使用模拟家庭和设备。

![浅色全屋页，左侧按房间切换，右侧可以直接调灯光、空调和窗帘](docs/screenshots/home-overview.png)

## 和原版比，日常用起来有什么不同？

出门前想看看还有哪盏灯没关？打开 **全屋**，先看 **正在运行**。找到那盏灯，直接在卡片上关掉。

| 常用操作 | 全屋版做了什么 |
| --- | --- |
| 看全屋 | 原版按房间浏览设备。全屋版把房间放到左侧，右侧按运行状态分组。安防、待机和离线设备各有自己的位置。 |
| 调灯光、空调和窗帘 | 首页优先展开常用控件。拖动窗帘时显示目标开度，取消后恢复设备上报的当前开度。 |
| 连续调节 | 只更新受影响的卡片。快速反向操作时，旧的设备回报不会把刚选的目标顶回去。 |
| 夜间使用 | 标题栏、全屋页和设置页一起切换深浅色，重开后保留选择。 |

### 想摆脱 WebView2？

[Windows 原生预览版](https://github.com/Dy1an-Zou/mijia-desktop/tree/native/windows) 把全屋页改成了 WinUI 3，设备连接和 MCP 交给独立的 Rust 后台。一次模拟测试里，界面意外退出后再打开，后台还是同一个进程，刚调好的灯光亮度也保留了。

**专用内存少了约 68%，进程从 7 个降到 2 个。** 从启动到全屋页就绪，WebView2 全屋版用时 588 毫秒，专用内存为 454.4 MiB。原生预览版用时 500 毫秒，占用 143.6 MiB。

原生版还会复用设备卡片。优化前后各测了 60 次「全屋 → 客厅 → 全屋」，往返中位耗时从 74.0 毫秒降到 11.9 毫秒。

测试使用同一台电脑和 17 台模拟设备，启动和内存各取 5 轮中位数。性能数字只比较本仓库的版本，未对上游原版测速。[测试方法和截图](https://github.com/Dy1an-Zou/mijia-desktop/blob/cee988b994e8cb2e6125c0e9e21259c669694478/docs/native-windows.md)

安装 [.NET 10 运行时（x64）](https://dotnet.microsoft.com/download/dotnet/10.0)，下载[原生预览版](https://github.com/Dy1an-Zou/mijia-desktop/releases/tag/native-0.1.8-preview.1)，完整解压后运行 `Mijia.Native.exe`。点右上角的 **×** 会收进系统托盘，单击托盘图标就能回到原来的页面。

需要摄像头视频、桌面小组件或插件，请下载下面的全屋版便携包。

## 下载与使用

全屋版便携包支持 **Windows 10 和 11（x64）**，需要 Microsoft Edge WebView2 Runtime。

1. 下载[全屋版便携 ZIP](https://github.com/Dy1an-Zou/mijia-desktop/releases/latest)，完整解压后运行 `mijia-desktop.exe`。
2. 用手机米家 App 扫码登录，选择家庭。设备可用的控制项取决于型号、固件和账号权限。
3. 打开 **设置 → 显示与排列 → 外观**，可选跟随系统、浅色或深色。也可以在 **我的账号** 菜单里快速切换。

全屋版只提供便携包。需要安装版和随附的遥测服务，可选[原项目的安装程序](https://github.com/ALittlePandaMan/mijia-desktop/releases/latest)。应用内更新仍来自原项目，安装上游更新会覆盖全屋版。保留这套界面请从本仓库下载更新。

[平台支持与数据说明](docs/PLATFORMS.md) · [应用内更新](docs/APP_UPDATES.md) · [设备适配](docs/DEVICE_COVERAGE.md)

在受限网络中，打开 **设置 → 网络** 可配置米家登录和云端请求。选择 **跟随系统** 或 **直接连接** 即可生效。选择 **自定义代理** 时，填写包含端口的 HTTP 或 HTTPS 代理地址，按需填写用户名和密码，再点击地址右侧的 **保存**。代理凭据保存在系统凭据管理器中。切换到其他连接方式后，重新使用自定义代理需要再次填写。局域网设备仍直接连接。尚未登录时也可从系统托盘打开设置。

## 核心功能

- **房间与布局** 左侧选房间，顶部区分设备总数和运行数量。右键卡片选择 **切换到自由排列** 可以调整卡片顺序和尺寸。
- **环境与场景** 有设备提供实时温湿度时，全屋页顶部会显示读数。常用场景可以直接在首页运行。

| 深色全屋页 | 显示与排列 |
| --- | --- |
| ![深色全屋页](docs/screenshots/home-overview-dark.png) | ![外观设置](docs/screenshots/settings-appearance.png) |

- **米家桌面小组件**可以把常用设备卡片固定在 Windows 桌面。每台显示器都能独立设置栅格、留白和布局。[桌面卡片指南](docs/DESKTOP_WIDGETS.md)
- **米家监控**可全屏查看当前家庭或多个家庭的摄像头。支持的型号还可回看、对讲、截图和录像。播放失败时，可打开 **脱敏诊断** 并点击 **复制 JSON**。[视频播放与兼容性](docs/VIDEO_PLAYBACK.md)
- **米家 MCP 集成**通过 Model Context Protocol 让兼容的 AI 助手控制设备、查询读数或启动场景。设备匹配和操作由米家云端处理。[MCP 接入说明](docs/MCP.md)
- **插件商店**可搜索、安装和管理独立插件。

## 插件

1. 打开 **设置 → 插件 → 商店**，按名称搜索插件并安装。也可以粘贴 GitHub 仓库或 Release 链接后点击 **查看插件**，或点击 **本地上传**，选择发行附件中的 `mijia-plugin.zip`。
2. 未收录的版本会先展示所需权限，并提示输入仓库名或插件 ID。完成安装后，在 **已安装** 启用插件，点击齿轮配置插件或管理版本。

开发者可以从 SDK 和示例开始，编写、打包并独立发布插件。插件通过目录审核收录后，用户可在商店按名称搜索。 [插件开发](docs/PLUGIN_DEVELOPMENT.md) · [发布与商店收录](docs/PLUGIN_PUBLISHING.md)

## 从源码运行

米家 Windows 客户端基于 Tauri 2、Rust 和 TypeScript。安装 Git、Node.js、Rust 及 [Tauri 系统依赖](https://v2.tauri.app/start/prerequisites/)后，运行以下命令启动开发客户端。

```bash
git clone https://github.com/Dy1an-Zou/mijia-desktop.git
cd mijia-desktop
npm ci
npm run tauri -- dev
```

运行 `npm run build:portable` 构建 Windows x64 便携版。需要先按项目说明准备媒体解码器。

构建 Windows 安装包时，先用 .NET SDK 10.0.404 运行 `pwsh -File scripts/stage-windows-telemetry.ps1` 准备遥测服务，再运行 Tauri 打包。

## 反馈与许可

以下设备反馈由原项目维护。

遇到设备显示或控制问题时，打开 **设置 → 关于 → 问题反馈**，选择设备并描述问题。可添加最多三张截图。请先遮挡截图和描述中的个人信息，再点击 **点击反馈 → 确认反馈**。

客户端会一并提交脱敏的设备规格、读数和异常诊断。原始反馈仅管理员可见。可在[官网问题反馈页](https://mijia.panda626.site/feedback/)查看经审核公开的内容、截图和处理进度。

查看 [更新日志](CHANGELOG.md)，或在 [GitHub Issues](https://github.com/ALittlePandaMan/mijia-desktop/issues) 提交版本号、系统版本和脱敏后的复现步骤。

米家 Desktop 是独立第三方客户端，与小米或米家无隶属关系。原创代码采用 [MIT 许可](LICENSE)。第三方素材、字体及依赖遵循各自许可，详见 [第三方声明](docs/THIRD_PARTY_NOTICES.md)。
