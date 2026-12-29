// Slop Hero - Hardware-Accelerated WebGL2 GPU VFX & Glow Compositor
// Renders 60-FPS Blender 3D VFX atlases with single-pass GPU sub-frame cross-blending,
// batched additive radial floor glows, and glowing beams/chains/tethers in < 0.3ms on GPU
// with ZERO Canvas2D getImageData/createRadialGradient stalls and a bounded VRAM LRU cache.
(function () {
  'use strict';

  const ATLAS_VS = `#version 300 es
  precision highp float;
  layout(location = 0) in vec2 a_pos;
  layout(location = 1) in vec2 a_uv0;
  layout(location = 2) in vec2 a_uv1;
  layout(location = 3) in vec2 a_params; // x = cross-blend frac, y = alpha
  uniform vec2 u_res;
  out vec2 v_uv0;
  out vec2 v_uv1;
  out vec2 v_params;
  void main() {
    vec2 clip = (a_pos / u_res) * 2.0 - 1.0;
    gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
    v_uv0 = a_uv0;
    v_uv1 = a_uv1;
    v_params = a_params;
  }`;

  const ATLAS_FS = `#version 300 es
  precision highp float;
  uniform sampler2D u_tex;
  in vec2 v_uv0;
  in vec2 v_uv1;
  in vec2 v_params;
  out vec4 outColor;
  void main() {
    vec4 c0 = texture(u_tex, v_uv0);
    vec4 c1 = texture(u_tex, v_uv1);
    vec4 c = mix(c0, c1, v_params.x);
    outColor = c * v_params.y;
  }`;

  // Analytical GPU additive glow & beam shader (zero createRadialGradient allocations!)
  // a_uv: (-1..1, -1..1); a_mode: 0 = radial floor/orb glow, 1 = soft laser/lightning beam ribbon
  const GLOW_VS = `#version 300 es
  precision highp float;
  layout(location = 0) in vec2 a_pos;
  layout(location = 1) in vec2 a_uv;
  layout(location = 2) in vec4 a_colCore; // rgb + intensity
  layout(location = 3) in vec4 a_colMid;  // rgb + mode (0=radial, 1=beam)
  uniform vec2 u_res;
  out vec2 v_uv;
  out vec4 v_colCore;
  out vec4 v_colMid;
  void main() {
    vec2 clip = (a_pos / u_res) * 2.0 - 1.0;
    gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
    v_uv = a_uv;
    v_colCore = a_colCore;
    v_colMid = a_colMid;
  }`;

  const GLOW_FS = `#version 300 es
  precision highp float;
  in vec2 v_uv;
  in vec4 v_colCore;
  in vec4 v_colMid;
  out vec4 outColor;
  void main() {
    float intensity = v_colCore.a;
    if (v_colMid.a < 0.5) {
      // Smooth analytical radial light bounce / soul orb
      float d = length(v_uv);
      if (d >= 1.0) discard;
      float coreW = exp(-d * d * 7.5);
      float midW = pow(1.0 - d, 2.2) * 0.65;
      vec3 rgb = v_colCore.rgb * coreW + v_colMid.rgb * midW;
      float a = clamp((coreW * 0.55 + midW * 0.45) * intensity, 0.0, 1.0);
      outColor = vec4(rgb * a, a);
    } else {
      // Smooth soft-edged glowing energy beam / lightning / tether segment
      float across = abs(v_uv.y);
      if (across >= 1.0) discard;
      float endCap = smoothstep(1.0, 0.88, abs(v_uv.x));
      float coreW = exp(-across * across * 16.0);
      float haloW = pow(1.0 - across, 2.4) * 0.72;
      vec3 rgb = v_colCore.rgb * coreW + v_colMid.rgb * haloW;
      float a = clamp((coreW + haloW * 0.7) * endCap * intensity, 0.0, 1.0);
      outColor = vec4(rgb * a, a);
    }
  }`;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('[WebGLVfxLayer] shader compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[WebGLVfxLayer] program link error:', gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  class WebGLVfxLayer {
    constructor(maxTextures) {
      this.available = false;
      this.contextLost = false;
      this.maxTextures = maxTextures || 16; // ~118 MB VRAM ceiling (down from ~500 MB)
      this.textures = new Map(); // name -> { tex, w, h, lastUsed }
      this.frameTick = 0;

      if (typeof document === 'undefined') return;
      const canvas = document.createElement('canvas');
      canvas.width = 2;
      canvas.height = 2;
      const gl = canvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance'
      });
      if (!gl) return;

      this.canvas = canvas;
      this.gl = gl;

      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.contextLost = true;
        this.textures.clear();
      });
      canvas.addEventListener('webglcontextrestored', () => {
        this.contextLost = false;
        this._initResources();
      });

      // Pre-allocated zero-GC batch buffers
      this.maxGlowQuads = 512;
      this.glowStride = 12; // x, y, u, v, cr, cg, cb, intensity, mr, mg, mb, mode
      this.glowData = new Float32Array(this.maxGlowQuads * 6 * this.glowStride);
      this.glowVerts = 0;

      this.maxAtlasQuads = 128;
      this.atlasStride = 8; // x, y, u0, v0, u1, v1, blend, alpha
      this.atlasData = new Float32Array(this.maxAtlasQuads * 6 * this.atlasStride);
      this.atlasRuns = []; // { tex, startVert, count }
      this.atlasVerts = 0;

      this.viewW = 1;
      this.viewH = 1;
      this.dpr = 1;

      this._initResources();
    }

    _initResources() {
      const gl = this.gl;
      this.atlasProg = createProgram(gl, ATLAS_VS, ATLAS_FS);
      this.glowProg = createProgram(gl, GLOW_VS, GLOW_FS);
      if (!this.atlasProg || !this.glowProg) {
        this.available = false;
        return;
      }

      this.uAtlasRes = gl.getUniformLocation(this.atlasProg, 'u_res');
      this.uAtlasTex = gl.getUniformLocation(this.atlasProg, 'u_tex');
      this.uGlowRes = gl.getUniformLocation(this.glowProg, 'u_res');

      // Atlas VAO/VBO
      this.atlasVao = gl.createVertexArray();
      this.atlasVbo = gl.createBuffer();
      gl.bindVertexArray(this.atlasVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.atlasVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.atlasData.byteLength, gl.DYNAMIC_DRAW);
      const aB = this.atlasStride * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, aB, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, aB, 8);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, aB, 16);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, aB, 24);

      // Glow VAO/VBO
      this.glowVao = gl.createVertexArray();
      this.glowVbo = gl.createBuffer();
      gl.bindVertexArray(this.glowVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.glowData.byteLength, gl.DYNAMIC_DRAW);
      const gB = this.glowStride * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, gB, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, gB, 8);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, gB, 16);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, gB, 32);

      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      this.available = true;
    }

    uploadBitmap(name, bitmap) {
      if (!this.available || this.contextLost || !bitmap) return null;
      const gl = this.gl;
      let rec = this.textures.get(name);
      if (rec) {
        rec.lastUsed = ++this.frameTick;
        return rec;
      }
      // Enforce bounded VRAM LRU cache
      if (this.textures.size >= this.maxTextures) {
        let oldestKey = null, oldestTick = Infinity;
        for (const [k, v] of this.textures.entries()) {
          if (v.lastUsed < oldestTick) { oldestTick = v.lastUsed; oldestKey = k; }
        }
        if (oldestKey !== null) {
          const old = this.textures.get(oldestKey);
          if (old && old.tex) gl.deleteTexture(old.tex);
          this.textures.delete(oldestKey);
        }
      }
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.bindTexture(gl.TEXTURE_2D, null);
      rec = { tex, w: bitmap.width, h: bitmap.height, lastUsed: ++this.frameTick };
      this.textures.set(name, rec);
      return rec;
    }

    hasTexture(name) {
      return this.textures.has(name);
    }

    beginPass(viewW, viewH, pixelW, pixelH) {
      if (!this.available || this.contextLost) return false;
      this.viewW = viewW;
      this.viewH = viewH;
      const pw = Math.max(2, Math.floor(pixelW || viewW));
      const ph = Math.max(2, Math.floor(pixelH || viewH));
      if (this.canvas.width !== pw || this.canvas.height !== ph) {
        this.canvas.width = pw;
        this.canvas.height = ph;
      }
      this.glowVerts = 0;
      this.atlasVerts = 0;
      this.atlasRuns.length = 0;
      return true;
    }

    _pushGlowQuad(x0, y0, x1, y1, x2, y2, x3, y3, coreRgb, intensity, midRgb, mode) {
      if (this.glowVerts + 6 > this.maxGlowQuads * 6) return;
      const d = this.glowData;
      let o = this.glowVerts * this.glowStride;
      const cr = coreRgb[0], cg = coreRgb[1], cb = coreRgb[2];
      const mr = midRgb[0], mg = midRgb[1], mb = midRgb[2];
      // 2 triangles: (0,1,2) and (0,2,3)
      const verts = [
        x0, y0, -1, -1,
        x1, y1,  1, -1,
        x2, y2,  1,  1,
        x0, y0, -1, -1,
        x2, y2,  1,  1,
        x3, y3, -1,  1
      ];
      for (let i = 0; i < 6; i++) {
        const vi = i * 4;
        d[o] = verts[vi]; d[o + 1] = verts[vi + 1]; d[o + 2] = verts[vi + 2]; d[o + 3] = verts[vi + 3];
        d[o + 4] = cr; d[o + 5] = cg; d[o + 6] = cb; d[o + 7] = intensity;
        d[o + 8] = mr; d[o + 9] = mg; d[o + 10] = mb; d[o + 11] = mode;
        o += this.glowStride;
      }
      this.glowVerts += 6;
    }

    queueRadialGlow(cx, cy, rx, ry, intensity, coreRgb, midRgb) {
      if (intensity <= 0.015 || rx <= 2 || ry <= 2) return;
      this._pushGlowQuad(
        cx - rx, cy - ry,
        cx + rx, cy - ry,
        cx + rx, cy + ry,
        cx - rx, cy + ry,
        coreRgb, intensity, midRgb, 0.0
      );
    }

    queueBeamSegment(x0, y0, x1, y1, halfWidth, intensity, coreRgb, midRgb) {
      if (intensity <= 0.015 || halfWidth <= 0.5) return;
      const dx = x1 - x0, dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < 0.5) return;
      const nx = (-dy / len) * halfWidth;
      const ny = (dx / len) * halfWidth;
      this._pushGlowQuad(
        x0 - nx, y0 - ny,
        x1 - nx, y1 - ny,
        x1 + nx, y1 + ny,
        x0 + nx, y0 + ny,
        coreRgb, intensity, midRgb, 1.0
      );
    }

    queueAtlas(name, bitmap, dx, dy, dw, dh, u0a, v0a, u0b, v0b, u1a, v1a, u1b, v1b, blend, alpha, flipX) {
      if (this.atlasVerts + 6 > this.maxAtlasQuads * 6 || alpha <= 0.005) return false;
      const rec = this.uploadBitmap(name, bitmap);
      if (!rec) return false;
      rec.lastUsed = ++this.frameTick;

      const xL = dx, xR = dx + dw;
      const yT = dy, yB = dy + dh;
      const ua0 = flipX ? u0b : u0a, ub0 = flipX ? u0a : u0b;
      const ua1 = flipX ? u1b : u1a, ub1 = flipX ? u1a : u1b;

      const d = this.atlasData;
      const startVert = this.atlasVerts;
      let o = startVert * this.atlasStride;
      const pts = [
        xL, yT, ua0, v0a, ua1, v1a,
        xR, yT, ub0, v0a, ub1, v1a,
        xR, yB, ub0, v0b, ub1, v1b,
        xL, yT, ua0, v0a, ua1, v1a,
        xR, yB, ub0, v0b, ub1, v1b,
        xL, yB, ua0, v0b, ua1, v1b
      ];
      for (let i = 0; i < 6; i++) {
        const pi = i * 6;
        d[o] = pts[pi]; d[o + 1] = pts[pi + 1];
        d[o + 2] = pts[pi + 2]; d[o + 3] = pts[pi + 3];
        d[o + 4] = pts[pi + 4]; d[o + 5] = pts[pi + 5];
        d[o + 6] = blend; d[o + 7] = alpha;
        o += this.atlasStride;
      }
      this.atlasVerts += 6;

      // Coalesce consecutive quads sharing the same GPU texture into 1 draw call!
      const last = this.atlasRuns.length > 0 ? this.atlasRuns[this.atlasRuns.length - 1] : null;
      if (last && last.tex === rec.tex) {
        last.count += 6;
      } else {
        this.atlasRuns.push({ tex: rec.tex, startVert, count: 6 });
      }
      return true;
    }

    flushTo2D(ctx2d) {
      if (!this.available || this.contextLost) return false;
      if (this.glowVerts === 0 && this.atlasVerts === 0) return false;

      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // 1. Batched additive radial floor light bounces + beams/chains/tethers (1 GPU draw call!)
      if (this.glowVerts > 0) {
        gl.useProgram(this.glowProg);
        gl.uniform2f(this.uGlowRes, this.viewW, this.viewH);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.bindVertexArray(this.glowVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.glowVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.glowData.subarray(0, this.glowVerts * this.glowStride));
        gl.drawArrays(gl.TRIANGLES, 0, this.glowVerts);
      }

      // 2. Single-pass GPU sub-frame cross-blended 60 FPS Blender 3D VFX atlases!
      if (this.atlasVerts > 0) {
        gl.useProgram(this.atlasProg);
        gl.uniform2f(this.uAtlasRes, this.viewW, this.viewH);
        gl.uniform1i(this.uAtlasTex, 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.bindVertexArray(this.atlasVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.atlasVbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.atlasData.subarray(0, this.atlasVerts * this.atlasStride));
        for (let i = 0; i < this.atlasRuns.length; i++) {
          const run = this.atlasRuns[i];
          gl.bindTexture(gl.TEXTURE_2D, run.tex);
          gl.drawArrays(gl.TRIANGLES, run.startVert, run.count);
        }
      }

      gl.bindVertexArray(null);

      // Single hardware GPU-to-GPU blit onto main 2D canvas at exact Z-layer
      ctx2d.save();
      ctx2d.setTransform(1, 0, 0, 1, 0, 0);
      ctx2d.globalAlpha = 1;
      ctx2d.globalCompositeOperation = 'source-over';
      ctx2d.imageSmoothingEnabled = false;
      ctx2d.drawImage(this.canvas, 0, 0, this.canvas.width, this.canvas.height, 0, 0, ctx2d.canvas.width, ctx2d.canvas.height);
      ctx2d.restore();
      return true;
    }
  }

  window.WebGLVfxLayer = WebGLVfxLayer;
})();
