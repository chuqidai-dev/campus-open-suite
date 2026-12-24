/**
 * 全站通用高校 · 道路与人行道人类尺度分级单一真源（maps/_shared/campus-road-scale.js）
 *
 * 源自清华 tsinghua-road-scale.js v2.2（依据 CJJ 37-2012《城市道路工程设计规范》），
 * 被以下 3 处共同引用，保证 0mm 口径一致：
 *   1. campus-roads-builder.js（3D 人行道与路口圆角编译）
 *   2. campus-block-lawns.js（块状草坪道路退界扣洞）
 *   3. campus-base-world.js（行道树法向偏移与嵌入式树池）
 *
 * 零外部依赖，可在浏览器与纯 Node 预编译脚本中直接导入。
 */
export const ROAD_CURB_W = 0.26;

export function createCampusRoadScale({
  flagshipNames = [],
  secondaryNames = [],
  commercialNames = [],
} = {}) {
  const flagshipSet = new Set(flagshipNames);
  const secondarySet = new Set(secondaryNames);
  const commercialSet = new Set(commercialNames);

  return function getSidewalkSpec(road = {}) {
    const name = (road.name || road.roadName || '').trim();
    const w = Number.isFinite(road.width) ? road.width : 7.0;
    const isStone = road.surface === 'stone' || !!road.isStone;

    // 1. 一级旗舰林荫主干道（>=8.8m 车道：含 1.30m 树池设施带 + ~1.90m 净通行带 = 3.20m）
    if (flagshipSet.has(name) || (w >= 9.0 && !secondarySet.has(name) && name !== '')) {
      return {
        grade: 'flagship',
        swW: 3.20,
        minSwW: 1.80,
        tiers: [3.20, 2.40, 1.80],
        treeInSidewalk: true,
        treeOffsetFromCurb: 2.52,
        treePitSize: 1.30,
        bridgeSwW: 3.00,
      };
    }

    // 2. 二级命名次干道（>=8.2m 车道：2.60m 人行道，行道树落外侧绿带）
    if (secondarySet.has(name) || w >= 8.2) {
      return {
        grade: 'secondary_ave',
        swW: 2.60,
        minSwW: 1.60,
        tiers: [2.60, 2.00, 1.60],
        treeInSidewalk: false,
        treeOffsetFromCurb: 3.55,
        treePitSize: 1.25,
        bridgeSwW: 2.20,
      };
    }

    // 3. 商业步行活跃街
    if (commercialSet.has(name)) {
      return {
        grade: 'commercial',
        swW: 2.20,
        minSwW: 1.50,
        tiers: [2.20, 1.80, 1.50],
        treeInSidewalk: false,
        treeOffsetFromCurb: 3.10,
        treePitSize: 1.20,
        bridgeSwW: 1.80,
      };
    }

    // 4. 片区联络次干道（>=6.6m）
    if (w >= 6.6) {
      return {
        grade: 'collector',
        swW: 2.20,
        minSwW: 1.50,
        tiers: [2.20, 1.80, 1.50],
        treeInSidewalk: false,
        treeOffsetFromCurb: 3.15,
        treePitSize: 1.20,
        bridgeSwW: 1.90,
      };
    }

    // 5. 历史慢行水泥道（>=5.0m 且 stone）
    if (w >= 5.0 && isStone) {
      return {
        grade: 'historic_stone',
        swW: 1.35,
        minSwW: 1.15,
        tiers: [1.35, 1.15],
        treeInSidewalk: false,
        treeOffsetFromCurb: 2.30,
        treePitSize: 1.10,
        bridgeSwW: 1.35,
      };
    }

    // 6. 普通院系支路 / 宿舍巷道（>=4.8m）
    if (w >= 4.8) {
      return {
        grade: 'service',
        swW: 1.60,
        minSwW: 1.25,
        tiers: [1.60, 1.25],
        treeInSidewalk: false,
        treeOffsetFromCurb: 2.55,
        treePitSize: 1.15,
        bridgeSwW: 1.50,
      };
    }

    // 7. 窄巷（<4.8m）
    return {
      grade: 'alley',
      swW: 1.20,
      minSwW: 1.05,
      tiers: [1.20, 1.05],
      treeInSidewalk: false,
      treeOffsetFromCurb: 2.05,
      treePitSize: 1.05,
      bridgeSwW: 1.20,
    };
  };
}
