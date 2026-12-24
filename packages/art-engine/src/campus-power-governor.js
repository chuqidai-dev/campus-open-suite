// hibuaa 跨平台功耗与帧率调度器（PC / 轻薄本集显 / MacBook Air / 手机统一生效）
// 职责：
// 1. 启动即识别集显/轻薄本/软渲染 GPU，自动匹配零 MSAA + RGBA8 缓冲 + 合理 DPR + 轻量玻璃 UI；
// 2. 运行期内置零开销自适应帧率护航（连续掉帧自动按 1→2→3 阶平稳减负，绝不反复抖动）；
// 3. 统一管理全平台 60 FPS 上限与静止/失焦自适应降帧（0ms 瞬时唤醒）；
// 4. 统一输出水面镜面反射预算（高画质独显启用、轻薄本集显/省电/普通/移动端零开销回退）。

export function detectGpuProfile(renderer) {
  let rendererName = '';
  try {
    const gl = renderer?.getContext?.();
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      rendererName = String(
        (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || ''
      ).trim();
    }
  } catch {}
  const cores = (typeof navigator !== 'undefined' && Number(navigator.hardwareConcurrency)) || 0;
  const memGB = (typeof navigator !== 'undefined' && Number(navigator.deviceMemory)) || 0;

  const isSoftware = /SwiftShader|llvmpipe|Microsoft Basic Render|Software|ANGLE.*WARP|Apple Software/i.test(rendererName);
  const isDiscrete = !isSoftware && /NVIDIA|GeForce|Quadro|RTX|GTX|Tesla|Radeon\s+RX\b|Radeon\s+Pro\b|AMD\s+RX\b|FirePro|Arc\s+[AB]\d{3}|Apple\s+M\d+\s+(Pro|Max|Ultra)/i.test(rendererName);
  const isIntegratedBrand = !isSoftware && !isDiscrete && (
    /Intel.*(UHD|HD\s*Graphics|Iris|Graphics|Arc\(TM\)|Arc\s+Graphics|GMA)/i.test(rendererName) ||
    /AMD.*Radeon(\(TM\))?\s*(Graphics|Vega|610M|660M|680M|740M|760M|780M|860M|880M|890M|R[2-7]\b)/i.test(rendererName) ||
    /Radeon\s+Vega\s+[36789]\b|Radeon\s+Vega\s+1[01]\b/i.test(rendererName)
  );
  // 浏览器隐私屏蔽显卡型号时，按低核低内存轻薄本特征兜底识别
  const isLowSpecFallback = !isSoftware && !isDiscrete && !rendererName && cores > 0 && cores <= 4 && memGB > 0 && memGB <= 8;
  const tier = isSoftware ? 'software' : ((isIntegratedBrand || isLowSpecFallback) ? 'integrated' : 'discrete');
  return {
    tier,
    rendererName: rendererName || 'unknown',
    cores,
    memGB,
    isSoftware,
    isLowGpu: tier === 'software' || tier === 'integrated',
  };
}

export function computeTargetMsaaSamples(
  maxSamples,
  { isTouch = false, qualityTier = 'high', powerSaveMode = false, lowGpu = false, reliefLevel = 0 } = {}
) {
  if (maxSamples < 2 || isTouch || powerSaveMode || qualityTier === 'normal') return 0;
  // 轻薄本集显或已触发运行时流畅护航（reliefLevel >= 1）：关闭离屏 MSAA，由 FXAA 3.11 抗锯齿，立省 50%+ 显存带宽与 Depth Blit 卡顿
  if (lowGpu || reliefLevel >= 1) return 0;
  // 优质档已搭配 FXAA 3.11 边缘抗锯齿：2x MSAA 即可完全压平几何锯齿，
  // 相比 4x MSAA RGBA16F 立省 50% 显存带宽与 Apple Silicon TBDR Tile 解析发热；极致档保留 4x MSAA；普通档单采样直出省载。
  if (qualityTier === 'ultra') return Math.min(4, maxSamples);
  return Math.min(2, maxSamples);
}

export function createPowerGovernor({ isTouchDevice = false, gpuProfile = null } = {}) {
  let lastActiveInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let lastRenderedMs = -1;
  let windowFocused = typeof document === 'undefined' ? true : (typeof document.hasFocus === 'function' ? document.hasFocus() : true);
  let lastTargetFps = isTouchDevice ? 45 : 60;
  let lastIdle = false;
  let lastUnfocused = false;

  let _gpuProfile = gpuProfile || { tier: 'discrete', rendererName: 'unknown', isSoftware: false, isLowGpu: false };
  const baseLevelFor = (prof) => (prof?.isSoftware ? 3 : (prof?.isLowGpu ? 2 : 0));
  let _reliefLevel = baseLevelFor(_gpuProfile);
  let _frameEmaMs = 16.67;
  let _slowAccumMs = 0;
  let _activeWarmSamples = 0;

  const markActivity = () => {
    lastActiveInputMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  };

  let lastPointerMoveWakeMs = 0;
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', markActivity, { passive: true });
    window.addEventListener('pointermove', (ev) => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (ev.buttons > 0 || ev.pointerType === 'touch' || (now - lastPointerMoveWakeMs) > 250) {
        lastPointerMoveWakeMs = now;
        markActivity();
      }
    }, { passive: true });
    window.addEventListener('touchstart', markActivity, { passive: true });
    window.addEventListener('touchmove', markActivity, { passive: true });
    window.addEventListener('wheel', markActivity, { passive: true });
    window.addEventListener('keydown', markActivity, { passive: true });
    window.addEventListener('focus', () => {
      windowFocused = true;
      lastRenderedMs = -1;
      markActivity();
    });
    window.addEventListener('blur', () => {
      windowFocused = false;
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
        lastRenderedMs = -1;
        markActivity();
      }
    });
  }

  function setGpuProfile(profile) {
    if (!profile) return;
    _gpuProfile = profile;
    const baseLevel = baseLevelFor(profile);
    if (baseLevel > _reliefLevel) _reliefLevel = baseLevel;
  }

  function setReliefLevel(level) {
    const clamped = Math.max(0, Math.min(3, Math.floor(Number(level) || 0)));
    _reliefLevel = clamped;
    _slowAccumMs = 0;
    _activeWarmSamples = 0;
    return _reliefLevel;
  }

  function resetRelief() {
    _reliefLevel = baseLevelFor(_gpuProfile);
    _frameEmaMs = 16.67;
    _slowAccumMs = 0;
    _activeWarmSamples = 0;
    return _reliefLevel;
  }

  // 运行期自适应帧率护航：仅在场景流式预热完毕后的真实活动帧上统计，连续持续掉帧才阶梯减负（绝不因冷启动/切图误触发）
  function recordActiveFrame(rawDtMs, { active = true, powerSaveMode = false } = {}) {
    if (!active || powerSaveMode || _reliefLevel >= 3) return -1;
    if (!Number.isFinite(rawDtMs) || rawDtMs < 4 || rawDtMs > 450) return -1;
    _activeWarmSamples++;
    if (_activeWarmSamples <= 45) {
      _frameEmaMs = _frameEmaMs * 0.85 + Math.min(rawDtMs, 65) * 0.15;
      return -1;
    }
    _frameEmaMs = _frameEmaMs * 0.90 + Math.min(rawDtMs, 110) * 0.10;
    const isDiscrete = _gpuProfile.tier === 'discrete';
    const threshMs = _reliefLevel === 0
      ? (isDiscrete ? 36.0 : 30.0)
      : (_reliefLevel === 1 ? 35.0 : 41.0);
    const holdMs = _reliefLevel === 0
      ? (isDiscrete ? 4200 : 2800)
      : (_reliefLevel === 1 ? 3500 : 4000);
    if (_frameEmaMs >= threshMs) {
      _slowAccumMs += Math.min(rawDtMs, 80);
      if (_slowAccumMs >= holdMs) {
        _reliefLevel = Math.min(3, _reliefLevel + 1);
        _slowAccumMs = 0;
        _activeWarmSamples = 0;
        _frameEmaMs = 20;
        return _reliefLevel;
      }
    } else if (_slowAccumMs > 0) {
      _slowAccumMs = Math.max(0, _slowAccumMs - rawDtMs * 0.6);
    }
    return -1;
  }

  function computeOptimalDpr(viewportWidth, qualityTier = 'high', powerSaveMode = false, opts = null) {
    const raw = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
    const isNarrow = isTouchDevice || viewportWidth <= 860;
    const isHiDpiDesktop = !isNarrow && raw >= 1.45; // MacBook Retina 2x 与 Windows 150% 高分屏统一纳入高清省载档
    const lowGpu = opts?.lowGpu ?? _gpuProfile.isLowGpu;
    const isSoftware = opts?.isSoftware ?? _gpuProfile.isSoftware;
    const reliefLevel = opts?.reliefLevel ?? _reliefLevel;

    if (isSoftware || reliefLevel >= 3) {
      return Math.min(raw, isNarrow ? 0.80 : 0.85);
    }
    if (powerSaveMode) {
      return Math.min(raw, isNarrow ? 0.92 : (lowGpu ? 0.88 : 1.0));
    }
    if (qualityTier === 'normal') {
      return Math.min(raw, isNarrow ? 0.92 : ((lowGpu || reliefLevel >= 2) ? 0.92 : 1.05));
    }
    if (qualityTier === 'ultra') {
      if (isNarrow) return Math.min(raw, 1.30);
      if (lowGpu || reliefLevel >= 2) return Math.min(raw, 1.05);
      if (viewportWidth > 2000) return Math.min(raw, 1.45);
      return Math.min(raw, isHiDpiDesktop ? 1.50 : 1.65);
    }
    // 轻薄本集显 / 2 级护航：锁 1.0x 原生逻辑像素（2K+ 大屏压至 0.95x），立减 36%~50% 片元像素填充量
    if (!isNarrow && (lowGpu || reliefLevel >= 2)) {
      return Math.min(raw, viewportWidth > 1600 ? 0.95 : 1.0);
    }
    if (!isNarrow && reliefLevel >= 1) {
      return Math.min(raw, viewportWidth > 1600 ? 1.05 : 1.12);
    }
    // high（默认推荐）：Retina 2x 屏按 1.25 渲染，相比 1.50 削减 31% 像素填充与发热，同时保持清晰锐利
    if (isNarrow) return Math.min(raw, 1.15);
    if (viewportWidth > 2000) return Math.min(raw, 1.25);
    return Math.min(raw, isHiDpiDesktop ? 1.25 : 1.40);
  }

  function evaluateFrameBudget({ nowMs, frameNo, powerSaveMode = false, userMovingOrBusy = false, activeMiniGame = false }) {
    if (userMovingOrBusy) {
      lastActiveInputMs = nowMs;
    }

    // 首 4 帧直接全速完成首屏与小地图预热
    if (frameNo < 4) {
      lastTargetFps = 60;
      lastIdle = false;
      lastUnfocused = false;
      lastRenderedMs = nowMs;
      return { skip: false, targetFps: 60, isIdle: false, isUnfocused: false, maxDtClamp: 0.065 };
    }

    const idleMs = nowMs - lastActiveInputMs;
    const unfocused = !isTouchDevice && !windowFocused && !userMovingOrBusy && !activeMiniGame;
    let targetFps = 60;
    let isIdle = false;

    if (activeMiniGame) {
      // 小游戏/试飞/社区保持流畅操作，同时高刷屏精准半帧限热（省电模式 30 帧）
      targetFps = powerSaveMode ? 30 : 60;
      isIdle = false;
    } else if (powerSaveMode) {
      isIdle = idleMs > 2500;
      targetFps = unfocused ? 10 : (isIdle ? 15 : 30);
    } else if (isTouchDevice) {
      isIdle = idleMs > 12000;
      targetFps = isIdle ? 30 : 60;
    } else {
      // PC / MacBook Air 默契自控热功耗：赏景 20s 内满帧丝滑（花瓣/落叶绝不掉成 12fps 幻灯片），深度静置 60s 柔降至 24 FPS、失焦可见窗口保 30 FPS
      if (unfocused) {
        isIdle = true;
        targetFps = 30;
      } else if (idleMs > 60000) {
        isIdle = true;
        targetFps = 24;
      } else if (idleMs > 20000) {
        isIdle = true;
        targetFps = 30;
      } else {
        isIdle = false;
        targetFps = 60;
      }
    }

    lastTargetFps = targetFps;
    lastIdle = isIdle;
    lastUnfocused = unfocused;

    let minIntervalMs;
    if (!powerSaveMode && !isIdle && !unfocused && targetFps >= 60) {
      minIntervalMs = isTouchDevice ? 13.5 : 9.8;
    } else {
      minIntervalMs = (1000 / targetFps) - 2.0;
    }
    if (lastRenderedMs > 0 && (nowMs - lastRenderedMs) < minIntervalMs) {
      return { skip: true, targetFps, isIdle, isUnfocused: unfocused, maxDtClamp: 0.11 };
    }

    lastRenderedMs = nowMs;
    const maxDtClamp = (isTouchDevice || powerSaveMode || isIdle) ? 0.11 : 0.065;
    return { skip: false, targetFps, isIdle, isUnfocused: unfocused, maxDtClamp };
  }

  function getWaterMirrorBudget({ qualityTier = 'high', powerSaveMode = false, isIdle = false, isUnfocused = false, lowGpu = null, reliefLevel = null } = {}) {
    const useLowGpu = lowGpu !== null ? lowGpu : _gpuProfile.isLowGpu;
    const useRelief = reliefLevel !== null ? reliefLevel : _reliefLevel;
    if (isTouchDevice || powerSaveMode || qualityTier === 'normal' || useLowGpu || useRelief >= 1) {
      return { enabled: false };
    }
    if (qualityTier === 'ultra') {
      return {
        enabled: true,
        size: 256,
        maxDist: 102,
        orthoMaxDist: 92,
        orthoMaxSpan: 140,
        far: 125,
        moveIntervalMs: 75,
        stillIntervalMs: 460,
        idleIntervalMs: 1200,
        isIdle: isIdle || isUnfocused,
      };
    }
    // high（默认独显）：192x192（省 44% 填充率）+ 84m 近湖激活 + 105m 局部池畔裁剪面 + 旋转 140ms / 走动 580ms
    return {
      enabled: true,
      size: 192,
      maxDist: 84,
      orthoMaxDist: 78,
      orthoMaxSpan: 126,
      far: 105,
      moveIntervalMs: 140,
      stillIntervalMs: 650,
      idleIntervalMs: 1400,
      isIdle: isIdle || isUnfocused,
    };
  }

  function resetFrameClock() {
    lastRenderedMs = -1;
  }

  return {
    markActivity,
    resetFrameClock,
    setGpuProfile,
    getGpuProfile: () => _gpuProfile,
    getReliefLevel: () => _reliefLevel,
    setReliefLevel,
    resetRelief,
    recordActiveFrame,
    computeOptimalDpr,
    evaluateFrameBudget,
    getWaterMirrorBudget,
    getState: () => ({
      targetFps: lastTargetFps,
      idleThrottled: lastIdle,
      unfocused: lastUnfocused,
      windowFocused,
      gpuTier: _gpuProfile.tier,
      reliefLevel: _reliefLevel,
      frameEmaMs: +_frameEmaMs.toFixed(1),
    }),
  };
}
