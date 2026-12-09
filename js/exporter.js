/* PictureCut — 导出管线（v2：WinRT 原生缩放，不经 Canvas）
 * 流程：FolderPicker 选目标目录 → 按资产组生成任务（同比例共享一次原生裁剪）→
 *   1) BitmapDecoder.GetPixelDataAsync(bounds) 原生裁剪（只解码裁剪区域）
 *   2) 裁剪像素写入内存 PNG 流，再次解码
 *   3) BitmapTransform(ScaledWidth/Height, Fant/Cubic) 原生缩放
 *   4) contain 模式按需补边（纯色或透明）→ BitmapEncoder 编码 PNG
 * 旧版经 Canvas 缩放，在超大尺寸下受旧 Edge 画布渲染怪癖影响会出现内容偏移/边缘重复，
 * 且受画布尺寸上限约束；原生管线无此问题，缩放质量（Fant）也更佳。
 */
(function () {
    "use strict";

    var PC = window.PC = window.PC || {};

    var Imaging = Windows.Graphics.Imaging;
    var Streams = Windows.Storage.Streams;
    var RGBA8 = Imaging.BitmapPixelFormat.rgba8;
    var STRAIGHT = Imaging.BitmapAlphaMode.straight;
    var IGNORE_EXIF = Imaging.ExifOrientationMode.ignoreExifOrientation;
    var SRGB = Imaging.ColorManagementMode.colorSpaceConversionForRender;

    function describe(err) {
        if (!err) { return "未知错误"; }
        if (err.message) { return err.message; }
        if (err.description) { return err.description; }
        return String(err);
    }
    PC.describe = describe;

    function clampRect(x, y, w, h, sw, sh) {
        w = Math.max(1, Math.min(Math.round(w), sw));
        h = Math.max(1, Math.min(Math.round(h), sh));
        x = Math.max(0, Math.min(Math.round(x), sw - w));
        y = Math.max(0, Math.min(Math.round(y), sh - h));
        return { x: x, y: y, w: w, h: h };
    }

    /* 在基准框内取与目标比例一致的中心子框（保证导出无变形） */
    function subRectForRatio(rect, ratio, sw, sh) {
        var w = rect.w, h = rect.h;
        if (w / h > ratio) { w = h * ratio; } else { h = w / ratio; }
        var x = rect.x + (rect.w - w) / 2;
        var y = rect.y + (rect.h - h) / 2;
        return clampRect(x, y, w, h, sw, sh);
    }

    function hexToRgb(hex) {
        var m = /^#?([0-9a-f]{6})$/i.exec(hex || "#ffffff");
        var v = parseInt(m ? m[1] : "ffffff", 16);
        return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
    }

    /* 生成导出任务；cover 模式下按组比例计算中心子框，同比例任务共享一次裁剪 */
    function buildJobs(source, state) {
        var jobs = [];
        state.groups.forEach(function (g) {
            g.variants.forEach(function (v) {
                var r = v.ratio || g.ratio;   /* 组内变体可有自己的比例（如 WP8 SL 大磁贴/启动画面） */
                var crop = (state.fitMode === "cover")
                    ? subRectForRatio(state.rect, r, source.w, source.h)
                    : null;
                jobs.push({ name: v.file, w: v.w, h: v.h, ratioKey: r.toFixed(6), cropRect: crop, paddable: !!g.paddable });
            });
            if (g.unplatable && state.unplated) {
                g.variants.forEach(function (v) {
                    if (v.file.indexOf("targetsize-") !== -1) {
                        jobs.push({
                            name: v.file.replace(".png", "_altform-unplated.png"),
                            w: v.w, h: v.h, ratioKey: g.ratio.toFixed(6),
                            cropRect: (state.fitMode === "cover")
                                ? subRectForRatio(state.rect, g.ratio, source.w, source.h)
                                : null,
                            paddable: false
                        });
                    }
                });
            }
        });
        /* 同名任务去重（如 8.1 与 WP8.1 家族的 scale-100/140 完全一致） */
        var unique = [];
        var seen = {};
        jobs.forEach(function (j) {
            if (!seen[j.name]) { seen[j.name] = 1; unique.push(j); }
        });
        return unique;
    }

    /* 解码源图：显示用画布 + 保留打开的流/解码器供原生导出使用（EXIF 忽略，转 sRGB） */
    function decodeSource(file) {
        return file.openAsync(Windows.Storage.FileAccessMode.read).then(function (stream) {
            var fail = function (err) { try { stream.close(); } catch (e) { } throw err; };
            return Imaging.BitmapDecoder.createAsync(stream).then(function (decoder) {
                var w = decoder.pixelWidth;
                var h = decoder.pixelHeight;
                return decoder.getPixelDataAsync(
                    RGBA8, STRAIGHT, new Imaging.BitmapTransform(), IGNORE_EXIF, SRGB
                ).then(function (pd) {
                    var bytes = new Uint8ClampedArray(pd.detachPixelData());
                    var cv = document.createElement("canvas");
                    cv.width = w;
                    cv.height = h;
                    var ctx = cv.getContext("2d");
                    var imgData = ctx.createImageData(w, h);
                    imgData.data.set(bytes);
                    ctx.putImageData(imgData, 0, 0);
                    return { canvas: cv, w: w, h: h, stream: stream, decoder: decoder };
                }, fail);
            }, fail);
        });
    }

    function pickFolder() {
        var fp = new Windows.Storage.Pickers.FolderPicker();
        fp.suggestedStartLocation = Windows.Storage.Pickers.PickerLocationId.picturesLibrary;
        fp.fileTypeFilter.replaceAll(["*"]);
        return fp.pickSingleFolderAsync();
    }

    function isJpg(name) { return name.slice(-4).toLowerCase() === ".jpg"; }

    /* JPEG 无 alpha 通道：把半透明像素与底色合成后输出 */
    function flattenAlpha(bytes, bgColor) {
        var c = hexToRgb(bgColor);
        var out = new Uint8Array(bytes.length);
        for (var i = 0; i < bytes.length; i += 4) {
            var a = bytes[i + 3] / 255;
            out[i] = Math.round(bytes[i] * a + c.r * (1 - a));
            out[i + 1] = Math.round(bytes[i + 1] * a + c.g * (1 - a));
            out[i + 2] = Math.round(bytes[i + 2] * a + c.b * (1 - a));
            out[i + 3] = 255;
        }
        return out;
    }

    function encodeImage(folder, name, tw, th, bytes) {
        return folder.createFileAsync(name, Windows.Storage.CreationCollisionOption.replaceExisting)
            .then(function (out) {
                return out.openAsync(Windows.Storage.FileAccessMode.readWrite).then(function (stream) {
                    return Imaging.BitmapEncoder.createAsync(
                        isJpg(name) ? Imaging.BitmapEncoder.jpegEncoderId : Imaging.BitmapEncoder.pngEncoderId,
                        stream
                    ).then(function (encoder) {
                        encoder.setPixelData(RGBA8, isJpg(name) ? Imaging.BitmapAlphaMode.ignore : STRAIGHT, tw, th, 96, 96, bytes);
                            return encoder.flushAsync().then(function () {
                                try { stream.close(); } catch (e) { }
                                return out;
                            }, function (err) {
                                try { stream.close(); } catch (e) { }
                                throw err;
                            });
                        });
                });
            });
    }

    /* 原生缩放器：对给定裁剪区域做一次原生裁剪并载入内存 PNG 流，
     * 之后可按任意目标尺寸反复原生缩放（Fant 适合缩小，Cubic 用于放大）。 */
    function makeNativeScaler(decoder, crop) {
        var t = new Imaging.BitmapTransform();
        t.bounds = { x: crop.x, y: crop.y, width: crop.w, height: crop.h };
        return decoder.getPixelDataAsync(RGBA8, STRAIGHT, t, IGNORE_EXIF, SRGB).then(function (pd) {
            var bytes = new Uint8Array(pd.detachPixelData());
            var mem = new Streams.InMemoryRandomAccessStream();
            var fail = function (err) { try { mem.close(); } catch (e) { } throw err; };
            return Imaging.BitmapEncoder.createAsync(Imaging.BitmapEncoder.pngEncoderId, mem).then(function (enc) {
                enc.setPixelData(RGBA8, STRAIGHT, crop.w, crop.h, 96, 96, bytes);
                return enc.flushAsync().then(function () {
                    return Imaging.BitmapDecoder.createAsync(mem).then(function (dec2) {
                        return {
                            scale: function (tw, th) {
                                var st = new Imaging.BitmapTransform();
                                st.scaledWidth = tw;
                                st.scaledHeight = th;
                                st.interpolationMode = (tw < crop.w)
                                    ? Imaging.BitmapInterpolationMode.fant
                                    : Imaging.BitmapInterpolationMode.cubic;
                                return dec2.getPixelDataAsync(RGBA8, STRAIGHT, st, IGNORE_EXIF, SRGB)
                                    .then(function (pd2) { return new Uint8Array(pd2.detachPixelData()); });
                            },
                            close: function () { try { mem.close(); } catch (e) { } }
                        };
                    }, fail);
                }, fail);
            }, fail);
        });
    }

    /* 补边：把 fit 尺寸的像素行贴到目标画布中央；fillColor 为 null 时保留透明 */
    function padToTarget(bytes, fw, fh, tw, th, fillColor) {
        var out = new Uint8Array(tw * th * 4);
        if (fillColor) {
            for (var i = 0; i < out.length; i += 4) {
                out[i] = fillColor.r;
                out[i + 1] = fillColor.g;
                out[i + 2] = fillColor.b;
                out[i + 3] = 255;
            }
        }
        var dx = Math.floor((tw - fw) / 2);
        var dy = Math.floor((th - fh) / 2);
        for (var y = 0; y < fh; y++) {
            out.set(bytes.subarray(y * fw * 4, (y + 1) * fw * 4), ((dy + y) * tw + dx) * 4);
        }
        return out;
    }

    function run(source, state, onProgress) {
        return pickFolder().then(function (folder) {
            if (!folder) { return { cancelled: true, results: [] }; }

            var jobs = buildJobs(source, state);
            var groups = {};
            var keys = [];
            jobs.forEach(function (j) {
                if (!groups[j.ratioKey]) { groups[j.ratioKey] = { crop: j.cropRect, jobs: [] }; keys.push(j.ratioKey); }
                groups[j.ratioKey].jobs.push(j);
            });

            var results = [];
            var done = 0;
            var p = Promise.resolve();
            keys.forEach(function (k) {
                p = p.then(function () {
                    var g = groups[k];
                    /* contain 模式裁剪区为整图；cover 模式为按组比例的中心子框 */
                    var crop = g.crop || { x: 0, y: 0, w: source.w, h: source.h };
                    return makeNativeScaler(source.decoder, crop).then(function (scaler) {
                        var q = Promise.resolve();
                        g.jobs.forEach(function (job) {
                            q = q.then(function () {
                                onProgress({ done: done, total: jobs.length, name: job.name });
                                var fw, fh, fillColor;
                                if (g.crop) {
                                    /* cover：裁剪区已是目标比例；磁贴类可缩小居中，四周留透明安全区 */
                                    if (job.paddable && (state.padH < 1 || state.padV < 1)) {
                                        /* 独立的水平/垂直安全区：内容在安全区内等比缩放，不变形 */
                                        var iw = Math.max(1, Math.round(job.w * state.padH));
                                        var ih = Math.max(1, Math.round(job.h * state.padV));
                                        var ps = Math.min(iw / g.crop.w, ih / g.crop.h);
                                        fw = Math.max(1, Math.round(g.crop.w * ps));
                                        fh = Math.max(1, Math.round(g.crop.h * ps));
                                    } else {
                                        fw = job.w; fh = job.h;
                                    }
                                    fillColor = null;   /* 磁贴留白始终透明，由系统磁贴底色（BackgroundColor）透出 */
                                } else {
                                    /* contain：整图适配；安全区比例先缩小适配盒（此模式对所有资产生效） */
                                    var bw = (state.padH < 1) ? Math.max(1, Math.round(job.w * state.padH)) : job.w;
                                    var bh = (state.padV < 1) ? Math.max(1, Math.round(job.h * state.padV)) : job.h;
                                    var s = Math.min(bw / source.w, bh / source.h);
                                    fw = Math.max(1, Math.round(source.w * s));
                                    fh = Math.max(1, Math.round(source.h * s));
                                    fillColor = state.bgTransparent ? null : hexToRgb(state.bgColor);
                                }
                                return scaler.scale(fw, fh).then(function (bytes) {
                                    var out = (fw === job.w && fh === job.h && !fillColor)
                                        ? bytes
                                        : padToTarget(bytes, fw, fh, job.w, job.h, fillColor);
                                    if (isJpg(job.name)) { out = flattenAlpha(out, state.bgColor); }
                                    return encodeImage(folder, job.name, job.w, job.h, out);
                                });
                            }).then(function () {
                                done++;
                                results.push({ name: job.name, ok: true });
                                onProgress({ done: done, total: jobs.length, name: job.name, ok: true });
                            }, function (err) {
                                done++;
                                results.push({ name: job.name, ok: false, message: describe(err) });
                                onProgress({ done: done, total: jobs.length, name: job.name, ok: false, message: describe(err) });
                            });
                        });
                        return q.then(function () { scaler.close(); });
                    });
                });
            });
            return p.then(function () {
                return { cancelled: false, results: results, folder: folder };
            });
        });
    }

    PC.Exporter = {
        decodeSource: decodeSource,
        run: run,
        launchFolder: function (folder) {
            return Windows.System.Launcher.launchFolderAsync(folder);
        }
    };
})();