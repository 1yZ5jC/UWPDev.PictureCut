# UWPDev.PictureCut — VS2015 可见资产裁剪工具（JavaScript UWP）

基于 Visual Studio 2015「空白应用（通用 Windows）」JavaScript 模板实现：选择一张源图片，
在画布上调整裁剪框，一键批量导出 UWP / Windows 8.1 / Windows Phone 8.1 应用清单所需的全部可见资产 PNG。
输出文件名与 AppxManifest 默认引用完全一致，可直接导入 VS2015 项目使用。

## 环境与打开方式
- Windows 10 及以上，已开启「开发者模式」；Visual Studio 2015（含通用 Windows 应用开发工具）。
- 双击 `UWPDev.PictureCut.sln`（或直接打开 `UWPDev.PictureCut.jsproj`），目标平台选 x86 / 本地计算机，按 F5 运行。
- 测试证书 `*.pfx` 不入库（见注意事项）；项目目标平台版本 10.0.14393.0，最低 10.0.10240.0。

## 使用流程
1. 点击「选择图片…」载入源图（PNG / JPG / BMP / GIF / TIFF；GIF 取第一帧，EXIF 旋转被忽略）。
2. 调整裁剪框：拖动移动；滚轮或**画布底部悬浮栏**中的「框大小」滑杆缩放（带百分比读数）；
   方向键微调（Shift 加速）；双击画布或点「复位」恢复最大。
3. 「裁剪比例」只是给框定形（1:1、31:15、4:3、16:9）。导出时**每个资产按自身比例从框中心取图**，
   因此一次框选即可同时产出方形与宽形资产。
4. 右侧用「UWP 全选 / 8.1 全选 / WP8.1 全选 / 全不选」快选资产组（也可逐组勾选，
   Square44x44Logo 组内可勾选生成 `targetsize-*_altform-unplated` 变体）。
5. 点击「导出资产…」，在文件夹选择器中定位到目标 VS 项目的资产文件夹
   （本项目为 `images`，C# 模板项目为 `Assets`）→ 确定导出。
6. 导出到其他项目时：回到 VS2015，开启「显示所有文件」→ 右键新文件 →「包含在项目中」→ 重新生成。
   导出到本项目时文件名与清单引用一致，直接覆盖占位图后重新生成即可。

「完整包含」模式：不裁剪，整图等比缩放居中，四周以所选底色填充；勾选「透明」则留白区域保持透明
（输出 PNG 带 alpha 通道，适合本身已带留白或需要叠加合成的素材）。

**磁贴安全区（透明留白）**：新版 Visual Studio 资产生成器会为磁贴加入透明边框使磁贴更美观。
本工具的「磁贴留白」分**左右**与**上下**两组独立比例（66% = 微软推荐安全区，内容占该方向约 2/3；
也可选 75% / 50%）。磁贴类资产（Square150x150 / Wide310x150 / Square71x71 / Square310x310
及 8.1、WP8.1 的方形与宽磁贴）导出时内容在安全区内**等比缩放居中（不变形）**，四周保留透明边，
系统磁贴底色（清单 BackgroundColor）透出。例如宽磁贴可只设左右 66%、上下保持无，
让宽画面在水平方向获得呼吸感。Square44x44 图标、BadgeLogo、StoreLogo、启动画面始终全幅输出。

## 导出的资产规格

### UWP 10（前 6 组默认勾选，共 35 个文件）
| 清单引用名 | 基准尺寸 | 比例 | 输出（scale-100/125/150/200/400） |
|---|---|---|---|
| Square44x44Logo | 44×44 | 1:1 | 44 / 55 / 66 / 88 / 176 + targetsize-16/24/30/48/256（可选 *_altform-unplated） |
| Square150x150Logo | 150×150 | 1:1 | 150 / 188 / 225 / 300 / 600 |
| Wide310x150Logo | 310×150 | 31:15 | 310×150 / 388×188 / 465×225 / 620×300 / 1240×600 |
| SplashScreen | 620×300 | 31:15 | 620×300 / 775×375 / 930×450 / 1240×600 / 2480×1200 |
| StoreLogo | 50×50 | 1:1 | 50 / 63 / 75 / 100 / 200 |
| BadgeLogo | 24×24 | 1:1 | 24 / 30 / 36 / 48 / 96 |
| Square71x71Logo（可选） | 71×71 | 1:1 | 71 / 89 / 107 / 142 / 284 |
| Square310x310Logo（可选） | 310×310 | 1:1 | 310 / 388 / 465 / 620 / 1240 |

71x71 / 310x310 需在清单 `uap:DefaultTile` 中显式引用（`Square71x71Logo` / `Square310x310Logo` 属性）才会生效。

### Windows 8.1（可选，scale-100/140/180）
| 清单引用名 | 基准尺寸 | 输出（scale-100/140/180） |
|---|---|---|
| Logo | 150×150 | 150 / 210 / 270 |
| SmallLogo | 30×30 | 30 / 42 / 54 |
| WideLogo | 310×150 | 310×150 / 434×210 / 558×270 |
| SplashScreen | 620×300 | 620×300 / 868×420 / 1116×540 |
| StoreLogo | 50×50 | 50 / 70 / 90 |
| BadgeLogo | 24×24 | 24 / 34 / 44 |

8.1 清单引用的是不带修饰符的基名（如 `Assets\Logo.png`）。

### Windows Phone 8.1（WinRT / 通用 8.1 手机端，可选，scale-100/140/240）
| 清单引用名 | 基准尺寸 | 输出（scale-100/140/240） |
|---|---|---|
| Logo | 150×150 | 150 / 210 / 360 |
| SmallLogo | 30×30 | 30 / 42 / 72 |
| WideLogo | 310×150 | 310×150 / 434×210 / 744×360 |
| SplashScreen | 620×300 | 620×300 / 868×420 / 1488×720 |
| StoreLogo | 50×50 | 50 / 70 / 120 |
| BadgeLogo | 24×24 | 24 / 34 / 58 |

WP8.1 手机以 **scale-240** 为主；资产名与 8.1 桌面相同，其中 scale-100/140 与 8.1 桌面同名同尺寸，
导出时自动去重（只写一次）。

**关于 WP8.1 Silverlight**（WMAppManifest，仅 C#/VB 项目类型，JS 不适用）：
其资产集不同——`ApplicationIcon.png` 100×100、磁贴 Small 159×159 / Medium 336×336 / Large 691×336、
启动画面为竖版 `SplashScreenImage.jpg` 720×1280。如确有需要可后续再添加。

### Windows Phone 8 Silverlight（可选，单尺寸文件，含 JPG 启动画面）
| 文件 | 尺寸 | 说明 |
|---|---|---|
| ApplicationIcon.png | 100×100 | 应用列表图标 |
| FlipCycleTileSmall.png | 159×159 | 翻转磁贴·小 |
| FlipCycleTileMedium.png | 336×336 | 翻转磁贴·中 |
| FlipCycleTileLarge.png | 691×336 | 翻转磁贴·大 |
| SplashScreenImage.jpg | 720×1280 | 启动画面（竖版 JPG；透明像素自动与底色合成） |

WP8 Silverlight 清单引用**单尺寸**文件（无 scale 修饰符）。导出后请把 `FlipCycleTile*.png`
放入项目的 `Assets\Tiles\` 文件夹；`ApplicationIcon.png` 与 `SplashScreenImage.jpg`
按项目模板位置放项目根或 `Assets\`，文件名保持一致即可。

## 代码结构
| 文件 | 职责 |
|---|---|
| `index.html` | 界面布局（工具栏 / 画布与底部悬浮栏 / 右侧面板 / 状态栏） |
| `css/default.css` | 样式（深色主题） |
| `js/asset-definitions.js` | 资产规格表：基准尺寸、比例、缩放因子、输出文件名 |
| `js/cropper.js` | 画布裁剪器：平移 / 缩放 / 等比裁剪框 / 三分线 |
| `js/exporter.js` | 导出管线：WinRT 解码源图 → BitmapTransform 原生裁剪/缩放（Fant，不经画布）→ BitmapEncoder 编码 PNG/JPG（同名去重、磁贴安全区补边） |
| `js/main.js` | 应用入口与界面逻辑（无 WinJS 依赖，纯 HTML/JS + WinRT） |

## 注意事项
- `images/` 下现存的彩色「PC」占位图均可被导出的同名文件直接覆盖。
- 导出像素超过源图时属于放大导出，建议源图长边 ≥ 目标最大边（如启动画面 2480×1200）。
- 导出忽略 EXIF 方向信息；带旋转标记的照片请先在外部把方向转正。
- 若 VS2015 当前已打开本项目，请先关闭再重新打开，以加载新增的文件与项目项。
- 测试证书 `*.pfx` 不入库（已加入 .gitignore）。克隆到新机器后首次构建前需自备证书：
  在 VS 清单设计器「打包」页创建测试证书（发布者需保持 `CN=Alan` 一致），
  或用 PowerShell `New-SelfSignedCertificate` 生成后替换项目中的 pfx 文件。
- 本项目以 MIT 许可证发布（见 `LICENSE`）。