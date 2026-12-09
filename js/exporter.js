/* PictureCut — 导出管线
 * 流程：FolderPicker 选目标目录 → 按资产组生成任务（同一比例只裁剪一次）→
 * Canvas 逐级减半高质量缩放 → WinRT BitmapEncoder 编码 PNG（SetPixelData 写入）。
 * 源图统一由 BitmapDecoder 解码为像素画布（忽略 EXIF 旋转），保证显示与导出坐标系一致。
 */
(function () {
    "use strict";

    var PC = window.PC = window.PC || {};

    var Imaging = Windows.Graphics.Imaging;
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

    /* 逐级减半缩放，避免一次大幅缩小造成锯齿 */
    function stepDown(src, dw, dh) {
        var cur = src;
        while (cur.width > dw * 2 && cur.height > dh * 2) {
            var half = document.createElement("canvas");
            half.width = Math.max(1, Math.floor(cur.width / 2));
            half.height = Math.max(1, Math.floor(cur.height / 2));
            var hc = half.getContext("2d");
            hc.imageSmoothingEnabled = true;
            hc.drawImage(cur, 0, 0, half.width, half.height);
            cur = half;
        }
        return cur;
    }

    function makeCropCanvas(source, crop) {
        var cv = document.createElement("canvas");
        cv.width = crop.w;
        cv.height = crop.h;
        var ctx = cv.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(source.canvas, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
        return cv;
    }

    function encodePng(folder, name, tw, th, bytes) {
        return folder.createFileAsync(name, Windows.Storage.CreationCollisionOption.replaceExisting)
            .then(function (out) {
                return out.openAsync(Windows.Storage.FileAccessMode.readWrite).then(function (stream) {
                    return Imaging.BitmapEncoder.createAsync(Imaging.BitmapEncoder.pngEncoderId, stream)
                        .then(function (encoder) {
                            encoder.setPixelData(RGBA8, STRAIGHT, tw, th, 96, 96, bytes);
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

    /* 解码源图为像素画布（忽略 EXIF 旋转，转换到 sRGB） */
    function decodeSource(file) {
        return file.openAsync(Windows.Storage.FileAccessMode.read).then(function (stream) {
            var finish = function (v) { try { stream.close(); } catch (e) { } return v; };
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
                    return finish({ canvas: cv, w: w, h: h });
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

    /* 生成导出任务；cover 模式下按组比例计算中心子框，同比例任务共享一次裁剪 */
    function buildJobs(source, state) {
        var jobs = [];
        state.groups.forEach(function (g) {
            var crop = null;
            if (state.fitMode === "cover") {
                crop = subRectForRatio(state.rect, g.ratio, source.w, source.h);
            }
            var key = g.ratio.toFixed(6);
            g.variants.forEach(function (v) {
                jobs.push({ name: v.file, w: v.w, h: v.h, ratioKey: key, cropRect: crop });
            });
            if (g.unplatable && state.unplated) {
                g.variants.forEach(function (v) {
                    if (v.file.indexOf("targetsize-") !== -1) {
                        jobs.push({
                            name: v.file.replace(".png", "_altform-unplated.png"),
                            w: v.w, h: v.h, ratioKey: key, cropRect: crop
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

    function encodeVariant(src, job, state, source, folder) {
        var tw = job.w;
        var th = job.h;
        var cv = document.createElement("canvas");
        cv.width = tw;
        cv.height = th;
        var ctx = cv.getContext("2d");
        ctx.imageSmoothingEnabled = true;

        if (state.fitMode === "contain") {
            /* 完整包含：整图等比缩放居中；底色可选纯色或透明（PNG 保留 alpha） */
            if (!state.bgTransparent) {
                var c = hexToRgb(state.bgColor);
                ctx.fillStyle = "rgb(" + c.r + "," + c.g + "," + c.b + ")";
                ctx.fillRect(0, 0, tw, th);
            }
            var s = Math.min(tw / source.w, th / source.h);
            var dw = Math.max(1, Math.round(source.w * s));
            var dh = Math.max(1, Math.round(source.h * s));
            var dx = Math.floor((tw - dw) / 2);
            var dy = Math.floor((th - dh) / 2);
            ctx.drawImage(stepDown(source.canvas, dw, dh), 0, 0, dw, dh, dx, dy, dw, dh);
        } else {
            ctx.drawImage(stepDown(src, tw, th), 0, 0, tw, th);
        }

        var bytes = new Uint8Array(ctx.getImageData(0, 0, tw, th).data.buffer);
        return encodePng(folder, job.name, tw, th, bytes);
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
                    var isOwner = !!g.crop;
                    var src = isOwner ? makeCropCanvas(source, g.crop) : source.canvas;
                    var q = Promise.resolve();
                    g.jobs.forEach(function (job) {
                        q = q.then(function () {
                            onProgress({ done: done, total: jobs.length, name: job.name });
                            return encodeVariant(src, job, state, source, folder);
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
                    return q.then(function () {
                        if (isOwner) { src.width = 1; src.height = 1; }  /* 释放大画布 */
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