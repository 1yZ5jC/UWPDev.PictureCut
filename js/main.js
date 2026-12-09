/* PictureCut — 应用入口与界面逻辑（无 WinJS 依赖，纯 HTML/JS + WinRT） */
(function () {
    "use strict";

    var PC = window.PC = window.PC || {};

    var state = {
        file: null,
        fitMode: "cover",
        bgColor: "#ffffff",
        unplated: false,
        groups: [],          /* 选中的资产组 id */
        lastFolder: null,
        exporting: false
    };

    function $(id) { return document.getElementById(id); }

    function setStatus(text, isError) {
        var s = $("status");
        s.textContent = text;
        s.style.background = isError ? "#a4262c" : "#007acc";
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }

    function updateCounts() {
        $("groupCount").textContent = "已选 " + state.groups.length + " 组 / " +
            PC.countVariants(state.groups, state.unplated) + " 个文件";
    }

    function updateCropInfo() {
        var c = PC.cropper;
        var el = $("cropInfo");
        if (!state.file) { el.style.display = "none"; return; }
        el.style.display = "block";
        if (state.fitMode === "contain") {
            el.textContent = "完整包含：整图缩放至各目标尺寸，底色 " + state.bgColor;
        } else {
            el.textContent = "裁剪框 " + c.rect.x + "," + c.rect.y + " " + c.rect.w + "×" + c.rect.h +
                " px — 导出时各资产按自身比例从框中心取图";
        }
    }

    /* ---------- 右侧资产组列表 ---------- */
    function buildGroupList() {
        var host = $("groupList");
        var html = [];
        PC.ASSET_GROUPS.forEach(function (g) {
            var isUwp = (g.family === "UWP 10");
            var checked = isUwp;
            if (checked && state.groups.indexOf(g.id) === -1) { state.groups.push(g.id); }
            var sizeLines = g.variants.map(function (v) {
                return escapeHtml(v.file) + " — " + v.w + "×" + v.h;
            }).join("<br/>");
            html.push(
                '<div class="grp' + (checked ? " checked open" : "") + '" data-id="' + g.id + '">' +
                    '<label class="head">' +
                        '<input type="checkbox"' + (checked ? " checked" : "") + ' />' +
                        '<span class="tag ' + (isUwp ? "uwp" : "w81") + '">' + (isUwp ? "UWP" : "8.1") + '</span>' +
                        '<span class="name">' + g.name + '</span>' +
                        '<span class="desc">' + g.desc + '</span>' +
                    '</label>' +
                    '<div class="sizes">' + sizeLines +
                        (g.unplatable
                            ? '<br/><label class="mini"><input type="checkbox" id="chkUnplated" /> 同时生成 altform-unplated 变体</label>'
                            : "") +
                    '</div>' +
                '</div>');
        });
        host.innerHTML = html.join("");

        host.addEventListener("change", function (e) {
            var box = e.target;
            if (!box || box.tagName !== "INPUT" || box.id === "chkUnplated") { return; }
            var grp = box;
            while (grp && !(grp.classList && grp.classList.contains("grp"))) { grp = grp.parentElement; }
            if (!grp) { return; }
            var id = grp.getAttribute("data-id");
            if (box.checked) {
                if (state.groups.indexOf(id) === -1) { state.groups.push(id); }
                grp.classList.add("checked");
            } else {
                var i = state.groups.indexOf(id);
                if (i !== -1) { state.groups.splice(i, 1); }
                grp.classList.remove("checked");
            }
            updateCounts();
        });

        /* 点击组头部展开/收起尺寸明细 */
        host.addEventListener("click", function (e) {
            if (e.target && e.target.tagName === "INPUT") { return; }
            var node = e.target;
            while (node && !(node.classList && node.classList.contains("head"))) { node = node.parentElement; }
            if (!node) { return; }
            node.parentElement.classList.toggle("open");
        });

        updateCounts();
    }

    /* ---------- 选择并解码源图 ---------- */
    function pickImage() {
        if (state.exporting) { return; }
        var picker = new Windows.Storage.Pickers.FileOpenPicker();
        picker.viewMode = Windows.Storage.Pickers.PickerViewMode.thumbnail;
        picker.suggestedStartLocation = Windows.Storage.Pickers.PickerLocationId.picturesLibrary;
        picker.fileTypeFilter.replaceAll([".png", ".jpg", ".jpeg", ".bmp", ".gif", ".tif", ".tiff"]);
        setStatus("请在弹出的选择器中选择图片…");
        picker.pickSingleFileAsync().then(function (file) {
            if (!file) { setStatus("已取消选择"); return; }
            setStatus("正在解码 " + file.name + " …");
            return PC.Exporter.decodeSource(file).then(function (src) {
                state.file = file;
                PC.source = src;
                PC.cropper.setSource(src.canvas, src.w, src.h);
                $("srcInfo").innerHTML = escapeHtml(file.name) + "<br/>" + src.w + " × " + src.h + " px";
                file.getBasicPropertiesAsync().then(function (props) {
                    $("srcInfo").innerHTML = escapeHtml(file.name) + "<br/>" + src.w + " × " + src.h +
                        " px · " + (props.size / 1048576).toFixed(2) + " MB";
                });
                $("placeholder").style.display = "none";
                $("btnExport").disabled = false;
                $("zoom").disabled = (state.fitMode !== "cover");
                $("zoom").value = String(PC.cropper.zoom);
                updateCropInfo();
                setStatus("已加载 " + file.name + " — 调整裁剪框后点击「导出资产…」");
            });
        }).then(null, function (err) {
            setStatus("读取图片失败：" + PC.describe(err), true);
        });
    }

    /* ---------- 导出 ---------- */
    function doExport() {
        if (!state.file || state.exporting) { return; }
        if (state.groups.length === 0) { setStatus("请至少勾选一个导出目标", true); return; }
        var groups = PC.ASSET_GROUPS.filter(function (g) { return state.groups.indexOf(g.id) !== -1; });
        var st = {
            rect: { x: PC.cropper.rect.x, y: PC.cropper.rect.y, w: PC.cropper.rect.w, h: PC.cropper.rect.h },
            fitMode: state.fitMode,
            bgColor: state.bgColor,
            groups: groups,
            unplated: state.unplated
        };
        state.exporting = true;
        $("btnExport").disabled = true;
        var out = $("outList");
        out.textContent = "";
        setStatus("请选择导出文件夹（建议直接选 VS 项目的 images 或 Assets 文件夹）…");

        PC.Exporter.run(PC.source, st, function (pr) {
            setStatus("导出中 " + pr.done + " / " + pr.total + " — " + pr.name +
                (pr.ok === false ? "（失败）" : ""));
            if (pr.ok === true || pr.ok === false) { appendResult(out, pr); }
        }).then(function (r) {
            state.exporting = false;
            $("btnExport").disabled = false;
            if (!r || r.cancelled) {
                setStatus("已取消导出");
                return;
            }
            state.lastFolder = r.folder;
            var ok = 0, bad = 0;
            r.results.forEach(function (x) { if (x.ok) { ok++; } else { bad++; } });
            setStatus("导出完成：成功 " + ok + " 个" + (bad ? "，失败 " + bad + " 个" : "") +
                " → " + r.folder.path, bad > 0);
            $("btnOpenFolder").style.display = "inline";
        }, function (err) {
            state.exporting = false;
            $("btnExport").disabled = false;
            setStatus("导出失败：" + PC.describe(err), true);
        });
    }

    function appendResult(out, item) {
        var div = document.createElement("div");
        div.className = item.ok ? "ok" : "err";
        div.textContent = (item.ok ? "√ " : "× ") + item.name + (item.message ? " — " + item.message : "");
        out.appendChild(div);
    }

    function showHelp() {
        var dlg = new Windows.UI.Popups.MessageDialog(
            "1. 点击「选择图片…」载入源图（GIF 取第一帧，忽略 EXIF 旋转）。\n" +
            "2. 拖动移动裁剪框；滚轮或「框大小」滑杆缩放；方向键微调（Shift 加速）；双击画布或「复位」恢复最大。\n" +
            "3. 「裁剪比例」仅给裁剪框定形；导出时每个资产按自身比例从框中心取图，一次框选可同时产出方形与宽形资产。\n" +
            "4. 右侧勾选要生成的资产组（UWP 10 默认全选；Windows 8.1 一套可选），点击「导出资产…」选择目标项目的 images 或 Assets 文件夹。\n" +
            "5. 「完整包含」模式不裁剪：整图等比缩放居中，四周填充所选底色。\n\n" +
            "导出的文件名与 Visual Studio 清单默认引用一致，可直接替换同名占位图。",
            "PictureCut 使用说明");
        dlg.showAsync();
    }

    /* ---------- 初始化 ---------- */
    function init() {
        buildGroupList();

        var cropper = new PC.Cropper($("canvas"));
        PC.cropper = cropper;
        cropper.onChange = function () {
            $("zoom").value = String(cropper.zoom);
            updateCropInfo();
        };

        $("btnPick").addEventListener("click", pickImage);
        $("btnExport").addEventListener("click", doExport);
        $("btnReset").addEventListener("click", function () { cropper.reset(); });
        $("btnOpenFolder").addEventListener("click", function () {
            if (state.lastFolder) { PC.Exporter.launchFolder(state.lastFolder); }
        });
        $("selPreset").addEventListener("change", function (e) {
            cropper.setRatio(parseFloat(e.target.value) || 1);
        });
        $("selFit").addEventListener("change", function (e) {
            state.fitMode = e.target.value;
            $("bgColor").disabled = (state.fitMode !== "contain");
            $("zoom").disabled = (state.fitMode !== "cover" || !state.file);
            cropper.setMode(state.fitMode);
            updateCropInfo();
        });
        $("bgColor").addEventListener("input", function (e) {
            state.bgColor = e.target.value;
            updateCropInfo();
        });
        $("zoom").addEventListener("input", function (e) {
            cropper.setZoom(parseFloat(e.target.value));
        });
        $("chkUnplated").addEventListener("change", function (e) {
            state.unplated = e.target.checked;
            updateCounts();
        });

        document.addEventListener("keydown", function (e) {
            if (e.key === "F1") { e.preventDefault(); showHelp(); return; }
            if (!state.file || state.exporting) { return; }
            var step = e.shiftKey ? 10 : 1;
            if (e.key === "ArrowLeft") { cropper.nudge(-step, 0); e.preventDefault(); }
            else if (e.key === "ArrowRight") { cropper.nudge(step, 0); e.preventDefault(); }
            else if (e.key === "ArrowUp") { cropper.nudge(0, -step); e.preventDefault(); }
            else if (e.key === "ArrowDown") { cropper.nudge(0, step); e.preventDefault(); }
        });

        window.addEventListener("resize", function () { cropper.reflow(); updateCropInfo(); });
        window.onerror = function (msg, src, line) {
            setStatus("脚本错误：" + msg + " (" + (src || "?") + " 第 " + line + " 行)", true);
        };

        setStatus("就绪 — 请先选择图片");
    }

    function boot() {
        if (document.readyState !== "loading") { init(); }
        else { document.addEventListener("DOMContentLoaded", init); }
    }
    boot();
})();