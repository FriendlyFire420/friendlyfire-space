/* Fire letters: moving fire contained inside the FRIENDLY FIRE wordmark.
   WebGL shader. The wordmark alpha is the mask. Fire is periodic noise scrolling
   upward, so the loop is seamless. Falls back to the static logo if WebGL is missing. */
(function () {
  var host = document.querySelector(".ff-fireletters");
  if (!host || !window.matchMedia) return;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var canvas = host.querySelector(".ff-fireletters-canvas");
  var img = host.querySelector("img");
  if (!canvas || !img) return;

  var LOOP = 6;
  var gl = null;
  var running = false, raf = 0, visible = true, t0 = 0;
  var prog = null, ready = false, tried = false, lost = false;
  var uTime = null, uCanvas = null, logoT = null;

  var VS = "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }";

  var FS = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH",
    "precision highp float;",
    "#else",
    "precision mediump float;",
    "#endif",
    "uniform sampler2D uLogo;",
    "uniform vec2 uCanvas;",
    "uniform float uTime;",
    "uniform float uLoop;",
    "float hash(vec2 p) {",
    "  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);",
    "}",
    // value noise periodic in y, so scrolling by one period loops exactly
    "float pnoise(vec2 p, float per) {",
    "  vec2 i = floor(p);",
    "  vec2 f = fract(p);",
    "  f = f * f * (3.0 - 2.0 * f);",
    "  vec2 i0 = vec2(mod(i.x, 256.0), mod(i.y, per));",
    "  vec2 i1 = vec2(mod(i.x + 1.0, 256.0), mod(i.y + 1.0, per));",
    "  float a = hash(vec2(i0.x, i0.y));",
    "  float b = hash(vec2(i1.x, i0.y));",
    "  float c = hash(vec2(i0.x, i1.y));",
    "  float d = hash(vec2(i1.x, i1.y));",
    "  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);",
    "}",
    "float fbm(vec2 p, float per) {",
    "  float v = 0.0;",
    "  float a = 0.5;",
    "  float pr = per;",
    "  for (int i = 0; i < 4; i++) {",
    "    v += a * pnoise(p, pr);",
    "    p = p * 2.0 + vec2(1.7, 9.2);",
    "    pr *= 2.0;",
    "    a *= 0.5;",
    "  }",
    "  return v;",
    "}",
    // y grows downward, so subtract phase to make the texture rise
    "float fireNoise(vec2 p, float phase, float per) {",
    "  return fbm(p - vec2(0.0, phase * per), per);",
    "}",
    "void main() {",
    "  vec2 iuv = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y) / uCanvas;",
    "  vec4 logo = texture2D(uLogo, iuv);",
    "  float alpha = logo.a;",
    "  if (alpha <= 0.0) {",
    "    gl_FragColor = vec4(0.0);",
    "    return;",
    "  }",
    "  float phase = fract(uTime / uLoop);",

    "  vec2 p = vec2(iuv.x * 18.0, iuv.y * 4.5);",
    "  float n = fireNoise(p, phase, 8.0);",
    "  float n2 = fireNoise(p * 2.0 + vec2(3.1, 1.4), phase, 16.0);",
    "  float turb = n * 0.62 + n2 * 0.38;",
    "  turb = smoothstep(0.28, 0.72, turb);",

    // vertical heat: 0 at tips (top), 1 at base (bottom)
    "  float base = clamp(iuv.y, 0.0, 1.0);",
    "  float heat = clamp(base * 1.25 + (turb - 0.42) * 0.95 + 0.16, 0.0, 1.0);",

    "  vec3 deep = vec3(0.55, 0.05, 0.0);",
    "  vec3 red = vec3(0.86, 0.16, 0.02);",
    "  vec3 orange = vec3(1.0, 0.42, 0.04);",
    "  vec3 gold = vec3(1.0, 0.74, 0.16);",
    "  vec3 white = vec3(1.0, 0.95, 0.62);",
    "  vec3 fire;",
    "  if (heat < 0.28) fire = mix(deep, red, heat / 0.28);",
    "  else if (heat < 0.55) fire = mix(red, orange, (heat - 0.28) / 0.27);",
    "  else if (heat < 0.8) fire = mix(orange, gold, (heat - 0.55) / 0.25);",
    "  else fire = mix(gold, white, (heat - 0.8) / 0.2);",

    // keep the original 3D shading and dark outline so the word stays readable
    "  vec3 shade = clamp(logo.rgb / alpha, 0.0, 1.0);",
    "  float lum = dot(shade, vec3(0.3, 0.5, 0.2));",
    "  vec3 lit = fire * (0.92 + 0.28 * lum);",
    // darker rim: low luminance inside the letter is the outline
    "  float rim = smoothstep(0.28, 0.08, lum) * alpha;",
    "  lit = mix(lit, lit * 0.22 + vec3(0.10, 0.015, 0.0), rim);",
    // slight original color so the sculpted highlights remain
    "  lit = mix(lit, shade, 0.08);",
    // Premultiplied output: only the wordmark's own alpha lets fire through.
    "  gl_FragColor = vec4(clamp(lit, 0.0, 1.0) * alpha, alpha);",
    "}"
  ].join("\n");

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function fallback() {
    stop();
    ready = false;
    host.classList.remove("is-live");
  }

  function layout() {
    if (!ready || lost) return;
    var rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var hr = host.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    var w = Math.max(1, Math.round(rect.width * dpr));
    var h = Math.max(1, Math.round(rect.height * dpr));
    var limit = Math.min(1, 2000 / w, maxTex / w, maxTex / h);
    w = Math.max(1, Math.round(w * limit));
    h = Math.max(1, Math.round(h * limit));

    canvas.style.left = (rect.left - hr.left - host.clientLeft) + "px";
    canvas.style.top = (rect.top - hr.top - host.clientTop) + "px";
    canvas.style.width = rect.width + "px";
    canvas.style.height = rect.height + "px";

    if (canvas.width === w && canvas.height === h && logoT) return;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    try {
      var src = document.createElement("canvas");
      src.width = w;
      src.height = h;
      var ctx = src.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      gl.activeTexture(gl.TEXTURE0);
      if (!logoT) logoT = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, logoT);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      draw((performance.now() - t0) / 1000);
    } catch (e) {
      fallback();
    }
  }

  function draw(time) {
    if (!ready || lost) return;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniform1f(uTime, time);
    gl.uniform2f(uCanvas, canvas.width, canvas.height);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function frame(now) {
    if (!running) return;
    draw((now - t0) / 1000);
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (reduce.matches || running || !visible || document.hidden || !ready || lost) return;
    running = true;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  function initGL() {
    gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return false;
    var vs = compile(gl.VERTEX_SHADER, VS);
    var fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(prog));
      return false;
    }
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    uTime = gl.getUniformLocation(prog, "uTime");
    uCanvas = gl.getUniformLocation(prog, "uCanvas");
    gl.uniform1f(gl.getUniformLocation(prog, "uLoop"), LOOP);
    gl.uniform1i(gl.getUniformLocation(prog, "uLogo"), 0);
    gl.disable(gl.BLEND);
    return true;
  }

  function sync() {
    if (reduce.matches) {
      stop();
      host.classList.remove("is-live");
      return;
    }
    if (lost || !img.complete || !img.naturalWidth) return;
    if (!tried) {
      tried = true;
      try {
        ready = initGL();
      } catch (e) {
        ready = false;
      }
    }
    if (!ready) return;
    if (!t0) t0 = performance.now();
    layout();
    if (!ready) return;
    draw((performance.now() - t0) / 1000);
    host.classList.add("is-live");
    start();
  }

  canvas.addEventListener("webglcontextlost", function (e) {
    e.preventDefault();
    lost = true;
    fallback();
  });
  canvas.addEventListener("webglcontextrestored", function () {
    lost = false;
    tried = false;
    logoT = null;
    sync();
  });

  if (img.complete && img.naturalWidth) sync();
  img.addEventListener("load", sync);

  function relayout() {
    if (ready && !lost) layout();
  }
  window.addEventListener("resize", relayout);
  if ("ResizeObserver" in window) {
    new ResizeObserver(relayout).observe(img);
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop();
    else start();
  });
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start();
      else stop();
    }, { threshold: 0.02 });
    io.observe(host);
  }
  if (reduce.addEventListener) reduce.addEventListener("change", sync);
  else if (reduce.addListener) reduce.addListener(sync);

  window.__ffFire = {
    isRunning: function () { return running; },
    drawAt: function (sec) { draw(sec); }
  };
})();
