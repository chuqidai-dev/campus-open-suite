/**
 * 1958「北京一号」航线数据库与仿王者飞行段位/生涯存档纯数据模块（零 Three.js 依赖）
 * - 由游戏大厅（buaa-nekketsu-modal.js）与 3D 飞行模拟器（beijing1-flight-game.js）共享，
 * 避免大厅被迫捆绑 280KB 飞行引擎源码，大幅加快大厅首开与全站构建体积
*/

export const BEIJING1_MONUMENT_WORLD = { x: 381.5, y: 0.32, z: -366.0, interactRadius: 9.4 };

// 1958「北京一号」多航线试飞库（单人游戏大厅与 3D 试飞共用同一数据源，所有航线均起降于 36 号跑道，严格符合 300 km/h 活塞客机性能）
export const BEIJING1_ROUTES = [
  {
    id: 'classic_pattern',
    name: '首都机场 · 标准五边首飞',
    shortName: '标准五边首飞',
    tag: '入门推荐',
    tagColor: '#249474',
    stars: '★☆☆',
    distanceKm: '10.8 km',
    peakAltM: 134,
    windLabel: '微风 · 平稳',
    scoreMult: 1.0,
    gustInterval: [22, 30],
    gustStrength: 0.32,
    descentStartIdx: 6,
    approachStartIdx: 8,
    summary: '复刻 1958 经典左转五边航线，离场远眺燕山长城，沿西山香山红叶顺风巡航后切入 36 号跑道。',
    waypoints: [
      { x:     0, y:  52, z:  -650, leg: '一边 · 离场爬升',   label: '一边 · 离场初升门', kind: 'climb' },
      { x:     0, y:  98, z: -1520, leg: '一边 · 飞越北端',   label: '一边 · 远眺长城脊', kind: 'climb' },
      { x:  -340, y: 126, z: -2060, leg: '二边 · 燕山左转',   label: '二边 · 长城左转弯', kind: 'crosswind' },
      { x:  -860, y: 134, z: -2000, leg: '二边 · 切向西山',   label: '二边 · 红叶观景口', kind: 'crosswind' },
      { x: -1080, y: 128, z: -1240, leg: '三边 · 香山顺风',   label: '三边 · 玉峰塔顺风', kind: 'downwind' },
      { x: -1080, y: 110, z:  -260, leg: '三边 · 正切跑道',   label: '三边 · 正切接地带', kind: 'downwind' },
      { x:  -920, y:  88, z:   620, leg: '四边 · 左转基线',   label: '四边 · 下降左转弯', kind: 'base' },
      { x:  -450, y:  66, z:  1080, leg: '四边 · 切入五边',   label: '四边 · 对正跑道线', kind: 'base' },
      { x:     0, y:  54, z:  1020, leg: '五边 · 对正下滑',   label: '五边 · 切入下滑道', kind: 'final' },
      { x:     0, y:  28, z:   560, leg: '五边 · 决断过门',   label: '五边 · 决断高过门', kind: 'final' },
    ],
  },
  {
    id: 'xishan_ridge',
    name: '西山红叶 · 高空穿云线',
    shortName: '西山穿云巡航',
    tag: '风景巡航',
    tagColor: '#b86820',
    stars: '★★☆',
    distanceKm: '14.2 km',
    peakAltM: 205,
    windLabel: '山风 · 中等',
    scoreMult: 1.12,
    gustInterval: [17, 24],
    gustStrength: 0.40,
    descentStartIdx: 6,
    approachStartIdx: 8,
    summary: '爬升至 200 米金秋云海，深入西山香山红叶岭长距离观景巡航，再经南苑广域长下滑道回场着陆。',
    waypoints: [
      { x:     0, y:  64, z:  -720, leg: '离场 · 高仰爬升',   label: '爬升 · 冲上云端',   kind: 'climb' },
      { x:  -180, y: 138, z: -1680, leg: '北段 · 切向燕山',   label: '北岭 · 长城云海',   kind: 'climb' },
      { x:  -820, y: 186, z: -2280, leg: '西北 · 穿云远眺',   label: '西北 · 云巅观景',   kind: 'crosswind' },
      { x: -1520, y: 205, z: -1820, leg: '西山 · 峰顶巡航',   label: '西山 · 香山红叶脊', kind: 'downwind' },
      { x: -1640, y: 192, z:  -840, leg: '西山 · 玉泉穿云',   label: '玉泉 · 玉峰塔侧翼', kind: 'downwind' },
      { x: -1460, y: 146, z:   240, leg: '西南 · 缓降回转',   label: '西南 · 秋林缓降',   kind: 'downwind' },
      { x: -1020, y: 102, z:  1040, leg: '南基 · 左转收速',   label: '基线 · 降高减速',   kind: 'base' },
      { x:  -460, y:  74, z:  1360, leg: '南基 · 切入长五边', label: '基线 · 对准跑道',   kind: 'base' },
      { x:     0, y:  56, z:  1080, leg: '五边 · 长下滑道',   label: '五边 · 稳定下滑',   kind: 'final' },
      { x:     0, y:  28, z:   560, leg: '五边 · 决断进近',   label: '五边 · 准备接地',   kind: 'final' },
    ],
  },
  {
    id: 'east_parade',
    name: '京郊东翼 · 双翼机动检阅',
    shortName: '东翼双弯检阅',
    tag: '机动观光',
    tagColor: '#1e74b8',
    stars: '★★☆',
    distanceKm: '12.6 km',
    peakAltM: 158,
    windLabel: '晴朗 · 柔和',
    scoreMult: 1.15,
    gustInterval: [18, 26],
    gustStrength: 0.36,
    descentStartIdx: 6,
    approachStartIdx: 8,
    summary: '右转掠过北航试飞站东翼平原，经燕山南麓大 S 弯切回西侧，完整演练左右双翼柔和转弯与平稳控制。',
    waypoints: [
      { x:     0, y:  54, z:  -660, leg: '离场 · 跑道升空',   label: '离场 · 顺风升空',   kind: 'climb' },
      { x:   360, y: 108, z: -1480, leg: '东翼 · 右转出航',   label: '东翼 · 俯瞰试飞站', kind: 'crosswind' },
      { x:   960, y: 148, z: -1860, leg: '东北 · 东郊巡航',   label: '东北 · 金秋麦野',   kind: 'crosswind' },
      { x:   980, y: 158, z:  -880, leg: '东侧 · 右转回切',   label: '东侧 · 平原通场',   kind: 'downwind' },
      { x:   660, y: 142, z:   160, leg: '东南 · 优雅大弯',   label: '东南 · 远眺古都',   kind: 'downwind' },
      { x:   920, y: 112, z:   880, leg: '南东 · 展宽基线',   label: '南东 · 调整高度',   kind: 'downwind' },
      { x:   640, y:  86, z:  1240, leg: '四边 · 右转基线',   label: '四边 · 下降基线',   kind: 'base' },
      { x:   280, y:  66, z:  1220, leg: '四边 · 切入五边',   label: '四边 · 右切跑道',   kind: 'base' },
      { x:     0, y:  54, z:  1020, leg: '五边 · 精准下滑',   label: '五边 · 稳定进近',   kind: 'final' },
      { x:     0, y:  28, z:   560, leg: '五边 · 决断过门',   label: '五边 · 柔和拉平',   kind: 'final' },
    ],
  },
  {
    id: 'crosswind_ace',
    name: '秋风峡谷 · 王牌精准考核',
    shortName: '王牌精准考核',
    tag: '王牌挑战',
    tagColor: '#b8322c',
    stars: '★★★',
    distanceKm: '13.8 km',
    peakAltM: 185,
    windLabel: '西山强侧风',
    scoreMult: 1.25,
    gustInterval: [12, 18],
    gustStrength: 0.48,
    descentStartIdx: 8,
    approachStartIdx: 10,
    summary: '12 座高低错落领航门配合较频繁的西山秋日侧风，考验精准控速、平稳改平与高质量接地。',
    waypoints: [
      { x:     0, y:  50, z:  -640, leg: '离场 · 快速爬升',   label: '考核 1 · 离场门',   kind: 'climb' },
      { x:  -120, y: 112, z: -1480, leg: '北段 · 左切加速',   label: '考核 2 · 燕山门',   kind: 'climb' },
      { x:  -640, y: 162, z: -2080, leg: '西北 · 高点穿云',   label: '考核 3 · 峡谷高门', kind: 'crosswind' },
      { x: -1240, y: 185, z: -1780, leg: '西山 · 侧风穿越',   label: '考核 4 · 红叶峰门', kind: 'crosswind' },
      { x: -1400, y: 142, z: -1020, leg: '西谷 · 降高穿梭',   label: '考核 5 · 山谷低门', kind: 'downwind' },
      { x:  -960, y: 168, z:  -460, leg: '中段 · 蛇形爬升',   label: '考核 6 · 跃升侧弯', kind: 'downwind' },
      { x: -1280, y: 132, z:   220, leg: '西南 · 稳翼控速',   label: '考核 7 · 顺风稳翼', kind: 'downwind' },
      { x: -1040, y: 102, z:   840, leg: '西南 · 切入下降',   label: '考核 8 · 降高减速', kind: 'downwind' },
      { x:  -640, y:  80, z:  1240, leg: '四边 · 精准基线',   label: '考核 9 · 基线左转', kind: 'base' },
      { x:  -260, y:  64, z:  1260, leg: '四边 · 对正下滑',   label: '考核 10 · 对准跑道', kind: 'base' },
      { x:     0, y:  54, z:  1020, leg: '五边 · 稳定进近',   label: '考核 11 · 五边下滑', kind: 'final' },
      { x:     0, y:  28, z:   560, leg: '五边 · 决断过门',   label: '考核 12 · 决断接地', kind: 'final' },
    ],
  },
];

export function getBeijing1RouteById(routeId) {
  return BEIJING1_ROUTES.find((r) => r.id === routeId) || BEIJING1_ROUTES[0];
}

const BJ1_CAREER_KEY = 'buaa_bj1_flight_career_v1';

export const BEIJING1_ATTR_META = [
  { key: 'smooth',     label: '平稳', full: '客舱平稳', color: '#52e088' },
  { key: 'nav',        label: '领航', full: '航线领航', color: '#5ce1ff' },
  { key: 'landing',    label: '接地', full: '接地精度', color: '#ffd458' },
  { key: 'discipline', label: '规程', full: '规程零误', color: '#b496ff' },
  { key: 'challenge',  label: '操控', full: '综合操控', color: '#ff9b6a' },
];

const BJ1_PILOT_TIERS = [
  { id: 'bronze',   name: '见习学员', subs: ['III', 'II', 'I'],            starsPerSub: 3,   color: '#cd8c5c', bg: '#38251a' },
  { id: 'silver',   name: '蓝天新锐', subs: ['III', 'II', 'I'],            starsPerSub: 3,   color: '#cedbe8', bg: '#222d38' },
  { id: 'gold',     name: '荣耀机长', subs: ['IV', 'III', 'II', 'I'],      starsPerSub: 4,   color: '#f5cb5c', bg: '#3b2e14' },
  { id: 'platinum', name: '巡航精英', subs: ['IV', 'III', 'II', 'I'],      starsPerSub: 4,   color: '#6fe3e8', bg: '#16333b' },
  { id: 'diamond',  name: '王牌试飞', subs: ['V', 'IV', 'III', 'II', 'I'], starsPerSub: 5,   color: '#8ab4ff', bg: '#1b2742' },
  { id: 'star',     name: '苍穹星耀', subs: ['V', 'IV', 'III', 'II', 'I'], starsPerSub: 5,   color: '#e28cff', bg: '#2f1c3d' },
  { id: 'king',     name: '空天王者', subs: [''],                          starsPerSub: 999, color: '#ffdf6b', bg: '#422218' },
];

export function gradeForAttrScore(score) {
  const v = Math.round(Number(score) || 0);
  if (v >= 90) return { grade: 'S', color: '#ffd458', bg: 'rgba(136, 94, 16, 0.45)' };
  if (v >= 80) return { grade: 'A', color: '#7ef0a8', bg: 'rgba(22, 102, 66, 0.45)' };
  if (v >= 68) return { grade: 'B', color: '#84e4ff', bg: 'rgba(20, 82, 114, 0.45)' };
  if (v >= 50) return { grade: 'C', color: '#c4b6ff', bg: 'rgba(66, 48, 112, 0.45)' };
  return { grade: 'D', color: '#ff8585', bg: 'rgba(114, 30, 36, 0.48)' };
}

function getCareerKey(storageSuffix = '') {
  return storageSuffix ? `${BJ1_CAREER_KEY}_${storageSuffix}` : BJ1_CAREER_KEY;
}

export function loadBeijing1Career(storageSuffix = '') {
  const def = { history: [] };
  try {
    if (typeof localStorage === 'undefined') return def;
    const key = getCareerKey(storageSuffix);
    const raw = localStorage.getItem(key) || (storageSuffix ? localStorage.getItem(BJ1_CAREER_KEY) : null);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.history) ? parsed.history.slice(0, 50) : [];
    return { history: list };
  } catch {
    return def;
  }
}

export function saveBeijing1Career(career, storageSuffix = '') {
  try {
    if (typeof localStorage === 'undefined') return;
    const key = getCareerKey(storageSuffix);
    const payload = { history: (career?.history || []).slice(0, 50) };
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {}
}

export function appendBeijing1FlightRecord(entry, storageSuffix = '') {
  const career = loadBeijing1Career(storageSuffix);
  career.history.unshift(entry);
  if (career.history.length > 50) career.history.length = 50;
  saveBeijing1Career(career, storageSuffix);
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('buaa-bj1-career-updated', { detail: { entry, storageSuffix } }));
    }
  } catch {}
  return career;
}

export function computeBeijing1PilotProfile(career = { history: [] }) {
  const history = Array.isArray(career?.history) ? career.history : [];
  const totalFlights = history.length;
  const successes = history.filter((h) => h.success);
  const successCount = successes.length;
  const completionRate = totalFlights > 0 ? Math.round((successCount / totalFlights) * 100) : 0;

  let starsTotal = 0;
  let pilotScoreRaw = 0;
  let bestTotal100 = 0;
  let bestChallengeScore = 0;
  let sumTotal100 = 0;
  const attrSums = { smooth: 0, nav: 0, landing: 0, discipline: 0, challenge: 0 };
  const routeBest = {};
  const gradeRankOrder = { S: 5, A: 4, B: 3, C: 2, D: 1, 失败: 0 };

  for (const rec of history) {
    const t100 = Math.max(0, Math.min(100, Number(rec.total100) || 0));
    const sc = Math.max(0, Number(rec.score) || 0);
    sumTotal100 += t100;
    if (t100 > bestTotal100) bestTotal100 = t100;
    if (sc > bestChallengeScore) bestChallengeScore = sc;

    const rt = getBeijing1RouteById(rec.routeId);
    const diffBonus = (rt?.scoreMult || 1) >= 1.15 ? 1 : 0;
    if (rec.success) {
      if (rec.grade === 'S') { starsTotal += 4 + diffBonus; pilotScoreRaw += 220 + Math.round(t100 * 2.4 * (rt?.scoreMult || 1)); }
      else if (rec.grade === 'A') { starsTotal += 3 + diffBonus; pilotScoreRaw += 165 + Math.round(t100 * 1.9 * (rt?.scoreMult || 1)); }
      else if (rec.grade === 'B') { starsTotal += 2; pilotScoreRaw += 115 + Math.round(t100 * 1.4); }
      else { starsTotal += 1; pilotScoreRaw += 70 + Math.round(t100 * 1.0); }
    } else {
      pilotScoreRaw += Math.round(t100 * 0.45);
    }

    const a = rec.attrs || {};
    attrSums.smooth += Number(a.smooth ?? rec.smoothAvg ?? 60) || 0;
    attrSums.nav += Number(a.nav ?? (rec.totalGates ? (rec.ringsCleared / rec.totalGates) * 100 : 50)) || 0;
    attrSums.landing += Number(a.landing ?? (rec.success ? t100 : 28)) || 0;
    attrSums.discipline += Number(a.discipline ?? Math.max(0, 100 - (rec.violations || 0) * 18)) || 0;
    attrSums.challenge += Number(a.challenge ?? t100) || 0;

    const rid = rec.routeId || 'classic_pattern';
    const curBest = routeBest[rid] || { grade: '', total100: 0, bestScore: 0, attempts: 0, wins: 0 };
    curBest.attempts += 1;
    if (rec.success) curBest.wins += 1;
    if (sc > curBest.bestScore) curBest.bestScore = sc;
    if (t100 > curBest.total100) curBest.total100 = t100;
    if ((gradeRankOrder[rec.grade] ?? -1) > (gradeRankOrder[curBest.grade] ?? -1)) {
      curBest.grade = rec.grade;
    }
    routeBest[rid] = curBest;
  }

  const avgTotal100 = totalFlights > 0 ? Number((sumTotal100 / totalFlights).toFixed(1)) : 0;
  const avgAttrs = {
    smooth: totalFlights > 0 ? Math.round(attrSums.smooth / totalFlights) : 0,
    nav: totalFlights > 0 ? Math.round(attrSums.nav / totalFlights) : 0,
    landing: totalFlights > 0 ? Math.round(attrSums.landing / totalFlights) : 0,
    discipline: totalFlights > 0 ? Math.round(attrSums.discipline / totalFlights) : 0,
    challenge: totalFlights > 0 ? Math.round(attrSums.challenge / totalFlights) : 0,
  };
  const attrGrades = {};
  for (const m of BEIJING1_ATTR_META) {
    attrGrades[m.key] = totalFlights > 0
      ? gradeForAttrScore(avgAttrs[m.key])
      : { grade: '—', color: '#7ea8be', bg: 'rgba(20, 46, 62, 0.5)' };
  }

  const pilotScore = totalFlights > 0
    ? Math.round(pilotScoreRaw * 0.72 + avgTotal100 * 5.2 + bestTotal100 * 1.8)
    : 0;

  let overallGrade = '—';
  let overallGradeColor = '#8cb4ca';
  if (totalFlights > 0) {
    const gObj = gradeForAttrScore(avgTotal100);
    overallGrade = gObj.grade;
    overallGradeColor = gObj.color;
  }

  let rem = Math.max(0, starsTotal);
  let rank = null;
  for (const tier of BJ1_PILOT_TIERS) {
    if (tier.id === 'king') {
      rank = {
        tierId: 'king',
        tierName: tier.name,
        sub: '',
        stars: rem + 1,
        maxStars: 99,
        fullLabel: `${tier.name} ★${rem + 1}`,
        color: tier.color,
        bg: tier.bg,
      };
      break;
    }
    const span = tier.subs.length * tier.starsPerSub;
    if (rem < span) {
      const subIdx = Math.floor(rem / tier.starsPerSub);
      const stars = totalFlights > 0 ? (rem % tier.starsPerSub) + 1 : 0;
      const sub = tier.subs[subIdx];
      rank = {
        tierId: tier.id,
        tierName: tier.name,
        sub,
        stars,
        maxStars: tier.starsPerSub,
        fullLabel: `${tier.name}${sub}`,
        color: tier.color,
        bg: tier.bg,
      };
      break;
    }
    rem -= span;
  }
  if (!rank) {
    rank = { tierId: 'bronze', tierName: '见习学员', sub: 'III', stars: 0, maxStars: 3, fullLabel: '见习学员III', color: '#cd8c5c', bg: '#38251a' };
  }

  return {
    totalFlights,
    successCount,
    completionRate,
    pilotScore,
    avgTotal100,
    bestTotal100,
    bestChallengeScore,
    overallGrade,
    overallGradeColor,
    starsTotal,
    rank,
    avgAttrs,
    attrGrades,
    routeBest,
    history,
  };
}
