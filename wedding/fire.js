(function () {
  "use strict";

  var emberCanvas = document.getElementById("ember-canvas");
  var fireCanvas = document.getElementById("fire-canvas");
  if (!emberCanvas || !fireCanvas) return;

  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var emberCtx = emberCanvas.getContext("2d", { alpha: true });
  var fireCtx = fireCanvas.getContext("2d", { alpha: true });
  if (!emberCtx || !fireCtx) return;

  var off = document.createElement("canvas");
  var offCtx = off.getContext("2d", { alpha: true });

  var pal = new Uint8ClampedArray(256 * 4);
  var fireW = 0, fireH = 0;
  var heat = null;
  var ignition = null;
  var logs = [];
  var embers = [];
  var sprites = [];
  var dpr = 1;
  var emberCssW = 0, emberCssH = 0, fireCssW = 0, fireCssH = 0;
  var mobile = false;
  var raf = 0;
  var lastTs = 0;
  var time = 0;
  var wind = 0;
  var running = false;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function irand(a, b) { return (rand(a, b + 1) | 0); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function buildPalette() {
    var stops = [
      [0, 0, 0, 0, 0],
      [12, 50, 0, 0, 0],
      [28, 90, 4, 0, 40],
      [48, 150, 12, 0, 90],
      [72, 200, 28, 0, 150],
      [100, 255, 50, 0, 200],
      [130, 255, 90, 4, 230],
      [160, 255, 140, 16, 245],
      [190, 255, 190, 40, 255],
      [220, 255, 230, 110, 255],
      [255, 255, 252, 210, 255]
    ];
    var s = 0;
    for (var i = 0; i < 256; i++) {
      while (s < stops.length - 2 && i > stops[s + 1][0]) s++;
      var a = stops[s], b = stops[s + 1];
      var t = (i - a[0]) / Math.max(1, b[0] - a[0]);
      var o = i * 4;
      pal[o] = lerp(a[1], b[1], t) | 0;
      pal[o + 1] = lerp(a[2], b[2], t) | 0;
      pal[o + 2] = lerp(a[3], b[3], t) | 0;
      pal[o + 3] = lerp(a[4], b[4], t) | 0;
    }
  }

  function makeSprite(r, g, b) {
    var c = document.createElement("canvas");
    c.width = 48;
    c.height = 48;
    var ctx = c.getContext("2d");
    var grd = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
    grd.addColorStop(0, "rgba(255,255,236,1)");
    grd.addColorStop(0.18, "rgba(" + r + "," + g + "," + b + ",1)");
    grd.addColorStop(0.45, "rgba(" + Math.max(0, r - 40) + "," + Math.max(0, g - 80) + ",0,0.55)");
    grd.addColorStop(1, "rgba(255,40,0,0)");
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 48, 48);
    return c;
  }

  function isMobile() {
    return window.matchMedia("(max-width: 700px)").matches || window.innerWidth < 700;
  }

  function seedLogs() {
    var count = mobile ? 4 : 7;
    logs = [];
    var i;
    for (i = 0; i < count; i++) {
      logs.push({
        x: rand(0.04, 0.96),
        width: rand(0.06, mobile ? 0.16 : 0.2),
        heat: rand(180, 255),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.5, 1.6),
        wander: rand(0.02, 0.08)
      });
    }
  }

  function resize() {
    mobile = isMobile();
    dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);

    var emberRect = emberCanvas.parentNode.getBoundingClientRect();
    emberCssW = Math.max(1, emberRect.width);
    emberCssH = Math.max(1, emberRect.height);
    emberCanvas.width = Math.round(emberCssW * dpr);
    emberCanvas.height = Math.round(emberCssH * dpr);
    emberCanvas.style.width = emberCssW + "px";
    emberCanvas.style.height = emberCssH + "px";
    emberCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var fireRect = fireCanvas.parentNode.getBoundingClientRect();
    fireCssW = Math.max(1, fireRect.width);
    fireCssH = Math.max(1, fireRect.height);
    fireCanvas.width = Math.round(fireCssW * dpr);
    fireCanvas.height = Math.round(fireCssH * dpr);
    fireCanvas.style.width = fireCssW + "px";
    fireCanvas.style.height = fireCssH + "px";
    fireCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    fireW = Math.max(140, Math.floor(fireCssW / (mobile ? 2.4 : 1.7)));
    fireH = Math.max(70, Math.floor(fireCssH / (mobile ? 2.2 : 1.7)));
    off.width = fireW;
    off.height = fireH;
    heat = new Uint8Array(fireW * fireH);
    ignition = new Float32Array(fireW);
    seedLogs();

    var target = mobile ? 24 : 64;
    if (embers.length > target) embers.length = target;
    while (embers.length < target) embers.push(spawnEmber(true));
  }

  function spawnEmber(stagger) {
    var sprite = sprites[irand(0, sprites.length - 1)];
    return {
      x: rand(-8, emberCssW + 8),
      y: stagger ? rand(emberCssH * 0.15, emberCssH + 20) : rand(emberCssH * 0.72, emberCssH + 16),
      size: Math.random() < 0.12 ? rand(7, 12) : rand(2.2, 6.5),
      speed: rand(22, 95),
      drift: rand(-22, 22),
      swayAmp: rand(8, 46),
      swayFreq: rand(0.35, 1.6),
      swayPhase: rand(0, Math.PI * 2),
      life: stagger ? rand(0, 1) : 0,
      maxLife: rand(3.2, 9.5),
      brightness: rand(0.45, 1),
      flickerSpeed: rand(6, 18),
      flickerPhase: rand(0, Math.PI * 2),
      delay: stagger ? 0 : rand(0, 1.8),
      sprite: sprite,
      spin: rand(-0.8, 0.8)
    };
  }

  function updateFire(dt) {
    time += dt;
    wind = Math.sin(time * 0.37) * 0.7 + Math.sin(time * 0.11 + 1.7) * 0.55 + Math.sin(time * 0.9) * 0.15;

    var x, i, idx, base;
    for (x = 0; x < fireW; x++) ignition[x] *= 0.78;

    for (i = 0; i < logs.length; i++) {
      var log = logs[i];
      log.x += Math.sin(time * log.speed + log.phase) * log.wander * dt;
      if (log.x < 0.02) log.x = 0.02;
      if (log.x > 0.98) log.x = 0.98;
      var cx = log.x * (fireW - 1);
      var half = log.width * fireW * 0.5;
      var pulse = 0.72 + 0.28 * Math.sin(time * (1.1 + log.speed) + log.phase);
      if (Math.random() < 0.04 * dt * 60) pulse += rand(0.15, 0.55);
      var h = log.heat * pulse;
      var lo = Math.max(0, (cx - half) | 0);
      var hi = Math.min(fireW - 1, (cx + half) | 0);
      for (x = lo; x <= hi; x++) {
        var fall = 1 - Math.abs((x - cx) / Math.max(1, half));
        fall = fall * fall;
        if (ignition[x] < h * fall) ignition[x] = h * fall;
      }
    }

    for (x = 0; x < fireW; x++) {
      base = 70 + 28 * Math.sin(x * 0.11 + time * 1.3) + 18 * Math.sin(x * 0.31 + time * 0.6);
      if (Math.random() < 0.08) base += rand(10, 70);
      ignition[x] = clamp(Math.max(ignition[x], base) + rand(-12, 18), 40, 255);
      heat[(fireH - 1) * fireW + x] = ignition[x] | 0;
    }

    // Occasional flare columns
    if (Math.random() < 0.08) {
      var fx = irand(0, fireW - 1);
      var fw = irand(2, 8);
      var fh = irand(8, fireH - 4);
      for (x = Math.max(0, fx - fw); x < Math.min(fireW, fx + fw); x++) {
        for (i = fireH - fh; i < fireH; i++) {
          idx = i * fireW + x;
          var extra = 200 - ((fireH - 1 - i) * 4);
          if (heat[idx] < extra) heat[idx] = clamp(extra, 0, 255);
        }
      }
    }

    var coolBoost = mobile ? 1.15 : 1;
    for (var y = 0; y < fireH - 1; y++) {
      var rowFade = 1 + (1 - y / fireH) * 0.55;
      for (x = 0; x < fireW; x++) {
        var offset = ((Math.random() * 3) | 0) - 1 + (wind >= 0 ? (Math.random() < wind * 0.35 ? 1 : 0) : (Math.random() < -wind * 0.35 ? -1 : 0));
        var srcX = x + offset;
        if (srcX < 0) srcX = 0;
        else if (srcX >= fireW) srcX = fireW - 1;
        var srcY = y + 1;
        // Occasionally skip a row so tongues stretch instead of banding
        if (Math.random() < 0.12 && srcY < fireH - 1) srcY += 1;
        var src = heat[srcY * fireW + srcX];
        // Neighbor mix reduces hard pixel edges
        var left = heat[srcY * fireW + (srcX > 0 ? srcX - 1 : srcX)];
        var right = heat[srcY * fireW + (srcX < fireW - 1 ? srcX + 1 : srcX)];
        src = (src * 2 + left + right) >> 2;
        var cool = (1 + (Math.random() * 2.4 * coolBoost * rowFade)) | 0;
        var v = src - cool;
        heat[y * fireW + x] = v > 0 ? v : 0;
      }
    }
  }

  function drawFire() {
    var img = offCtx.createImageData(fireW, fireH);
    var data = img.data;
    var i, o, p;
    for (i = 0; i < heat.length; i++) {
      p = heat[i] * 4;
      o = i * 4;
      data[o] = pal[p];
      data[o + 1] = pal[p + 1];
      data[o + 2] = pal[p + 2];
      data[o + 3] = pal[p + 3];
    }
    offCtx.putImageData(img, 0, 0);

    fireCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fireCtx.clearRect(0, 0, fireCssW, fireCssH);
    fireCtx.imageSmoothingEnabled = true;
    fireCtx.imageSmoothingQuality = "high";
    fireCtx.globalCompositeOperation = "lighter";
    // Stretch slightly taller than the buffer so tongues rise instead of banding
    var drawH = fireCssH * 1.12;
    var drawY = fireCssH - drawH;
    fireCtx.filter = mobile ? "blur(1.4px)" : "blur(2.2px)";
    fireCtx.drawImage(off, 0, drawY, fireCssW, drawH);
    // A second, slightly shifted pass makes the glow feel less grid-like
    fireCtx.globalAlpha = 0.45;
    fireCtx.filter = mobile ? "blur(2.4px)" : "blur(3.6px)";
    fireCtx.drawImage(off, wind * 3, drawY - 6, fireCssW, drawH + 8);
    fireCtx.globalAlpha = 1;
    fireCtx.filter = "none";

    // Soft vertical fade so tongues dissolve into the page, not a hard cutoff
    fireCtx.globalCompositeOperation = "destination-in";
    var fade = fireCtx.createLinearGradient(0, 0, 0, fireCssH);
    fade.addColorStop(0, "rgba(0,0,0,0)");
    fade.addColorStop(0.16, "rgba(0,0,0,0.12)");
    fade.addColorStop(0.42, "rgba(0,0,0,0.7)");
    fade.addColorStop(1, "rgba(0,0,0,1)");
    fireCtx.fillStyle = fade;
    fireCtx.fillRect(0, 0, fireCssW, fireCssH);
    fireCtx.globalCompositeOperation = "source-over";
  }

  function updateEmbers(dt) {
    var i, e;
    for (i = 0; i < embers.length; i++) {
      e = embers[i];
      if (e.delay > 0) {
        e.delay -= dt;
        continue;
      }
      e.life += dt;
      if (e.life >= e.maxLife || e.y < -20) {
        embers[i] = spawnEmber(false);
        continue;
      }
      var sway = Math.sin(e.life * e.swayFreq + e.swayPhase) * e.swayAmp;
      // second slower wander so paths aren't clean sines
      sway += Math.sin(e.life * e.swayFreq * 0.37 + e.swayPhase * 1.7) * (e.swayAmp * 0.35);
      e.x += (e.drift + sway * 0.15) * dt;
      e.y -= e.speed * dt;
    }
  }

  function drawEmbers() {
    emberCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    emberCtx.clearRect(0, 0, emberCssW, emberCssH);
    var i, e, flicker, alpha, t, size;
    for (i = 0; i < embers.length; i++) {
      e = embers[i];
      if (e.delay > 0 || e.life < 0) continue;
      t = e.life / e.maxLife;
      var fadeIn = t < 0.08 ? t / 0.08 : 1;
      var fadeOut = t > 0.62 ? 1 - (t - 0.62) / 0.38 : 1;
      flicker = 0.62 + 0.38 * Math.sin(e.life * e.flickerSpeed + e.flickerPhase);
      if (Math.random() < 0.04) flicker *= 0.55;
      alpha = e.brightness * fadeIn * fadeOut * flicker;
      if (alpha <= 0.02) continue;
      size = e.size * (1 - t * 0.35);
      var sway = Math.sin(e.life * e.swayFreq + e.swayPhase) * e.swayAmp;
      sway += Math.sin(e.life * e.swayFreq * 0.37 + e.swayPhase * 1.7) * (e.swayAmp * 0.35);
      var x = e.x + sway;
      var y = e.y;
      emberCtx.globalAlpha = alpha;
      emberCtx.drawImage(e.sprite, x - size, y - size, size * 2, size * 2);
    }
    emberCtx.globalAlpha = 1;
  }

  function tick(ts) {
    if (!running) return;
    if (!lastTs) lastTs = ts;
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (dt > 0.05) dt = 0.05;
    updateFire(dt);
    drawFire();
    updateEmbers(dt);
    drawEmbers();
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    emberCanvas.style.display = "none";
    fireCanvas.style.display = "none";
  }

  function start() {
    if (reduceMq.matches) {
      stop();
      return;
    }
    emberCanvas.style.display = "block";
    fireCanvas.style.display = "block";
    resize();
    lastTs = 0;
    if (!running) {
      running = true;
      raf = requestAnimationFrame(tick);
    }
  }

  buildPalette();
  sprites = [
    makeSprite(255, 200, 80),
    makeSprite(255, 140, 30),
    makeSprite(255, 90, 20),
    makeSprite(255, 230, 140)
  ];

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (running) resize();
    }, 120);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      lastTs = 0;
    } else if (running) {
      raf = requestAnimationFrame(tick);
    }
  });

  if (reduceMq.addEventListener) {
    reduceMq.addEventListener("change", function () {
      if (reduceMq.matches) stop();
      else start();
    });
  } else if (reduceMq.addListener) {
    reduceMq.addListener(function () {
      if (reduceMq.matches) stop();
      else start();
    });
  }

  start();
})();
