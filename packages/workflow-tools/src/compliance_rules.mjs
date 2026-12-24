/**
 * Open-Source Privacy, IP & Compliance Desensitization Static Rules (compliance_rules.mjs · Gate 2C SSOT)
 *
 * Shared by:
 *   1) verify_demo3d.mjs (TEMPLATE_COMPLIANCE_SENSITIVE)
 *   2) building_fidelity_gate.mjs (Gate G: COMPLIANCE_SENSITIVE_FORBIDDEN)
 *   3) External PR/MR CI workflows (`npm run verify`)
 *
 * Enforces automatic stripping even when items appear in local reference photos:
 *   - Zero school emblems/logos, QR codes, calligraphy/serif copyrighted sign fonts
 *   - Zero third-party commercial brand names on 3D signs/posters
 *   - Zero real landline/mobile phone numbers
 *   - Zero CCTV cameras, card-reader boxes, fire hydrants/extinguishers, utility houses, outdoor tank cages
 *   - Zero hardcoded real room numbers or administrative department titles inside interior modules
 *   - Zero external photo/video filenames or sensitive provenance notes leaked in model .js comments
 */
import path from 'node:path';

export function extractJsComments(src) {
  const comments = [];
  const len = src.length;
  let i = 0;
  let prevTokenType = 'start';
  const templateBraceDepth = [];

  const isIdentChar = (c) => /[A-Za-z0-9_$]/.test(c);
  const canStartRegex = () => prevTokenType === 'start' || prevTokenType === 'op' || prevTokenType === 'kw';
  const REGEX_PRECEDING_KW = new Set(['return', 'case', 'throw', 'in', 'instanceof', 'typeof', 'void', 'delete', 'new', 'of', 'yield', 'await', 'else', 'do']);

  while (i < len) {
    const ch = src[i];
    const next = src[i + 1];

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') { i++; continue; }

    if (ch === '/' && next === '/') {
      const start = i;
      i += 2;
      while (i < len && src[i] !== '\n' && src[i] !== '\r') i++;
      comments.push({ type: 'line', start, end: i, text: src.slice(start, i) });
      continue;
    }

    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < len && !(src[i] === '*' && src[i + 1] === '/')) i++;
      if (i < len) i += 2;
      comments.push({ type: 'block', start, end: i, text: src.slice(start, i) });
      continue;
    }

    if (ch === "'" || ch === '"') {
      const q = ch;
      i++;
      while (i < len) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === q) { i++; break; }
        i++;
      }
      prevTokenType = 'close';
      continue;
    }

    if (ch === '`') {
      i++;
      while (i < len) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === '$' && src[i + 1] === '{') {
          templateBraceDepth.push(0);
          i += 2;
          prevTokenType = 'op';
          break;
        }
        if (src[i] === '`') { i++; prevTokenType = 'close'; break; }
        i++;
      }
      continue;
    }

    if (ch === '{' && templateBraceDepth.length > 0) {
      templateBraceDepth[templateBraceDepth.length - 1]++;
      i++;
      prevTokenType = 'op';
      continue;
    }
    if (ch === '}' && templateBraceDepth.length > 0) {
      if (templateBraceDepth[templateBraceDepth.length - 1] === 0) {
        templateBraceDepth.pop();
        i++;
        while (i < len) {
          if (src[i] === '\\') { i += 2; continue; }
          if (src[i] === '$' && src[i + 1] === '{') {
            templateBraceDepth.push(0);
            i += 2;
            prevTokenType = 'op';
            break;
          }
          if (src[i] === '`') { i++; prevTokenType = 'close'; break; }
          i++;
        }
        continue;
      } else {
        templateBraceDepth[templateBraceDepth.length - 1]--;
        i++;
        prevTokenType = 'close';
        continue;
      }
    }

    if (ch === '/' && canStartRegex()) {
      i++;
      let inClass = false;
      while (i < len) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === '[') inClass = true;
        else if (src[i] === ']') inClass = false;
        else if (src[i] === '/' && !inClass) { i++; break; }
        else if (src[i] === '\n' || src[i] === '\r') break;
        i++;
      }
      while (i < len && /[a-z]/i.test(src[i])) i++;
      prevTokenType = 'close';
      continue;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      const start = i;
      i++;
      while (i < len && isIdentChar(src[i])) i++;
      const word = src.slice(start, i);
      prevTokenType = REGEX_PRECEDING_KW.has(word) ? 'kw' : 'ident';
      continue;
    }

    if (/[0-9]/.test(ch)) {
      i++;
      while (i < len && /[0-9a-fA-FxXoObBn._]/.test(src[i])) i++;
      prevTokenType = 'num';
      continue;
    }

    if (ch === ')' || ch === ']') {
      prevTokenType = 'close';
    } else if ((ch === '+' && next === '+') || (ch === '-' && next === '-')) {
      i++;
      prevTokenType = 'close';
    } else {
      prevTokenType = 'op';
    }
    i++;
  }
  return comments;
}

export function stripCommentsPreservingLines(src, comments) {
  if (!comments.length) return src;
  let out = '';
  let pos = 0;
  for (const c of comments) {
    out += src.slice(pos, c.start);
    out += c.text.replace(/[^\r\n]/g, ' ');
    pos = c.end;
  }
  out += src.slice(pos);
  return out;
}

function lineAtOffset(src, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < src.length; i++) {
    if (src.charCodeAt(i) === 10) line++;
  }
  return line;
}

const ACTIVE_RULES = [
  {
    tag: 'LOGO/QR',
    code: 'IP_SCHOOL_LOGO_DETECTED',
    re: /(?:['"`])([^'"`\n]*(?:school[_-]?logo|campus[_-]?logo|uni[_-]?logo|university[_-]?emblem|qr[_-]?code|emblem|crest|校徽|院徽)[^'"`\n]*\.(?:png|jpg|jpeg|webp|svg))(?:['"`])/gi,
    detail: (m) => `Detected school crest / emblem / QR texture reference (${m[1] || m[0]}); replace with minimal abstract dual concentric rings`,
  },
  {
    tag: 'ART_FONT',
    code: 'IP_CALLIGRAPHY_FONT_SIGN',
    re: /(?:font\s*=\s*['"`][^\n;]*|fontSpec\s*=\s*['"`][^\n;]*|fontFamily\s*:\s*['"`][^\n;]*)(?:KaiTi|Kaiti\s*SC|FangSong|STKaiti|STXingkai|Xingkai\s*SC|LiSu|YouYuan|SimSun|NSimSun|STSong|LXGW\s*WenKai|Brush\s*Script|Cursive|Calligraphy|楷体|仿宋|行书|隶书|草书|书法|手写|毛笔)/gi,
    detail: (m) => `Detected calligraphy/serif sign font (${m[0].slice(0, 60)}); use neutral sans-serif only`,
  },
  {
    tag: 'BRAND',
    code: 'IP_COMMERCIAL_BRAND_SIGN',
    re: /(?:fillText|strokeText|makePosterTex|makeHangingBlueSignTex|makeCyanPlaqueTex|createExpressBaySignTex|makeBannerSignTex)\s*\([^\n;]*(?:\bKFC\b|KCOFFEE|STARBUCKS|MCDONALD|WUMART|UBOX|ICBC|FOXCONN|顺丰速运|菜鸟驿站|丰巢|肯德基|星巴克|麦当劳|招商银行|中国工商银行|中国农业银行|中国移动|微信\/支付宝)/gi,
    detail: (m) => `Detected third-party commercial brand text (${m[0].slice(0, 60)}); de-brand or use blank geometric signboard`,
  },
  {
    tag: 'PHONE',
    code: 'PRIVACY_REAL_PHONE_DETECTED',
    re: /(?:fillText|strokeText|lines:|sub:|caption:)[^\n;]*(?:\b0(?:10|2\d|[3-9]\d{2})-\d{7,8}\b|\b1[3-9]\d{9}\b)/gi,
    detail: (m) => `Detected real landline/mobile phone number (${m[0].slice(0, 60)}); remove to protect privacy`,
  },
  {
    tag: 'CCTV/FIRE/UTIL',
    code: 'COMPLIANCE_CCTV_OR_FIRE_UTIL',
    re: /\b(?:Recessed_Fire_Hydrant|Recessed_Power_Cabinet|Extinguisher_Box|Evacuation_Plan_|buildCorridorFireHydrant|buildExtinguisherBox|bulletCam|cctvCam|cctvDome|cctvPole|camDome|camLens|cardReader|readerBox|cardPad|matHydrantRed|matExtinguisherRed|matCctvLens|LiquidNitrogen|ChillerCage|UtilitySubstationHouse)\b/g,
    detail: (m) => `Detected forbidden CCTV/card-reader/fire-safety/utility-house component (${m[0]}); remove under compliance lock`,
  },
];

// Interiors must NEVER hardcode or leak real room numbers or specific administrative office titles
const INTERIOR_FILE_RE = /(?:interior|floor[-_]?plan|indoor[-_]?world)/i;
const INTERIOR_ROOM_NUM_RE = /(?:['"`][^'"`\n]*(?:(?<!\d)[1-9]\d{2,3}\s*(?:室|教室|宿舍|寝室|办公室|会议室|会客厅|物业|报告厅|研讨室)|教务部|教学服务中心主任|教学资源建设办公室|服务二部办公室|研究支持部办公室)[^'"`\n]*['"`]|['"`](?:[1-6](?:0[1-9]|1[0-9]|2[0-9])|130[1-9])(?:\s*[–—\-~]\s*(?:[1-6](?:0[1-9]|1[0-9]|2[0-9])|130[1-9]))?['"`])/g;

// Model .js source comments must NEVER leak external field photo/video filenames or sensitive provenance notes
const ALLOWED_RUNTIME_ASSET_RE = /(?:demo3d\/|assets\/|docs\/images\/|specs\/)[\w\-./]+\.(?:jpg|jpeg|png|webp|svg)/gi;
const COMMENT_RESIDUAL_CHECKS = [
  ['PHOTO_EXT', /[\w\u4e00-\u9fa5.\-]+\.(?:jpg|jpeg|png|webp|mp4|mov|heic)\b/i],
  ['PHOTO_REF', /(?:Camera_XHS_\d|IMG_\d|DSC_\d|MVIMG_\d|WXWork_\d|mmexport\d|media__?\d|step_\d+_shot_\d+|raw_assets\/|消防疏散|疏散平面图|疏散示意图|疏散图)/i],
  ['SENSITIVE_CMT', /(?:监控摄像头|监控球机|监控枪机|摄像头|监控杆|人脸识别|刷脸|门禁读卡器|读卡器|刷卡器|消火栓|灭火器|消防微站|水泵接合器|配电室|配电房|配电箱|电表箱|变电站|开闭站|锅炉房|液氮罐|屋面机房|楼梯机房|电梯机房|信息机房|弱电机房|设备间|管道井|冷却塔|冷水机组|太阳能板|光伏板|排风帽|排烟罩|弱电井|强电井|(?<!\d)1[3-9]\d{9}(?!\d))/],
];

/**
 * Scan a single 3D model JS file for privacy, IP & compliance violations.
 * Returns [{ severity: 'error', tag, code, file: 'rel:line', sample, detail }]
 */
export function scanComplianceViolations(src, relPath, { checkComments = true } = {}) {
  const rel = String(relPath || '').replace(/\\/g, '/');
  const base = path.basename(rel);
  const violations = [];

  const comments = extractJsComments(src);
  const stripped = stripCommentsPreservingLines(src, comments);

  const skipActive = /-plan\.js$/i.test(base)
    || /-config\.js$/i.test(base)
    || /^(?:campus-map-data|i18n-dict|style|campus-indoor-map|compliance_rules)\.js$/i.test(base);

  if (!skipActive) {
    for (const rule of ACTIVE_RULES) {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(stripped)) !== null) {
        const line = lineAtOffset(stripped, m.index);
        violations.push({
          severity: 'error',
          tag: rule.tag,
          code: rule.code,
          file: `${rel}:${line}`,
          sample: m[0].slice(0, 44),
          detail: rule.detail(m),
        });
      }
    }
  }

  const isInterior = INTERIOR_FILE_RE.test(rel)
    && !/interior-kit\//i.test(rel)
    && base !== 'campus-indoor-map.js';
  if (isInterior) {
    INTERIOR_ROOM_NUM_RE.lastIndex = 0;
    let m;
    while ((m = INTERIOR_ROOM_NUM_RE.exec(stripped)) !== null) {
      const line = lineAtOffset(stripped, m.index);
      violations.push({
        severity: 'error',
        tag: 'ROOM_NUM',
        code: 'PRIVACY_INTERIOR_ROOM_NUMBER',
        file: `${rel}:${line}`,
        sample: m[0].slice(0, 44),
        detail: `Interior module contains hardcoded real room number or admin office name (${m[0].slice(0, 48)}); replace with generic functional labels`,
      });
    }
  }

  if (checkComments && base !== 'campus-indoor-map.js') {
    for (const c of comments) {
      const probe = c.text.replace(ALLOWED_RUNTIME_ASSET_RE, '');
      for (const [tag, re] of COMMENT_RESIDUAL_CHECKS) {
        const m = probe.match(re);
        if (m) {
          const line = lineAtOffset(src, c.start);
          violations.push({
            severity: 'error',
            tag: `CMT_${tag}`,
            code: 'PRIVACY_COMMENT_RESIDUAL',
            file: `${rel}:${line}`,
            sample: m[0].slice(0, 44),
            detail: `Source comment leaks external photo filename or sensitive provenance note (${m[0].slice(0, 48)}); sanitize to neutral architectural wording`,
          });
          break;
        }
      }
    }
  }

  return violations;
}

export default {
  extractJsComments,
  stripCommentsPreservingLines,
  scanComplianceViolations,
};
