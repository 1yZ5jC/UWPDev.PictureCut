/* PictureCut — 资产规格定义
 * 各可见资产的基准尺寸（scale-100）、比例与输出文件命名，与 Visual Studio 2015
 * UWP / Windows 8.1 / Windows Phone 8.1 应用清单的默认引用名保持一致。
 * 说明：WP 8.1（WinRT/通用 8.1 手机端）资产名与 8.1 相同，但手机以 scale-240 为主，
 * 缩放因子为 100/140/240（桌面 8.1 为 100/140/180）。
 */
(function () {
    "use strict";

    var PC = window.PC = window.PC || {};

    var UWP_SCALES = [100, 125, 150, 200, 400];
    var UWP_TARGET = [16, 24, 30, 48, 256];
    var W81_SCALES = [100, 140, 180];
    var WP81_SCALES = [100, 140, 240];

    function px(base, scale) { return Math.round(base * scale / 100); }

    function buildVariants(base, w, h, scaleList, targetList) {
        var out = [];
        scaleList.forEach(function (s) {
            out.push({ file: base + ".scale-" + s + ".png", w: px(w, s), h: px(h, s) });
        });
        (targetList || []).forEach(function (t) {
            out.push({ file: base + ".targetsize-" + t + ".png", w: t, h: t });
        });
        return out;
    }

    /* ratio: 宽/高比例；baseW/baseH: scale-100 时像素尺寸；def: 是否默认勾选；
     * unplatable: 支持 targetsize-*_altform-unplated 变体（UWP 任务栏/开始菜单裸图标）。 */
    PC.ASSET_GROUPS = [
        {
            id: "uwp-square44", family: "UWP 10", name: "Square44x44Logo",
            desc: "应用图标（开始/任务栏/通知）", def: true, unplatable: true,
            ratio: 1, baseW: 44, baseH: 44,
            variants: buildVariants("Square44x44Logo", 44, 44, UWP_SCALES, UWP_TARGET)
        },
        {
            id: "uwp-square150", family: "UWP 10", name: "Square150x150Logo",
            desc: "中等磁贴", def: true, paddable: true,
            ratio: 1, baseW: 150, baseH: 150,
            variants: buildVariants("Square150x150Logo", 150, 150, UWP_SCALES)
        },
        {
            id: "uwp-wide", family: "UWP 10", name: "Wide310x150Logo",
            desc: "宽磁贴", def: true, paddable: true,
            ratio: 310 / 150, baseW: 310, baseH: 150,
            variants: buildVariants("Wide310x150Logo", 310, 150, UWP_SCALES)
        },
        {
            id: "uwp-splash", family: "UWP 10", name: "SplashScreen",
            desc: "启动画面", def: true,
            ratio: 620 / 300, baseW: 620, baseH: 300,
            variants: buildVariants("SplashScreen", 620, 300, UWP_SCALES)
        },
        {
            id: "uwp-store", family: "UWP 10", name: "StoreLogo",
            desc: "应用商店图标", def: true,
            ratio: 1, baseW: 50, baseH: 50,
            variants: buildVariants("StoreLogo", 50, 50, UWP_SCALES)
        },
        {
            id: "uwp-badge", family: "UWP 10", name: "BadgeLogo",
            desc: "锁屏徽章", def: true,
            ratio: 1, baseW: 24, baseH: 24,
            variants: buildVariants("BadgeLogo", 24, 24, UWP_SCALES)
        },
        {
            id: "uwp-square71", family: "UWP 10", name: "Square71x71Logo",
            desc: "小磁贴（可选，需在清单中引用）", def: false, paddable: true,
            ratio: 1, baseW: 71, baseH: 71,
            variants: buildVariants("Square71x71Logo", 71, 71, UWP_SCALES)
        },
        {
            id: "uwp-square310", family: "UWP 10", name: "Square310x310Logo",
            desc: "大磁贴（可选，需在清单中引用）", def: false, paddable: true,
            ratio: 1, baseW: 310, baseH: 310,
            variants: buildVariants("Square310x310Logo", 310, 310, UWP_SCALES)
        },
        {
            id: "w81-logo", family: "8.1", name: "Logo",
            desc: "8.1 方形徽标（磁贴）", def: false, paddable: true,
            ratio: 1, baseW: 150, baseH: 150,
            variants: buildVariants("Logo", 150, 150, W81_SCALES)
        },
        {
            id: "w81-smalllogo", family: "8.1", name: "SmallLogo",
            desc: "8.1 小徽标", def: false,
            ratio: 1, baseW: 30, baseH: 30,
            variants: buildVariants("SmallLogo", 30, 30, W81_SCALES)
        },
        {
            id: "w81-widelogo", family: "8.1", name: "WideLogo",
            desc: "8.1 宽徽标（磁贴）", def: false, paddable: true,
            ratio: 310 / 150, baseW: 310, baseH: 150,
            variants: buildVariants("WideLogo", 310, 150, W81_SCALES)
        },
        {
            id: "w81-splash", family: "8.1", name: "SplashScreen",
            desc: "8.1 启动画面（scale-140/180）", def: false,
            ratio: 620 / 300, baseW: 620, baseH: 300,
            variants: buildVariants("SplashScreen", 620, 300, W81_SCALES)
        },
        {
            id: "w81-store", family: "8.1", name: "StoreLogo",
            desc: "8.1 商店图标（scale-140/180）", def: false,
            ratio: 1, baseW: 50, baseH: 50,
            variants: buildVariants("StoreLogo", 50, 50, W81_SCALES)
        },
        {
            id: "w81-badge", family: "8.1", name: "BadgeLogo",
            desc: "8.1 锁屏徽章（scale-140/180）", def: false,
            ratio: 1, baseW: 24, baseH: 24,
            variants: buildVariants("BadgeLogo", 24, 24, W81_SCALES)
        },
        {
            id: "wp81-logo", family: "WP 8.1", name: "Logo",
            desc: "WP8.1 手机方形磁贴（scale-240）", def: false, paddable: true,
            ratio: 1, baseW: 150, baseH: 150,
            variants: buildVariants("Logo", 150, 150, WP81_SCALES)
        },
        {
            id: "wp81-smalllogo", family: "WP 8.1", name: "SmallLogo",
            desc: "WP8.1 应用列表图标", def: false,
            ratio: 1, baseW: 30, baseH: 30,
            variants: buildVariants("SmallLogo", 30, 30, WP81_SCALES)
        },
        {
            id: "wp81-widelogo", family: "WP 8.1", name: "WideLogo",
            desc: "WP8.1 手机宽磁贴", def: false, paddable: true,
            ratio: 310 / 150, baseW: 310, baseH: 150,
            variants: buildVariants("WideLogo", 310, 150, WP81_SCALES)
        },
        {
            id: "wp81-splash", family: "WP 8.1", name: "SplashScreen",
            desc: "WP8.1 手机启动画面", def: false,
            ratio: 620 / 300, baseW: 620, baseH: 300,
            variants: buildVariants("SplashScreen", 620, 300, WP81_SCALES)
        },
        {
            id: "wp81-store", family: "WP 8.1", name: "StoreLogo",
            desc: "WP8.1 商店图标", def: false,
            ratio: 1, baseW: 50, baseH: 50,
            variants: buildVariants("StoreLogo", 50, 50, WP81_SCALES)
        },
        {
            id: "wp81-badge", family: "WP 8.1", name: "BadgeLogo",
            desc: "WP8.1 锁屏徽章", def: false,
            ratio: 1, baseW: 24, baseH: 24,
            variants: buildVariants("BadgeLogo", 24, 24, WP81_SCALES)
        },
        /* WP8 Silverlight（WMAppManifest）：单尺寸文件，无 scale 修饰符；
         * 组内各文件比例不同，variants 用 ratio 字段单独标注（导出按变体比例取中心子框）。 */
        {
            id: "wp8sl-appicon", family: "WP8 SL", name: "ApplicationIcon",
            desc: "应用列表图标（单尺寸）", def: false,
            ratio: 1, baseW: 100, baseH: 100,
            variants: [{ file: "ApplicationIcon.png", w: 100, h: 100 }]
        },
        {
            id: "wp8sl-tiles", family: "WP8 SL", name: "FlipCycleTile*",
            desc: "翻转磁贴 小/中/大 + 启动画面（单尺寸）", def: false,
            ratio: 1, baseW: 159, baseH: 159,
            variants: [
                { file: "FlipCycleTileSmall.png", w: 159, h: 159 },
                { file: "FlipCycleTileMedium.png", w: 336, h: 336 },
                { file: "FlipCycleTileLarge.png", w: 691, h: 336, ratio: 691 / 336 },
                { file: "SplashScreenImage.jpg", w: 720, h: 1280, ratio: 720 / 1280 }
            ]
        }
    ];

    /* 统计将被导出的文件数（含可选的 unplated 变体） */
    PC.countVariants = function (selectedIds, unplated) {
        var n = 0;
        PC.ASSET_GROUPS.forEach(function (g) {
            if (selectedIds.indexOf(g.id) === -1) { return; }
            n += g.variants.length;
            if (g.unplatable && unplated) {
                g.variants.forEach(function (v) {
                    if (v.file.indexOf("targetsize-") !== -1) { n++; }
                });
            }
        });
        return n;
    };
})();