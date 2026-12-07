// 校园 NPC 区域对话管理模块（SQLite 本地持久化 + 飞书多维表格实时同步 + 飞书一键导入 CSV 模板）
// 飞书专用 NPC 表格环境变量（仅放服务器 /opt/campus/campus.env）：
//   FEISHU_APP_ID / FEISHU_APP_SECRET（与知识库共用同一飞书自建应用）
//   FEISHU_NPC_APP_TOKEN   专用 NPC 多维表格 app_token
//   FEISHU_NPC_TABLE_ID    专用 NPC 数据表 table_id
//   FEISHU_NPC_CACHE_SEC   缓存秒数（默认 60 秒，飞书改字 1 分钟内全服生效，亦可在工作台点按钮立即生效）

const NPC_ZONES = [
  { id: 'playground',      name: '操场运动区',         desc: '400m跑道、足球场、篮球场、网球场、西看台' },
  { id: 'green_garden',    name: '绿园',               desc: '绿园湖畔、荷花池、中轴林荫道' },
  { id: 'library_plaza',   name: '图书馆与求是广场',   desc: '学院路图书馆、求是广场、六号楼北' },
  { id: 'old_main',        name: '老主楼与静园',       desc: '老主楼、1/2/3/4号楼拱门连廊、晨读园、静园' },
  { id: 'new_main',        name: '新主楼',             desc: '新主楼大台阶、二层平台、北内庭' },
  { id: 'zhixing_canteen', name: '知行楼与南区食堂',   desc: '知行北楼/南楼、学二食堂、5公寓物美超市' },
  { id: 'haitang_museum',  name: '海棠咖啡与航博区',   desc: '海棠园咖啡厅、航空航天博物馆、逸夫馆、如心楼' },
  { id: 'gym_complex',     name: '体育馆与游泳馆',     desc: '北航体育馆广场、游泳馆' },
  { id: 'north_dorm',      name: '北区宿舍与新北食堂', desc: '13/15公寓下沉广场、新北食堂、新北咖啡厅' },
  { id: 'south_dorm',      name: '学生公寓区',         desc: '1~11/20/21公寓、合一楼、银杏步行道' },
  { id: 'middle_road',     name: '校园中路（白杨大道）', desc: '校园中路东西向白杨林荫大道' },
  { id: 'main_roads',      name: '校园主干道',         desc: '校园南路、校园北路、校园东路、校园西路' },
];

const ZONE_BY_ID = new Map(NPC_ZONES.map((z) => [z.id, z]));

const INITIAL_NPC_DIALOGUES = [
  // 1. 操场运动区
  { zone: 'playground', npc: '跑道同学', line: '晚上来操场刷个三公里，吹着风特别解压！' },
  { zone: 'playground', npc: '足球队同学', line: '今天风速正好，待会儿加练几脚任意球！' },
  { zone: 'playground', npc: '篮球场同学', line: '半场 3v3 缺一个人，要不要一起打两局？' },
  { zone: 'playground', npc: '看台同学', line: '坐在西看台看日落和大家踢球，真的太治愈了。' },

  // 2. 绿园
  { zone: 'green_garden', npc: '绿园散步同学', line: '绿园的银杏和池塘倒影超好看，考完试一定要来发会儿呆。' },
  { zone: 'green_garden', npc: '拍照同学', line: '快看湖里的小黄鸭队列，今天也在认真巡逻呢！' },
  { zone: 'green_garden', npc: '背书同学', line: '在绿园长椅上背单词，感觉效率都高了一倍。' },
  { zone: 'green_garden', npc: '学姐', line: '春天看玉兰秋天看银杏，绿园永远是学院路最舒服的角落。' },

  // 3. 图书馆与求是广场
  { zone: 'library_plaza', npc: '自习同学', line: '早八去图书馆抢到靠窗座位，一整天心情都变好了！' },
  { zone: 'library_plaza', npc: '求是广场同学', line: '刚写完一段代码出来透口气，求是广场的风真凉快。' },
  { zone: 'library_plaza', npc: '考研同学', line: '今天也稳稳推进了一章复习，一起加油呀！' },
  { zone: 'library_plaza', npc: '借书同学', line: '图书馆新到的那批航空史资料挺有意思，推荐去翻翻。' },

  // 4. 老主楼与静园
  { zone: 'old_main', npc: '老主楼同学', line: '穿过一号楼和二号楼的拱门连廊，总觉得像走在电影画面里。' },
  { zone: 'old_main', npc: '晨读同学', line: '老主楼的红砖和飞檐怎么拍都很有年代感！' },
  { zone: 'old_main', npc: '静园同学', line: '考前心浮气躁的话，来静园绕一圈很快就能静下来。' },
  { zone: 'old_main', npc: '教务路过同学', line: '主M和主南经常容易走混，记住看楼层指示牌准没错。' },

  // 5. 新主楼
  { zone: 'new_main', npc: '新主楼同学', line: '每次进新主楼 A 到 H 座都像在走迷宫，还好我终于认全路了！' },
  { zone: 'new_main', npc: '大台阶同学', line: '从新主楼北门洞正好能框住晨兴音乐厅，北航经典机位！' },
  { zone: 'new_main', npc: '实验室同学', line: '刚做完实验从二层大平台出来，太阳刚好晒在身上真暖和。' },
  { zone: 'new_main', npc: '答辩同学', line: '冯如杯和课程展示都在这儿，祝你下次汇报一次过！' },

  // 6. 知行楼与南区食堂
  { zone: 'zhixing_canteen', npc: '学生大厅同学', line: '办证明和补卡直接去知行北楼学生大厅，自助机几分钟搞定！' },
  { zone: 'zhixing_canteen', npc: '活动观众', line: '最近知行北楼二层晨兴剧场有好多讲座和减压沙龙，记得看大地图日历！' },
  { zone: 'zhixing_canteen', npc: '干饭同学', line: '学二食堂今天二楼的小炒很香，错峰来吃不用排长队。' },
  { zone: 'zhixing_canteen', npc: '物美采购同学', line: '5公寓地下物美超市顺路买点水果和夜宵，回去继续肝作业！' },

  // 7. 海棠咖啡与航博区
  { zone: 'haitang_museum', npc: '咖啡厅同学', line: '在海棠咖啡厅点杯热拿铁讨论项目，氛围超棒！' },
  { zone: 'haitang_museum', npc: '航博讲解迷', line: '航空航天博物馆里的「北京一号」是北航师生百天造出来的传奇！' },
  { zone: 'haitang_museum', npc: '逸夫馆同学', line: '逸夫科学馆门前这段林荫路，秋天落叶铺满特别好看。' },
  { zone: 'haitang_museum', npc: '如心楼同学', line: '下午约了导师在如心楼聊课题，深呼吸，稳住不慌！' },

  // 8. 体育馆与游泳馆
  { zone: 'gym_complex', npc: '羽毛球同学', line: '好不容易抢到今晚体育馆的羽毛球场地，必须打个痛快！' },
  { zone: 'gym_complex', npc: '游泳馆同学', line: '刚游完一千米出来，感觉整个人都轻盈了！' },
  { zone: 'gym_complex', npc: '观赛同学', line: '体育馆二层平台视野特别开阔，比赛日这里超热闹。' },
  { zone: 'gym_complex', npc: '健身同学', line: '劳逸结合最重要，学累了一定要来动一动呀。' },

  // 9. 北区宿舍与新北食堂
  { zone: 'north_dorm', npc: '新北干饭王', line: '新北食堂花样超多，今天纠结好久选烤盘饭还是拉面！' },
  { zone: 'north_dorm', npc: '下沉广场同学', line: '13和15公寓中间的下沉花园晚上散步超级惬意。' },
  { zone: 'north_dorm', npc: '咖啡角同学', line: '去新北咖啡厅续杯美式，下午满血复活！' },
  { zone: 'north_dorm', npc: '北区同学', line: '从北区骑车去新主楼只要几分钟，就是早八风有点大。' },

  // 10. 学生公寓区
  { zone: 'south_dorm', npc: '11公寓同学', line: '穿过11公寓的八角门洞直接就能到操场，太方便啦！' },
  { zone: 'south_dorm', npc: '银杏道同学', line: '21公寓和6公寓之间那条银杏路，每年秋天都是打卡圣地。' },
  { zone: 'south_dorm', npc: '合一楼同学', line: '去合一楼喝杯奶茶再顺便拿快递，顺路一条龙！' },
  { zone: 'south_dorm', npc: '宿舍楼下同学', line: '刚下课回寝室放书包，今天天气真不错呀。' },

  // 11. 校园中路（白杨大道）
  { zone: 'middle_road', npc: '白杨大道同学', line: '走在校园中路的白杨林荫道上，上下课的路上都变成享受了。' },
  { zone: 'middle_road', npc: '通勤同学', line: '早八高峰期这段路车流超密集，走路记得看两侧单车哦！' },
  { zone: 'middle_road', npc: '散步学长', line: '往北是绿园和图书馆，往南是宿舍区，这条路串起了整个学院路。' },
  { zone: 'middle_road', npc: '听歌同学', line: '戴上耳机沿白杨大道慢走，一天的好心情从这里开始。' },

  // 12. 校园主干道
  { zone: 'main_roads', npc: '晨跑同学', line: '沿着校园东路和南路跑一圈刚好热身，一起加油！' },
  { zone: 'main_roads', npc: '东门路过同学', line: '从学院路 37 号东门进来，一眼就能望到新主楼和晨兴音乐厅。' },
  { zone: 'main_roads', npc: '骑行同学', line: '校园里骑共享单车记得停在划线的非机动车区呀～' },
  { zone: 'main_roads', npc: '指路同学', line: '按 M 键可以随时打开全校大地图，点击建筑就能一键传送过去！' },
];

function normalizeZoneId(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (ZONE_BY_ID.has(s)) return s;
  const sl = s.toLowerCase();
  if (ZONE_BY_ID.has(sl)) return sl;
  for (const z of NPC_ZONES) {
    if (z.name === s || z.name.includes(s) || s.includes(z.name)) return z.id;
  }
  if (/操场|田径|跑道|足球|篮球|网球|看台/.test(s)) return 'playground';
  if (/绿园|湖/.test(s)) return 'green_garden';
  if (/图书|求是|六号楼|办公楼/.test(s)) return 'library_plaza';
  if (/老主楼|静园|晨读|一号楼|二号楼|三号楼|四号楼|连廊/.test(s)) return 'old_main';
  if (/新主楼/.test(s)) return 'new_main';
  if (/知行|学二|南区食堂|学生大厅|物美|5公寓/.test(s)) return 'zhixing_canteen';
  if (/海棠|航博|博物|逸夫|如心|晨兴/.test(s)) return 'haitang_museum';
  if (/体育馆|游泳馆/.test(s)) return 'gym_complex';
  if (/新北|北区|13公寓|15公寓|下沉/.test(s)) return 'north_dorm';
  if (/公寓|宿舍|合一|银杏/.test(s)) return 'south_dorm';
  if (/中路|白杨/.test(s)) return 'middle_road';
  if (/南路|北路|东路|西路|主干道|东门/.test(s)) return 'main_roads';
  return '';
}

function extractFieldText(val) {
  if (val == null) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return val.map((x) => (x && typeof x === 'object' ? (x.text || x.name || '') : String(x || ''))).filter(Boolean).join(' ').trim();
  }
  if (typeof val === 'object') {
    if (Array.isArray(val.value)) return extractFieldText(val.value);
    return String(val.text || val.name || '').trim();
  }
  return '';
}

function parseFeishuNpcRecord(rec) {
  const fields = (rec && rec.fields && typeof rec.fields === 'object') ? rec.fields : {};
  const entries = Object.entries(fields)
    .map(([k, v]) => [String(k).trim(), extractFieldText(v)])
    .filter(([, v]) => Boolean(v));
  if (!entries.length) return [];

  const pick = (patterns) => {
    for (const [k, v] of entries) {
      const kl = k.toLowerCase();
      if (patterns.some((p) => kl === p || kl.includes(p))) return v;
    }
    return '';
  };

  const statusVal = pick(['是否启用', '状态', '启用', 'enabled', 'status', 'active']);
  if (statusVal && /^(停用|禁用|关闭|否|false|0|off|disabled)$/i.test(statusVal)) return [];

  const zoneRaw = pick(['活动区域', '区域', '片区', '地点', '位置', 'zone', 'area']);
  const zone = normalizeZoneId(zoneRaw);
  if (!zone) return [];

  const npc = pick(['npc称呼', 'npc名称', 'npc', '角色', '称呼', '名字', 'name', 'role']).slice(0, 24) || (ZONE_BY_ID.get(zone)?.name + '同学');
  const lineRaw = pick(['对话内容', '台词', '对话', '内容', '话术', 'line', 'dialogue', 'text', 'content']);
  if (!lineRaw) return [];

  // 支持单格内按换行写多句，每行自动拆分为独立可选对话！
  const lines = lineRaw
    .split(/\r?\n+/)
    .map((x) => x.trim().slice(0, 120))
    .filter(Boolean);

  return lines.map((line, i) => ({
    id: `fs_npc_${rec.record_id || 'r'}_${i}`,
    source: 'feishu',
    zone,
    npc,
    line,
  }));
}

function buildFeishuCsvTemplate() {
  const escCsv = (s) => `"${String(s == null ? '' : s).replace(/"/g, '""')}"`;
  const rows = [
    ['活动区域', '区域编号', 'NPC称呼', '对话内容', '是否启用', '备注说明'],
  ];
  for (const item of INITIAL_NPC_DIALOGUES) {
    const z = ZONE_BY_ID.get(item.zone);
    rows.push([
      z ? z.name : item.zone,
      item.zone,
      item.npc,
      item.line,
      '启用',
      z ? z.desc : '',
    ]);
  }
  return '\uFEFF' + rows.map((r) => r.map(escCsv).join(',')).join('\r\n');
}

function createNpcDialoguesApi({ db, cleanText, badWord, getTenantAccessToken }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS app_meta(key TEXT PRIMARY KEY, val TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS npc_dialogues(
  id INTEGER PRIMARY KEY,
  zone TEXT NOT NULL,
  npc TEXT NOT NULL DEFAULT '校园同学',
  line TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS npc_dialogues_zone ON npc_dialogues(zone, enabled);`);

  const Q = {
    getMeta: db.prepare('SELECT val FROM app_meta WHERE key = ?'),
    setMeta: db.prepare('INSERT OR REPLACE INTO app_meta(key, val) VALUES(?, ?)'),
    listAll: db.prepare('SELECT * FROM npc_dialogues ORDER BY zone ASC, id ASC LIMIT 600'),
    listEnabled: db.prepare('SELECT * FROM npc_dialogues WHERE enabled = 1 ORDER BY zone ASC, id ASC LIMIT 600'),
    addRow: db.prepare('INSERT INTO npc_dialogues(zone, npc, line, enabled, updated) VALUES(?, ?, ?, ?, ?)'),
    updRow: db.prepare('UPDATE npc_dialogues SET zone = ?, npc = ?, line = ?, enabled = ?, updated = ? WHERE id = ?'),
    delRow: db.prepare('DELETE FROM npc_dialogues WHERE id = ?'),
  };

  if (!Q.getMeta.get('npc_dialogues_seed_v1')) {
    const now = Date.now();
    for (const item of INITIAL_NPC_DIALOGUES) {
      Q.addRow.run(item.zone, item.npc, item.line, 1, now);
    }
    Q.setMeta.run('npc_dialogues_seed_v1', '1');
  }

  let feishuItems = [];
  let feishuFetchedAt = 0;
  let feishuLastError = '';

  function getFeishuNpcCfg() {
    return {
      appId: String(process.env.FEISHU_APP_ID || '').trim(),
      appSecret: String(process.env.FEISHU_APP_SECRET || '').trim(),
      appToken: String(process.env.FEISHU_NPC_APP_TOKEN || '').trim(),
      tableId: String(process.env.FEISHU_NPC_TABLE_ID || '').trim(),
      cacheMs: Math.max(20, Number(process.env.FEISHU_NPC_CACHE_SEC) || 60) * 1000,
    };
  }

  async function syncFeishuNpcTable(force = false) {
    const cfg = getFeishuNpcCfg();
    const configured = !!(cfg.appId && cfg.appSecret && cfg.appToken && cfg.tableId);
    if (!configured) {
      return { configured: false, count: 0, items: [], lastError: '', syncedAt: 0 };
    }
    const now = Date.now();
    if (!force && feishuFetchedAt && now - feishuFetchedAt < cfg.cacheMs) {
      return { configured: true, count: feishuItems.length, items: feishuItems, lastError: feishuLastError, syncedAt: feishuFetchedAt };
    }
    try {
      const token = await getTenantAccessToken(cfg);
      const collected = [];
      let pageToken = '';
      for (let page = 0; page < 8; page++) {
        const qs = new URLSearchParams({ page_size: '100' });
        if (pageToken) qs.set('page_token', pageToken);
        const url = `https://open.feishu.cn/open-apis/bitable/v1/apps/${encodeURIComponent(cfg.appToken)}/tables/${encodeURIComponent(cfg.tableId)}/records?${qs}`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=utf-8' },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.code !== 0) {
          throw new Error(`读取飞书 NPC 表格失败 (${data.code || res.status}): ${data.msg || '请检查表格协作者授权'}`);
        }
        for (const r of (data.data?.items || [])) {
          const parsed = parseFeishuNpcRecord(r);
          if (parsed.length) collected.push(...parsed);
        }
        if (!data.data?.has_more || !data.data?.page_token) break;
        pageToken = data.data.page_token;
      }
      feishuItems = collected;
      feishuFetchedAt = Date.now();
      feishuLastError = '';
      invalidatePubMapCache();
      return { configured: true, count: collected.length, items: collected, lastError: '', syncedAt: feishuFetchedAt };
    } catch (err) {
      feishuLastError = err.message || String(err);
      console.error('feishu npc sync error:', feishuLastError);
      return { configured: true, count: feishuItems.length, items: feishuItems, lastError: feishuLastError, syncedAt: feishuFetchedAt };
    }
  }

  let pubMapCache = null;
  let pubMapCacheAt = 0;
  const PUB_MAP_CACHE_TTL_MS = 15000;
  function invalidatePubMapCache() {
    pubMapCache = null;
    pubMapCacheAt = 0;
  }

  async function getPublicDialogueMap() {
    const now = Date.now();
    if (pubMapCache && now - pubMapCacheAt < PUB_MAP_CACHE_TTL_MS) {
      return pubMapCache;
    }
    const fsRes = await syncFeishuNpcTable(false);
    const byZone = {};
    for (const z of NPC_ZONES) byZone[z.id] = [];

    // 1) 飞书 NPC 多维表格优先（只要某区域在飞书表中有配置启用对话，直接以飞书表为准！）
    const feishuCoveredZones = new Set();
    for (const it of fsRes.items) {
      if (byZone[it.zone]) {
        byZone[it.zone].push({ npc: it.npc, line: it.line, source: 'feishu' });
        feishuCoveredZones.add(it.zone);
      }
    }

    // 2) 未被飞书表覆盖的区域，自动使用工作台/本地数据库对话兜底
    const localRows = Q.listEnabled.all();
    for (const r of localRows) {
      if (byZone[r.zone] && !feishuCoveredZones.has(r.zone)) {
        byZone[r.zone].push({ npc: r.npc, line: r.line, source: 'local' });
      }
    }

    const result = {
      zones: NPC_ZONES,
      byZone,
      feishuConfigured: fsRes.configured,
      feishuCount: fsRes.count,
      syncedAt: fsRes.syncedAt,
    };
    pubMapCache = result;
    pubMapCacheAt = Date.now();
    return result;
  }

  async function getAdminBundle() {
    const fsRes = await syncFeishuNpcTable(false);
    const localRows = Q.listAll.all().map((r) => ({
      id: r.id,
      zone: r.zone,
      zoneName: ZONE_BY_ID.get(r.zone)?.name || r.zone,
      npc: r.npc,
      line: r.line,
      enabled: !!r.enabled,
      updated: r.updated,
    }));
    return {
      zones: NPC_ZONES,
      feishuConfigured: fsRes.configured,
      feishuCount: fsRes.count,
      feishuError: fsRes.lastError,
      feishuItems: fsRes.items,
      localRows,
    };
  }

  function addDialogue(b) {
    const zone = normalizeZoneId(b.zone);
    if (!zone) return { ok: false, code: 400, error: '请选择正确的活动区域' };
    const npc = cleanText(b.npc || '', 24).replace(/\n+/g, ' ').trim() || (ZONE_BY_ID.get(zone)?.name + '同学');
    const line = cleanText(b.line || '', 120).replace(/\n+/g, ' ').trim();
    if (!line) return { ok: false, code: 400, error: '请填写对话内容' };
    if (badWord && (badWord(npc) || badWord(line))) return { ok: false, code: 400, error: '内容里有不能发布的词' };
    const r = Q.addRow.run(zone, npc, line, b.enabled === false ? 0 : 1, Date.now());
    invalidatePubMapCache();
    return { ok: true, id: Number(r.lastInsertRowid) };
  }

  function updateDialogue(b) {
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '参数不对' };
    const zone = normalizeZoneId(b.zone);
    if (!zone) return { ok: false, code: 400, error: '请选择正确的活动区域' };
    const npc = cleanText(b.npc || '', 24).replace(/\n+/g, ' ').trim() || (ZONE_BY_ID.get(zone)?.name + '同学');
    const line = cleanText(b.line || '', 120).replace(/\n+/g, ' ').trim();
    if (!line) return { ok: false, code: 400, error: '请填写对话内容' };
    if (badWord && (badWord(npc) || badWord(line))) return { ok: false, code: 400, error: '内容里有不能发布的词' };
    const r = Q.updRow.run(zone, npc, line, b.enabled === false ? 0 : 1, Date.now(), id);
    if (!r.changes) return { ok: false, code: 404, error: '对话条目不存在' };
    invalidatePubMapCache();
    return { ok: true };
  }

  function deleteDialogue(b) {
    const id = Number(b.id);
    if (!Number.isInteger(id) || id <= 0) return { ok: false, code: 400, error: '参数不对' };
    Q.delRow.run(id);
    invalidatePubMapCache();
    return { ok: true };
  }

  return {
    NPC_ZONES,
    normalizeZoneId,
    syncFeishuNpcTable,
    getPublicDialogueMap,
    getAdminBundle,
    addDialogue,
    updateDialogue,
    deleteDialogue,
    buildFeishuCsvTemplate,
  };
}

module.exports = { createNpcDialoguesApi, NPC_ZONES, INITIAL_NPC_DIALOGUES, normalizeZoneId, parseFeishuNpcRecord, buildFeishuCsvTemplate };
