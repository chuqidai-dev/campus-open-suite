/**
 * 北航热血大运动会 · 公平 24 点四维构筑 & 10 必杀配置库
 * 1:1 沿用 F:\nekketsu-march 经 7,400 场蒙特卡洛压测定稿的平衡参数：
 * - 总预算 24 点（体力/力量/技巧/敏捷，每项 1..10），6 点以上 0.6× 软递减防数值爆炸
 * - 零伪随机闪避，四维严格正交；10 必杀基础 CD 8.0~10.0s，普攻/武器命中实时 -0.5s CD
 * - 全面北航化：4 大校园实景赛事锚点、北航 CPU 对手池、本地 4 预设与生涯战绩持久化
*/

export const STAT_BUDGET = 24;
export const STAT_MIN = 1;
export const STAT_MAX = 10;
export const STAT_SOFT_CAP = 6;
export const STAT_OVERCAP_MULT = 0.6;
export const ON_HIT_CDR_FRAMES = 30; // 命中 -0.5s (30 帧 @ 60Hz)

export function effStat(raw) {
  const clamped = Math.max(STAT_MIN, Math.min(STAT_MAX, raw));
  return clamped <= STAT_SOFT_CAP
    ? clamped
    : STAT_SOFT_CAP + (clamped - STAT_SOFT_CAP) * STAT_OVERCAP_MULT;
}

export function computeDerivedStats(stats) {
  const hpE = effStat(stats.hp);
  const atkE = effStat(stats.atk);
  const tecE = effStat(stats.tec);
  const spdE = effStat(stats.spd);

  const moveSpd = 1.46 + spdE * 0.048; // 1.51 .. 1.86 px/f
  return {
    maxHp: Math.round(150 + hpE * 6.8),                   // 157 .. 207 HP
    kbResist: Number((1.05 - hpE * 0.030).toFixed(3)),    // 1.02 .. 0.80
    normDmg: Number((7.2 + atkE * 0.82).toFixed(2)),      // 8.0 .. 14.1
    dashBonus: Number((0.8 + atkE * 0.16 + spdE * 0.30).toFixed(2)),
    cdrMult: Number((1.00 - tecE * 0.033).toFixed(3)),    // -3.3% .. -27.7% CD
    weapMult: Number((0.92 + tecE * 0.135).toFixed(2)),   // 1.06x .. 2.05x
    spBonus: Number((1.00 + tecE * 0.038).toFixed(3)),    // +3.8% .. +31.9%
    guardDmgRatio: Math.max(0.10, Number((0.30 - tecE * 0.024).toFixed(3))),
    moveSpd: Number(moveSpd.toFixed(2)),
    dashSpd: Number((moveSpd * 1.48).toFixed(2)),
    climbSpd: Number((1.05 + spdE * 0.12).toFixed(2)),
    swimSpd: Number((0.92 + spdE * 0.11).toFixed(2)),
    atkIntervalFrames: Math.round(33 - spdE * 1.45),      // 32f .. 21f
    stunMult: Number((1.08 - spdE * 0.032).toFixed(3)),   // 1.05x .. 0.81x
    ballHitDmg: Math.round(7.5 + atkE * 1.25),            // 9 .. 18
  };
}

/**
 * 还原 1990 原版 FC《热血进行曲》(Bank 6 $8518 & Fixed Bank $F8E3: LDA $04F9 / CMP #$03)：
 * 仅赛事 3（西看台操场·格斗擂台赛）允许使用角色必杀技
 * 赛事 0（越野）、赛事 1（障碍屋）、赛事 2（爬杆打球）严禁使用个人必杀技。
*/
export function isSpecialAllowedInEvent(evOrId) {
  const id = typeof evOrId === 'number' ? evOrId : evOrId?.eventId;
  return id === 3;
}

export const SPECIAL_SKILLS = {
  mach_punch: {
    id: 'mach_punch',
    name: '马赫拳',
    shortName: '马赫拳',
    cdSec: 2.2,
    basePower: 15,
    scaleStat: 'atk',
    scaleCoeff: 1.25,
    knockback: 2.6,
    tag: '方向 + 拳',
    conditionType: 'dir_punch',
    conditionShort: '方向+拳/△',
    conditionFailHint: '需按住方向键发动!',
    conditionFull: '【格斗赛限定】按住左/右方向键的同时按 □(拳) 或 △(必杀) 触发高速马赫连拳',
    fcOrigin: '原版阿力招牌必杀（方向+拳）',
    desc: '按住方向键发动高速3段连环快拳，前冲连击压制',
    color: '#e55342',
  },
  mach_kick: {
    id: 'mach_kick',
    name: '马赫脚',
    shortName: '马赫脚',
    cdSec: 2.2,
    basePower: 15,
    scaleStat: 'atk',
    scaleCoeff: 1.20,
    knockback: 3.0,
    tag: '方向 + 踢',
    conditionType: 'dir_kick',
    conditionShort: '方向+踢/△',
    conditionFailHint: '需按住方向键发动!',
    conditionFull: '【格斗赛限定】按住左/右方向键的同时按 ○(踢) 或 △(必杀) 触发疾风马赫连脚',
    fcOrigin: '原版国夫招牌必杀（方向+踢）',
    desc: '按住方向键发动疾风连环踢，判定远且击退扎实',
    color: '#e67e32',
  },
  dragon_kick: {
    id: 'dragon_kick',
    name: '爆魔龙神脚',
    shortName: '龙神脚',
    cdSec: 2.5,
    basePower: 16,
    scaleStat: 'atk',
    scaleCoeff: 1.15,
    knockback: 3.3,
    tag: '着地瞬间',
    conditionType: 'landing',
    conditionShort: '着地按拳/U',
    conditionFailHint: '需跳起着地瞬间按!',
    conditionFull: '【格斗赛限定】跳跃落地蹲起瞬间（着地刹那）按 □(拳) 或 △(必杀) 腾空斜踢',
    fcOrigin: '原版龙一招牌必杀（着地瞬间按键 $840D）',
    desc: '跳跃着地瞬间按键触发腾空斜冲强力飞踢，追击神技',
    color: '#d94568',
  },
  dragon_feet: {
    id: 'dragon_feet',
    name: '龙尾岚风脚',
    shortName: '岚风脚',
    cdSec: 2.6,
    basePower: 14,
    scaleStat: 'atk',
    scaleCoeff: 1.05,
    knockback: 3.3,
    tag: '空中按键',
    conditionType: 'air',
    conditionShort: '空中按拳/U',
    conditionFailHint: '需跳跃至空中按!',
    conditionFull: '【格斗赛限定】跳跃至半空/最高点时按 △(必杀) 或 □(拳)/○(踢) 触发360°旋风踢',
    fcOrigin: '原版龙一/龙二必杀（跳跃最高点按键 $8521）',
    desc: '跳至空中按键触发360°双脚旋风扫击，击飞身周对手',
    color: '#d99b1e',
  },
  headbutt: {
    id: 'headbutt',
    name: '铁头功',
    shortName: '铁头功',
    cdSec: 2.8,
    basePower: 15,
    scaleStat: 'hp',
    scaleCoeff: 1.05,
    knockback: 3.6,
    tag: '疾跑/方向+踢',
    conditionType: 'dash_or_dir',
    conditionShort: '方向/疾跑+U',
    conditionFailHint: '需助跑或按方向键!',
    conditionFull: '【格斗赛限定】双击疾跑中或按住方向键时按 ○(踢) 或 △(必杀) 霸体冲撞',
    fcOrigin: '原版豪田招牌必杀（头槌冲撞 $85CA）',
    desc: '助跑或按方向发动28帧霸体头槌冲撞，体力越高越痛',
    color: '#2e9e66',
  },
  bomb_punch: {
    id: 'bomb_punch',
    name: '爆弹重拳',
    shortName: '爆弹拳',
    cdSec: 2.8,
    basePower: 17,
    scaleStat: 'atk',
    scaleCoeff: 1.20,
    knockback: 4.3,
    tag: '蓄力 / 着地',
    conditionType: 'charge_or_landing',
    conditionShort: '蓄力/着地+U',
    conditionFailHint: '长按蓄力或着地按!',
    conditionFull: '【格斗赛限定】长按 △(必杀)/□(拳) 蓄力0.4秒松开，或在着地瞬间按 △ 轰出爆弹拳',
    fcOrigin: '原版姿/西村必杀（着地瞬间/长按蓄力 $8450/$8630）',
    desc: '蓄力松开或着地瞬间挥出1.42×超高击飞重拳轰飞出场',
    color: '#c9342a',
  },
  human_torpedo: {
    id: 'human_torpedo',
    name: '人间鱼雷',
    shortName: '鱼雷冲',
    cdSec: 3.0,
    basePower: 16,
    scaleStat: 'spd',
    scaleCoeff: 1.25,
    knockback: 3.4,
    tag: '疾跑 + 按键',
    conditionType: 'dash',
    conditionShort: '疾跑中按U',
    conditionFailHint: '需双击疾跑中按!',
    conditionFull: '【格斗赛限定】双击左/右进入疾跑冲刺后按 △(必杀)/□(拳)，或抱起对手按 △ 发射',
    fcOrigin: '原版熊田招牌必杀（助跑/投掷鱼雷）',
    desc: '双击疾跑中发动超远距离水平肉弹鱼雷突进',
    color: '#2589c8',
  },
  nitro_dash: {
    id: 'nitro_dash',
    name: '音速冲刺',
    shortName: '音速冲',
    cdSec: 3.5,
    basePower: 13,
    scaleStat: 'spd',
    scaleCoeff: 1.15,
    knockback: 2.9,
    tag: '疾跑 + 按键',
    conditionType: 'dash',
    conditionShort: '疾跑中按U',
    conditionFailHint: '需双击疾跑中按!',
    conditionFull: '【格斗赛限定】双击左/右疾跑中按 △(必杀) 爆发音速突袭与3秒加速增伤',
    fcOrigin: '原版望月招牌必杀（音速突袭）',
    desc: '疾跑中爆发残影突袭并获3秒加速(+22%)+增伤(+15%)',
    color: '#199cb0',
  },
  qi_wave: {
    id: 'qi_wave',
    name: '气功震波',
    shortName: '气功波',
    cdSec: 3.0,
    basePower: 14,
    scaleStat: 'tec',
    scaleCoeff: 1.20,
    knockback: 2.8,
    tag: '按住蓄力',
    conditionType: 'charge',
    conditionShort: '长按U/J蓄力',
    conditionFailHint: '需长按△/□蓄力0.4s!',
    conditionFull: '【格斗赛限定】按住 △(必杀) 或 □(拳) 蓄力0.4秒发光后松开发射气功震波',
    fcOrigin: '原版五月女招牌必杀（蓄力气功波 $8638）',
    desc: '按住蓄力0.4秒发射远程气功冲击波，安全压制对手',
    color: '#7c4fd6',
  },
  weapon_magic: {
    id: 'weapon_magic',
    name: '道具魔术',
    shortName: '魔术弹',
    cdSec: 3.2,
    basePower: 14,
    scaleStat: 'tec',
    scaleCoeff: 1.15,
    knockback: 3.2,
    tag: '空中 / 持物',
    conditionType: 'air_or_holding',
    conditionShort: '空中/持物+U',
    conditionFailHint: '需跳起空中或持物按!',
    conditionFull: '【格斗赛限定】跳跃至空中按 △(必杀)，或手持道具时按 △ 变出短引信航模爆弹',
    fcOrigin: '原版鹫尾/五代必杀（持物/空中道具技）',
    desc: '空中或持物时凭空变出短引信航模爆弹前抛炸飞对手',
    color: '#b445c4',
  },
};

export const SPECIAL_SKILL_LIST = Object.values(SPECIAL_SKILLS);

export function getSkillCooldownFrames(skillId, stats) {
  const sk = SPECIAL_SKILLS[skillId] || SPECIAL_SKILLS.dragon_feet;
  const derived = computeDerivedStats(stats);
  return Math.max(75, Math.round(sk.cdSec * 60 * derived.cdrMult));
}

export function getSkillCooldownSec(skillId, stats) {
  return Number((getSkillCooldownFrames(skillId, stats) / 60).toFixed(1));
}

export function normalizeStats(stats) {
  const s = {
    hp: Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(stats.hp || 6))),
    atk: Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(stats.atk || 6))),
    tec: Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(stats.tec || 6))),
    spd: Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(stats.spd || 6))),
  };
  let total = s.hp + s.atk + s.tec + s.spd;
  const keys = ['hp', 'atk', 'tec', 'spd'];
  while (total > STAT_BUDGET) {
    const k = keys.reduce((a, b) => (s[a] >= s[b] ? a : b));
    if (s[k] <= STAT_MIN) break;
    s[k]--;
    total--;
  }
  return s;
}

export const DEFAULT_PRESETS = [
  { name: '全能学霸', shortLabel: '全能', stats: { hp: 6, atk: 6, tec: 6, spd: 6 }, skillId: 'dragon_feet' },
  { name: '绿园极速', shortLabel: '极速', stats: { hp: 5, atk: 5, tec: 4, spd: 10 }, skillId: 'nitro_dash' },
  { name: '操场重装', shortLabel: '重装', stats: { hp: 10, atk: 9, tec: 2, spd: 3 }, skillId: 'headbutt' },
  { name: '创客奇械', shortLabel: '奇械', stats: { hp: 6, atk: 3, tec: 10, spd: 5 }, skillId: 'weapon_magic' },
];

export const DEFAULT_CUSTOM_PRESETS = [
  { name: '自定义一', stats: { hp: 7, atk: 8, tec: 4, spd: 5 }, skillId: 'mach_punch', saved: false },
  { name: '自定义二', stats: { hp: 5, atk: 6, tec: 5, spd: 8 }, skillId: 'dragon_kick', saved: false },
];

/**
 * 根据当前四维配点实时评定属性流派定位标签（如：潜能全能 / 幻影极速 / 霸体重装 等）
*/
export function computeArchetypeInfo(stats) {
  const s = normalizeStats(stats || { hp: 6, atk: 6, tec: 6, spd: 6 });
  const vals = [s.hp, s.atk, s.tec, s.spd];
  const maxV = Math.max(...vals);
  const minV = Math.min(...vals);

  if (maxV - minV <= 1) {
    return { tag: '潜能全能', desc: '攻守兼备 · 四维均衡无短板', color: '#58c4dc' };
  }
  if (s.hp >= 8 && s.atk >= 8) {
    return { tag: '霸体重装', desc: '高血抗退 · 正面硬撼重炮', color: '#e69a3c' };
  }
  if (s.spd >= 8 && s.atk >= 7) {
    return { tag: '疾风猛攻', desc: '高速突袭 · 高频连打压制', color: '#ef6452' };
  }
  if (s.hp >= 8 && s.tec >= 8) {
    return { tag: '铁壁控场', desc: '耐打高频 · 远程与器械压制', color: '#56b886' };
  }
  if (s.spd >= 8 && s.tec >= 7) {
    return { tag: '灵巧游侠', desc: '极速走位 · 大招高频周旋', color: '#45b8d8' };
  }
  if (s.spd >= 8) {
    return { tag: '幻影极速', desc: '绝尘冲刺 · 越野抢位先手', color: '#3eb6e6' };
  }
  if (s.hp >= 8) {
    return { tag: '不屈重装', desc: '超厚生命 · 擂台屹立不倒', color: '#48b874' };
  }
  if (s.atk >= 8) {
    return { tag: '狂暴重拳', desc: '拳脚重创 · 高额击飞爆发', color: '#e85848' };
  }
  if (s.tec >= 8) {
    return { tag: '奇械宗师', desc: '极速回转 · 道具大招专精', color: '#a874ec' };
  }
  if (s.atk >= 7 && s.hp >= 6) {
    return { tag: '重拳战将', desc: '稳健前排 · 扎实近战输出', color: '#df7a42' };
  }
  if (s.spd >= 7) {
    return { tag: '敏攻先锋', desc: '机动灵活 · 抢点追击好手', color: '#4aa8dc' };
  }
  return { tag: '均衡健儿', desc: '攻防协调 · 适应全能赛场', color: '#6ec4de' };
}

/**
 * 王者荣耀风格段位评定（随单场胜利 / 杯赛夺冠 / 参赛场次晋升星级）
*/
const RANK_TIERS = [
  { id: 'bronze',   name: '倔强青铜', subs: ['III', 'II', 'I'], starsPerSub: 3, color: '#cd8c5c', bg: '#38251a' },
  { id: 'silver',   name: '秩序白银', subs: ['III', 'II', 'I'], starsPerSub: 3, color: '#cedbe8', bg: '#222d38' },
  { id: 'gold',     name: '荣耀黄金', subs: ['IV', 'III', 'II', 'I'], starsPerSub: 4, color: '#f5cb5c', bg: '#3b2e14' },
  { id: 'platinum', name: '尊贵铂金', subs: ['IV', 'III', 'II', 'I'], starsPerSub: 4, color: '#6fe3e8', bg: '#16333b' },
  { id: 'diamond',  name: '永恒钻石', subs: ['V', 'IV', 'III', 'II', 'I'], starsPerSub: 5, color: '#8ab4ff', bg: '#1b2742' },
  { id: 'star',     name: '至尊星耀', subs: ['V', 'IV', 'III', 'II', 'I'], starsPerSub: 5, color: '#e28cff', bg: '#2f1c3d' },
  { id: 'king',     name: '最强王者', subs: [''], starsPerSub: 999, color: '#ffdf6b', bg: '#422218' },
];

export const GUEST_RANK_INFO = {
  tierId: 'guest',
  tierName: '游客',
  sub: '',
  stars: 0,
  fullLabel: '游客',
  color: '#a3b4c8',
  bg: '#1f2936',
  isGuest: true,
};

export function computeRankInfo(records = {}, bonusStars = 4) {
  const pts = Math.max(
    0,
    bonusStars +
      (Number(records.wins) || 0) * 2 +
      (Number(records.cupWins) || 0) * 5 +
      Math.floor((Number(records.matches) || 0) * 0.5) +
      Math.floor((Number(records.totalKos) || 0) * 0.25)
  );
  let rem = pts;
  for (const tier of RANK_TIERS) {
    if (tier.id === 'king') {
      return {
        tierId: 'king',
        tierName: tier.name,
        sub: '',
        stars: rem + 1,
        fullLabel: `${tier.name} ★${rem + 1}`,
        color: tier.color,
        bg: tier.bg,
      };
    }
    const span = tier.subs.length * tier.starsPerSub;
    if (rem < span) {
      const subIdx = Math.floor(rem / tier.starsPerSub);
      const stars = (rem % tier.starsPerSub) + 1;
      const sub = tier.subs[subIdx];
      return {
        tierId: tier.id,
        tierName: tier.name,
        sub,
        stars,
        fullLabel: `${tier.name}${sub}`,
        color: tier.color,
        bg: tier.bg,
      };
    }
    rem -= span;
  }
  return { tierId: 'silver', tierName: '秩序白银', sub: 'II', stars: 2, fullLabel: '秩序白银II', color: '#cedbe8', bg: '#222d38' };
}

// 4 支校园代表队标志色（1P 红金 / 2P 北航蓝 / 3P 绿园翠 / 4P 晨兴紫）
export const TEAM_STYLES = [
  { id: 0, name: '玩家主角', color: '#c84236', accent: '#ffcf54' },
  { id: 1, name: '宇航代表队', color: '#2d68c4', accent: '#6ec4ff' },
  { id: 2, name: '绿园代表队', color: '#2f9658', accent: '#7ce89e' },
  { id: 3, name: '新主代表队', color: '#7d4ec2', accent: '#d2a2ff' },
];

// 10 名公平 24 点北航校园 CPU 对手（含专属校园 2D 穿搭、热血特色发型与 AI 战术倾向）
export const CPU_RIVAL_POOL = [
  {
    id: 0, name: '航小飞·猛攻', college: '宇航学院', classicCharId: 0,
    stats: { hp: 5, atk: 10, tec: 3, spd: 6 }, skillId: 'mach_punch',
    outfit: { hairStyle: 'short', nekketsuHair: 'spiky', hairColor: '#261e1b', shirtColor: '#2d68c4', pantsColor: '#253145', shoeColor: '#1f2836', backpack: false, headbandColor: '#e85a4a' },
    ai: { lowHpWeight: 6, attackWeight: 14, chaseWeight: 13, weaponWeight: 6, throwWeight: 7, fleeWeight: 3, targetStrong: 11 },
  },
  {
    id: 1, name: '绿园风·音速', college: '体育部', classicCharId: 6,
    stats: { hp: 5, atk: 5, tec: 4, spd: 10 }, skillId: 'nitro_dash',
    outfit: { hairStyle: 'cap', nekketsuHair: 'cap', hairColor: '#2c2420', shirtColor: '#3ea368', pantsColor: '#283630', shoeColor: '#f2f2ee', backpack: false, headbandColor: '#57f0ff' },
    ai: { lowHpWeight: 9, attackWeight: 10, chaseWeight: 15, weaponWeight: 8, throwWeight: 6, fleeWeight: 9, targetStrong: 7 },
  },
  {
    id: 2, name: '老主铁壁', college: '航空学院', classicCharId: 18,
    stats: { hp: 10, atk: 9, tec: 2, spd: 3 }, skillId: 'headbutt',
    outfit: { hairStyle: 'short', nekketsuHair: 'pompadour', hairColor: '#3a2a1e', shirtColor: '#b8503a', pantsColor: '#3c322b', shoeColor: '#2a221d', backpack: false, headbandColor: '#ffd452' },
    ai: { lowHpWeight: 4, attackWeight: 13, chaseWeight: 11, weaponWeight: 5, throwWeight: 12, fleeWeight: 2, targetStrong: 14 },
  },
  {
    id: 3, name: '新主全能', college: '高等理工', classicCharId: 12,
    stats: { hp: 6, atk: 6, tec: 6, spd: 6 }, skillId: 'dragon_kick',
    outfit: { hairStyle: 'short', nekketsuHair: 'short', hairColor: '#1c202c', shirtColor: '#f0f1ee', pantsColor: '#2b3446', shoeColor: '#2d68c4', backpack: true, headbandColor: '#2d68c4' },
    ai: { lowHpWeight: 8, attackWeight: 11, chaseWeight: 11, weaponWeight: 10, throwWeight: 9, fleeWeight: 5, targetStrong: 10 },
  },
  {
    id: 4, name: '创客魔术师', college: '计算机学院', classicCharId: 16,
    stats: { hp: 6, atk: 3, tec: 10, spd: 5 }, skillId: 'weapon_magic',
    outfit: { hairStyle: 'beanie', nekketsuHair: 'beanie', hairColor: '#3c2d52', shirtColor: '#8658c0', pantsColor: '#2a2538', shoeColor: '#dfd8ec', backpack: true, headbandColor: '#e574ff' },
    ai: { lowHpWeight: 10, attackWeight: 8, chaseWeight: 8, weaponWeight: 15, throwWeight: 14, fleeWeight: 8, targetStrong: 9 },
  },
  {
    id: 5, name: '沙河气功师', college: '物理学院', classicCharId: 13,
    stats: { hp: 9, atk: 2, tec: 9, spd: 4 }, skillId: 'qi_wave',
    outfit: { hairStyle: 'long', nekketsuHair: 'long', hairColor: '#2d2438', shirtColor: '#488fa8', pantsColor: '#e5e2d8', shoeColor: '#35485a', backpack: false, headbandColor: '#b47aff' },
    ai: { lowHpWeight: 7, attackWeight: 9, chaseWeight: 7, weaponWeight: 13, throwWeight: 11, fleeWeight: 7, targetStrong: 12 },
  },
  {
    id: 6, name: '晨兴鱼雷', college: '电子信息', classicCharId: 19,
    stats: { hp: 3, atk: 3, tec: 9, spd: 9 }, skillId: 'human_torpedo',
    outfit: { hairStyle: 'cap', nekketsuHair: 'cap', hairColor: '#5c3c18', shirtColor: '#e0ad34', pantsColor: '#383028', shoeColor: '#24242c', backpack: false, headbandColor: '#46c8ff' },
    ai: { lowHpWeight: 11, attackWeight: 9, chaseWeight: 14, weaponWeight: 12, throwWeight: 10, fleeWeight: 10, targetStrong: 6 },
  },
  {
    id: 7, name: '唯实爆弹王', college: '能源动力', classicCharId: 20,
    stats: { hp: 10, atk: 10, tec: 2, spd: 2 }, skillId: 'bomb_punch',
    outfit: { hairStyle: 'short', nekketsuHair: 'pompadour', hairColor: '#2a1d18', shirtColor: '#4a5568', pantsColor: '#1f2530', shoeColor: '#8a3a28', backpack: false, headbandColor: '#ff5244' },
    ai: { lowHpWeight: 5, attackWeight: 15, chaseWeight: 9, weaponWeight: 4, throwWeight: 13, fleeWeight: 2, targetStrong: 15 },
  },
  {
    id: 8, name: '知行岚风', college: '人文社科', classicCharId: 1,
    stats: { hp: 6, atk: 7, tec: 5, spd: 6 }, skillId: 'dragon_feet',
    outfit: { hairStyle: 'long', nekketsuHair: 'long', hairColor: '#6b3828', shirtColor: '#e27f9b', pantsColor: '#4d5878', shoeColor: '#ede8e0', backpack: false, headbandColor: '#ffd452' },
    ai: { lowHpWeight: 8, attackWeight: 12, chaseWeight: 12, weaponWeight: 9, throwWeight: 8, fleeWeight: 6, targetStrong: 10 },
  },
  {
    id: 9, name: '学院路疾脚', college: '机械学院', classicCharId: 7,
    stats: { hp: 6, atk: 8, tec: 4, spd: 6 }, skillId: 'mach_kick',
    outfit: { hairStyle: 'beanie', nekketsuHair: 'spiky', hairColor: '#202630', shirtColor: '#3e78b2', pantsColor: '#b8a88c', shoeColor: '#2a2420', backpack: true, headbandColor: '#ff8f44' },
    ai: { lowHpWeight: 7, attackWeight: 13, chaseWeight: 12, weaponWeight: 8, throwWeight: 9, fleeWeight: 4, targetStrong: 11 },
  },
];

const PROFILE_KEY = 'buaa_nekketsu_profile_v1';
const RECORD_KEY  = 'buaa_nekketsu_records_v1';

export function createDefaultProfile(fallbackName = '北航健儿') {
  return {
    nickname: (fallbackName || '北航健儿').trim().slice(0, 8),
    appearanceMode: 'buaa_hd',
    hdCharId: 0,
    classicCharId: 0,
    customOutfitIndex: 0,
    selectedMode: 0,           // 0..3 四大单项模式
    activeSlotType: 'preset',  // 'preset' (4套预存方案) | 'custom' (2套自定义存储)
    activePresetIndex: 0,      // 0..3
    activeCustomIndex: 0,      // 0..1
    presets: DEFAULT_PRESETS.map((p) => ({
      name: p.name,
      shortLabel: p.shortLabel,
      stats: { ...p.stats },
      skillId: p.skillId,
    })),
    customPresets: DEFAULT_CUSTOM_PRESETS.map((c) => ({
      name: c.name,
      stats: { ...c.stats },
      skillId: c.skillId,
      saved: !!c.saved,
    })),
  };
}

export function loadBuaaProfile(fallbackName = '北航健儿', storageSuffix = '') {
  const def = createDefaultProfile(fallbackName);
  try {
    if (typeof localStorage === 'undefined') return def;
    const key = storageSuffix ? `${PROFILE_KEY}_${storageSuffix}` : PROFILE_KEY;
    const raw = localStorage.getItem(key) || (storageSuffix ? localStorage.getItem(PROFILE_KEY) : null);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    const nickname =
      typeof parsed.nickname === 'string' && parsed.nickname.trim()
        ? parsed.nickname.trim().slice(0, 8)
        : def.nickname;
    const activePresetIndex =
      typeof parsed.activePresetIndex === 'number' && parsed.activePresetIndex >= 0 && parsed.activePresetIndex < 4
        ? Math.floor(parsed.activePresetIndex)
        : 0;
    const activeCustomIndex =
      typeof parsed.activeCustomIndex === 'number' && parsed.activeCustomIndex >= 0 && parsed.activeCustomIndex < 2
        ? Math.floor(parsed.activeCustomIndex)
        : 0;
    const activeSlotType = parsed.activeSlotType === 'custom' ? 'custom' : 'preset';
    const selectedMode =
      typeof parsed.selectedMode === 'number' && parsed.selectedMode >= 0 && parsed.selectedMode <= 3
        ? Math.floor(parsed.selectedMode)
        : 0;
    // 4 套系统预存方案保持标准推荐构筑
    const presets = def.presets.map((d, i) => {
      const saved = parsed.presets?.[i];
      if (!saved) return d;
      const skillId = saved.skillId && saved.skillId in SPECIAL_SKILLS ? saved.skillId : d.skillId;
      return {
        name: d.name,
        shortLabel: d.shortLabel,
        stats: saved.stats ? normalizeStats(saved.stats) : { ...d.stats },
        skillId,
      };
    });
    const customPresets = def.customPresets.map((d, i) => {
      const saved = parsed.customPresets?.[i];
      if (!saved) return d;
      const skillId = saved.skillId && saved.skillId in SPECIAL_SKILLS ? saved.skillId : d.skillId;
      return {
        name: typeof saved.name === 'string' && saved.name.trim() ? saved.name.trim().slice(0, 6) : d.name,
        stats: saved.stats ? normalizeStats(saved.stats) : { ...d.stats },
        skillId,
        saved: Boolean(saved.saved),
      };
    });
    return {
      nickname,
      appearanceMode: 'buaa_hd',
      hdCharId: Math.max(0, Math.min(13, Number(parsed.hdCharId) || 0)),
      classicCharId: 0,
      customOutfitIndex: 0,
      selectedMode,
      activeSlotType,
      activePresetIndex,
      activeCustomIndex,
      presets,
      customPresets,
    };
  } catch {
    return def;
  }
}

export function saveBuaaProfile(profile, storageSuffix = '') {
  try {
    if (typeof localStorage !== 'undefined') {
      const key = storageSuffix ? `${PROFILE_KEY}_${storageSuffix}` : PROFILE_KEY;
      localStorage.setItem(key, JSON.stringify(profile));
    }
  } catch {}
}

export function loadBuaaRecords(storageSuffix = '') {
  const def = { matches: 0, wins: 0, cupWins: 0, totalKos: 0, bestCupScore: 0 };
  try {
    if (typeof localStorage === 'undefined') return def;
    const key = storageSuffix ? `${RECORD_KEY}_${storageSuffix}` : RECORD_KEY;
    const raw = localStorage.getItem(key) || (storageSuffix ? localStorage.getItem(RECORD_KEY) : null);
    return raw ? { ...def, ...JSON.parse(raw) } : def;
  } catch {
    return def;
  }
}

export function saveBuaaRecords(rec, storageSuffix = '') {
  try {
    if (typeof localStorage !== 'undefined') {
      const key = storageSuffix ? `${RECORD_KEY}_${storageSuffix}` : RECORD_KEY;
      localStorage.setItem(key, JSON.stringify(rec));
    }
  } catch {}
}
