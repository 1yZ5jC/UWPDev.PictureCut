/* PictureCut — 画布裁剪器
 * 在画布上等比显示源图，并在源图坐标系内维护一个等比“裁剪框”：
 * 拖动移动、滚轮/滑杆缩放、方向键微调；导出时各资产按自身比例从框中心取图。
 */
(function () {
    "use strict";

    var PC = window.PC = window.PC || {};

    function Cropper(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
        this.img = null;                 /* 源图（canvas 形式） */
        this.srcW = 0;
        this.srcH = 0;
        this.viewScale = 1;              /* 屏幕 px / 源 px */
        this.ox = 0;                     /* 源图在画布上的偏移（屏幕 px） */
        this.oy = 0;
        this.ratio = 1;                  /* 裁剪框比例 宽/高 */
        this.zoom = 1;                   /* 裁剪框大小 / 最大可用框 */
        this.rect = { x: 0, y: 0, w: 1, h: 1 };  /* 源图像素坐标 */
        this.mode = "cover";
        this.onChange = null;
        this._dpr = window.devicePixelRatio || 1;
        this._dragging = false;
        this._last = null;

        var self = this;
        canvas.addEventListener("pointerdown", function (e) { self._down(e); });
        canvas.addEventListener("pointermove", function (e) { self._move(e); });
        canvas.addEventListener("pointerup", function (e) { self._up(e); });
        canvas.addEventListener("pointercancel", function (e) { self._up(e); });
        canvas.addEventListener("wheel", function (e) { self._wheel(e); }, false);
        canvas.addEventListener("dblclick", function () { self.reset(); });
        window.addEventListener("resize", function () { self.reflow(); });
    }

    Cropper.prototype.setSource = function (imgCanvas, w, h) {
        this.img = imgCanvas;
        this.srcW = w;
        this.srcH = h;
        this.zoom = 1;
        this.reflow();
        this._initRect();
        this._emit();
    };

    Cropper.prototype.setRatio = function (r) {
        this.ratio = r;
        if (!this.img) { return; }
        this._applyZoom(this.zoom);
        this.render();
        this._emit();
    };

    Cropper.prototype.setZoom = function (z) {
        if (!this.img) { return; }
        this.zoom = Math.min(1, Math.max(0.02, z));
        this._applyZoom(this.zoom);
        this.render();
        this._emit();
    };

    Cropper.prototype.setMode = function (m) {
        this.mode = m;
        this.render();
        this._emit();
    };

    Cropper.prototype.reset = function () {
        if (!this.img) { return; }
        this.zoom = 1;
        this._initRect();
        this.render();
        this._emit();
    };

    Cropper.prototype.nudge = function (dx, dy) {
        if (!this.img || this.mode !== "cover") { return; }
        this.rect.x += dx;
        this.rect.y += dy;
        this._clampRect();
        this.render();
        this._emit();
    };

    /* 画布尺寸变化时重排：画布按设备像素比设置，源图适配居中 */
    Cropper.prototype.reflow = function () {
        var host = this.canvas.parentElement;
        if (!host) { return; }
        var cw = Math.max(1, host.clientWidth);
        var ch = Math.max(1, host.clientHeight);
        this._dpr = window.devicePixelRatio || 1;
        this.canvas.width = Math.round(cw * this._dpr);
        this.canvas.height = Math.round(ch * this._dpr);
        this.canvas.style.width = cw + "px";
        this.canvas.style.height = ch + "px";
        if (this.img) {
            var m = 24;
            this.viewScale = Math.min((cw - m * 2) / this.srcW, (ch - m * 2) / this.srcH);
            this.viewScale = Math.max(0.001, Math.min(this.viewScale, 10));
            this.ox = (cw - this.srcW * this.viewScale) / 2;
            this.oy = (ch - this.srcH * this.viewScale) / 2;
            this._clampRect();
        }
        this.render();
        this._emit();
    };

    Cropper.prototype._maxRect = function () {
        var w, h;
        if (this.srcW / this.srcH >= this.ratio) { h = this.srcH; w = h * this.ratio; }
        else { w = this.srcW; h = w / this.ratio; }
        return { w: Math.max(1, Math.floor(w)), h: Math.max(1, Math.floor(h)) };
    };

    Cropper.prototype._initRect = function () {
        this.rect = { x: 0, y: 0, w: 1, h: 1 };
        this._applyZoom(1);
    };

    /* 以当前框中心为锚，按 zoom × 最大框重建裁剪框 */
    Cropper.prototype._applyZoom = function (z) {
        var max = this._maxRect();
        var w = Math.max(1, Math.round(max.w * z));
        var h = Math.max(1, Math.round(w / this.ratio));
        var cx = this.rect.x + this.rect.w / 2;
        var cy = this.rect.y + this.rect.h / 2;
        cx = Math.min(this.srcW, Math.max(0, cx));
        cy = Math.min(this.srcH, Math.max(0, cy));
        this.rect = { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: w, h: h };
        this._clampRect();
    };

    Cropper.prototype._clampRect = function () {
        var w = Math.max(1, Math.min(this.rect.w, this.srcW));
        var h = Math.max(1, Math.min(this.rect.h, this.srcH));
        var x = Math.min(Math.max(0, this.rect.x), this.srcW - w);
        var y = Math.min(Math.max(0, this.rect.y), this.srcH - h);
        this.rect = { x: x, y: y, w: w, h: h };
    };

    Cropper.prototype._pos = function (e) {
        var r = this.canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    Cropper.prototype._down = function (e) {
        if (!this.img || this.mode !== "cover") { return; }
        this._dragging = true;
        this._last = this._pos(e);
        try { this.canvas.setPointerCapture(e.pointerId); } catch (ex) { }
        e.preventDefault();
    };

    Cropper.prototype._move = function (e) {
        if (!this._dragging) { return; }
        var p = this._pos(e);
        this.rect.x += (p.x - this._last.x) / this.viewScale;
        this.rect.y += (p.y - this._last.y) / this.viewScale;
        this._last = p;
        this._clampRect();
        this.render();
        this._emit();
    };

    Cropper.prototype._up = function (e) {
        this._dragging = false;
        try { this.canvas.releasePointerCapture(e.pointerId); } catch (ex) { }
    };

    Cropper.prototype._wheel = function (e) {
        if (!this.img || this.mode !== "cover") { return; }
        e.preventDefault();
        this.setZoom(this.zoom * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
    };

    Cropper.prototype._emit = function () {
        if (this.onChange) { this.onChange(this); }
    };

    Cropper.prototype.render = function () {
        var ctx = this.ctx;
        var dpr = this._dpr;
        var cw = this.canvas.width / dpr;
        var ch = this.canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cw, ch);
        if (!this.img) { return; }

        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.img, this.ox, this.oy, this.srcW * this.viewScale, this.srcH * this.viewScale);

        if (this.mode !== "cover") { return; }

        var x = this.ox + this.rect.x * this.viewScale;
        var y = this.oy + this.rect.y * this.viewScale;
        var w = this.rect.w * this.viewScale;
        var h = this.rect.h * this.viewScale;

        /* 调暗框外区域 */
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, cw, ch);
        ctx.rect(x, y, w, h);
        ctx.fillStyle = "rgba(0, 0, 0, 0.62)";
        ctx.fill("evenodd");
        ctx.restore();

        /* 三分线 */
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + w / 3, y); ctx.lineTo(x + w / 3, y + h);
        ctx.moveTo(x + 2 * w / 3, y); ctx.lineTo(x + 2 * w / 3, y + h);
        ctx.moveTo(x, y + h / 3); ctx.lineTo(x + w, y + h / 3);
        ctx.moveTo(x, y + 2 * h / 3); ctx.lineTo(x + w, y + 2 * h / 3);
        ctx.stroke();

        /* 边框与四角 */
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        ctx.lineWidth = 3;
        var t = Math.max(8, Math.min(w, h) * 0.12);
        var corners = [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]];
        corners.forEach(function (c) {
            ctx.beginPath();
            ctx.moveTo(c[0] + c[2] * t, c[1]);
            ctx.lineTo(c[0], c[1]);
            ctx.lineTo(c[0], c[1] + c[3] * t);
            ctx.stroke();
        });
        ctx.restore();
    };

    PC.Cropper = Cropper;
})();