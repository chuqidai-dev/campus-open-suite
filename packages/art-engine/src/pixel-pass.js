import {
  WebGLRenderTarget,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  Matrix4,
  Color,
  DepthTexture,
  OrthographicCamera,
  NearestFilter,
  LinearFilter,
  HalfFloatType,
  UnsignedByteType,
  UnsignedIntType,
} from '../../../vendor/three/build/three.module.js';
import { Pass, FullScreenQuad } from '../../../vendor/three/examples/jsm/postprocessing/Pass.js';
import { computeTargetMsaaSamples } from './campus-power-governor.js';

/**
 * 北航校园 · 三档画质自适应后处理管线（普通 / 优质 / 极致 HD-2D）
 * - 普通（normal）：关闭深度描边与重型特效，单采样高速 ACES 调色直出，流畅省电；
 * - 优质（high，默认）：保持原 24-bit 深度 1px 光影固有色描边 + ACES 调色，零改动；
 * - 极致（ultra，HD-2D 精细渲染）：
 * ① 1/4 分辨率双通道柔和辉光（Warm Golden Bloom / Halation）；
 * ② 24-bit 深度接触环境光遮蔽（Screen-Space Depth Contact AO，冷蓝天光凹角立体感）；
 * ③ 深度 + 纵轴双因子微缩移轴景深（HD-2D Tilt-Shift Depth of Field，中央清晰、远近柔和虚化）；
 * ④ 柔和斜射天光散射雾韵 + 暖亮冷暗电影级色彩分级 + 精致微缩暗角。
*/

export const ART_STYLE_PRESETS = {
  hd: {
    label: '高清低模',
    usePass: true,
    lightingMood: 'ghibli',
  },
};

export class CampusPixelPass extends Pass {
  constructor(_unusedPixelSize, scene, camera) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.renderToScreen = true;

    this._cssSize = new Vector2(1, 1);
    this._dpr = 1;
    this._buf = new Vector2(1, 1);
    this.lastWorldPerCell = 0.04;
    this.lastSceneCalls = 0;
    this.lastSceneTris = 0;
    this.qualityTier = 'high'; // 'normal' | 'high' | 'ultra'
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    const isDesktopWechat = /WindowsWechat|MacWechat|WeChatWin|WeChatMac/i.test(ua);
    this._isTouch = (typeof window !== 'undefined') && !isDesktopWechat && !!(
      window.matchMedia?.('(pointer: coarse)')?.matches ||
      ('ontouchstart' in window) ||
      /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony|HMOS/i.test(ua)
    );
    let forceSafeRender = false;
    try {
      forceSafeRender = typeof location !== 'undefined' && new URLSearchParams(location.search).get('safe_render') === '1';
    } catch {}
    this._forceSafeRender = forceSafeRender;
    this._maxSamples = -1;
    this._msaaVerified = false;
    this._rtVerified = false;
    this._directFallback = false;
    this._liteGradeMode = false;
    this._emergencyNoShadow = false;
    this._screenVerified = false;
    this._screenCheckAfter = 0;
    this._healLog = [];
    this._probePx = new Uint8Array(4);
    this._capsKey = '';
    this.onFallbackChange = null;
    this.fxaaEnabled = true;
    this.fxaaSubpix = 0.55;
    this.powerSaveMode = false;
    this._lowGpu = false;
    this._reliefLevel = 0;
    this._autoLiteGrade = false;
    this._supportsHalfFloat = !this._isTouch;
    this.aerialStableMode = false;
    // 当前校区有效描边边界（minX, maxX, minZ, maxZ）：仅对校外城市灰模背景板关闭非 MSAA 描边，
    // 默认学院路边界，切校区或开源新校园时由 main.js 动态同步，彻底解决杭州/沙河/白马湖大半区域误判背景板丢描边！
    this.campusOutlineRect = new Vector4(-165.2, 508.7, -671.7, 107.7);
    this.campusOutlineRect2 = new Vector4(1e9, -1e9, 1e9, -1e9);

    const initRtType = this._isTouch ? UnsignedByteType : HalfFloatType;
    this._rt = new WebGLRenderTarget(1, 1);
    this._rt.texture.type = initRtType;
    this._rt.texture.minFilter = NearestFilter;
    this._rt.texture.magFilter = NearestFilter;
    this._rt.texture.generateMipmaps = false;
    // 24-bit 硬件深度缓冲（UnsignedIntType）：高清全分辨率下达 0.1mm 精度，杜绝极细描边深度量化条纹
    this._rt.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
    this._rt.depthTexture.minFilter = NearestFilter;
    this._rt.depthTexture.magFilter = NearestFilter;

    // 描边后轻量化 FXAA 3.11 中间缓冲（消除 1px 深度描边阶梯爬行与极细护栏/树叶残余亚像素闪动）
    this._fxaaRT = new WebGLRenderTarget(1, 1, {
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    // 极致 HD-2D 专用 1/4 分辨率柔和辉光双缓冲（仅 ultra 渲染，零开销于 normal/high）
    this._bloomA = new WebGLRenderTarget(1, 1, {
      type: initRtType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this._bloomB = new WebGLRenderTarget(1, 1, {
      type: initRtType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this._bloomPrefilterMat = this._createBloomPrefilterMaterial();
    this._bloomPrefilterQuad = new FullScreenQuad(this._bloomPrefilterMat);
    this._bloomBlurMat = this._createBloomBlurMaterial();
    this._bloomBlurQuad = new FullScreenQuad(this._bloomBlurMat);

    this._gradeMat = this._createGradeMaterial();
    this._gradeQuad = new FullScreenQuad(this._gradeMat);
    this._liteGradeMat = this._createLiteGradeMaterial();
    this._liteGradeQuad = new FullScreenQuad(this._liteGradeMat);
    this._fxaaMat = this._createFxaaMaterial();
    this._fxaaQuad = new FullScreenQuad(this._fxaaMat);

    this.grade = {
      enabled: true,
      exposureScale: 0.80,
      edges: true,
      darkEdge: 0.58,
      darkEdgeFoliage: 0.66,
      hiEdge: 1.26,
      fog: [160, 620, 0.06],
    };
    this.hd2d = {
      enabled: false,
      bloomStrength: 0.38,
      bloomThreshold: 0.66,
      dofStrength: 0.22,
      aoStrength: 0.90,
      vignette: 0.13,
      sunGlow: 0.20,
      outlineScale: 0.16,
      warmSplit: new Color(1.045, 1.015, 0.955),
      coolSplit: new Color(0.905, 0.962, 1.080),
    };
    this.sunDir = new Vector3(110, 148, 82).normalize();
    this.fogColor = new Color(0xd4eeff);
    this.focusDepth = 340;
    this.timeMood = new Vector3(1.0, 0.0, 0.0); // (day, sunset, night)
    this.interiorMode = false;
  }

  _probeMsaaDepthBlit(gl, samples) {
    if (!gl || samples < 2) return false;
    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const prevRbo = gl.getParameter(gl.RENDERBUFFER_BINDING);
    const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
    const prevClearCol = gl.getParameter(gl.COLOR_CLEAR_VALUE);
    const prevClearDep = gl.getParameter(gl.DEPTH_CLEAR_VALUE);
    const prevScissor = gl.isEnabled(gl.SCISSOR_TEST);
    const prevVp = gl.getParameter(gl.VIEWPORT);
    let msFbo = null, msCol = null, msDep = null, resFbo = null, resCol = null, resDep = null;
    let ok = false;
    try {
      while (gl.getError() !== gl.NO_ERROR) {}
      if (prevScissor) gl.disable(gl.SCISSOR_TEST);
      const sz = 16;
      msFbo = gl.createFramebuffer();
      msCol = gl.createRenderbuffer();
      msDep = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
      gl.bindRenderbuffer(gl.RENDERBUFFER, msCol);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, sz, sz);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msCol);
      gl.bindRenderbuffer(gl.RENDERBUFFER, msDep);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, sz, sz);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msDep);
      const st1 = gl.checkFramebufferStatus(gl.FRAMEBUFFER);

      resFbo = gl.createFramebuffer();
      resCol = gl.createTexture();
      resDep = gl.createTexture();
      gl.bindFramebuffer(gl.FRAMEBUFFER, resFbo);
      gl.bindTexture(gl.TEXTURE_2D, resCol);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, sz, sz, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, resCol, 0);
      gl.bindTexture(gl.TEXTURE_2D, resDep);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, sz, sz, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, resDep, 0);
      const st2 = gl.checkFramebufferStatus(gl.FRAMEBUFFER);

      if (st1 === gl.FRAMEBUFFER_COMPLETE && st2 === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
        gl.viewport(0, 0, sz, sz);
        gl.clearColor(0.5, 0.25, 0.75, 1.0);
        gl.clearDepth(0.5);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msFbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resFbo);
        gl.blitFramebuffer(0, 0, sz, sz, 0, 0, sz, sz, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        const blitErr = gl.getError();
        if (blitErr === gl.NO_ERROR) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, resFbo);
          const px = new Float32Array(4);
          gl.readPixels(8, 8, 1, 1, gl.RGBA, gl.FLOAT, px);
          const readErr = gl.getError();
          ok = (readErr === gl.NO_ERROR) && px[0] > 0.30 && px[0] < 0.70 && px[2] > 0.55;
        }
      }
    } catch {
      ok = false;
    } finally {
      try {
        if (msFbo) gl.deleteFramebuffer(msFbo);
        if (resFbo) gl.deleteFramebuffer(resFbo);
        if (msCol) gl.deleteRenderbuffer(msCol);
        if (msDep) gl.deleteRenderbuffer(msDep);
        if (resCol) gl.deleteTexture(resCol);
        if (resDep) gl.deleteTexture(resDep);
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo || null);
        gl.bindRenderbuffer(gl.RENDERBUFFER, prevRbo || null);
        gl.bindTexture(gl.TEXTURE_2D, prevTex || null);
        if (prevVp && prevVp.length === 4) gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
        if (prevClearCol && prevClearCol.length === 4) gl.clearColor(prevClearCol[0], prevClearCol[1], prevClearCol[2], prevClearCol[3]);
        if (typeof prevClearDep === 'number') gl.clearDepth(prevClearDep);
        if (prevScissor) gl.enable(gl.SCISSOR_TEST);
        while (gl.getError() !== gl.NO_ERROR) {}
      } catch {}
    }
    return ok;
  }

  _probeFbo(gl, useHalfFloat) {
    if (!gl) return false;
    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
    const prevClearCol = gl.getParameter(gl.COLOR_CLEAR_VALUE);
    const prevClearDep = gl.getParameter(gl.DEPTH_CLEAR_VALUE);
    const prevScissor = gl.isEnabled(gl.SCISSOR_TEST);
    const prevVp = gl.getParameter(gl.VIEWPORT);
    let fbo = null, col = null, dep = null;
    let ok = false;
    try {
      while (gl.getError() !== gl.NO_ERROR) {}
      if (prevScissor) gl.disable(gl.SCISSOR_TEST);
      const sz = 8;
      fbo = gl.createFramebuffer();
      col = gl.createTexture();
      dep = gl.createTexture();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.bindTexture(gl.TEXTURE_2D, col);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      if (useHalfFloat) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, sz, sz, 0, gl.RGBA, gl.HALF_FLOAT, null);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, sz, sz, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, col, 0);
      gl.bindTexture(gl.TEXTURE_2D, dep);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, sz, sz, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dep, 0);
      const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (st === gl.FRAMEBUFFER_COMPLETE && gl.getError() === gl.NO_ERROR) {
        gl.viewport(0, 0, sz, sz);
        gl.clearColor(0.5, 0.25, 0.75, 1.0);
        gl.clearDepth(0.5);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        if (gl.getError() === gl.NO_ERROR) {
          if (useHalfFloat) {
            const px = new Float32Array(4);
            gl.readPixels(4, 4, 1, 1, gl.RGBA, gl.FLOAT, px);
            ok = (gl.getError() === gl.NO_ERROR) && px[0] > 0.30 && px[0] < 0.70 && px[2] > 0.55;
          } else {
            const px = new Uint8Array(4);
            gl.readPixels(4, 4, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            ok = (gl.getError() === gl.NO_ERROR) && px[0] > 90 && px[0] < 165 && px[2] > 150;
          }
        }
      }
    } catch {
      ok = false;
    } finally {
      try {
        if (fbo) gl.deleteFramebuffer(fbo);
        if (col) gl.deleteTexture(col);
        if (dep) gl.deleteTexture(dep);
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo || null);
        gl.bindTexture(gl.TEXTURE_2D, prevTex || null);
        if (prevVp && prevVp.length === 4) gl.viewport(prevVp[0], prevVp[1], prevVp[2], prevVp[3]);
        if (prevClearCol && prevClearCol.length === 4) gl.clearColor(prevClearCol[0], prevClearCol[1], prevClearCol[2], prevClearCol[3]);
        if (typeof prevClearDep === 'number') gl.clearDepth(prevClearDep);
        if (prevScissor) gl.enable(gl.SCISSOR_TEST);
        while (gl.getError() !== gl.NO_ERROR) {}
      } catch {}
    }
    return ok;
  }

  _downgradeRtToUint8() {
    let changed = false;
    if (this._rt.texture.type !== UnsignedByteType) {
      this._rt.texture.type = UnsignedByteType;
      this._rt.dispose();
      changed = true;
    }
    if (this._bloomA.texture.type !== UnsignedByteType) {
      this._bloomA.texture.type = UnsignedByteType;
      this._bloomA.dispose();
      changed = true;
    }
    if (this._bloomB.texture.type !== UnsignedByteType) {
      this._bloomB.texture.type = UnsignedByteType;
      this._bloomB.dispose();
      changed = true;
    }
    if (changed) this._resize();
    return changed;
  }

  resetVerification(clearCache = false) {
    this._rtVerified = false;
    this._screenVerified = false;
    this._screenCheckAfter = 0;
    this._msaaVerified = (this._rt.samples === 0);
    if (clearCache && CampusPixelPass._capsCache) {
      CampusPixelPass._capsCache.clear();
    }
  }

  _notifyFallbackChange(reason = '') {
    if (reason && this._healLog.length < 16) {
      this._healLog.push(reason);
    }
    if (this._capsKey && CampusPixelPass._capsCache?.has(this._capsKey)) {
      const entry = CampusPixelPass._capsCache.get(this._capsKey);
      if (entry) {
        if (this._directFallback) entry.directFallback = true;
        if (this._liteGradeMode) entry.liteGrade = true;
        if (!this.fxaaEnabled && this.qualityTier !== 'normal') entry.fxaaDisabled = true;
        if (this._rt.texture.type === UnsignedByteType) entry.canHalfFloat = false;
      }
    }
    if (typeof this.onFallbackChange === 'function') {
      try {
        this.onFallbackChange({
          directFallback: this._directFallback,
          liteGrade: this._liteGradeMode,
          fxaaEnabled: this.fxaaEnabled,
          emergencyNoShadow: this._emergencyNoShadow,
          rtType: this._rt.texture.type,
          reason,
        });
      } catch {}
    }
  }

  _isMaterialProgramValid(renderer, mat) {
    if (!renderer || !mat) return true;
    try {
      const gl = renderer.getContext();
      if (!gl || gl.isContextLost()) return true;
      const props = renderer.properties?.get?.(mat);
      if (!props) return true;
      if (props.currentProgram?.program) {
        if (!gl.getProgramParameter(props.currentProgram.program, gl.LINK_STATUS)) return false;
      }
      if (props.programs && typeof props.programs.values === 'function') {
        for (const p of props.programs.values()) {
          if (p?.program && !gl.getProgramParameter(p.program, gl.LINK_STATUS)) return false;
        }
      }
    } catch {}
    return true;
  }

  _isFramebufferSolidBlack(gl, width, height) {
    if (!gl || width < 32 || height < 32) return false;
    try {
      if (gl.isContextLost && gl.isContextLost()) return false;
      const px = this._probePx;
      // 9 点分布式 1×1 抽样：正常画面第 1 点（屏幕中心）即立刻短路返回 false，耗时 <0.05ms；仅 9 点全纯黑（R,G,B ≤ 2）才判定黑屏触发自愈！
      const pts = _SCREEN_PROBE_PTS;
      for (let i = 0; i < pts.length; i++) {
        const x = Math.min(width - 1, Math.max(0, Math.floor(width * pts[i][0])));
        const y = Math.min(height - 1, Math.max(0, Math.floor(height * pts[i][1])));
        gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (gl.getError() !== gl.NO_ERROR) return false;
        if (px[0] > 2 || px[1] > 2 || px[2] > 2) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  configureRenderer(renderer) {
    if (!renderer || !renderer.capabilities) return;
    this._renderer = renderer;
    let safeMax = 0;
    this._directFallback = false;
    this._liteGradeMode = false;
    this._rtVerified = false;
    this._screenVerified = false;
    this._screenCheckAfter = 0;
    if (this._forceSafeRender) {
      this._directFallback = true;
      this._maxSamples = 0;
      this._syncMsaaSamples();
      this._notifyFallbackChange('url_safe_render');
      return;
    }
    try {
      const gl = renderer.getContext();
      const isWebGL2 = !!renderer.capabilities.isWebGL2;
      // 严防手机黑屏（5 级自愈）：
      // 1) 移动端（含鸿蒙/微信）默认直接采用全设备 100% 核心兼容且零 NaN 传播的 RGBA8 (UnsignedByteType)，
      //    桌面端需具备 EXT_color_buffer_float 且通过 readPixels 实测回读探针才启用 RGBA16F；
      // 2) 若连 RGBA8+DepthTexture FBO 都不通过 readPixels 探针，立即启用直出渲染兜底（_directFallback）；
      // 3) 仅桌面端且无 WEBGL_multisampled_render_to_texture、支持 RGBA16F 且通过 16×16 MSAA+Depth Blit 像素探针后才启用 MSAA；
      // 4) 首帧/第 3 帧/第 15 帧在屏幕帧缓冲实测 9 点像素回读 + 着色器 LINK_STATUS，捕获任何静默黑屏当帧降级自愈！
      const hasMsaaRtt = !!(gl && gl.getExtension && gl.getExtension('WEBGL_multisampled_render_to_texture'));
      const hasColorBufFloat = !!(gl && gl.getExtension && gl.getExtension('EXT_color_buffer_float'));
      const hwMax = renderer.capabilities.maxSamples || 0;
      const cacheKey = `${isWebGL2 ? 2 : 1}|${this._isTouch ? 1 : 0}|${hasMsaaRtt ? 1 : 0}|${hasColorBufFloat ? 1 : 0}|${hwMax}`;
      this._capsKey = cacheKey;
      const cached = CampusPixelPass._capsCache?.get(cacheKey);
      if (cached) {
        this._supportsHalfFloat = !!cached.canHalfFloat;
        if (cached.directFallback) this._directFallback = true;
        else if (!cached.canHalfFloat) this._downgradeRtToUint8();
        if (cached.liteGrade) this._liteGradeMode = true;
        if (cached.fxaaDisabled) this.fxaaEnabled = false;
        if (cached.screenVerified) this._screenVerified = true;
        safeMax = cached.safeMax;
      } else {
        const canHalfFloat = !this._isTouch && isWebGL2 && hasColorBufFloat && this._probeFbo(gl, true);
        this._supportsHalfFloat = canHalfFloat;
        if (!canHalfFloat) {
          if (isWebGL2 && this._probeFbo(gl, false)) {
            this._downgradeRtToUint8();
          } else {
            this._directFallback = true;
          }
        }
        if (!this._directFallback && canHalfFloat && isWebGL2 && !this._isTouch && !hasMsaaRtt && hasColorBufFloat && gl) {
          let f16Max = 0;
          if (typeof gl.getInternalformatParameter === 'function' && gl.RGBA16F && gl.SAMPLES) {
            const list = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
            if (list && list.length) {
              for (let i = 0; i < list.length; i++) if (list[i] > f16Max) f16Max = list[i];
            }
          }
          const cand = Math.min(hwMax, f16Max, 4);
          if (cand >= 4 && this._probeMsaaDepthBlit(gl, 4)) safeMax = 4;
          else if (cand >= 2 && this._probeMsaaDepthBlit(gl, 2)) safeMax = 2;
        }
        if (!CampusPixelPass._capsCache) CampusPixelPass._capsCache = new Map();
        CampusPixelPass._capsCache.set(cacheKey, {
          canHalfFloat,
          directFallback: this._directFallback,
          liteGrade: false,
          fxaaDisabled: false,
          screenVerified: false,
          safeMax,
        });
      }
    } catch {
      safeMax = 0;
    }
    this._maxSamples = safeMax;
    this._syncRtType(true);
    this._syncMsaaSamples();
    if (this._directFallback) {
      this._notifyFallbackChange('probe_direct_fallback');
    }
  }

  _syncRtType(skipResize = false) {
    if (!this._rt || !this._rt.texture) return;
    const needHalf = this._supportsHalfFloat
      && !this._isTouch
      && !this.powerSaveMode
      && this.qualityTier !== 'normal'
      && (this.qualityTier === 'ultra' || (!this._lowGpu && this._reliefLevel < 2));
    const wantType = needHalf ? HalfFloatType : UnsignedByteType;
    if (this._rt.texture.type !== wantType) {
      if (this._renderer) {
        try {
          this._unbindPassTextures(this._renderer);
          this._renderer.setRenderTarget(null);
        } catch {}
      }
      this._rt.dispose();
      this._rt.texture.type = wantType;
      this._rtVerified = false;
      if (!skipResize) this._resize();
    }
  }

  _syncMsaaSamples(skipResize = false) {
    if (this._maxSamples < 0) return;
    const desired = computeTargetMsaaSamples(this._maxSamples, {
      isTouch: this._isTouch,
      qualityTier: this.qualityTier,
      powerSaveMode: this.powerSaveMode,
      lowGpu: this._lowGpu,
      reliefLevel: this._reliefLevel,
    });
    if (this._rt.samples !== desired) {
      if (this._renderer) {
        try {
          this._unbindPassTextures(this._renderer);
          this._renderer.setRenderTarget(null);
        } catch {}
      }
      // 必须先按当前已分配 samples 销毁旧 GPU FBO/Renderbuffer，再切新 samples，杜绝 WebGL2 GL_INVALID_OPERATION (1282)
      this._rt.dispose();
      this._rt.samples = desired;
      this._msaaVerified = (desired === 0);
      this._rtVerified = false;
      if (!skipResize) this._resize();
    }
  }

  setPerformanceProfile({ lowGpu = null, reliefLevel = null } = {}, skipResize = false) {
    let changed = false;
    if (lowGpu !== null && this._lowGpu !== !!lowGpu) {
      this._lowGpu = !!lowGpu;
      changed = true;
    }
    if (reliefLevel !== null) {
      const nextLvl = Math.max(0, Math.min(3, Math.floor(Number(reliefLevel) || 0)));
      if (this._reliefLevel !== nextLvl) {
        this._reliefLevel = nextLvl;
        changed = true;
      }
    }
    const nextAutoLite = (this._reliefLevel >= 3) && (this.qualityTier !== 'ultra');
    if (this._autoLiteGrade !== nextAutoLite) {
      this._autoLiteGrade = nextAutoLite;
      changed = true;
    }
    if (!changed) return;
    this._syncRtType(true);
    this._syncMsaaSamples(true);
    if (!skipResize) this._resize();
    this._screenVerified = false;
    this._screenCheckAfter = 0;
  }

  setQualityTier(tier = 'high', skipResize = false) {
    const t = (tier === 'normal' || tier === 'ultra') ? tier : 'high';
    this.qualityTier = t;
    const isUltra = t === 'ultra';
    this.grade.edges = (t !== 'normal');
    this.hd2d.enabled = isUltra;
    this._autoLiteGrade = (this._reliefLevel >= 3) && !isUltra;
    const fxaaBlocked = !!(this._capsKey && CampusPixelPass._capsCache?.get(this._capsKey)?.fxaaDisabled);
    this.fxaaEnabled = (t !== 'normal') && !fxaaBlocked && !this._liteGradeMode;

    // 极致模式开启硬件线性双线性过滤供平滑移轴景深与辉光采样；优质/普通保持锐利 NearestFilter
    const targetFilter = isUltra ? LinearFilter : NearestFilter;
    if (this._rt.texture.minFilter !== targetFilter) {
      this._rt.texture.minFilter = targetFilter;
      this._rt.texture.magFilter = targetFilter;
      this._rt.texture.needsUpdate = true;
    }
    this._syncRtType(true);
    this._syncMsaaSamples(skipResize);
    if (!skipResize) this._resize();
    this._screenVerified = false;
    this._screenCheckAfter = 0;
  }

  setPowerSave(on = false, skipResize = false) {
    const next = !!on;
    if (this.powerSaveMode === next) return;
    this.powerSaveMode = next;
    this._syncRtType(true);
    this._syncMsaaSamples(skipResize);
    if (!skipResize) this._resize();
    this._screenVerified = false;
    this._screenCheckAfter = 0;
  }

  setTouchMode(on = false, skipResize = false) {
    const next = !!on;
    if (this._isTouch === next) return;
    this._isTouch = next;
    this._syncMsaaSamples(skipResize);
    if (!skipResize) this._resize();
  }

  _unbindPassTextures(renderer) {
    const gl = renderer?.getContext?.();
    const st = renderer?.state;
    if (!gl || !st || typeof st.activeTexture !== 'function' || typeof st.unbindTexture !== 'function') return;
    // 解绑后处理占用的 TEXTURE0..TEXTURE3，彻底杜绝普通画质（samples=0、无 FXAA）下帧将 _rt 绑定为绘制 FBO 时
    // 与仍挂在采样槽上的 _rt.texture / _rt.depthTexture 发生 WebGL2 反馈环触发 GL_INVALID_OPERATION (1282)
    for (let u = 0; u < 4; u++) {
      st.activeTexture(gl.TEXTURE0 + u);
      st.unbindTexture();
    }
    st.activeTexture(gl.TEXTURE0);
  }

  async warmupAsync(renderer) {
    if (!renderer || this._directFallback || typeof renderer.compileAsync !== 'function') return;
    const gl = renderer.getContext?.();
    if (!gl || gl.isContextLost?.()) return;
    const prevRT = renderer.getRenderTarget();
    try {
      const wantFxaa = !!this.fxaaEnabled && !this.powerSaveMode && this.qualityTier !== 'normal' && !this._isTouch;
      const gu = this._gradeMat.uniforms;
      gu.tColor.value = this._rt.texture;
      gu.tDepth.value = this._rt.depthTexture;
      gu.tBloom.value = this._bloomA.texture;
      renderer.setRenderTarget(wantFxaa ? this._fxaaRT : null);
      if (this._gradeQuad?._mesh) {
        await renderer.compileAsync(this._gradeQuad._mesh, _QUAD_CAM);
      }
      if (wantFxaa && this._fxaaQuad?._mesh) {
        this._fxaaMat.uniforms.tDiffuse.value = this._fxaaRT.texture;
        renderer.setRenderTarget(null);
        await renderer.compileAsync(this._fxaaQuad._mesh, _QUAD_CAM);
      }
    } catch {} finally {
      try { renderer.setRenderTarget(prevRT); } catch {}
      this._unbindPassTextures(renderer);
    }
  }

  setTimeMood(timePreset = 'day') {
    if (timePreset === 'sunset') {
      this.timeMood.set(0.0, 1.0, 0.0);
      this.hd2d.bloomStrength = 0.58;
      this.hd2d.bloomThreshold = 0.50;
      this.hd2d.sunGlow = 0.26;
      this.hd2d.vignette = 0.16;
      this.hd2d.warmSplit.setRGB(1.080, 0.988, 0.892);
      this.hd2d.coolSplit.setRGB(0.905, 0.935, 1.105);
    } else if (timePreset === 'night') {
      this.timeMood.set(0.0, 0.0, 1.0);
      this.hd2d.bloomStrength = 0.74;
      this.hd2d.bloomThreshold = 0.38;
      this.hd2d.sunGlow = 0.06;
      this.hd2d.vignette = 0.18;
      this.hd2d.warmSplit.setRGB(1.08, 1.01, 0.91);
      this.hd2d.coolSplit.setRGB(0.86, 0.93, 1.12);
    } else {
      this.timeMood.set(1.0, 0.0, 0.0);
      this.hd2d.bloomStrength = 0.44;
      this.hd2d.bloomThreshold = 0.62;
      this.hd2d.sunGlow = 0.22;
      this.hd2d.vignette = 0.14;
      this.hd2d.warmSplit.setRGB(1.050, 1.016, 0.950);
      this.hd2d.coolSplit.setRGB(0.900, 0.960, 1.085);
    }
  }

  applyPreset() {
    this._resize();
  }

  dispose() {
    this._rt.dispose();
    this._fxaaRT.dispose();
    this._bloomA.dispose();
    this._bloomB.dispose();
    this._bloomPrefilterMat.dispose();
    this._bloomPrefilterQuad.dispose();
    this._bloomBlurMat.dispose();
    this._bloomBlurQuad.dispose();
    this._gradeMat.dispose();
    this._gradeQuad.dispose();
    this._liteGradeMat.dispose();
    this._liteGradeQuad.dispose();
    this._fxaaMat.dispose();
    this._fxaaQuad.dispose();
  }

  setCampusOutlineBounds(bounds, bounds2 = null) {
    if (!bounds || typeof bounds !== 'object') return;
    const minX = Number(bounds.minX);
    const maxX = Number(bounds.maxX);
    const minZ = Number(bounds.minZ);
    const maxZ = Number(bounds.maxZ);
    if (Number.isFinite(minX) && Number.isFinite(maxX) && Number.isFinite(minZ) && Number.isFinite(maxZ)) {
      this.campusOutlineRect.set(minX, maxX, minZ, maxZ);
    }
    if (bounds2 && typeof bounds2 === 'object' &&
      Number.isFinite(Number(bounds2.minX)) && Number.isFinite(Number(bounds2.maxX)) &&
      Number.isFinite(Number(bounds2.minZ)) && Number.isFinite(Number(bounds2.maxZ))) {
      this.campusOutlineRect2.set(Number(bounds2.minX), Number(bounds2.maxX), Number(bounds2.minZ), Number(bounds2.maxZ));
    } else {
      this.campusOutlineRect2.set(1e9, -1e9, 1e9, -1e9);
    }
  }

  setSize(cssWidth, cssHeight, dpr = 1) {
    this._cssSize.set(Math.max(1, cssWidth), Math.max(1, cssHeight));
    this._dpr = Math.max(0.75, Math.min(dpr || 1, 2));
    this._buf.set(
      Math.max(1, Math.floor(this._cssSize.x * this._dpr)),
      Math.max(1, Math.floor(this._cssSize.y * this._dpr))
    );
    this._resize();
  }

  _resize() {
    const bw = Math.max(1, this._buf.x);
    const bh = Math.max(1, this._buf.y);
    this._rt.setSize(bw, bh);
    // 仅在真正启用 FXAA / ultra 辉光时按全/四分之一分辨率分配离屏 RT，默认 high 档立省 2 张辉光显存、normal/省电/移动端/3级护航立省 FXAA RT
    const wantFxaa = !!this.fxaaEnabled && !this.powerSaveMode && !this._autoLiteGrade && this._reliefLevel < 3 && this.qualityTier !== 'normal' && !this._isTouch;
    const fxW = wantFxaa ? bw : 1;
    const fxH = wantFxaa ? bh : 1;
    if (this._fxaaRT.width !== fxW || this._fxaaRT.height !== fxH) {
      this._fxaaRT.setSize(fxW, fxH);
    }
    const hw = this.hd2d.enabled ? Math.max(2, Math.floor(bw * 0.25)) : 1;
    const hh = this.hd2d.enabled ? Math.max(2, Math.floor(bh * 0.25)) : 1;
    if (this._bloomA.width !== hw || this._bloomA.height !== hh) {
      this._bloomA.setSize(hw, hh);
      this._bloomB.setSize(hw, hh);
    }
  }

  getGridInfo() {
    return {
      cell: 1,
      grid: [this._buf.x, this._buf.y],
      buffer: [this._buf.x, this._buf.y],
      worldPerCell: this.lastWorldPerCell,
      quality: this.qualityTier,
      samples: this._rt.samples,
      fxaa: !!this.fxaaEnabled && !this.powerSaveMode && !this._autoLiteGrade && this._reliefLevel < 3 && this.qualityTier !== 'normal' && !this._isTouch,
      powerSave: !!this.powerSaveMode,
      lowGpu: !!this._lowGpu,
      reliefLevel: this._reliefLevel,
      rtType: this._rt.texture.type,
      directFallback: !!this._directFallback,
      liteGrade: !!(this._liteGradeMode || this._autoLiteGrade),
      emergencyNoShadow: !!this._emergencyNoShadow,
      screenVerified: !!this._screenVerified,
      healLog: this._healLog.slice(),
    };
  }

  _renderLiteGrade(renderer, target) {
    const lu = this._liteGradeMat.uniforms;
    lu.tColor.value = this._rt.texture;
    lu.uExposure.value = (renderer.toneMappingExposure || 1.10) * (this.grade.exposureScale ?? 1.0);
    renderer.setRenderTarget(target || null);
    if (target && this.clear) renderer.clear();
    this._liteGradeQuad.render(renderer);
  }

  _applyEmergencyNoShadow(renderer, cam) {
    this._emergencyNoShadow = true;
    if (renderer?.shadowMap) {
      renderer.shadowMap.enabled = false;
    }
    const skyMesh = this.scene?.getObjectByName?.('Campus_Ghibli_Sky');
    if (skyMesh) skyMesh.visible = false;
    this._notifyFallbackChange('emergency_noshadow');
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(this.scene, cam);
  }

  render(renderer, activeCamera = null, writeBuffer = null) {
    if (renderer) this._renderer = renderer;
    const ctx = renderer?.getContext?.();
    if (ctx && ctx.isContextLost && ctx.isContextLost()) return;
    if (this._maxSamples < 0) {
      this.configureRenderer(renderer);
    }
    const cam = activeCamera || this.camera;
    this.camera = cam;
    const isScreenTarget = this.renderToScreen || !writeBuffer;
    const db = renderer.getDrawingBufferSize(_tmpV2);
    if (isScreenTarget && !this._screenVerified) {
      this._screenCheckAfter++;
    }
    const shouldVerifyScreen = isScreenTarget && !this._screenVerified && db.x >= 32 && db.y >= 32 && (
      this._screenCheckAfter === 3 || this._screenCheckAfter === 15
    );

    if (this._directFallback) {
      renderer.setRenderTarget(isScreenTarget ? null : writeBuffer);
      renderer.clear();
      renderer.render(this.scene, cam);
      this.lastSceneCalls = renderer.info.render.calls;
      this.lastSceneTris = renderer.info.render.triangles;
      if (shouldVerifyScreen && ctx && !this._emergencyNoShadow) {
        if (this._isFramebufferSolidBlack(ctx, db.x, db.y)) {
          console.warn('[CampusPixelPass] direct render solid black, enabling shadowless/skyless emergency mode');
          this._applyEmergencyNoShadow(renderer, cam);
        }
        if (this._screenCheckAfter >= 15) this._screenVerified = true;
      }
      return;
    }

    if (db.x !== this._buf.x || db.y !== this._buf.y) {
      this._buf.copy(db);
      this._resize();
    }
    if (this._rt.width !== this._buf.x || this._rt.height !== this._buf.y) {
      this._rt.setSize(this._buf.x, this._buf.y);
    }

    const ortho = !!cam.isOrthographicCamera;
    let perspSlope = 0.0;
    let edgeWpc;
    let viewSpan;
    if (ortho) {
      viewSpan = Math.max(8.0, (cam.top - cam.bottom) / Math.max(1e-4, cam.zoom));
      edgeWpc = Math.max(0.005, viewSpan / Math.max(1, this._buf.y));
    } else {
      const fovRad = (cam.fov || 36) * Math.PI / 180;
      perspSlope = (2.0 * Math.tan(fovRad * 0.5)) / Math.max(1, this._buf.y);
      viewSpan = Math.max(8.0, 2.0 * this.focusDepth * Math.tan(fovRad * 0.5));
      edgeWpc = Math.max(0.005, this.focusDepth * perspSlope);
    }
    this.lastWorldPerCell = edgeWpc;

    const needVerify = !this._rtVerified || (this._rt.samples > 0 && !this._msaaVerified);
    const gl = (needVerify || shouldVerifyScreen) ? ctx : null;
    if (gl) { while (gl.getError() !== gl.NO_ERROR) {} }

    this._unbindPassTextures(renderer);
    renderer.setRenderTarget(this._rt);
    renderer.clear();
    renderer.render(this.scene, cam);
    this.lastSceneCalls = renderer.info.render.calls;
    this.lastSceneTris = renderer.info.render.triangles;

    // 运行期通用首帧自愈（同时覆盖桌面 MSAA 与手机 samples=0）：
    // 任一 WebGL 错误（含 GL_INVALID_FRAMEBUFFER_OPERATION）依次尝试：关 MSAA → 降级 RGBA8 → 直出渲染，杜绝任何机型黑屏！
    if (needVerify && gl) {
      renderer.setRenderTarget(null);
      let err = gl.getError();
      if (err !== gl.NO_ERROR && this._rt.samples > 0) {
        this._maxSamples = 0;
        this._unbindPassTextures(renderer);
        renderer.setRenderTarget(null);
        this._rt.dispose();
        this._rt.samples = 0;
        this._msaaVerified = true;
        this._resize();
        while (gl.getError() !== gl.NO_ERROR) {}
        renderer.setRenderTarget(this._rt);
        renderer.clear();
        renderer.render(this.scene, cam);
        renderer.setRenderTarget(null);
        err = gl.getError();
      }
      if (err !== gl.NO_ERROR && this._rt.texture.type !== UnsignedByteType) {
        this._downgradeRtToUint8();
        while (gl.getError() !== gl.NO_ERROR) {}
        renderer.setRenderTarget(this._rt);
        renderer.clear();
        renderer.render(this.scene, cam);
        renderer.setRenderTarget(null);
        err = gl.getError();
      }
      this._msaaVerified = true;
      this._rtVerified = true;
      if (err !== gl.NO_ERROR) {
        this._directFallback = true;
        this._notifyFallbackChange('rt_gl_error');
        while (gl.getError() !== gl.NO_ERROR) {}
        renderer.setRenderTarget(isScreenTarget ? null : writeBuffer);
        renderer.clear();
        renderer.render(this.scene, cam);
        return;
      }
    }

    if (gl) { while (gl.getError() !== gl.NO_ERROR) {} }

    if (this._liteGradeMode || this._autoLiteGrade) {
      this._renderLiteGrade(renderer, isScreenTarget ? null : writeBuffer);
    } else {
      const isUltra = this.hd2d.enabled;
      if (isUltra) {
        if (this._bloomA.width < 2 || this._bloomA.height < 2) this._resize();
        // 1/4 分辨率柔和辉光提取 + 横纵两遍高斯模糊（总像素仅 1/16，开销极低却极其丝滑）
        const pfu = this._bloomPrefilterMat.uniforms;
        pfu.tColor.value = this._rt.texture;
        pfu.uTexel.value.set(1.0 / this._buf.x, 1.0 / this._buf.y);
        pfu.uThreshold.value = this.hd2d.bloomThreshold;
        renderer.setRenderTarget(this._bloomA);
        this._bloomPrefilterQuad.render(renderer);

        const bu = this._bloomBlurMat.uniforms;
        const btx = 1.0 / Math.max(1, this._bloomA.width);
        const bty = 1.0 / Math.max(1, this._bloomA.height);
        // 精简为单轮大半径可分离宽核高斯模糊（5 Pass -> 3 Pass，削减 40% 极致档辉光显存带宽，晕光依旧丝滑！）
        bu.tInput.value = this._bloomA.texture;
        bu.uDir.value.set(btx * 2.15, 0.0);
        renderer.setRenderTarget(this._bloomB);
        this._bloomBlurQuad.render(renderer);

        bu.tInput.value = this._bloomB.texture;
        bu.uDir.value.set(0.0, bty * 2.15);
        renderer.setRenderTarget(this._bloomA);
        this._bloomBlurQuad.render(renderer);
      }

      const g = this.grade;
      const h = this.hd2d;
      const gu = this._gradeMat.uniforms;
      gu.tColor.value = this._rt.texture;
      gu.tDepth.value = this._rt.depthTexture;
      gu.tBloom.value = this._bloomA.texture;
      gu.uNearFar.value.set(cam.near, cam.far);
      gu.uProjInfo.value.set(ortho ? 1.0 : 0.0, perspSlope, Math.log2(cam.far + 1.0), viewSpan);
      gu.uWpc.value = edgeWpc;
      gu.uExposure.value = (renderer.toneMappingExposure || 1.10) * (g.exposureScale ?? 1.0);
      gu.uSunView.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
      gu.uSunWorld.value.copy(this.sunDir).normalize();
      _tmpM4.copy(cam.projectionMatrix).invert().premultiply(cam.matrixWorld);
      gu.uInvViewProj.value.copy(_tmpM4);
      gu.uTimeMood.value.copy(this.timeMood);
      gu.uFogColor.value.copy(this.fogColor);
      gu.uFocus.value = this.focusDepth;
      gu.uFog.value.set(g.fog[0], g.fog[1], g.fog[2]);
      gu.uEdge.value.set(g.darkEdge, g.darkEdgeFoliage, g.hiEdge, g.edges ? 1 : 0);
      gu.uHd2d.value.set(isUltra ? 1.0 : 0.0, h.bloomStrength, h.dofStrength, h.aoStrength);
      gu.uHd2dExtra.value.set(h.vignette, h.sunGlow, h.outlineScale, this._dpr);
      gu.uWarmSplit.value.copy(h.warmSplit);
      gu.uCoolSplit.value.copy(h.coolSplit);
      const useFxaa = !!this.fxaaEnabled && !this.powerSaveMode && !this._autoLiteGrade && this._reliefLevel < 3 && this.qualityTier !== 'normal' && !this._isTouch;
      gu.uOutputLuma.value = useFxaa ? 1.0 : 0.0;
      gu.uAerialStable.value = this.aerialStableMode ? 1.0 : 0.0;
      gu.uInteriorMode.value = this.interiorMode ? 1.0 : 0.0;
      gu.uCampusRect.value.copy(this.campusOutlineRect);
      gu.uCampusRect2.value.copy(this.campusOutlineRect2);

      if (useFxaa) {
        if (this._fxaaRT.width !== this._buf.x || this._fxaaRT.height !== this._buf.y) {
          this._fxaaRT.setSize(this._buf.x, this._buf.y);
        }
        renderer.setRenderTarget(this._fxaaRT);
        this._gradeQuad.render(renderer);

        const fu = this._fxaaMat.uniforms;
        fu.tDiffuse.value = this._fxaaRT.texture;
        fu.uTexel.value.set(1.0 / Math.max(1, this._buf.x), 1.0 / Math.max(1, this._buf.y));
        fu.uSubpix.value = this.fxaaSubpix ?? 0.55;
        if (isScreenTarget) {
          renderer.setRenderTarget(null);
        } else {
          renderer.setRenderTarget(writeBuffer);
          if (this.clear) renderer.clear();
        }
        this._fxaaQuad.render(renderer);
      } else {
        if (isScreenTarget) {
          renderer.setRenderTarget(null);
        } else {
          renderer.setRenderTarget(writeBuffer);
          if (this.clear) renderer.clear();
        }
        this._gradeQuad.render(renderer);
      }
      this._unbindPassTextures(renderer);
    }

    // 实屏终极像素看门狗（仅第 3 / 15 帧运行，稳态 0ms 零开销）：
    // 捕获着色器编译/链接静默失败、FXAA FBO 失败、DepthTexture 采样黑屏、Maleoon/Mali/Adreno 驱动静默全黑并当帧阶梯自愈！
    if (shouldVerifyScreen && gl) {
      const usedFxaa = !(this._liteGradeMode || this._autoLiteGrade) && !!this.fxaaEnabled && !this.powerSaveMode && this._reliefLevel < 3 && this.qualityTier !== 'normal' && !this._isTouch;
      const activeGradeMat = (this._liteGradeMode || this._autoLiteGrade) ? this._liteGradeMat : this._gradeMat;
      let postErr = gl.getError();
      let progOk = this._isMaterialProgramValid(renderer, activeGradeMat)
        && (!usedFxaa || this._isMaterialProgramValid(renderer, this._fxaaMat));
      let solidBlack = (postErr !== gl.NO_ERROR || !progOk)
        ? true
        : this._isFramebufferSolidBlack(gl, db.x, db.y);

      if (solidBlack) {
        console.warn('[CampusPixelPass] detected black/failed post-process frame, auto-healing...', {
          postErr,
          progOk,
          usedFxaa,
          liteGrade: this._liteGradeMode,
          rtType: this._rt.texture.type,
        });

        // 阶梯 1：关闭 FXAA（跳过 _fxaaRT / _fxaaMat），将 _gradeQuad 直接画上主画布
        if (usedFxaa && !this._liteGradeMode) {
          this.fxaaEnabled = false;
          this._gradeMat.uniforms.uOutputLuma.value = 0.0;
          while (gl.getError() !== gl.NO_ERROR) {}
          renderer.setRenderTarget(null);
          this._gradeQuad.render(renderer);
          postErr = gl.getError();
          progOk = this._isMaterialProgramValid(renderer, this._gradeMat);
          solidBlack = (postErr !== gl.NO_ERROR || !progOk) || this._isFramebufferSolidBlack(gl, db.x, db.y);
          if (!solidBlack) this._notifyFallbackChange('disable_fxaa');
        }

        // 阶梯 2：若仍为浮点 RT，立即降级为 RGBA8 并重绘场景 + _gradeQuad
        if (solidBlack && this._rt.texture.type !== UnsignedByteType) {
          this._downgradeRtToUint8();
          while (gl.getError() !== gl.NO_ERROR) {}
          renderer.setRenderTarget(this._rt);
          renderer.clear();
          renderer.render(this.scene, cam);
          renderer.setRenderTarget(null);
          if (this._liteGradeMode) {
            this._renderLiteGrade(renderer, null);
            progOk = this._isMaterialProgramValid(renderer, this._liteGradeMat);
          } else {
            this._gradeMat.uniforms.tColor.value = this._rt.texture;
            this._gradeMat.uniforms.tDepth.value = this._rt.depthTexture;
            this._gradeMat.uniforms.uOutputLuma.value = 0.0;
            this._gradeQuad.render(renderer);
            progOk = this._isMaterialProgramValid(renderer, this._gradeMat);
          }
          postErr = gl.getError();
          solidBlack = (postErr !== gl.NO_ERROR || !progOk) || this._isFramebufferSolidBlack(gl, db.x, db.y);
          if (!solidBlack) this._notifyFallbackChange('downgrade_rgba8');
        }

        // 阶梯 3：切极简无深度后处理（_liteGradeMat，零 texelFetch / 零 DepthTexture 采样 / 纯 texture2D）
        if (solidBlack && !this._liteGradeMode) {
          this._liteGradeMode = true;
          this.fxaaEnabled = false;
          while (gl.getError() !== gl.NO_ERROR) {}
          this._renderLiteGrade(renderer, null);
          postErr = gl.getError();
          progOk = this._isMaterialProgramValid(renderer, this._liteGradeMat);
          solidBlack = (postErr !== gl.NO_ERROR || !progOk) || this._isFramebufferSolidBlack(gl, db.x, db.y);
          if (!solidBlack) this._notifyFallbackChange('lite_grade');
        }

        // 阶梯 4：彻底跳过全部离屏 FBO，直出渲染到默认画布（_directFallback）
        if (solidBlack) {
          this._directFallback = true;
          this._notifyFallbackChange('screen_black_direct_fallback');
          while (gl.getError() !== gl.NO_ERROR) {}
          renderer.setRenderTarget(null);
          renderer.clear();
          renderer.render(this.scene, cam);
          solidBlack = this._isFramebufferSolidBlack(gl, db.x, db.y);
        }

        // 阶梯 5：终极兜底（若连直出也全黑且上下文未丢，关闭阴影贴图与自定义天空球直出保底出图）
        if (solidBlack && !this._emergencyNoShadow && !(gl.isContextLost && gl.isContextLost())) {
          this._applyEmergencyNoShadow(renderer, cam);
        }
      }

      if (this._screenCheckAfter >= 15) {
        this._screenVerified = true;
        if (!solidBlack && this._capsKey && CampusPixelPass._capsCache?.has(this._capsKey)) {
          const entry = CampusPixelPass._capsCache.get(this._capsKey);
          if (entry) entry.screenVerified = true;
        }
      } else if (!solidBlack && this._capsKey && CampusPixelPass._capsCache?.has(this._capsKey)) {
        const entry = CampusPixelPass._capsCache.get(this._capsKey);
        if (entry) entry.screenVerified = true;
      }
    }
  }

  _createLiteGradeMaterial() {
    return new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: null },
        uExposure: { value: 1.10 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor;
        uniform float uExposure;
        varying vec2 vUv;
        vec3 liteAces(vec3 color, float exposure) {
          vec3 c = vec3(
            color.r >= 0.0 ? color.r : 0.0,
            color.g >= 0.0 ? color.g : 0.0,
            color.b >= 0.0 ? color.b : 0.0
          ) * (exposure / 0.6);
          mat3 IM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
          mat3 OM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
          vec3 v = IM * c;
          vec3 a = v * (v + 0.0245786) - 0.000090537;
          vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
          return clamp(OM * (a / b), 0.0, 1.0);
        }
        vec3 liteToSRGB(vec3 c) {
          vec3 s = clamp(c, 0.0, 1.0);
          vec3 lo = s * 12.92;
          vec3 hi = 1.055 * pow(max(s, vec3(0.00001)), vec3(1.0 / 2.4)) - 0.055;
          return mix(lo, hi, step(vec3(0.0031308), s));
        }
        void main() {
          vec3 hdr = texture2D(tColor, vUv).rgb;
          gl_FragColor = vec4(liteToSRGB(liteAces(hdr, uExposure)), 1.0);
        }
      `,
    });
  }

  _createFxaaMaterial() {
    return new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new Vector2(1 / 1280, 1 / 800) },
        uSubpix: { value: 0.55 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 uTexel;
        uniform float uSubpix;
        varying vec2 vUv;
        // 轻量化高精度 FXAA 3.11（亮度复用自 _gradeMat 的 Alpha 通道）：
        // 专门平滑 1px 深度描边斜线与护栏/窗格/树冠残余亚像素闪动，对平坦水彩大面零模糊！
        void main() {
          vec4 cM = texture2D(tDiffuse, vUv);
          float lM = cM.a;
          float lN = texture2D(tDiffuse, vUv + vec2( 0.0,  uTexel.y)).a;
          float lS = texture2D(tDiffuse, vUv + vec2( 0.0, -uTexel.y)).a;
          float lE = texture2D(tDiffuse, vUv + vec2( uTexel.x,  0.0)).a;
          float lW = texture2D(tDiffuse, vUv + vec2(-uTexel.x,  0.0)).a;

          float lMin = min(lM, min(min(lN, lS), min(lE, lW)));
          float lMax = max(lM, max(max(lN, lS), max(lE, lW)));
          float range = lMax - lMin;
          if (range < max(0.0416, lMax * 0.0833)) {
            gl_FragColor = vec4(cM.rgb, 1.0);
            return;
          }

          float lNW = texture2D(tDiffuse, vUv + vec2(-uTexel.x,  uTexel.y)).a;
          float lNE = texture2D(tDiffuse, vUv + vec2( uTexel.x,  uTexel.y)).a;
          float lSW = texture2D(tDiffuse, vUv + vec2(-uTexel.x, -uTexel.y)).a;
          float lSE = texture2D(tDiffuse, vUv + vec2( uTexel.x, -uTexel.y)).a;

          float lNS = lN + lS;
          float lEW = lE + lW;
          float subL = abs((lNS + lEW) * 0.25 - lM);
          float subF = smoothstep(0.0, 1.0, clamp(subL / range, 0.0, 1.0));
          float subBlend = subF * subF * uSubpix;

          float edgeH = abs(lNW + lNE - 2.0 * lN) + abs(lW + lE - 2.0 * lM) * 2.0 + abs(lSW + lSE - 2.0 * lS);
          float edgeV = abs(lNW + lSW - 2.0 * lW) + abs(lN + lS - 2.0 * lM) * 2.0 + abs(lNE + lSE - 2.0 * lE);
          bool isHoriz = edgeH >= edgeV;

          float l1 = isHoriz ? lS : lW;
          float l2 = isHoriz ? lN : lE;
          float g1 = abs(l1 - lM);
          float g2 = abs(l2 - lM);
          bool is1Steep = g1 >= g2;
          float gradScaled = 0.25 * max(g1, g2);
          float stepLen = isHoriz ? uTexel.y : uTexel.x;
          float lLocalAvg = 0.0;
          if (is1Steep) {
            stepLen = -stepLen;
            lLocalAvg = 0.5 * (l1 + lM);
          } else {
            lLocalAvg = 0.5 * (l2 + lM);
          }

          vec2 curUv = vUv;
          if (isHoriz) curUv.y += stepLen * 0.5;
          else         curUv.x += stepLen * 0.5;

          vec2 off = isHoriz ? vec2(uTexel.x, 0.0) : vec2(0.0, uTexel.y);
          vec2 uv1 = curUv - off;
          vec2 uv2 = curUv + off;
          float lEnd1 = texture2D(tDiffuse, uv1).a - lLocalAvg;
          float lEnd2 = texture2D(tDiffuse, uv2).a - lLocalAvg;
          bool reached1 = abs(lEnd1) >= gradScaled;
          bool reached2 = abs(lEnd2) >= gradScaled;
          if (!reached1) uv1 -= off;
          if (!reached2) uv2 += off;

          if (!reached1 || !reached2) {
            for (int i = 0; i < 5; i++) {
              if (!reached1) lEnd1 = texture2D(tDiffuse, uv1).a - lLocalAvg;
              if (!reached2) lEnd2 = texture2D(tDiffuse, uv2).a - lLocalAvg;
              reached1 = abs(lEnd1) >= gradScaled;
              reached2 = abs(lEnd2) >= gradScaled;
              if (reached1 && reached2) break;
              float st = (i == 0) ? 1.5 : (i < 3 ? 2.0 : (i == 3 ? 4.0 : 8.0));
              if (!reached1) uv1 -= off * st;
              if (!reached2) uv2 += off * st;
            }
          }

          float d1 = isHoriz ? (vUv.x - uv1.x) : (vUv.y - uv1.y);
          float d2 = isHoriz ? (uv2.x - vUv.x) : (uv2.y - vUv.y);
          bool isDir1 = d1 < d2;
          float dMin = min(d1, d2);
          float edgeSpan = max(d1 + d2, 1e-5);
          bool isMLt = lM < lLocalAvg;
          bool goodSpan = ((isDir1 ? lEnd1 : lEnd2) < 0.0) != isMLt;
          float pxOff = goodSpan ? (0.5 - dMin / edgeSpan) : 0.0;
          float finalOff = max(pxOff, subBlend);

          vec2 finalUv = vUv;
          if (isHoriz) finalUv.y += finalOff * stepLen;
          else         finalUv.x += finalOff * stepLen;
          gl_FragColor = vec4(texture2D(tDiffuse, finalUv).rgb, 1.0);
        }
      `,
    });
  }

  _createBloomPrefilterMaterial() {
    return new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: null },
        uTexel: { value: new Vector2(0.001, 0.001) },
        uThreshold: { value: 0.72 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor;
        uniform vec2 uTexel;
        uniform float uThreshold;
        varying vec2 vUv;
        void main() {
          vec3 c0 = texture2D(tColor, vUv).rgb;
          vec3 c1 = texture2D(tColor, vUv + vec2( uTexel.x,  uTexel.y) * 1.5).rgb;
          vec3 c2 = texture2D(tColor, vUv + vec2(-uTexel.x,  uTexel.y) * 1.5).rgb;
          vec3 c3 = texture2D(tColor, vUv + vec2( uTexel.x, -uTexel.y) * 1.5).rgb;
          vec3 c4 = texture2D(tColor, vUv + vec2(-uTexel.x, -uTexel.y) * 1.5).rgb;
          vec3 avg = (c0 * 2.0 + c1 + c2 + c3 + c4) * (1.0 / 6.0);
          float br = max(max(avg.r, avg.g), avg.b);
          float knee = uThreshold * 0.48;
          float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
          soft = (soft * soft) / max(1e-4, 4.0 * knee);
          float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
          // 轻微暖金泛光染色，避免冷白发灰
          vec3 glow = min(avg * contrib, vec3(2.5)) * vec3(1.05, 1.01, 0.93);
          gl_FragColor = vec4(glow, 1.0);
        }
      `,
    });
  }

  _createBloomBlurMaterial() {
    return new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: null },
        uDir: { value: new Vector2(0.002, 0.0) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tInput;
        uniform vec2 uDir;
        varying vec2 vUv;
        void main() {
          vec3 acc = texture2D(tInput, vUv).rgb * 0.227027;
          acc += texture2D(tInput, vUv + uDir * 1.384615).rgb * 0.316216;
          acc += texture2D(tInput, vUv - uDir * 1.384615).rgb * 0.316216;
          acc += texture2D(tInput, vUv + uDir * 3.230769).rgb * 0.070270;
          acc += texture2D(tInput, vUv - uDir * 3.230769).rgb * 0.070270;
          gl_FragColor = vec4(acc, 1.0);
        }
      `,
    });
  }

  _createGradeMaterial() {
    return new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        tBloom: { value: null },
        uNearFar: { value: new Vector2(1, 1800) },
        uProjInfo: { value: new Vector4(1, 0, Math.log2(2001), 60) },
        uWpc: { value: 0.04 },
        uExposure: { value: 1.10 },
        uSunView: { value: new Vector3(0, 1, 0) },
        uSunWorld: { value: new Vector3(0.5, 0.7, 0.4) },
        uInvViewProj: { value: new Matrix4() },
        uTimeMood: { value: new Vector3(1, 0, 0) },
        uFogColor: { value: new Color(0xd4eeff) },
        uFocus: { value: 340 },
        uFog: { value: new Vector3(160, 620, 0.06) },
        uEdge: { value: new Vector4(0.58, 0.66, 1.26, 1) },
        uHd2d: { value: new Vector4(0, 0.34, 1.0, 0.56) },
        uHd2dExtra: { value: new Vector4(0.15, 0.14, 0.90, 1.0) },
        uWarmSplit: { value: new Color(1.045, 1.015, 0.955) },
        uCoolSplit: { value: new Color(0.925, 0.965, 1.065) },
        uOutputLuma: { value: 1.0 },
        uAerialStable: { value: 0.0 },
        uInteriorMode: { value: 0.0 },
        uCampusRect: { value: new Vector4(-165.2, 508.7, -671.7, 107.7) },
        uCampusRect2: { value: new Vector4(1e9, -1e9, 1e9, -1e9) },
      },
      vertexShader: /* glsl */ `
        void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform sampler2D tBloom;
        uniform vec2 uNearFar;
        uniform vec4 uProjInfo;
        uniform float uWpc;
        uniform float uExposure;
        uniform vec3 uSunView;
        uniform vec3 uSunWorld;
        uniform mat4 uInvViewProj;
        uniform vec3 uTimeMood;
        uniform vec3 uFogColor;
        uniform float uFocus;
        uniform vec3 uFog;
        uniform vec4 uEdge;
        uniform vec4 uHd2d;
        uniform vec4 uHd2dExtra;
        uniform vec3 uWarmSplit;
        uniform vec3 uCoolSplit;
        uniform float uOutputLuma;
        uniform float uAerialStable;
        uniform float uInteriorMode;
        uniform vec4 uCampusRect;
        uniform vec4 uCampusRect2;

        float rawD(ivec2 c, ivec2 gSize) {
          c = clamp(c, ivec2(0), gSize - 1);
          return texelFetch(tDepth, c, 0).r;
        }
        float linFromRaw(float raw) {
          if (uProjInfo.x > 0.5) {
            return uNearFar.x + raw * (uNearFar.y - uNearFar.x);
          }
          return (uNearFar.x * uNearFar.y) / max(1e-5, uNearFar.y - raw * (uNearFar.y - uNearFar.x));
        }
        float linD(ivec2 c, ivec2 gSize) {
          return linFromRaw(rawD(c, gSize));
        }
        vec3 worldPosAt(ivec2 c, float raw, ivec2 gSize) {
          vec2 pUv = (vec2(clamp(c, ivec2(0), gSize - 1)) + 0.5) / vec2(gSize);
          vec4 ndc = vec4(pUv * 2.0 - 1.0, raw * 2.0 - 1.0, 1.0);
          vec4 wp = uInvViewProj * ndc;
          return wp.xyz / max(abs(wp.w), 1e-5);
        }
        // 判断像素 p 是否位于整体建筑/大体积主轮廓边（对天空或大幅景深跌落 > mThr，彻底排除窗框/百叶/花架/小构件细节）
        float majorSilJumpAt(ivec2 p, float dp, float mThr, ivec2 gSize) {
          float rR  = rawD(p + ivec2( 1,  0), gSize);
          float rL  = rawD(p + ivec2(-1,  0), gSize);
          float rU  = rawD(p + ivec2( 0,  1), gSize);
          float rD  = rawD(p + ivec2( 0, -1), gSize);
          float rUR = rawD(p + ivec2( 1,  1), gSize);
          float rDL = rawD(p + ivec2(-1, -1), gSize);
          float rUL = rawD(p + ivec2(-1,  1), gSize);
          float rDR = rawD(p + ivec2( 1, -1), gSize);
          if (rR >= 0.9999 || rL >= 0.9999 || rU >= 0.9999 || rD >= 0.9999 ||
              rUR >= 0.9999 || rDL >= 0.9999 || rUL >= 0.9999 || rDR >= 0.9999) {
            return 1.0;
          }
          float pR = linFromRaw(rR), pL = linFromRaw(rL);
          float pU = linFromRaw(rU), pD = linFromRaw(rD);
          float pUR = linFromRaw(rUR), pDL = linFromRaw(rDL);
          float pUL = linFromRaw(rUL), pDR = linFromRaw(rDR);
          float jR  = (pR  - dp > 1.65 * max(0.0, dp - pL ) + 0.12) ? (pR  - dp) : 0.0;
          float jL  = (pL  - dp > 1.65 * max(0.0, dp - pR ) + 0.12) ? (pL  - dp) : 0.0;
          float jU  = (pU  - dp > 1.65 * max(0.0, dp - pD ) + 0.12) ? (pU  - dp) : 0.0;
          float jD  = (pD  - dp > 1.65 * max(0.0, dp - pU ) + 0.12) ? (pD  - dp) : 0.0;
          float jUR = (pUR - dp > 1.65 * max(0.0, dp - pDL) + 0.12) ? (pUR - dp) : 0.0;
          float jDL = (pDL - dp > 1.65 * max(0.0, dp - pUR) + 0.12) ? (pDL - dp) : 0.0;
          float jUL = (pUL - dp > 1.65 * max(0.0, dp - pDR) + 0.12) ? (pUL - dp) : 0.0;
          float jDR = (pDR - dp > 1.65 * max(0.0, dp - pUL) + 0.12) ? (pDR - dp) : 0.0;
          float farC = max(max(jR, jL), max(jU, jD));
          float farD = max(max(jUR, jDL), max(jUL, jDR)) * 0.78;
          return smoothstep(mThr, mThr * 1.45, max(farC, farD));
        }
        void accDofTap(vec2 tap, vec2 uv, vec2 invRes, float rad, float d0, bool sky, ivec2 gSize, inout vec3 dofAcc, inout float wSum) {
          vec2 suv = clamp(uv + (tap * rad) * invRes, invRes, 1.0 - invRes);
          float sd = linD(ivec2(suv * vec2(gSize)), gSize);
          float w = (sd + 1.8 >= d0 || sky) ? 1.0 : 0.35;
          dofAcc += texture2D(tColor, suv).rgb * w;
          wSum += w;
        }
        void checkSh2Dir(ivec2 c, ivec2 dir, ivec2 perp, float d0, float r1, float d1, float r2, float surfTol, float majorThr, float maxR5, float sh2Gain, ivec2 gSize, inout float sh2, inout vec2 shOutDir) {
          if (r1 < 0.9999 && abs(d1 - d0) < surfTol && r2 < 0.9999) {
            float d2k = linFromRaw(r2);
            float sl1 = d1 - d0;
            float sl2 = d2k - d1;
            if (abs(sl2) < surfTol && abs(sl2 - sl1) < surfTol * 0.70) {
              ivec2 p3 = c + dir * 3;
              float max3k = max(maxR5, max(rawD(p3, gSize), max(rawD(p3 + perp, gSize), rawD(p3 - perp, gSize))));
              if ((max3k >= 0.9999 || (linFromRaw(max3k) - d2k) > majorThr) &&
                  texelFetch(tColor, clamp(c + dir * 2, ivec2(0), gSize - 1), 0).a >= 0.93) {
                float j2 = majorSilJumpAt(c + dir * 2, d2k, majorThr, gSize);
                if (j2 > 0.01) {
                  sh2 = max(sh2, j2 * sh2Gain);
                  shOutDir += vec2(dir) * j2;
                }
              }
            }
          }
        }
        float sampleAoDir(ivec2 c, ivec2 dir, float d0, int r1, int r2Half, float range1, float range2, ivec2 gSize) {
          float acc = 0.0;
          float ds1 = d0 - linD(c + dir * r1, gSize);
          if (ds1 > 0.04 && ds1 < range1) {
            acc += smoothstep(0.04, range1 * 0.45, ds1) * (1.0 - ds1 / range1);
          }
          float ds2 = d0 - linD(c + ivec2(dir.x - dir.y, dir.x + dir.y) * r2Half, gSize);
          if (ds2 > 0.08 && ds2 < range2) {
            acc += 0.65 * smoothstep(0.08, range2 * 0.48, ds2) * (1.0 - ds2 / range2);
          }
          return acc;
        }
        // 水彩/厚涂艺术光影描边色（对标参考图光影阴影调色：世界空间锁相零闪烁，冷钴蓝/暮靛紫蓝/普鲁士碧青冷影与暖赭焦茶受光影自然流转，杜绝互补混灰与发粉！）
        vec3 computeArtisticInk(vec3 baseHdr, float luma0, vec3 wPos, vec3 wNorm, vec2 silOutDir, bool foliage, float darkMul, float pigmentAmt, float distAtten) {
          // 世界空间多尺度绘画色相流（中尺度 ~16-24m 让单栋建筑轮廓呈现丰富流动的冷暖阴影变化，微尺度 ~7-10m 模拟水彩笔触层次，镜头移动 0 爬行 0 闪烁！）
          float wvCool  = 0.5 + 0.5 * sin(wPos.x * 0.21 + wPos.z * 0.17 + wPos.y * 0.26);
          float wvTemp  = 0.5 + 0.5 * cos(wPos.x * 0.15 - wPos.z * 0.20 + wPos.y * 0.22 + 1.05);
          float wvBrush = 0.5 + 0.5 * sin(wPos.x * 0.52 - wPos.z * 0.45 + wPos.y * 0.58);
          float hNorm   = clamp(wPos.y / 22.0, 0.0, 1.0);

          // 参考图同源「清澈厚润阴影质感」四维线性色盘（高纯度冷暖阴影色，严格控 R/G/B 避免洋红发粉与死黑灰！）：
          // ① 明澈钴蓝天光影（参考图左侧高亮冷蓝阴影，B>>G>R）
          // ② 暮靛紫蓝影（参考图中右侧紫蓝冷影，R≈G<<B 呈清雅蓝紫绝不偏粉）
          // ③ 普鲁士碧青影（参考图中左树干与树底青绿阴影，B>G>>R 与吉卜力水彩树影浑然一体）
          // ④ 暖赭焦茶影（参考图右侧受暖光浸润的赭棕琥珀阴影边，R>G>B 且绿通道饱满！）
          vec3 cCobalt = vec3(0.026, 0.118, 0.540);
          vec3 cIndigo = vec3(0.105, 0.095, 0.460);
          vec3 cTeal   = vec3(0.020, 0.205, 0.300);
          vec3 cWarm   = vec3(0.375, 0.172, 0.032);

          // 冷阴影区三色清晰流动：凹角/低墙/阴影腹地偏深暮靛紫蓝，中高轮廓流向清澈钴蓝，交错揉入普鲁士碧青！
          float coolMix = smoothstep(0.16, 0.84, wvCool * 0.54 + hNorm * 0.30 + wvBrush * 0.16);
          vec3 coolPigment = mix(cIndigo, cCobalt, coolMix);
          float tealW = (foliage ? 0.62 : 0.38) * smoothstep(0.24, 0.82, wvTemp * 0.70 + wvBrush * 0.30);
          coolPigment = mix(coolPigment, cTeal, tealW);

          // 黄昏强化暮靛蓝紫冷影 vs 炽暖琥珀焦茶受光影；夜晚收敛为沉静月夜深靛蓝
          vec3 sunsetCool = mix(vec3(0.130, 0.072, 0.435), vec3(0.048, 0.115, 0.510), coolMix);
          coolPigment = mix(coolPigment, sunsetCool, uTimeMood.y * 0.80);
          vec3 warmPigment = mix(cWarm, vec3(0.440, 0.175, 0.028), uTimeMood.y * 0.78);

          // 关键光影色彩分流：结合「轮廓法向迎光/背光方向（edgeSun）」+「表面3D受光角（sunDot）」+「材质冷暖倾向」
          // 使同一栋建筑的背光侧轮廓呈现清澈钴蓝/暮靛/碧青冷影，迎光侧/暖墙边自然流转为温润暖赭焦茶影！
          // 用锐利克制的 S 曲线明确分工，避开蓝+橙 50/50 互补混灰死区！
          vec2 sun2 = normalize(uSunView.xy + vec2(0.001, 0.001));
          float dirLen = length(silOutDir);
          float edgeSun = (dirLen > 1e-4) ? dot(silOutDir / dirLen, sun2) : 0.0;
          float sunDot = dot(wNorm, uSunWorld);
          float surfWarm = clamp((baseHdr.r - baseHdr.b) / max(luma0, 0.06), -0.5, 1.0);
          float litMask = smoothstep(0.08, 0.34, luma0);

          // 迎光外缘（edgeSun > 0）或强暖色红砖/暖黄墙面（surfWarm > 0.14）进入暖赭焦茶域；
          // 背光外缘（edgeSun < 0）或中性冷灰白墙稳稳停在清澈钴蓝/暮靛/碧青冷影域！
          float warmSignal = edgeSun * 0.58 + sunDot * 0.24 + surfWarm * 0.52 + (wvTemp - 0.5) * 0.28 + uTimeMood.y * 0.18;
          float warmW = litMask * smoothstep(0.24, 0.66, warmSignal);
          if (foliage) {
            warmW = clamp(warmW * (surfWarm > 0.08 ? 0.92 : 0.22), 0.0, 0.78);
          }

          // 冷暖过渡桥接：在过渡中段轻微注入一抹深暮青靛（而非直混蓝+橙出灰泥），保持水彩般清透高彩度！
          vec3 shadowPigment = mix(coolPigment, warmPigment, warmW);
          float transBridge = 4.0 * warmW * (1.0 - warmW);
          vec3 bridgeTint = mix(vec3(0.065, 0.140, 0.260), vec3(0.165, 0.105, 0.235), uTimeMood.y);
          shadowPigment = mix(shadowPigment, bridgeTint, transBridge * 0.26);

          // 远景线条轻柔融于大气钴青蓝韵
          vec3 atmoInk = mix(vec3(0.062, 0.148, 0.440), vec3(0.120, 0.092, 0.340), uTimeMood.y);
          shadowPigment = mix(atmoInk, shadowPigment, 0.56 + 0.44 * distAtten);
          // 夜景平滑压暗至沉静月夜深靛蓝，绝不异常自发光
          vec3 nightInk = vec3(0.018, 0.042, 0.120);
          shadowPigment = mix(shadowPigment, nightInk, uTimeMood.z * 0.90);

          // 双层水彩阴影合成：① 底色顺阴影色相压暗；② 叠入真实「清澈阴影明度」的透明颜料墨层（看得见彩度、压得住明度、绝不发粉发灰！）
          float pigLum = max(dot(shadowPigment, vec3(0.299, 0.587, 0.114)), 0.05);
          vec3 normChroma = clamp(shadowPigment / pigLum, vec3(0.32), vec3(2.25));
          vec3 darkSurf = baseHdr * darkMul * mix(vec3(1.0), normChroma, 0.68);

          float nightScale = mix(1.0, 0.26, uTimeMood.z);
          float lumGate = smoothstep(0.012, 0.12, luma0);
          // 控制阴影明度在真实绘画暗部区间（0.022 ~ 0.195 线性 ≈ 0.17 ~ 0.47 sRGB）：白墙边呈清澈钴蓝/暮靛/碧青/暖赭影线，暗顶呈沉静深蓝影！
          float targetLum = clamp(luma0 * 0.26 + 0.026, 0.022, 0.195) * nightScale;
          vec3 pigTarget = shadowPigment * (targetLum / pigLum);

          float effPigMix = pigmentAmt * lumGate * mix(0.88, 1.0, distAtten) * mix(1.0, 0.46, uTimeMood.z);
          return mix(darkSurf, pigTarget, clamp(effPigMix, 0.0, 0.86));
        }
        vec3 rrtOdt(vec3 v) {
          vec3 a = v * (v + 0.0245786) - 0.000090537;
          vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
          return a / b;
        }
        vec3 aces(vec3 color, float exposure) {
          mat3 IM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
          mat3 OM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
          color *= exposure / 0.6;
          color = OM * rrtOdt(IM * color);
          return clamp(color, 0.0, 1.0);
        }
        vec3 toSRGB(vec3 c) {
          vec3 s = clamp(vec3(
            c.r >= 0.0 ? c.r : 0.0,
            c.g >= 0.0 ? c.g : 0.0,
            c.b >= 0.0 ? c.b : 0.0
          ), 0.0, 1.0);
          vec3 lo = s * 12.92;
          vec3 hi = 1.055 * pow(max(s, vec3(0.00001)), vec3(1.0 / 2.4)) - 0.055;
          return mix(lo, hi, step(vec3(0.0031308), s));
        }

        void main() {
          ivec2 gSize = max(textureSize(tColor, 0), ivec2(1));
          ivec2 c = clamp(ivec2(gl_FragCoord.xy), ivec2(0), gSize - 1);
          vec2 uv = gl_FragCoord.xy / vec2(gSize);
          vec4 src = texelFetch(tColor, c, 0);
          vec3 hdr = vec3(
            src.r >= 0.0 ? src.r : 0.0,
            src.g >= 0.0 ? src.g : 0.0,
            src.b >= 0.0 ? src.b : 0.0
          );
          float raw = texelFetch(tDepth, c, 0).r;
          bool sky = raw >= 0.9999;
          bool isUltra = uHd2d.x > 0.5;
          float d0 = sky ? uNearFar.y : linD(c, gSize);

          // ① 极致 HD-2D 移轴微缩景深（远近柔和焦外虚化，中央英雄聚焦区 100% 锐利！）
          if (isUltra && uHd2d.z > 0.01) {
            float viewSpan = max(12.0, uProjInfo.w);
            float depthDelta = sky ? 1.55 : (abs(d0 - uFocus) / max(12.0, viewSpan * 0.78));
            float vBand = abs(uv.y - 0.49) * 2.0;
            // 仅屏幕上下远近带（vBand > 0.54 或显著失焦景深）启动柔焦，确保主角与主建筑立面清晰锐利
            float focusMetric = max(depthDelta * 0.70, vBand * 0.90);
            float coc = smoothstep(0.54, 1.35, focusMetric) * uHd2d.z;
            if (coc > 0.02) {
              vec2 invRes = 1.0 / vec2(gSize);
              float rad = coc * 3.1 * uHd2dExtra.w;
              vec3 dofAcc = hdr * 1.4;
              float wSum = 1.4;
              // 8 点均匀圆环软散景采样（展开调用，彻底移除 GLSL 3.00 数组构造器兼容全系移动 GPU）
              accDofTap(vec2( 1.000,  0.000), uv, invRes, rad, d0, sky, gSize, dofAcc, wSum);
              accDofTap(vec2(-1.000,  0.000), uv, invRes, rad, d0, sky, gSize, dofAcc, wSum);
              accDofTap(vec2( 0.000,  1.000), uv, invRes, rad, d0, sky, gSize, dofAcc, wSum);
              accDofTap(vec2( 0.000, -1.000), uv, invRes, rad, d0, sky, gSize, dofAcc, wSum);
              accDofTap(vec2( 0.707,  0.707), uv, invRes, rad, d0, sky, gSize, dofAcc, wSum);
              accDofTap(vec2(-0.707,  0.707), uv, invRes, rad, d0, sky, gSize, dofAcc, wSum);
              accDofTap(vec2( 0.707, -0.707), uv, invRes, rad, d0, sky, gSize, dofAcc, wSum);
              accDofTap(vec2(-0.707, -0.707), uv, invRes, rad, d0, sky, gSize, dofAcc, wSum);
              hdr = mix(hdr, dofAcc / wSum, smoothstep(0.02, 0.25, coc));
            }
          }

          if (!sky) {
            float localWpc = (uProjInfo.x > 0.5) ? uWpc : max(0.008, d0 * uProjInfo.y);
            // MSAA-安全描边类别解码：
            // 0.25 = 载具；0.60 = 植物/草坪；0.72 = 绿篱；0.86 = 免描边细构件/动森叶缘（与 1.00 混合永不撞入载具/植物段！）；1.00 = 结构物
            bool isNoOutline = src.a > 0.80 && src.a < 0.93;
            bool isFine   = isNoOutline || src.a <= 0.12;
            bool isBike   = src.a > 0.12 && src.a < 0.42;
            bool isStruct = src.a >= 0.93;
            bool foliage  = src.a >= 0.42 && src.a <= 0.80;
            bool isHedge  = false;

            // ② 艺术分层光影描边（普通关 / 优质与极致全开）：
            //    · 整体建筑/大体积主轮廓（majorSil）：略微加粗（~1.55px 严控建筑内侧，0 渗入天空/地面）且色感更丰润；
            //    · 细节轮廓（窗框/阳台/百叶/线脚/折角/凹缝）：自动抑制 1px 极细杆件/护栏/格栅的旋转频闪；
            //    · 小型载具（自行车/电瓶车 isBike）：简洁利落的 1.0px 外侧单像素轮廓 + 叠车轻分隔线；
            //    · 非单色绘画阴影调色：世界空间锁相 + 真实受光/阴影法线驱动！
            if (uEdge.w > 0.5) {
              float rR  = rawD(c + ivec2( 1,  0), gSize);
              float rL  = rawD(c + ivec2(-1,  0), gSize);
              float rU  = rawD(c + ivec2( 0,  1), gSize);
              float rD  = rawD(c + ivec2( 0, -1), gSize);
              float rUR = rawD(c + ivec2( 1,  1), gSize);
              float rDL = rawD(c + ivec2(-1, -1), gSize);
              float rUL = rawD(c + ivec2(-1,  1), gSize);
              float rDR = rawD(c + ivec2( 1, -1), gSize);

              float dR  = linFromRaw(rR);
              float dL  = linFromRaw(rL);
              float dU  = linFromRaw(rU);
              float dD  = linFromRaw(rD);
              float dUR = linFromRaw(rUR);
              float dDL = linFromRaw(rDL);
              float dUL = linFromRaw(rUL);
              float dDR = linFromRaw(rDR);

              vec4 sColR = texelFetch(tColor, clamp(c + ivec2( 1,  0), ivec2(0), gSize - 1), 0);
              vec4 sColL = texelFetch(tColor, clamp(c + ivec2(-1,  0), ivec2(0), gSize - 1), 0);
              vec4 sColU = texelFetch(tColor, clamp(c + ivec2( 0,  1), ivec2(0), gSize - 1), 0);
              vec4 sColD = texelFetch(tColor, clamp(c + ivec2( 0, -1), ivec2(0), gSize - 1), 0);
              bool bR = (rR < 0.9999) && (sColR.a > 0.12 && sColR.a < 0.42);
              bool bL = (rL < 0.9999) && (sColL.a > 0.12 && sColL.a < 0.42);
              bool bU = (rU < 0.9999) && (sColU.a > 0.12 && sColU.a < 0.42);
              bool bD = (rD < 0.9999) && (sColD.a > 0.12 && sColD.a < 0.42);
              isHedge = (src.a > 0.69 && src.a < 0.76) && (
                (sColR.a > 0.69 && sColR.a < 0.76) || (sColL.a > 0.69 && sColL.a < 0.76) ||
                (sColU.a > 0.69 && sColU.a < 0.76) || (sColD.a > 0.69 && sColD.a < 0.76)
              );

              bool isInterior = uInteriorMode > 0.5;
              float lapX = dR + dL - 2.0 * d0;
              float lapY = dU + dD - 2.0 * d0;
              float thr = isInterior
                ? (1.85 * localWpc + (foliage ? 0.16 : 0.068))
                : (2.8 * localWpc + (isHedge ? 0.17 : (foliage ? 0.24 : 0.13)));
              // 整体建筑主轮廓门槛（室外 >=3.8m 区分整栋建筑；室内 >=1.85m 契合 2~3m 隔墙与高柜尺度）
              float majorThr = isInterior ? max(1.85, 13.0 * localWpc) : max(3.8, 25.0 * localWpc);

              float gR  = (dR  - d0 > 1.65 * max(0.0, d0 - dL ) + 0.08) ? (dR  - d0) : 0.0;
              float gL  = (dL  - d0 > 1.65 * max(0.0, d0 - dR ) + 0.08) ? (dL  - d0) : 0.0;
              float gU  = (dU  - d0 > 1.65 * max(0.0, d0 - dD ) + 0.08) ? (dU  - d0) : 0.0;
              float gD  = (dD  - d0 > 1.65 * max(0.0, d0 - dU ) + 0.08) ? (dD  - d0) : 0.0;
              float gUR = (dUR - d0 > 1.65 * max(0.0, d0 - dDL) + 0.08) ? (dUR - d0) : 0.0;
              float gDL = (dDL - d0 > 1.65 * max(0.0, d0 - dUR) + 0.08) ? (dDL - d0) : 0.0;
              float gUL = (dUL - d0 > 1.65 * max(0.0, d0 - dDR) + 0.08) ? (dUL - d0) : 0.0;
              float gDR = (dDR - d0 > 1.65 * max(0.0, d0 - dUL) + 0.08) ? (dDR - d0) : 0.0;
              float farCard = max(max(gR, gL), max(gU, gD));
              float farDiag = max(max(gUR, gDL), max(gUL, gDR)) * 0.74;
              float farN = max(farCard, farDiag);
              float nearN = max(max(d0 - dR, d0 - dL), max(d0 - dU, d0 - dD));

              bool adjSky = (rR >= 0.9999 || rL >= 0.9999 || rU >= 0.9999 || rD >= 0.9999 ||
                             rUR >= 0.9999 || rDL >= 0.9999 || rUL >= 0.9999 || rDR >= 0.9999);
              // 计算 8 邻域平滑外轮廓法向（指向建筑外侧背景/天空，用于驱使迎光面暖赭影 ↔ 背光面钴蓝/暮靛/碧青影！）
              float sR  = (rR  >= 0.9999) ? 12.0 : gR;
              float sL  = (rL  >= 0.9999) ? 12.0 : gL;
              float sU  = (rU  >= 0.9999) ? 12.0 : gU;
              float sD  = (rD  >= 0.9999) ? 12.0 : gD;
              float sUR = (rUR >= 0.9999) ? 12.0 : gUR;
              float sDL = (rDL >= 0.9999) ? 12.0 : gDL;
              float sUL = (rUL >= 0.9999) ? 12.0 : gUL;
              float sDR = (rDR >= 0.9999) ? 12.0 : gDR;
              vec2 silOutDir = vec2(
                (sR - sL) + 0.707 * ((sUR + sDR) - (sUL + sDL)),
                (sU - sD) + 0.707 * ((sUR + sUL) - (sDR + sDL))
              );

              // 整体建筑主外轮廓（1px 核心）：严格限定建筑结构物（isStruct），对天空或大跨度景深跳变（> majorThr）
              float majorCore = isStruct ? (adjSky ? 1.0 : smoothstep(majorThr, majorThr * 1.45, farN)) : 0.0;

              // 整体建筑轮廓「比细节轮廓稍稍粗一点点」：仅向建筑自身连续平面的内侧扩展 1px 实肩（高空航拍稳态模式跳过 20-tap 外肩，零屋顶/花架描边跳变且大幅省 GPU！）
              // 零画质损提速：
              //  ① 仅对建筑主体像素（!aerialStable && isStruct && majorCore < 0.95）读取外圈 2px 深度（路面/草坪/树冠/水体/载具零额外读取）；
              //  ② 对 8 个外肩方向逐向门控（只对真正存在深度跳变的单侧调用 majorSilJumpAt），数学输出 100% 等价且削减 ~75% 外肩纹理读取！
              float majorShoulder = 0.0;
              vec2 shOutDir = vec2(0.0);
              bool aerialStable = uAerialStable > 0.5;
              bool hasRing2 = false;
              float rR2 = 0.0, rL2 = 0.0, rU2 = 0.0, rD2 = 0.0;
              float rUR2 = 0.0, rDL2 = 0.0, rUL2 = 0.0, rDR2 = 0.0;
              if (!aerialStable && isStruct && majorCore < 0.95) {
                hasRing2 = true;
                rR2  = rawD(c + ivec2( 2,  0), gSize);
                rL2  = rawD(c + ivec2(-2,  0), gSize);
                rU2  = rawD(c + ivec2( 0,  2), gSize);
                rD2  = rawD(c + ivec2( 0, -2), gSize);
                rUR2 = rawD(c + ivec2( 2,  2), gSize);
                rDL2 = rawD(c + ivec2(-2, -2), gSize);
                rUL2 = rawD(c + ivec2(-2,  2), gSize);
                rDR2 = rawD(c + ivec2( 2, -2), gSize);
                float rR2U = rawD(c + ivec2( 2,  1), gSize);
                float rR2D = rawD(c + ivec2( 2, -1), gSize);
                float rL2U = rawD(c + ivec2(-2,  1), gSize);
                float rL2D = rawD(c + ivec2(-2, -1), gSize);
                float rU2R = rawD(c + ivec2( 1,  2), gSize);
                float rU2L = rawD(c + ivec2(-1,  2), gSize);
                float rD2R = rawD(c + ivec2( 1, -2), gSize);
                float rD2L = rawD(c + ivec2(-1, -2), gSize);

                float surfTol = max(0.30, 3.4 * localWpc);
                float jumpNeed = majorThr - surfTol;
                float maxR3 = max(max(max(rR, rL), max(rU, rD)), max(max(rUR, rDL), max(rUL, rDR)));
                float maxR2R = max(rR2, max(rR2U, rR2D));
                float maxR2L = max(rL2, max(rL2U, rL2D));
                float maxR2U = max(rU2, max(rU2R, rU2L));
                float maxR2D = max(rD2, max(rD2R, rD2L));
                float maxR2Diag = max(max(rUR2, rDL2), max(rUL2, rDR2));
                float maxR5 = max(maxR3, max(max(max(maxR2R, maxR2L), max(maxR2U, maxR2D)), maxR2Diag));
                float cardSh = 0.0;
                float diagSh = 0.0;
                if (maxR5 >= 0.9999 || (linFromRaw(maxR5) - d0) > jumpNeed) {
                  float mR = max(maxR2R, max(max(rUR, rDR), max(rU, rD)));
                  if (rR < 0.9999 && abs(dR - d0) < surfTol && sColR.a >= 0.93 && (mR >= 0.9999 || (linFromRaw(mR) - dR) > majorThr)) {
                    float j = majorSilJumpAt(c + ivec2( 1,  0), dR, majorThr, gSize);
                    if (j > 0.01) { cardSh = max(cardSh, j); shOutDir += vec2( 1.0,  0.0) * j; }
                  }
                  float mL = max(maxR2L, max(max(rUL, rDL), max(rU, rD)));
                  if (rL < 0.9999 && abs(dL - d0) < surfTol && sColL.a >= 0.93 && (mL >= 0.9999 || (linFromRaw(mL) - dL) > majorThr)) {
                    float j = majorSilJumpAt(c + ivec2(-1,  0), dL, majorThr, gSize);
                    if (j > 0.01) { cardSh = max(cardSh, j); shOutDir += vec2(-1.0,  0.0) * j; }
                  }
                  float mU = max(maxR2U, max(max(rUR, rUL), max(rR, rL)));
                  if (rU < 0.9999 && abs(dU - d0) < surfTol && sColU.a >= 0.93 && (mU >= 0.9999 || (linFromRaw(mU) - dU) > majorThr)) {
                    float j = majorSilJumpAt(c + ivec2( 0,  1), dU, majorThr, gSize);
                    if (j > 0.01) { cardSh = max(cardSh, j); shOutDir += vec2( 0.0,  1.0) * j; }
                  }
                  float mD = max(maxR2D, max(max(rDR, rDL), max(rR, rL)));
                  if (rD < 0.9999 && abs(dD - d0) < surfTol && sColD.a >= 0.93 && (mD >= 0.9999 || (linFromRaw(mD) - dD) > majorThr)) {
                    float j = majorSilJumpAt(c + ivec2( 0, -1), dD, majorThr, gSize);
                    if (j > 0.01) { cardSh = max(cardSh, j); shOutDir += vec2( 0.0, -1.0) * j; }
                  }

                  if (cardSh < 0.85) {
                    float mUR = max(max(rUR2, max(rR2U, rU2R)), max(max(rR2, rU2), max(rR, rU)));
                    if (rUR < 0.9999 && abs(dUR - d0) < surfTol && (mUR >= 0.9999 || (linFromRaw(mUR) - dUR) > majorThr) && texelFetch(tColor, clamp(c + ivec2( 1,  1), ivec2(0), gSize - 1), 0).a >= 0.93) {
                      float j = majorSilJumpAt(c + ivec2( 1,  1), dUR, majorThr, gSize);
                      if (j > 0.01) { diagSh = max(diagSh, j); shOutDir += vec2( 0.707,  0.707) * j; }
                    }
                    float mDL = max(max(rDL2, max(rL2D, rD2L)), max(max(rL2, rD2), max(rL, rD)));
                    if (rDL < 0.9999 && abs(dDL - d0) < surfTol && (mDL >= 0.9999 || (linFromRaw(mDL) - dDL) > majorThr) && texelFetch(tColor, clamp(c + ivec2(-1, -1), ivec2(0), gSize - 1), 0).a >= 0.93) {
                      float j = majorSilJumpAt(c + ivec2(-1, -1), dDL, majorThr, gSize);
                      if (j > 0.01) { diagSh = max(diagSh, j); shOutDir += vec2(-0.707, -0.707) * j; }
                    }
                    float mUL = max(max(rUL2, max(rL2U, rU2L)), max(max(rL2, rU2), max(rL, rU)));
                    if (rUL < 0.9999 && abs(dUL - d0) < surfTol && (mUL >= 0.9999 || (linFromRaw(mUL) - dUL) > majorThr) && texelFetch(tColor, clamp(c + ivec2(-1,  1), ivec2(0), gSize - 1), 0).a >= 0.93) {
                      float j = majorSilJumpAt(c + ivec2(-1,  1), dUL, majorThr, gSize);
                      if (j > 0.01) { diagSh = max(diagSh, j); shOutDir += vec2(-0.707,  0.707) * j; }
                    }
                    float mDR = max(max(rDR2, max(rR2D, rD2R)), max(max(rR2, rD2), max(rR, rD)));
                    if (rDR < 0.9999 && abs(dDR - d0) < surfTol && (mDR >= 0.9999 || (linFromRaw(mDR) - dDR) > majorThr) && texelFetch(tColor, clamp(c + ivec2( 1, -1), ivec2(0), gSize - 1), 0).a >= 0.93) {
                      float j = majorSilJumpAt(c + ivec2( 1, -1), dDR, majorThr, gSize);
                      if (j > 0.01) { diagSh = max(diagSh, j); shOutDir += vec2( 0.707, -0.707) * j; }
                    }
                  }
                }
                // 高分屏（DPR > 1.15）在连续大建筑平面上叠加第 2 像素极柔羽化（展开调用，彻底消除 GLSL 3.00 数组构造器）
                float sh2 = 0.0;
                if (uHd2dExtra.w > 1.15 && cardSh < 0.25 && diagSh < 0.25) {
                  float sh2Gain = clamp((uHd2dExtra.w - 1.15) * 0.65, 0.0, 0.50);
                  checkSh2Dir(c, ivec2( 1,  0), ivec2(0, 1), d0, rR, dR, rR2, surfTol, majorThr, maxR5, sh2Gain, gSize, sh2, shOutDir);
                  checkSh2Dir(c, ivec2(-1,  0), ivec2(0, 1), d0, rL, dL, rL2, surfTol, majorThr, maxR5, sh2Gain, gSize, sh2, shOutDir);
                  checkSh2Dir(c, ivec2( 0,  1), ivec2(1, 0), d0, rU, dU, rU2, surfTol, majorThr, maxR5, sh2Gain, gSize, sh2, shOutDir);
                  checkSh2Dir(c, ivec2( 0, -1), ivec2(1, 0), d0, rD, dD, rD2, surfTol, majorThr, maxR5, sh2Gain, gSize, sh2, shOutDir);
                }
                float shoulderGain = mix(0.84, 0.94, clamp((uHd2dExtra.w - 1.0) * 1.1, 0.0, 1.0)) * (isInterior ? 0.45 : 1.0);
                majorShoulder = max(max(cardSh * shoulderGain, diagSh * (shoulderGain * 0.72)), sh2);
                if (length(silOutDir) < 1e-4) silOutDir = shOutDir;
              }

              // 自行车/电瓶车简洁 1px 外侧单像素描边：画在紧贴车身外的背景像素（远景 localWpc > 0.085 自动关闭防亚像素频闪）
              bool hitBikeOuter = false;
              vec2 bikeOutDir = vec2(0.0);
              if (!isBike && !isNoOutline && localWpc <= 0.085) {
                if (bR && dR <= d0 + 0.025) { hitBikeOuter = true; bikeOutDir += vec2(-1.0,  0.0); }
                if (bL && dL <= d0 + 0.025) { hitBikeOuter = true; bikeOutDir += vec2( 1.0,  0.0); }
                if (bU && dU <= d0 + 0.025) { hitBikeOuter = true; bikeOutDir += vec2( 0.0, -1.0); }
                if (bD && dD <= d0 + 0.025) { hitBikeOuter = true; bikeOutDir += vec2( 0.0,  1.0); }
              }
              // 成排停放单车/电瓶车前后叠压时的 1px 清晰分隔线（仅在近中景且车叠车或临天空时生效）
              float bikeSepThr = max(0.09, 1.8 * localWpc);
              float bikeOverlap = 0.0;
              if (isBike && localWpc <= 0.085) {
                if (bR && dR - d0 > bikeSepThr) bikeOverlap = max(bikeOverlap, dR - d0);
                if (bL && dL - d0 > bikeSepThr) bikeOverlap = max(bikeOverlap, dL - d0);
                if (bU && dU - d0 > bikeSepThr) bikeOverlap = max(bikeOverlap, dU - d0);
                if (bD && dD - d0 > bikeSepThr) bikeOverlap = max(bikeOverlap, dD - d0);
              }
              bool hitBikeSep = isBike && (bikeOverlap > bikeSepThr || adjSky);

              bool hitSil = !isBike && !isFine && (farN > thr || adjSky);
              bool hitMajor = (majorCore > 0.02 || majorShoulder > 0.02);

              float ridgeThr = (isInterior ? 0.50 : 0.65) * localWpc;
              float creaseThr = (isInterior ? 0.54 : 0.78) * localWpc;
              float ridgeLim = isHedge ? ridgeThr * 1.55 : ridgeThr * 1.15;
              float creaseLim = creaseThr * 1.12;
              bool mayRidge = !aerialStable && !hitSil && !isBike && !isFine && (!foliage || (isHedge && localWpc < 0.10));
              bool mayCrease = !aerialStable && !hitSil && !isBike && !isFine && !foliage && (nearN < thr * 0.85);
              float lapPos = 0.0;
              float lapNeg = 0.0;
              if (mayRidge || mayCrease) {
                float lapD1 = (dUR + dDL - 2.0 * d0) * 0.7071;
                float lapD2 = (dUL + dDR - 2.0 * d0) * 0.7071;
                // 过滤路面/地坪微高差重叠缝（<6.5cm 的平行平面层叠错台）：仅当 lap 确实落在阈值区间 (lim, stepTol) 内才读取 2px 斜率
                float stepTol = 0.065;
                float slopeTol = 0.30 * localWpc;
                if ((mayRidge && lapX > ridgeLim && lapX < stepTol) || (mayCrease && lapX < -creaseLim && lapX > -stepTol)) {
                  float sP = linFromRaw(hasRing2 ? rR2 : rawD(c + ivec2( 2, 0), gSize)) - dR;
                  float sN = dL - linFromRaw(hasRing2 ? rL2 : rawD(c + ivec2(-2, 0), gSize));
                  if (abs(sP - sN) < slopeTol) lapX = 0.0;
                }
                if ((mayRidge && lapY > ridgeLim && lapY < stepTol) || (mayCrease && lapY < -creaseLim && lapY > -stepTol)) {
                  float sP = linFromRaw(hasRing2 ? rU2 : rawD(c + ivec2(0,  2), gSize)) - dU;
                  float sN = dD - linFromRaw(hasRing2 ? rD2 : rawD(c + ivec2(0, -2), gSize));
                  if (abs(sP - sN) < slopeTol) lapY = 0.0;
                }
                if ((mayRidge && lapD1 > ridgeLim && lapD1 < stepTol) || (mayCrease && lapD1 < -creaseLim && lapD1 > -stepTol)) {
                  float sP = (linFromRaw(hasRing2 ? rUR2 : rawD(c + ivec2( 2,  2), gSize)) - dUR) * 0.7071;
                  float sN = (dDL - linFromRaw(hasRing2 ? rDL2 : rawD(c + ivec2(-2, -2), gSize))) * 0.7071;
                  if (abs(sP - sN) < slopeTol) lapD1 = 0.0;
                }
                if ((mayRidge && lapD2 > ridgeLim && lapD2 < stepTol) || (mayCrease && lapD2 < -creaseLim && lapD2 > -stepTol)) {
                  float sP = (linFromRaw(hasRing2 ? rUL2 : rawD(c + ivec2(-2,  2), gSize)) - dUL) * 0.7071;
                  float sN = (dDR - linFromRaw(hasRing2 ? rDR2 : rawD(c + ivec2( 2, -2), gSize))) * 0.7071;
                  if (abs(sP - sN) < slopeTol) lapD2 = 0.0;
                }
                lapPos = max(max(lapX, lapY), max(lapD1, lapD2));
                lapNeg = min(min(lapX, lapY), min(lapD1, lapD2));
              }

              // 检测 1px 极细杆件（护栏竖杆/窗格/百叶/挑檐格栅）：左右或上下两侧同时深跌时由硬件 MSAA 负责平滑，抑制 1px 硬描边旋转频闪！
              float thinH = smoothstep(thr * 0.72, thr * 1.45, min(max(0.0, dR - d0), max(0.0, dL - d0)));
              float thinV = smoothstep(thr * 0.72, thr * 1.45, min(max(0.0, dU - d0), max(0.0, dD - d0)));
              float stableDet = 1.0 - max(thinH, thinV) * 0.92;
              // 远景航拍（localWpc > 0.095 m/px）进一步淡出屋顶花架/窗槽/球场线等亚像素细部描边防旋转闪动，常规校园近中景（<=0.060）保持锐利
              float farAerialFade = 1.0 - smoothstep(0.095, 0.200, localWpc) * 0.88;
              float fineZoomFade = (1.0 - smoothstep(0.060, 0.135, localWpc) * 0.72) * farAerialFade;

              bool hitRidge = mayRidge && (lapPos > ridgeLim);
              bool hitCrease = mayCrease && !hitRidge && (lapNeg < -creaseLim);
              if (aerialStable) {
                hitBikeOuter = false;
                hitBikeSep = false;
              }

              if (hitSil || hitMajor || hitRidge || hitCrease || hitBikeOuter || hitBikeSep) {
                float luma0 = dot(hdr, vec3(0.299, 0.587, 0.114));
                float distAtten = 1.0 - smoothstep(uFog.x * 1.1, uFog.y * 0.85, max(0.0, d0 - uFocus)) * 0.52;
                float edgeMix = isUltra ? (isInterior ? max(uHd2dExtra.z, 0.92) : uHd2dExtra.z) : 1.0;

                // 仅在真正命中描边的稀疏像素上重建世界坐标与最小梯度内部法线（极低开销，0 跨越轮廓伪影！）
                vec3 wPos = worldPosAt(c, raw, gSize);
                // 校园外围灰模背景板（严格避开 X > 1100 独立室内，按当前校区动态边界判定，全面兼容学院路/沙河/杭州/白马湖及任意开源高校！）
                bool inCampusRect1 = (wPos.x >= uCampusRect.x && wPos.x <= uCampusRect.y && wPos.z >= uCampusRect.z && wPos.z <= uCampusRect.w);
                bool inCampusRect2 = (wPos.x >= uCampusRect2.x && wPos.x <= uCampusRect2.y && wPos.z >= uCampusRect2.z && wPos.z <= uCampusRect2.w);
                bool isCityBackdrop = (wPos.x < 960.0) && !inCampusRect1 && !inCampusRect2;
                vec3 edged = hdr;

                if (isCityBackdrop) {
                  edged = hdr;
                } else {
                bool useR = (rR < 0.9999) && (rL >= 0.9999 || abs(dR - d0) <= abs(d0 - dL));
                bool useU = (rU < 0.9999) && (rD >= 0.9999 || abs(dU - d0) <= abs(d0 - dD));
                vec3 dxW = useR ? (worldPosAt(c + ivec2(1, 0), rR, gSize) - wPos) : (wPos - worldPosAt(c + ivec2(-1, 0), rL, gSize));
                vec3 dyW = useU ? (worldPosAt(c + ivec2(0, 1), rU, gSize) - wPos) : (wPos - worldPosAt(c + ivec2(0, -1), rD, gSize));
                vec3 crossN = cross(dxW, dyW);
                float cLen = length(crossN);
                vec3 wNorm = (cLen > 1e-6) ? (crossN / cLen) : vec3(0.0, 1.0, 0.0);

                float majorW = max(majorCore * stableDet, majorShoulder * mix(1.0, stableDet, 0.75));

                if (majorW > 0.02) {
                  // 整体建筑主外轮廓：高空航拍稳态模式柔和化主轮廓以根除 1px 硬边旋转跳变；常规校园 100% 保持原丰润笔触
                  float majorDark = mix(0.62, 0.44, smoothstep(0.03, 0.36, luma0));
                  vec3 majorInk = computeArtisticInk(hdr, luma0, wPos, wNorm, silOutDir, false, majorDark, 0.84, distAtten);
                  float majorAlpha = majorW * (0.90 + 0.08 * distAtten) * (aerialStable ? 0.52 : 1.0);
                  edged = mix(hdr, majorInk, majorAlpha);
                }

                if (hitSil && majorCore < 0.98 && (!aerialStable || foliage)) {
                  // 细节外轮廓：树木保留清晰稳固的「水彩主外轮廓描边」（仅对天空或 >1.15m 景深大跃迁生效，屏蔽树冠内部多面体浅缝闪烁，再经 FXAA 3.11 平滑斜线！）
                  bool isTreeOnly = foliage && !isHedge;
                  float treeSilThr = max(1.15, 6.5 * localWpc);
                  float folZoomAtten = foliage ? (1.0 - smoothstep(0.065, 0.155, localWpc) * (isHedge ? 0.62 : 0.48)) : mix(1.0, fineZoomFade, 0.72);
                  float rawDetStr = isTreeOnly
                    ? (adjSky ? 1.0 : smoothstep(treeSilThr, treeSilThr * 1.75, farN))
                    : smoothstep(thr, thr * (isHedge ? 2.05 : 1.58), farN);
                  float detStr = rawDetStr * (1.0 - majorCore) * folZoomAtten * (isTreeOnly ? 1.0 : stableDet);
                  float detDark = isInterior
                    ? mix(0.56, isTreeOnly ? 0.48 : 0.40, smoothstep(0.03, 0.36, luma0))
                    : mix(0.84, isHedge ? 0.68 : (isTreeOnly ? 0.58 : 0.72), smoothstep(0.03, 0.36, luma0));
                  vec3 detInk = computeArtisticInk(hdr, luma0, wPos, wNorm, silOutDir, foliage, detDark, isInterior ? 0.80 : (isHedge ? 0.72 : (isTreeOnly ? 0.76 : 0.70)), distAtten);
                  float detAlpha = detStr * (isInterior ? 0.78 : (isHedge ? 0.56 : (isTreeOnly ? 0.74 : 0.46)));
                  edged = mix(edged, detInk, detAlpha);
                } else if (hitRidge && majorW < 0.85) {
                  // 建筑凸折角与灌木修剪顶棱：室内无太阳阴影，用纤细 1px 深墨棱线勾勒白墙/桌椅/柜体转角；室外保持原向阳暖金高光细线
                  vec3 nR = normalize(vec3(dR - d0, 0.0, localWpc));
                  vec3 nL = normalize(vec3(d0 - dL, 0.0, localWpc));
                  vec3 nU = normalize(vec3(0.0, dU - d0, localWpc));
                  vec3 nD = normalize(vec3(0.0, d0 - dD, localWpc));
                  vec3 ridgeN = normalize(nR + nL + nU + nD);
                  float sunDotV = dot(ridgeN, uSunView);
                  float edgeStr = smoothstep(isHedge ? ridgeThr * 1.55 : ridgeThr * 1.15, ridgeThr * (isHedge ? 3.4 : 2.8), lapPos) * (1.0 - majorW * 0.85) * stableDet * fineZoomFade;
                  if (isHedge) {
                    float hRidgeFade = 1.0 - smoothstep(0.055, 0.100, localWpc);
                    vec3 hRidge = computeArtisticInk(hdr, luma0, wPos, wNorm, -ridgeN.xy, true, 0.76, 0.64, distAtten);
                    edged = mix(edged, hRidge, edgeStr * hRidgeFade * 0.38);
                  } else if (isInterior) {
                    float inRidgeDark = mix(0.70, 0.52, smoothstep(0.03, 0.36, luma0));
                    vec3 inRidge = computeArtisticInk(hdr, luma0, wPos, wNorm, -ridgeN.xy, false, inRidgeDark, 0.74, distAtten);
                    edged = mix(edged, inRidge, edgeStr * 0.54);
                  } else {
                    float nLuma = max(
                      max(dot(sColR.rgb, vec3(0.299, 0.587, 0.114)),
                          dot(sColL.rgb, vec3(0.299, 0.587, 0.114))),
                      max(dot(sColU.rgb, vec3(0.299, 0.587, 0.114)),
                          dot(sColD.rgb, vec3(0.299, 0.587, 0.114)))
                    );
                    float litMask = smoothstep(0.055, 0.22, max(luma0, nLuma * 0.90));
                    if (sunDotV > -0.05 && litMask > 0.15) {
                      float hiAmt = edgeStr * smoothstep(-0.07, 0.44, sunDotV) * litMask * mix(1.0, 0.35, uTimeMood.z);
                      vec3 warmRimTint = mix(vec3(1.06, 1.02, 0.93), vec3(1.12, 0.98, 0.86), uTimeMood.y);
                      vec3 warmRimAdd  = mix(vec3(0.020, 0.017, 0.010), vec3(0.032, 0.019, 0.009), uTimeMood.y);
                      vec3 litRidge = hdr * mix(1.0, uEdge.z * 0.92, hiAmt) * mix(vec3(1.0), warmRimTint, hiAmt) + warmRimAdd * hiAmt;
                      edged = mix(edged, litRidge, 1.0 - majorW);
                    } else {
                      float shAmt = edgeStr * 0.42;
                      vec3 shRidge = computeArtisticInk(hdr, luma0, wPos, wNorm, -ridgeN.xy, false, 0.80, 0.66, distAtten);
                      edged = mix(edged, shRidge, shAmt);
                    }
                  }
                } else if (hitCrease && majorW < 0.85) {
                  // 建筑凹折角/墙脚/家具贴地阴角：室内强化 1px 贴地接触描边弥补无阴影时的空间落位感
                  float crAmt = smoothstep(creaseThr * 1.12, creaseThr * 2.8, -lapNeg) * (1.0 - majorW * 0.85) * stableDet * fineZoomFade;
                  float crDark = isInterior
                    ? mix(0.60, 0.42, smoothstep(0.04, 0.35, luma0))
                    : mix(0.78, 0.58, smoothstep(0.04, 0.35, luma0));
                  vec3 crInk = computeArtisticInk(hdr, luma0, wPos, wNorm, -normalize(uSunView.xy + vec2(0.001)), false, crDark, 0.78, distAtten);
                  edged = mix(edged, crInk, crAmt * (isInterior ? 0.76 : 0.58));
                }

                if (hitBikeOuter) {
                  // 自行车/电瓶车外侧简洁 1px 单像素阴影描边（远景轻柔淡出防密排发闷，严守不盖建筑主轮廓）
                  float bikeZoomFade = 1.0 - smoothstep(0.055, 0.135, localWpc) * 0.38;
                  float bikeDark = mix(0.64, 0.46, smoothstep(0.03, 0.38, luma0));
                  vec3 bikeInk = computeArtisticInk(hdr, luma0, wPos, wNorm, bikeOutDir, false, bikeDark, 0.74, distAtten);
                  float bikeAlpha = (0.72 * bikeZoomFade) * (1.0 - majorW * 0.85);
                  edged = mix(edged, bikeInk, bikeAlpha);
                } else if (hitBikeSep) {
                  // 紧挨叠停的自行车/电瓶车之间 1px 清晰分隔线
                  float sepStr = adjSky ? 1.0 : smoothstep(bikeSepThr, bikeSepThr * 1.55, bikeOverlap);
                  float sepDark = mix(0.74, 0.54, smoothstep(0.03, 0.36, luma0));
                  vec3 sepInk = computeArtisticInk(hdr, luma0, wPos, wNorm, silOutDir, false, sepDark, 0.70, distAtten);
                  edged = mix(edged, sepInk, sepStr * 0.56);
                }
                }

                hdr = mix(hdr, edged, edgeMix);
              }
            }

            // ③ 极致双尺度屏幕空间接触阴影 AO（近距压实窗框/栏杆/路缘接缝 + 远距压实楼体墙脚/连廊/檐下大暗腔！）
            if (isUltra && uHd2d.w > 0.01) {
              int r1 = max(2, int(floor(2.4 * uHd2dExtra.w + 0.5)));
              int r2Half = max(3, int(floor(3.4 * uHd2dExtra.w + 0.5)));
              float range1 = max(0.55, localWpc * 11.5);
              float range2 = max(1.45, localWpc * 28.0);
              float aoAcc =
                sampleAoDir(c, ivec2( 1,  0), d0, r1, r2Half, range1, range2, gSize) +
                sampleAoDir(c, ivec2(-1,  0), d0, r1, r2Half, range1, range2, gSize) +
                sampleAoDir(c, ivec2( 0,  1), d0, r1, r2Half, range1, range2, gSize) +
                sampleAoDir(c, ivec2( 0, -1), d0, r1, r2Half, range1, range2, gSize);
              float ao = clamp(aoAcc * 0.27 * uHd2d.w, 0.0, 0.56);
              // 冷蓝天光遮蔽色（深沉扎实且清澈通透不发脏）
              vec3 aoTint = mix(vec3(1.0), vec3(0.72, 0.80, 0.98), ao);
              hdr *= (1.0 - ao * 0.62) * aoTint;
            }

            float fogZoomMul = 1.0 + smoothstep(45.0, 220.0, uFocus) * 1.8;
            float fogZoomAtten = 1.0 - smoothstep(60.0, 200.0, uFocus) * 0.55;
            float f = smoothstep(uFog.x * fogZoomMul, uFog.y * fogZoomMul, d0 - uFocus) * uFog.z * fogZoomAtten;
            hdr = mix(hdr, uFogColor, f);
          }

          // ④ 极致 HD-2D 柔和辉光 + 天光斜照雾韵 + 暖亮冷暗电影调色 + 柔美微缩暗角
          if (isUltra) {
            vec3 bloom = texture2D(tBloom, uv).rgb;
            hdr += bloom * uHd2d.y;

            // 沿太阳方向的电影级 Mie 前向大气逆光散射光幕（按景深分离：近景前景树冠清澈不发灰，中远景与天空泛出柔金空气感！）
            vec3 sunVN = normalize(uSunView + vec3(0.0, 0.0, -0.0001));
            vec2 sun2 = normalize(sunVN.xy + vec2(0.001, 0.001));
            float facingSun = mix(0.22, 1.0, smoothstep(0.18, -0.72, sunVN.z));
            float sunSide = clamp(dot(uv - vec2(0.5), sun2) + 0.46, 0.0, 1.0);
            float hazeZoomAtten = 1.0 - smoothstep(60.0, 180.0, uFocus) * 0.62;
            float airDepthMask = sky ? 1.0 : mix(0.16, 1.0, smoothstep(14.0, 62.0, d0));
            float hazeGlow = (sunSide > 1e-4 ? pow(sunSide, 2.1) : 0.0) * uHd2dExtra.y * facingSun * hazeZoomAtten * airDepthMask;
            vec3 sunAirTint = mix(vec3(1.10, 1.04, 0.92), vec3(1.36, 0.94, 0.58), uTimeMood.y);
            vec3 airBase = mix(uFogColor, vec3(1.00, 0.72, 0.42), uTimeMood.y * 0.52);
            hdr += airBase * hazeGlow * sunAirTint * 0.52;
          }

          vec3 col = aces(hdr, uExposure);

          if (isUltra) {
            // 暖亮部 / 冷暗部电影级分离色调 + 柔顺胶片 S 曲线微对比（沉实暗角、通透高光）
            float lum = dot(col, vec3(0.299, 0.587, 0.114));
            vec3 splitTint = mix(uCoolSplit, uWarmSplit, smoothstep(0.16, 0.74, lum));
            col *= splitTint;
            // 克制电影胶片 S 曲线：压实极暗部 10% 立体层次，中亮部自然通透
            vec3 sCurve = col * col * (3.0 - 2.0 * col);
            col = mix(col, sCurve, 0.16);
            // 轻微自然鲜明度（保护高饱和不过曝）
            float lum2 = dot(col, vec3(0.299, 0.587, 0.114));
            float maxC = max(max(col.r, col.g), col.b);
            float minC = min(min(col.r, col.g), col.b);
            float satBoost = (1.0 - (maxC - minC)) * 0.12;
            col = mix(vec3(lum2), col, 1.0 + satBoost);
            // 柔和微缩景观暗角
            vec2 vc = (uv - 0.5) * vec2(1.15, 1.0);
            float vig = 1.0 - smoothstep(0.38, 0.96, dot(vc, vc) * 1.45) * uHd2dExtra.x;
            col = clamp(col * vig, 0.0, 1.0);
          }

          vec3 srgbOut = toSRGB(col);

          // ⑤ 焦距自适应清透远近透视（全程以相机焦距 uFocus 为锚，拉远俯瞰与正交模式零雾蒙蒙发白）：
          // - 聚焦主体与近景：100% 饱满清晰原色 + 轻微鲜明度提振；
          // - 拉远俯瞰时自动拉远起雾锚点、拉宽过渡带并大幅压低空气发白权重，确保全校建筑/树冠/道路通透明亮；
          // - 仅对真正远端天际保留极克制清朗空气透视。
          if (!sky) {
            float zoomT = smoothstep(40.0, 180.0, uFocus);
            float depthAnchor = max(55.0, uFocus * 1.18 + 30.0);
            float spanScale = 1.0 + zoomT * 2.4;
            float zoomClear = 1.0 - zoomT * 0.72;
            float nearVivid = 1.0 - smoothstep(max(14.0, uFocus * 0.55), depthAnchor, d0);
            float dMid = smoothstep(depthAnchor, depthAnchor + 95.0 * spanScale, d0);
            float dFar = smoothstep(depthAnchor + 65.0 * spanScale, depthAnchor + 260.0 * spanScale, d0);
            float dayOrSun = clamp(uTimeMood.x + uTimeMood.y * 0.92, 0.0, 1.0);

            // ① 近景与聚焦主体保持 100% 原色鲜艳（轻微鲜明度提振）
            float lumNear = dot(srgbOut, vec3(0.299, 0.587, 0.114));
            srgbOut = mix(vec3(lumNear), srgbOut, 1.0 + nearVivid * 0.07 * dayOrSun);

            // ② 仅对极远景保留轻柔清透空气感（拉远俯瞰时衰减至几乎无雾）
            float sLum = dot(srgbOut, vec3(0.299, 0.587, 0.114));
            float satFade = clamp(dMid * 0.10 + dFar * 0.14, 0.0, 0.24) * dayOrSun * zoomClear;
            srgbOut = mix(srgbOut, vec3(sLum), satFade);

            vec3 paleHorizon = mix(vec3(0.83, 0.90, 0.96), vec3(0.92, 0.80, 0.82), uTimeMood.y);
            float paleMix = clamp(dMid * 0.10 + dFar * 0.16, 0.0, 0.26) * dayOrSun * zoomClear;
            float shadowWeight = mix(1.06, 0.82, smoothstep(0.18, 0.82, sLum));
            srgbOut = mix(srgbOut, paleHorizon, clamp(paleMix * shadowWeight, 0.0, 0.28));

            // ③ 夜晚极远景轻柔深靛蓝收敛
            float nFade = clamp(dMid * 0.10 + dFar * 0.14, 0.0, 0.22) * uTimeMood.z * zoomClear;
            srgbOut = mix(srgbOut, vec3(0.11, 0.14, 0.23), nFade);
            srgbOut = clamp(srgbOut, 0.0, 1.0);
          }

          float outAlpha = uOutputLuma > 0.5 ? dot(srgbOut, vec3(0.299, 0.587, 0.114)) : 1.0;
          gl_FragColor = vec4(srgbOut, outAlpha);
        }
      `,
    });
  }
}

const _tmpV2 = new Vector2();
const _tmpM4 = new Matrix4();
const _QUAD_CAM = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
const _SCREEN_PROBE_PTS = [
  [0.50, 0.50],
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
  [0.50, 0.18],
  [0.50, 0.82],
  [0.18, 0.50],
  [0.82, 0.50],
];
