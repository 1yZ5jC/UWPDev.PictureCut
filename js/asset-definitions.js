/* PictureCut — 资产规格定义
 * 各可见资产的基准尺寸（scale-100）、比例与输出文件命名，与 Visual Studio 2015
 * UWP / Windows 8.1 应用清单（AppxManifest）的默认引用名保持一致。
 */
(function () {
    "use strict";

    var PC = window.PC = window.PC || {};

    var UWP_SCALES = [100, 125, 150, 200, 400];
    var UWP_TARGET = [16, 24, 30, 48, 256];
    var W81_SCALES = [100, 140, 180];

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

    /* ratio: 宽/高比例；baseW/baseH: scale-100 时像素尺寸；unplatable: 支持生成
     * targetsize-*_altform-unplated 变体（UWP 任务栏/开始菜单裸图标）。 */
    PC.ASSET_GROUPS = [
        {
            id: "uwp-square44", family: "UWP 10", name: "Square44x44Logo",
            desc: "应用图标（开始/任务栏/通知）",
            ratio: 1, baseW: 44, baseH: 44, unplatable: true,
            variants: buildVariants("Square44x44Logo", 44, 44, UWP_SCALES, UWP_TARGET)
        },
        {
            id: "uwp-square150", family: "UWP 10", name: "Square150x150Logo",
            desc: "中等磁贴",
            ratio: 1, baseW: 150, baseH: 150,
            variants: buildVariants("Square150x150Logo", 150, 150, UWP_SCALES)
        },
        {
            id: "uwp-wide", family: "UWP 10", name: "Wide310x150Logo",
            desc: "宽磁贴",
            ratio: 310 / 150, baseW: 310, baseH: 150,
            variants: buildVariants("Wide310x150Logo", 310, 150, UWP_SCALES)
        },
        {
            id: "uwp-splash", family: "UWP 10", name: "SplashScreen",
            desc: "启动画面",
            ratio: 620 / 300, baseW: 620, baseH: 300,
            variants: buildVariants("SplashScreen", 620, 300, UWP_SCALES)
        },
        {
            id: "uwp-store", family: "UWP 10", name: "StoreLogo",
            desc: "应用商店图标",
            ratio: 1, baseW: 50, baseH: 50,
            variants: buildVariants("StoreLogo", 50, 50, UWP_SCALES)
        },
        {
            id: "uwp-badge", family: "UWP 10", name: "BadgeLogo",
            desc: "锁屏徽章",
            ratio: 1, baseW: 24, baseH: 24,
            variants: buildVariants("BadgeLogo", 24, 24, UWP_SCALES)
        },
        {
            id: "w81-logo", family: "8.1", name: "Logo",
            desc: "8.1 方形徽标",
            ratio: 1, baseW: 150, baseH: 150,
            variants: buildVariants("Logo", 150, 150, W81_SCALES)
        },
        {
            id: "w81-smalllogo", family: "8.1", name: "SmallLogo",
            desc: "8.1 小徽标",
            ratio: 1, baseW: 30, baseH: 30,
            variants: buildVariants("SmallLogo", 30, 30, W81_SCALES)
        },
        {
            id: "w81-widelogo", family: "8.1", name: "WideLogo",
            desc: "8.1 宽徽标",
            ratio: 310 / 150, baseW: 310, baseH: 150,
            variants: buildVariants("WideLogo", 310, 150, W81_SCALES)
        },
        {
            id: "w81-splash", family: "8.1", name: "SplashScreen",
            desc: "8.1 启动画面（scale-140/180）",
            ratio: 620 / 300, baseW: 620, baseH: 300,
            variants: buildVariants("SplashScreen", 620, 300, W81_SCALES)
        },
        {
            id: "w81-store", family: "8.1", name: "StoreLogo",
            desc: "8.1 商店图标（scale-140/180）",
            ratio: 1, baseW: 50, baseH: 50,
            variants: buildVariants("StoreLogo", 50, 50, W81_SCALES)
        },
        {
            id: "w81-badge", family: "8.1", name: "BadgeLogo",
            desc: "8.1 锁屏徽章（scale-140/180）",
            ratio: 1, baseW: 24, baseH: 24,
            variants: buildVariants("BadgeLogo", 24, 24, W81_SCALES)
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