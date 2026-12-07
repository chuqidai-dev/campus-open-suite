/**
 * hibuaa · 阿里云验证码 2.0（Captcha 2.0）前端按需懒加载桥接器
 * - 首屏 0 开销：仅在服务端启用且用户点击「注册」或「获取邮箱验证码」时按需加载官方 AliyunCaptcha.js
 * - 支持「无痕验证」（正常同学无感知直过，疑似脚本自动弹滑块/拼图）与「滑块/拼图」全部弹出式形态
 * - 自动提升阿里云弹窗 z-index 高于校园模态框，并监听弹窗取消/关闭/超时，确保按钮绝不卡死
 */

const SDK_URL = 'https://o.alicdn.com/captcha-frontend/aliyunCaptcha/AliyunCaptcha.js';
const HOST_EL_ID = 'campus-aliyun-captcha-el';
const TRIGGER_BTN_ID = 'campus-aliyun-captcha-btn';
const STYLE_ID = 'campus-aliyun-captcha-zfix';

let cachedConfig = null;
let configPromise = null;
let sdkPromise = null;
let initPromise = null;
let captchaInstance = null;
let initedKey = '';
let activeRun = null;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    #${HOST_EL_ID}, #${TRIGGER_BTN_ID} { position: fixed; left: -9999px; top: -9999px; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
    #aliyunCaptcha-mask, #aliyunCaptcha-window-popup, .aliyunCaptcha-mask, .aliyunCaptcha-window-popup { z-index: 1000001 !important; }
  `;
  (document.head || document.documentElement).appendChild(st);
}

function ensureDom() {
  ensureStyle();
  let hostEl = document.getElementById(HOST_EL_ID);
  if (!hostEl) {
    hostEl = document.createElement('div');
    hostEl.id = HOST_EL_ID;
    document.body.appendChild(hostEl);
  }
  let triggerBtn = document.getElementById(TRIGGER_BTN_ID);
  if (!triggerBtn) {
    triggerBtn = document.createElement('button');
    triggerBtn.id = TRIGGER_BTN_ID;
    triggerBtn.type = 'button';
    triggerBtn.tabIndex = -1;
    triggerBtn.setAttribute('aria-hidden', 'true');
    document.body.appendChild(triggerBtn);
  }
  return { hostEl, triggerBtn };
}

export function setAliyunCaptchaConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return;
  cachedConfig = {
    enabled: Boolean(cfg.enabled && cfg.prefix && cfg.sceneId),
    prefix: String(cfg.prefix || ''),
    sceneId: String(cfg.sceneId || ''),
    region: String(cfg.region || 'cn') || 'cn',
    guardLogin: Boolean(cfg.guardLogin),
  };
}

export async function getAliyunCaptchaConfig() {
  if (cachedConfig) return cachedConfig;
  if (!configPromise) {
    configPromise = fetch('/api/captcha/config', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setAliyunCaptchaConfig(d || { enabled: false });
        return cachedConfig;
      })
      .catch(() => ({ enabled: false, prefix: '', sceneId: '', region: 'cn', guardLogin: false }))
      .finally(() => { configPromise = null; });
  }
  return configPromise;
}

function loadSdk(cfg) {
  window.AliyunCaptchaConfig = {
    region: cfg.region || 'cn',
    prefix: cfg.prefix,
  };
  if (typeof window.initAliyunCaptcha === 'function') return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${SDK_URL}"]`);
    if (existing && typeof window.initAliyunCaptcha === 'function') {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      sdkPromise = null;
      reject(new Error('安全验证组件加载超时，请检查网络后重试'));
    }, 10000);
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    script.onload = () => {
      clearTimeout(timer);
      if (typeof window.initAliyunCaptcha === 'function') resolve();
      else {
        sdkPromise = null;
        reject(new Error('安全验证组件初始化失败，请刷新页面重试'));
      }
    };
    script.onerror = () => {
      clearTimeout(timer);
      sdkPromise = null;
      reject(new Error('安全验证组件加载失败，请检查网络或关闭广告拦截后重试'));
    };
    (document.head || document.documentElement).appendChild(script);
  });
  return sdkPromise;
}

function isPopupVisible() {
  const pop = document.getElementById('aliyunCaptcha-window-popup');
  if (!pop) return false;
  const cs = window.getComputedStyle(pop);
  return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
}

async function ensureInitialized(cfg, lang = 'cn') {
  const key = `${cfg.region}|${cfg.prefix}|${cfg.sceneId}|${lang}`;
  if (captchaInstance && initedKey === key) return captchaInstance;
  if (initPromise && initedKey === key) return initPromise;

  ensureDom();
  await loadSdk(cfg);

  initedKey = key;
  initPromise = new Promise((resolve, reject) => {
    let settled = false;
    const done = (inst) => {
      if (settled) return;
      settled = true;
      captchaInstance = inst;
      resolve(inst);
    };
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        initPromise = null;
        initedKey = '';
        reject(new Error('安全验证初始化超时，请稍后重试'));
      }
    }, 10000);

    try {
      const maybePromise = window.initAliyunCaptcha({
        SceneId: cfg.sceneId,
        prefix: cfg.prefix,
        mode: 'popup',
        element: `#${HOST_EL_ID}`,
        button: `#${TRIGGER_BTN_ID}`,
        language: lang === 'en' ? 'en' : 'cn',
        slideStyle: { width: 320, height: 40 },
        getInstance: (inst) => {
          clearTimeout(timer);
          done(inst);
        },
        captchaVerifyCallback: async (captchaVerifyParam) => {
          const run = activeRun;
          if (!run) return { captchaResult: true, bizResult: true };
          run.callbackEntered = true;
          try {
            const value = await run.taskFn(captchaVerifyParam);
            run.finishResolve(value);
            return { captchaResult: true, bizResult: true };
          } catch (err) {
            run.finishReject(err);
            const isCaptchaFail = Boolean(err && err.data && err.data.captchaFailed);
            return isCaptchaFail
              ? { captchaResult: false, bizResult: false }
              : { captchaResult: true, bizResult: true };
          }
        },
        onBizResultCallback: () => {},
        onError: (errInfo) => {
          if (activeRun && !activeRun.callbackEntered) {
            activeRun.finishReject(new Error(errInfo?.msg || '安全验证出现异常，请重试'));
          }
        },
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then((inst) => {
          if (inst) {
            clearTimeout(timer);
            done(inst);
          }
        }).catch((err) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            initPromise = null;
            initedKey = '';
            reject(err || new Error('安全验证初始化失败'));
          }
        });
      }
    } catch (err) {
      clearTimeout(timer);
      initPromise = null;
      initedKey = '';
      reject(err);
    }
  });
  return initPromise;
}

/**
 * 以阿里云验证码 2.0 保护一个异步业务提交函数：
 * - 若服务端未开启验证码，直接执行 taskFn('')（零打扰）
 * - 若服务端开启验证码，先触发无痕/弹出式人机验证，再将一次性 captchaVerifyParam 传给 taskFn(captchaVerifyParam)
 */
export async function runWithAliyunCaptcha(taskFn, opts = {}) {
  const cfg = await getAliyunCaptchaConfig();
  if (!cfg || !cfg.enabled) {
    return taskFn('');
  }
  if (opts.kind === 'login' && !cfg.guardLogin) {
    return taskFn('');
  }
  if (activeRun) {
    throw new Error('正在进行安全验证，请先完成当前验证');
  }

  const lang = opts.lang === 'en' ? 'en' : 'cn';
  const inst = await ensureInitialized(cfg, lang);

  return new Promise((resolve, reject) => {
    let settled = false;
    let sawPopup = false;
    let pollTimer = null;
    let timeoutTimer = null;

    const cleanup = () => {
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
      if (timeoutTimer) { clearTimeout(timeoutTimer); timeoutTimer = null; }
      if (activeRun === run) activeRun = null;
    };

    const run = {
      taskFn,
      callbackEntered: false,
      finishResolve: (val) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(val);
      },
      finishReject: (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      },
    };
    activeRun = run;

    // 监听用户主动关闭滑块/拼图弹窗，防止按钮一直卡在加载态
    pollTimer = setInterval(() => {
      if (settled || run.callbackEntered) return;
      const vis = isPopupVisible();
      if (vis) {
        sawPopup = true;
      } else if (sawPopup) {
        // 弹窗刚关闭，给 350ms 缓冲以免误杀刚刚通过的异步回调
        setTimeout(() => {
          if (!settled && !run.callbackEntered && !isPopupVisible()) {
            const cancelErr = new Error('已取消安全验证');
            cancelErr.cancelled = true;
            run.finishReject(cancelErr);
          }
        }, 350);
      }
    }, 250);

    timeoutTimer = setTimeout(() => {
      if (!settled && !run.callbackEntered) {
        run.finishReject(new Error('安全验证超时，请重新点击提交'));
      }
    }, 90000);

    try {
      const btn = document.getElementById(TRIGGER_BTN_ID);
      if (btn && typeof btn.onclick === 'function') {
        btn.click();
      } else if (inst && typeof inst.show === 'function') {
        inst.show();
      } else if (btn) {
        btn.click();
      } else {
        throw new Error('安全验证触发器未就绪');
      }
    } catch (err) {
      run.finishReject(err);
    }
  });
}
