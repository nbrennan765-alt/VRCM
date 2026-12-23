// ============================================================
// bootxr.js — INSTANT VR LOADING SCREEN for the Meta Quest Store app (0.8)
// Meta rule VRC.Quest.Performance.3: the app must show head-tracked graphics in the headset
// within 4 seconds of launch, or a loading indicator in VR.
// So when the Store app opens (start_url has ?pwa=1), this tiny plain script goes into VR straight
// away — before the big game files have downloaded — and shows a VRCM panel with a moving loading
// bar. When main.js is ready it takes over the same VR session (and the same WebGL context).
// Normal web pages (no ?pwa=1) don't do any of this.
// ============================================================
(function () {
  'use strict';
  var q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  if (q.get('pwa') !== '1' || !navigator.xr || !navigator.xr.requestSession) return;

  // the game's own canvas + WebGL context (main.js hands them to three.js, so nothing is made twice)
  var canvas = document.createElement('canvas');
  var gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, stencil: true, premultipliedAlpha: true, preserveDrawingBuffer: false, xrCompatible: true });
  if (!gl) return;

  var B = window.__boot = { canvas: canvas, gl: gl, session: null, failed: null, stopped: false, progress: 0 };
  B.ready = navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }).then(function (session) {
    B.session = session;
    session.addEventListener('end', function () { B.stopped = true; });
    return start(session).then(function () { return session; });
  }).catch(function (e) { B.failed = e || new Error('no VR'); return null; });

  // ---------- drawing ----------
  function start(session) {
    var useLayers = session.renderState.layers !== undefined && typeof XRWebGLBinding !== 'undefined';
    var binding = null, layer = null, base = null, fbo = null;
    if (useLayers) {   // (the same kind of layer three.js uses, so the hand-over is smooth)
      binding = new XRWebGLBinding(session, gl);
      layer = binding.createProjectionLayer({ colorFormat: gl.RGBA8, depthFormat: 0, scaleFactor: 1 });
      session.updateRenderState({ layers: [layer] });
      fbo = gl.createFramebuffer();
    } else {
      base = new XRWebGLLayer(session, gl, { antialias: true, alpha: false, depth: false, stencil: false });
      session.updateRenderState({ baseLayer: base });
    }
    // the panel picture (VRCM + "Loading…" + a moving bar), redrawn a few times a second
    var pc = document.createElement('canvas'); pc.width = 1024; pc.height = 512;
    var p = pc.getContext('2d');
    function paint(t) {
      var g = p.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#13265c'); g.addColorStop(1, '#070d24');
      p.fillStyle = g; p.fillRect(0, 0, 1024, 512);
      p.fillStyle = '#facc15'; p.fillRect(0, 0, 1024, 10);
      p.textAlign = 'center'; p.textBaseline = 'middle';
      p.fillStyle = '#ffffff'; p.font = '900 150px sans-serif'; p.fillText('VRCM', 512, 170);
      p.fillStyle = '#93c5fd'; p.font = '700 40px sans-serif'; p.fillText('Virtual Reality Career Mode', 512, 270);
      var dots = '...'.slice(0, 1 + Math.floor(t * 2) % 3);
      p.fillStyle = '#e0e7ff'; p.font = '800 48px sans-serif'; p.fillText('Loading' + dots, 512, 350);
      // bar: real progress if the game reports it, plus a moving shine so it never looks frozen
      var x0 = 162, w = 700, y = 410, h = 30, prog = Math.max(0.06, Math.min(1, B.progress || 0));
      p.fillStyle = 'rgba(255,255,255,0.12)'; p.fillRect(x0, y, w, h);
      p.fillStyle = '#facc15'; p.fillRect(x0, y, w * prog, h);
      var sx = x0 + ((t * 0.6) % 1) * (w + 160) - 160;
      var sg = p.createLinearGradient(sx, 0, sx + 160, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.45)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      p.save(); p.beginPath(); p.rect(x0, y, w, h); p.clip(); p.fillStyle = sg; p.fillRect(sx, y, 160, h); p.restore();
    }
    var vs = '#version 300 es\nin vec2 a;uniform mat4 m;out vec2 uv;void main(){uv=vec2(a.x*0.5+0.5,0.5-a.y*0.5);gl_Position=m*vec4(a,0.0,1.0);}';
    var fs = '#version 300 es\nprecision mediump float;in vec2 uv;uniform sampler2D t;uniform float k;out vec4 o;void main(){vec4 c=texture(t,uv);o=vec4(c.rgb*k,1.0);}';
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
    var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var aLoc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(aLoc); gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    var tex = gl.createTexture();
    var mLoc = gl.getUniformLocation(prog, 'm'), tLoc = gl.getUniformLocation(prog, 't'), kLoc = gl.getUniformLocation(prog, 'k');

    // 4x4 matrix helpers (column-major, like WebXR)
    function mul(a, b) { var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) { var s = 0; for (var i = 0; i < 4; i++) s += a[i * 4 + r] * b[c * 4 + i]; o[c * 4 + r] = s; } return o; }
    var model = null, t0 = performance.now(), lastPaint = -1;

    return session.requestReferenceSpace('local-floor').catch(function () { return session.requestReferenceSpace('local'); }).then(function (space) {
      function frame(time, xrFrame) {
        if (B.stopped) return;
        session.requestAnimationFrame(frame);
        var pose = xrFrame.getViewerPose(space); if (!pose) return;
        var t = (performance.now() - t0) / 1000;
        // put the panel 2.2 m in front of where you first looked, at eye height, facing you
        if (!model) {
          var hp = pose.transform.position, o = pose.transform.orientation;
          var fx = -2 * (o.x * o.z + o.w * o.y), fz = -(1 - 2 * (o.x * o.x + o.y * o.y));
          var fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
          var yaw = Math.atan2(-fx, -fz), cx = hp.x + fx * 2.2, cz = hp.z + fz * 2.2, cy = Math.max(1.2, hp.y);
          var sx = 1.1, sy = 0.55, c = Math.cos(yaw), s = Math.sin(yaw);
          model = new Float32Array([c * sx, 0, -s * sx, 0, 0, sy, 0, 0, s, 0, c, 0, cx, cy, cz, 1]);
        }
        if (Math.floor(t * 12) !== lastPaint) {   // ~12 times a second is plenty
          lastPaint = Math.floor(t * 12); paint(t);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pc);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        }
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST);
        gl.useProgram(prog); gl.bindVertexArray(vao);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(tLoc, 0);
        gl.uniform1f(kLoc, Math.min(1, t * 3));   // fade in
        for (var i = 0; i < pose.views.length; i++) {
          var view = pose.views[i], vp;
          if (layer) {
            var sub = binding.getViewSubImage(layer, view);
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sub.colorTexture, 0);
            vp = sub.viewport;
          } else { gl.bindFramebuffer(gl.FRAMEBUFFER, base.framebuffer); vp = base.getViewport(view); }
          gl.viewport(vp.x, vp.y, vp.width, vp.height); gl.scissor(vp.x, vp.y, vp.width, vp.height);
          gl.clearColor(0.02, 0.03, 0.08, 1); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.uniformMatrix4fv(mLoc, false, mul(mul(view.projectionMatrix, view.transform.inverse.matrix), model));
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (layer) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
      }
      session.requestAnimationFrame(frame);
      // main.js calls this when the game is ready to take over the session
      B.stop = function () {
        B.stopped = true;
        try { gl.deleteProgram(prog); gl.deleteBuffer(buf); gl.deleteVertexArray(vao); gl.deleteTexture(tex); if (fbo) gl.deleteFramebuffer(fbo); } catch (e) { /* ignore */ }
      };
    });
  }
})();
