// hibuaa · 统一内容安全审核引擎（ID / 房间名 / 社团名 / 频道 / 聊天 / 私聊 / 帖子）
// - 覆盖 5 大类敏感词库：领导人、敏感历史人物、敏感历史与政治事件、侮辱性词语与脏话、宗教相关词汇与人物
// - 内置抗绕过归一化：Unicode NFKC（全半角/兼容字符）、繁简映射、零宽字符清除、去标点/去空格紧凑流匹配、ASCII 词边界防误伤
// - 内置零第三方依赖汉字谐音识别引擎：基于 Node 内置 ICU zh-CN 拼音排序 + 402 音节二分锚点表，覆盖全部 20,900+ 汉字，
//   支持同音谐音（习禁评/猫泽冬/灯小平/稀特勒/傻币/沙壁/草拟吗/八酒六四/法论功/机都教）、前后鼻音与平翘舌模糊谐音、
//   中英/拼音混写（习jin平/毛ze东/傻bi/操ni妈/8酒6四），并通过 3 音节边界匹配与白名单隔离严格防止误伤校园正常交流
// - 支持三层词库合并：内置 5 大类词库 + tools/banned-words.txt + SQLite moderation_words（后台工作台热增删、免重启秒生效）
'use strict';

const fs = require('fs');

// 常用繁体 → 简体映射表（覆盖涉政、历史、宗教、脏话高频字，零第三方依赖、O(n) 单次扫描）
const TRAD_PAIRS = [
  '習习', '澤泽', '東东', '鄧邓', '華华', '國国', '黨党', '獨独', '臺台', '灣湾',
  '蔣蒋', '凱凯', '孫孙', '輪轮', '經经', '聖圣', '靈灵', '媽妈', '屄逼', '賤贱',
  '廢废', '滾滚', '殺杀', '軍军', '戰战', '權权', '壓压', '亂乱', '運运', '動动',
  '學学', '會会', '納纳', '猶犹', '萬万', '歲岁', '總总', '統统', '書书', '記记',
  '陰阴', '陽阳', '雞鸡', '驢驴', '豬猪', '雜杂', '種种', '殘残', '腦脑', '癱瘫',
  '瘋疯', '惡恶', '醜丑', '噁恶', '幹干', '姦奸', '蕩荡', '騷骚', '賭赌', '槍枪',
  '彈弹', '襲袭', '薩萨', '達达', '賴赖', '禪禅', '觀观', '穌稣', '爾尔', '蘭兰',
  '團团', '門门', '廣广', '場场', '歷历', '衛卫', '廠厂', '聯联', '幫帮', '賊贼',
  '漢汉', '賣卖', '榮荣', '蘇苏', '維维', '寧宁', '條条', '機机', '陳陈', '馬马',
  '劉刘', '溫温', '寶宝', '強强', '來来', '際际', '滬沪', '趙赵', '樂乐', '慶庆',
  '豐丰', '鋒锋', '鳳凤', '龍龙', '義义', '禮礼', '廟庙', '懺忏', '彌弥', '羅罗',
  '釋释', '師师', '禱祷', '壇坛', '齋斋', '覲觐', '異异', '偽伪', '滅灭', '顛颠',
  '專专', '慘惨', '佔占', '傘伞', '紙纸', '橋桥', '載载', '營营', '絕绝', '恥耻',
  '無无', '頭头', '臉脸', '爛烂', '髒脏', '罵骂', '窮穷', '變变', '態态', '褻亵',
  '戀恋', '倫伦', '黃黄', '龜龟', '鐵铁', '鍋锅', '蓋盖', '鄉乡', '親亲', '兒儿',
  '爺爷', '孫孙', '敵敌', '極极', '憲宪', '獄狱', '監监', '審审', '處处', '決决',
  '斬斩', '絞绞', '屍尸', '墳坟', '蠱蛊', '鐘钟', '說说', '話话', '語语', '詞词',
  '號号', '網网', '線线', '點点', '對对', '錯错', '開开', '關关', '進进', '這这',
  '個个', '們们', '與与', '為为', '從从', '讓让', '給给', '還还', '沒没', '實实',
  '時时', '間间', '現现', '當当', '應应', '該该', '發发', '愛爱', '輝辉', '躍跃',
  '饑饥', '肅肃', '鎮镇', '風风', '舉举', '員员', '張张', '謝谢', '葉叶', '劍剑',
  '懷怀', '鎔镕', '喬乔', '環环', '麗丽', '計计', '劃划', '連连', '晉晋', '潔洁',
  '淨净', '閃闪', '電电', '喚唤', '貫贯', '奧奥', '評评', '陸陆', '肆肆', '幣币',
  '筆笔', '罵骂', '擬拟', '戲戏', '進进', '瓶瓶', '藍蓝', '論论',
];

const TRAD_MAP = new Map();
for (const pair of TRAD_PAIRS) {
  if (pair.length === 2 && pair[0] !== pair[1]) TRAD_MAP.set(pair[0], pair[1]);
}

// 零宽字符与不可见格式字符
const INVISIBLE_RE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\u034f\u061c\u180e]/g;
// 紧凑流需要剔除的分隔符号与装饰符号（防止用空格/点/横线/星号拆词绕过）
const SEPARATOR_RE = /[\s`~!@#$%^&*()\-_=+[\]{}\\|;:'",.<>/?·•‧∙・。，、；：？！…—～（）【】《》「」『』“”‘’¥￥§×÷★☆●○◆◇■□▲△▼▽❤️✨🔥👍👎]+/g;

// ---------- 零依赖汉字 → 拼音引擎（ICU zh-CN 402 音节锚点二分 + 常用多音字校准 + O(1) 缓存） ----------
const PINYIN_COLLATOR = new Intl.Collator('zh-CN');
const PINYIN_ANCHORS = [
  ['a','阿'],['ai','哀'],['an','安'],['ang','肮'],['ao','凹'],
  ['ba','八'],['bai','掰'],['ban','扳'],['bang','邦'],['bao','包'],['bei','卑'],['ben','奔'],['beng','崩'],['bi','逼'],['bian','边'],['biao','标'],['bie','憋'],['bin','宾'],['bing','冰'],['bo','波'],['bu','逋'],
  ['ca','擦'],['cai','猜'],['can','参'],['cang','仓'],['cao','操'],['ce','册'],['cen','岑'],['ceng','蹭'],['cha','叉'],['chai','拆'],['chan','搀'],['chang','昌'],['chao','抄'],['che','车'],['chen','抻'],['cheng','称'],['chi','吃'],['chong','充'],['chou','抽'],['chu','出'],['chuai','揣'],['chuan','川'],['chuang','窗'],['chui','吹'],['chun','春'],['chuo','戳'],['ci','呲'],['cong','匆'],['cou','凑'],['cu','粗'],['cuan','蹿'],['cui','催'],['cun','村'],['cuo','搓'],
  ['da','搭'],['dai','呆'],['dan','丹'],['dang','当'],['dao','刀'],['de','得'],['deng','灯'],['di','低'],['dia','嗲'],['dian','颠'],['diao','刁'],['die','爹'],['ding','丁'],['diu','丢'],['dong','东'],['dou','都'],['du','嘟'],['duan','端'],['dui','堆'],['dun','吨'],['duo','多'],
  ['e','讹'],['ei','诶'],['en','恩'],['er','儿'],
  ['fa','发'],['fan','帆'],['fang','方'],['fei','飞'],['fen','分'],['feng','丰'],['fou','否'],['fu','夫'],
  ['ga','嘎'],['gai','该'],['gan','干'],['gang','刚'],['gao','高'],['ge','戈'],['gei','给'],['gen','根'],['geng','更'],['gong','工'],['gou','勾'],['gu','估'],['gua','瓜'],['guai','乖'],['guan','关'],['guang','光'],['gui','归'],['gun','滚'],['guo','锅'],
  ['ha','哈'],['hai','嗨'],['han','酣'],['hang','夯'],['hao','蒿'],['he','呵'],['hei','黑'],['hen','痕'],['heng','亨'],['hong','轰'],['hou','侯'],['hu','乎'],['hua','花'],['huai','怀'],['huan','欢'],['huang','荒'],['hui','灰'],['hun','昏'],['huo','豁'],
  ['ji','讥'],['jia','加'],['jian','尖'],['jiang','江'],['jiao','交'],['jie','阶'],['jin','巾'],['jing','京'],['jiong','窘'],['jiu','纠'],['ju','居'],['juan','捐'],['jue','撅'],['jun','军'],
  ['ka','咖'],['kai','开'],['kan','刊'],['kang','康'],['kao','尻'],['ke','科'],['ken','肯'],['keng','坑'],['kong','空'],['kou','抠'],['ku','枯'],['kua','夸'],['kuai','块'],['kuan','宽'],['kuang','筐'],['kui','亏'],['kun','昆'],['kuo','扩'],
  ['la','拉'],['lai','来'],['lan','兰'],['lang','狼'],['lao','捞'],['le','乐'],['lei','雷'],['leng','棱'],['li','哩'],['lia','俩'],['lian','连'],['liang','良'],['liao','撩'],['lie','列'],['lin','林'],['ling','灵'],['liu','溜'],['long','龙'],['lou','楼'],['lu','噜'],['lv','驴'],['luan','乱'],['lue','略'],['lun','抡'],['luo','罗'],
  ['ma','妈'],['mai','埋'],['man','蛮'],['mang','忙'],['mao','猫'],['me','么'],['mei','没'],['men','闷'],['meng','蒙'],['mi','咪'],['mian','棉'],['miao','喵'],['mie','咩'],['min','民'],['ming','名'],['miu','谬'],['mo','摸'],['mou','哞'],['mu','母'],
  ['na','拿'],['nai','乃'],['nan','男'],['nang','囊'],['nao','挠'],['ne','呢'],['nei','内'],['nen','嫩'],['neng','能'],['ni','妮'],['nian','拈'],['niang','娘'],['niao','鸟'],['nie','捏'],['nin','您'],['ning','宁'],['niu','妞'],['nong','农'],['nu','奴'],['nv','女'],['nuan','暖'],['nue','虐'],['nuo','挪'],
  ['o','哦'],['ou','欧'],
  ['pa','趴'],['pai','拍'],['pan','潘'],['pang','乓'],['pao','抛'],['pei','胚'],['pen','喷'],['peng','烹'],['pi','批'],['pian','偏'],['piao','飘'],['pie','撇'],['pin','拼'],['ping','乒'],['po','坡'],['pou','剖'],['pu','扑'],
  ['qi','七'],['qia','掐'],['qian','千'],['qiang','枪'],['qiao','敲'],['qie','切'],['qin','亲'],['qing','青'],['qiong','穷'],['qiu','秋'],['qu','区'],['quan','圈'],['que','缺'],['qun','群'],
  ['ran','然'],['rang','嚷'],['rao','饶'],['re','热'],['ren','人'],['reng','扔'],['ri','日'],['rong','容'],['rou','柔'],['ru','如'],['ruan','软'],['rui','瑞'],['run','润'],['ruo','若'],
  ['sa','撒'],['sai','腮'],['san','三'],['sang','桑'],['sao','骚'],['se','色'],['sen','森'],['seng','僧'],['sha','杀'],['shai','筛'],['shan','山'],['shang','商'],['shao','烧'],['she','奢'],['shei','谁'],['shen','申'],['sheng','升'],['shi','尸'],['shou','收'],['shu','书'],['shua','刷'],['shuai','衰'],['shuan','栓'],['shuang','双'],['shui','水'],['shun','吮'],['shuo','说'],['si','丝'],['song','松'],['sou','搜'],['su','苏'],['suan','酸'],['sui','虽'],['sun','孙'],['suo','唆'],
  ['ta','他'],['tai','胎'],['tan','摊'],['tang','汤'],['tao','涛'],['te','忒'],['teng','疼'],['ti','梯'],['tian','天'],['tiao','挑'],['tie','贴'],['ting','厅'],['tong','通'],['tou','偷'],['tu','突'],['tuan','湍'],['tui','推'],['tun','吞'],['tuo','托'],
  ['wa','挖'],['wai','歪'],['wan','弯'],['wang','汪'],['wei','危'],['wen','温'],['weng','翁'],['wo','窝'],['wu','乌'],
  ['xi','夕'],['xia','虾'],['xian','仙'],['xiang','乡'],['xiao','宵'],['xie','些'],['xin','心'],['xing','兴'],['xiong','凶'],['xiu','休'],['xu','虚'],['xuan','宣'],['xue','靴'],['xun','勋'],
  ['ya','丫'],['yan','烟'],['yang','央'],['yao','夭'],['ye','耶'],['yi','一'],['yin','因'],['ying','应'],['yo','哟'],['yong','拥'],['you','优'],['yu','淤'],['yuan','冤'],['yue','约'],['yun','晕'],
  ['za','匝'],['zai','灾'],['zan','簪'],['zang','脏'],['zao','遭'],['ze','则'],['zei','贼'],['zen','怎'],['zeng','增'],['zha','扎'],['zhai','斋'],['zhan','占'],['zhang','张'],['zhao','招'],['zhe','遮'],['zhei','这'],['zhen','贞'],['zheng','争'],['zhi','之'],['zhong','中'],['zhou','周'],['zhu','朱'],['zhua','抓'],['zhuai','拽'],['zhuan','专'],['zhuang','装'],['zhui','追'],['zhun','准'],['zhuo','桌'],['zi','孜'],['zong','宗'],['zou','邹'],['zu','租'],['zuan','钻'],['zui','嘴'],['zun','尊'],['zuo','作'],
];

// 常用多音字现代主读音覆盖（修正 CLDR 古读音偏差，如 佛/牟/乐/都 等）
const PINYIN_OVERRIDE = {
  '佛': 'fo', '陆': 'lu', '六': 'liu', '牟': 'mou', '迦': 'jia', '乐': 'le', '都': 'du',
  '长': 'zhang', '重': 'zhong', '朝': 'chao', '藏': 'zang', '教': 'jiao', '校': 'xiao',
  '行': 'xing', '降': 'jiang', '解': 'jie', '觉': 'jue', '血': 'xue', '区': 'qu',
  '亲': 'qin', '强': 'qiang', '色': 'se', '省': 'sheng', '盛': 'sheng', '数': 'shu',
  '说': 'shuo', '弹': 'dan', '调': 'tiao', '为': 'wei', '系': 'xi', '相': 'xiang',
  '叶': 'ye', '应': 'ying', '载': 'zai', '脏': 'zang', '择': 'ze', '曾': 'zeng',
  '炸': 'zha', '占': 'zhan', '着': 'zhe', '中': 'zhong', '种': 'zhong', '转': 'zhuan',
  '传': 'chuan', '阿': 'a', '啊': 'a', '得': 'de', '的': 'de', '地': 'di', '干': 'gan',
  '了': 'le', '吗': 'ma', '呢': 'ne', '吧': 'ba', '哦': 'o', '嗯': 'en', '谁': 'shei',
  '给': 'gei', '没': 'mei', '不': 'bu', '一': 'yi', '七': 'qi', '八': 'ba', '九': 'jiu',
  '十': 'shi', '四': 'si', '五': 'wu', '三': 'san', '二': 'er', '零': 'ling', '单': 'dan',
  '石': 'shi', '查': 'cha', '仇': 'chou', '任': 'ren', '华': 'hua', '薄': 'bo',
  '盖': 'gai', '柏': 'bo', '解': 'jie', '员': 'yuan', '露': 'lu', '绿': 'lv',
  '落': 'luo', '模': 'mo', '埋': 'mai', '哪': 'na', '宁': 'ning', '胖': 'pang',
  '炮': 'pao', '圈': 'quan', '塞': 'sai', '丧': 'sang', '扫': 'sao', '杀': 'sha',
  '少': 'shao', '舍': 'she', '什': 'shen', '识': 'shi', '宿': 'su', '吐': 'tu',
  '吓': 'xia', '削': 'xue', '畜': 'chu', '咽': 'yan', '燕': 'yan', '要': 'yao',
  '与': 'yu', '扎': 'zha', '只': 'zhi', '作': 'zuo', '卡': 'ka', '空': 'kong',
  '恶': 'e', '假': 'jia', '和': 'he', '差': 'cha', '参': 'can', '便': 'bian',
  '倒': 'dao', '斗': 'dou', '发': 'fa', '缝': 'feng', '好': 'hao', '号': 'hao',
  '还': 'hai', '划': 'hua', '混': 'hun', '间': 'jian', '将': 'jiang', '结': 'jie',
  '禁': 'jin', '劲': 'jin', '卷': 'juan', '看': 'kan', '量': 'liang', '难': 'nan',
  '铺': 'pu', '切': 'qie', '曲': 'qu', '散': 'san', '似': 'si', '挑': 'tiao',
  '兴': 'xing', '旋': 'xuan', '压': 'ya', '晕': 'yun', '正': 'zheng', '爪': 'zhua',
};
const DIGIT_PINYIN = { '0': 'ling', '1': 'yi', '2': 'er', '3': 'san', '4': 'si', '5': 'wu', '6': 'liu', '7': 'qi', '8': 'ba', '9': 'jiu' };
const PINYIN_CACHE = new Map();

function isHanChar(ch) {
  const code = ch.charCodeAt(0);
  return code >= 0x4e00 && code <= 0x9fff;
}

function charToPinyin(ch) {
  if (PINYIN_OVERRIDE[ch]) return PINYIN_OVERRIDE[ch];
  const cached = PINYIN_CACHE.get(ch);
  if (cached !== undefined) return cached;
  let lo = 0, hi = PINYIN_ANCHORS.length - 1, ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (PINYIN_COLLATOR.compare(PINYIN_ANCHORS[mid][1], ch) <= 0) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const py = PINYIN_ANCHORS[ans][0];
  if (PINYIN_CACHE.size < 16000) PINYIN_CACHE.set(ch, py);
  return py;
}

// 模糊普通话发音归一（平翘舌 zh/ch/sh→z/c/s、前后鼻音 ing/eng/ang→in/en/an）
function toFuzzySyllable(py) {
  let s = py;
  if (s.startsWith('zh') || s.startsWith('ch') || s.startsWith('sh')) s = s[0] + s.slice(2);
  if (s.endsWith('ing')) s = s.slice(0, -1);
  else if (s.endsWith('eng')) s = s.slice(0, -1);
  else if (s.endsWith('ang')) s = s.slice(0, -1);
  return s;
}

function hanToExactKey(hanStr) {
  const parts = [];
  for (let i = 0; i < hanStr.length; i++) {
    const ch = hanStr[i];
    if (isHanChar(ch)) parts.push(charToPinyin(ch));
  }
  return parts.length ? `|${parts.join('|')}|` : '';
}

function hanToFuzzyKey(hanStr) {
  const parts = [];
  for (let i = 0; i < hanStr.length; i++) {
    const ch = hanStr[i];
    if (isHanChar(ch)) parts.push(toFuzzySyllable(charToPinyin(ch)));
  }
  return parts.length ? `|${parts.join('|')}|` : '';
}

function hanToFuzzyFlat(hanStr) {
  let out = '';
  for (let i = 0; i < hanStr.length; i++) {
    const ch = hanStr[i];
    if (isHanChar(ch)) out += toFuzzySyllable(charToPinyin(ch));
  }
  return out;
}

// 将用户输入转为音节 token 数组（保持严格音节边界，杜绝如 "学院路3" 的 "yuan+lu+san" 跨音节错切成 "an+lu+san"！）
function buildPhoneticTokens(basic) {
  const exactTokens = [];
  const fuzzyTokens = [];
  let hasHan = false;
  let hasAsciiLetter = false;

  for (let i = 0; i < basic.length; i++) {
    const ch = basic[i];
    if (isHanChar(ch)) {
      hasHan = true;
      const py = charToPinyin(ch);
      exactTokens.push(py);
      fuzzyTokens.push(toFuzzySyllable(py));
    } else if (ch >= '0' && ch <= '9') {
      const dp = DIGIT_PINYIN[ch];
      exactTokens.push(dp);
      fuzzyTokens.push(toFuzzySyllable(dp));
    } else if (ch >= 'a' && ch <= 'z') {
      hasAsciiLetter = true;
      let j = i;
      while (j < basic.length && basic[j] >= 'a' && basic[j] <= 'z') j++;
      const run = basic.slice(i, j);
      i = j - 1;
      exactTokens.push(run);
      const fzRun = run
        .replace(/zh/g, 'z').replace(/ch/g, 'c').replace(/sh/g, 's')
        .replace(/ing/g, 'in').replace(/eng/g, 'en').replace(/ang/g, 'an');
      fuzzyTokens.push(fzRun);
    }
  }

  return {
    hasHan,
    hasMixedHanAscii: hasHan && hasAsciiLetter,
    exactTokens,
    fuzzyTokens,
  };
}

function normalizeBasic(raw) {
  const s = String(raw == null ? '' : raw).normalize('NFKC').replace(INVISIBLE_RE, '').toLowerCase();
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    out += TRAD_MAP.get(ch) || ch;
  }
  return out;
}

function normalizeCompact(basic) {
  return basic.replace(SEPARATOR_RE, '');
}

// 将短间隔 ASCII 拆词（如 f.u.c.k / s.b / c-n-m / n_m_s_l）合并为连续单词用于边界检测，
// 同时保留正常空格分词，避免跨词误连（如 "is big" 不会拼成 "sb"）
function normalizeAsciiDeobfuscated(basic) {
  return basic.replace(/\b(?:[a-z0-9][._\-*·/\\|]){1,11}[a-z0-9]\b/g, (m) => m.replace(/[._\-*·/\\|]+/g, ''));
}

const CATEGORY_LABELS = {
  leader: '领导人及政治人物',
  history: '敏感历史人物',
  event: '敏感历史与政治事件',
  insult: '侮辱性词语及不文明用语',
  religion: '宗教相关词汇',
  strict_name: '名称合规限制',
  custom: '自定义敏感词',
};

// 内置 5 大类中文/紧凑流敏感词库（全部存简体小写，运行时自动兼容繁体/全半角/加符号拆词）
const BUILTIN_COMPACT = {
  leader: [
    '习近平', '习大大', '习总', '习主席', '习总书记', '习仲勋', '彭丽媛', '习明泽',
    '庆丰帝', '庆丰包子', '维尼熊', '小熊维尼', '包帝', '总加速师', '翠帝', '洗脚盆', '西朝鲜',
    '习jp', '毛zd', '邓xp', '江zm', '胡jt', '温jb', '李kq',
    '李强', '赵乐际', '王沪宁', '蔡奇', '丁薛祥', '李希', '韩正',
    '李克强', '胡锦涛', '温家宝', '江泽民', '朱镕基', '李鹏', '乔石', '李瑞环',
    '胡耀邦', '赵紫阳', '邓小平', '毛泽东', '毛主席', '毛腊肉', '毛贼', '周恩来',
    '刘少奇', '朱德', '陈云', '华国锋', '叶剑英', '彭德怀', '彭真', '杨尚昆',
    '王岐山', '栗战书', '汪洋', '俞正声', '张德江', '刘云山', '张高丽',
    '薄熙来', '周永康', '令计划', '郭伯雄', '徐才厚', '孙政才', '秦刚', '李尚福',
    '膜蛤', '续一秒',
    '赖清德', '蔡英文', '陈水扁', '李登辉', '马英九', '柯文哲', '韩国瑜',
    '金正恩', '金正日', '金日成',
    '普京', '特朗普', '川普', '拜登', '奥巴马', '泽连斯基', '内塔尼亚胡',
    '安倍晋三', '岸田文雄', '石破茂', '高市早苗',
  ],
  history: [
    '希特勒', '阿道夫希特勒', '希tl', '墨索里尼', '东条英机', '裕仁天皇', '昭和天皇',
    '冈村宁次', '松井石根', '土肥原贤二', '石井四郎', '谷寿夫', '板垣征四郎',
    '斯大林', '列宁', '托洛茨基', '贝利亚', '赫鲁晓夫', '勃列日涅夫', '戈尔巴乔夫',
    '波尔布特', '红色高棉', '齐奥塞斯库', '萨达姆', '卡扎菲', '本拉登', '拉登', '巴格达迪',
    '汪精卫', '蒋介石', '蒋中正', '蒋经国', '宋美龄', '袁世凯', '慈禧', '慈禧太后',
    '林彪', '四人帮', '江青', '张春桥', '姚文元', '王洪文', '康生', '陈伯达', '谢富治',
    '张国焘', '王明', '博古', '秦桧', '魏忠贤', '赵高', '董卓', '安禄山', '吴三桂',
    '洪秀全', '张献忠', '黄巢', '李自成',
    '达赖喇嘛', '达赖', '班禅', '热比娅', '李洪志',
    '刘晓波', '艾未未', '郭文贵', '郝海东', '黎智英', '黄之锋', '罗冠聪', '周庭',
  ],
  event: [
    '六四事件', '六四风波', '六四学潮', '八九六四', '八九民运', '八九学运', '天安门事件', '坦克人',
    '8964', '198964', '19890604', '890604', '六四',
    '文化大革命', '文革', '红卫兵', '破四旧', '批林批孔', '大跃进', '反右运动', '三年大饥荒', '大饥荒',
    '反送中', '修例风波', '雨伞运动', '占领中环', '占中', '光复香港', '时代革命',
    '白纸运动', '白纸革命', '四通桥', '彭载舟', '颜色革命', '茉莉花革命',
    '新疆集中营', '再教育营', '种族灭绝',
    '台独', '台湾独立', '中华民国', '一边一国', '两国论', '反攻大陆',
    '港独', '香港独立', '藏独', '西藏独立', '疆独', '东突', '东突厥斯坦', '满洲国', '伪满洲国',
    '支那', '支那人', '支那猪', '东亚病夫', '南京大屠杀', '大屠杀', '731部队', '七三一部队', '靖国神社',
    '纳粹', '法西斯', '军国主义', '集中营', '奥斯维辛', '大日本帝国', '皇军', '三光政策',
    '天灭中共', '退党', '三退', '退团退队', '反共', '反党', '反华', '反政府', '推翻政府',
    '颠覆政权', '颠覆国家', '武装暴动', '政变', '兵变', '独裁政权', '一党专政',
    '共产党', '国民党', '民进党', '共匪', '赤匪', '汉奸', '卖国贼',
    '恐怖袭击', '恐袭', '恐怖分子', '911事件', '炸弹袭击', '自杀式袭击',
    '塔利班', '基地组织', '伊斯兰国', '极端组织',
  ],
  insult: [
    // 单字极端秽字（无正常校园词义）
    '屄', '肏', '婊', '嫖', '娼', '淫', '姦', '屌', '尻', '艹',
    // 侮辱 / 脏话 / 问候家人 / 歧视 / 低俗（含常见中英混写如 傻b/沙b/操nm）
    '傻逼', '煞笔', '沙比', '傻比', '傻b', '沙b', '煞b', '杀b', '操nm', '草nm', '草n马', 's逼',
    '二逼', '逗逼', '装逼', '苦逼', '狗逼', '烂逼', '臭逼', '大逼', '逼样', '撕逼', '吹牛逼', '吹逼', '牛逼', '穷逼',
    '操你妈', '草泥马', '草你妈', '操你', '操他妈', '操她妈', '操蛋', '我操', '卧槽', '我槽', '槽尼玛', '操死', '干你娘', '干你妈', '干死你', '日你妈', '日你',
    '尼玛', '你妈死了', '你妈逼', '你妈的', '妈的', '他妈的', '她妈的', '它妈的', '去你妈', '滚你妈', '你大爷', '妈卖批', '麻卖批', '马勒戈壁',
    '去死吧', '去死', '死全家', '死妈', '妈死了', '全家死', '弄死你', '杀全家', '砍死你', '活该死',
    '孤儿', '没妈', '没爹', '野种', '杂种', '孽种', '狗娘养', '王八蛋', '混蛋', '混账', '畜生', '牲口',
    '狗东西', '狗日的', '狗杂种', '狗屎', '狗屁', '猪脑', '蠢猪', '蠢货', '笨蛋', '白痴', '智障', '弱智', '脑残', '脑瘫', '残废', '低能儿', '低能',
    '废物', '人渣', '败类', '渣滓', '贱人', '贱货', '贱种', '下贱', '不要脸', '无耻之徒', '婊子', '妓女', '卖淫',
    '鸡巴', '几把', '生殖器', '阳具', '阴茎', '阴道', '滚蛋', '滚粗', '滚出去', '丑八怪', '死胖子',
    '死变态', '色狼', '老流氓', '禽兽不如', '神经病', '有病吧', '吃屎', '放屁', '屁眼', '肛门',
    '打飞机', '撸管', '自慰', '手淫', '强奸', '轮奸', '迷奸', '性侵', '猥亵', '恋童', '乱伦', '色情', '黄片', '约炮', '一夜情',
    '绿茶婊', '舔狗', '龟男', '女拳', '蝻',
    '黑鬼', '尼哥', '白皮猪', '棒子', '阿三', '小日本', '日本鬼子', '台巴子', '港灿', '偷井盖', '乡巴佬', '土鳖', '穷鬼',
  ],
  religion: [
    '宗教', '邪教', '异教徒', '宗教裁判',
    '法轮功', '法lg', '法轮大法', '转法轮', '全能神', '东方闪电', '门徒会', '呼喊派', '一贯道', '统一教', '奥姆真理教', '科学教',
    '基督教', '基督徒', '基督', '耶稣', '耶和华', '天主教', '东正教', '新教', '圣经', '十字架',
    '教堂', '大教堂', '修道院', '牧师', '神父', '修女', '教皇', '教宗', '梵蒂冈', '圣母玛利亚', '圣母', '上帝',
    '阿门', '哈利路亚', '弥赛亚', '撒旦', '路西法', '犹大', '受洗', '洗礼', '布道', '传教', '福音', '祈祷', '祷告', '做礼拜', '礼拜堂',
    '伊斯兰教', '伊斯兰', '回教', '穆斯林', '穆罕默德', '真主', '安拉', '阿拉', '阿訇', '伊玛目', '哈里发',
    '清真寺', '古兰经', '可兰经', '圣战', '吉哈德', '什叶派', '逊尼派', '麦加', '朝觐', '斋月',
    '佛教', '佛祖', '释迦牟尼', '如来佛', '如来', '观音菩萨', '观音', '观世音', '菩萨', '阿弥陀佛', '弥勒佛', '罗汉',
    '佛经', '佛法', '佛像', '成佛', '求佛', '念佛', '拜佛', '礼佛', '烧香', '禅宗', '寺庙', '佛寺',
    '和尚', '高僧', '唐僧', '尼姑', '僧侣', '僧人', '沙弥', '方丈', '住持', '喇嘛', '活佛', '藏传佛教', '皈依', '超度',
    '道教', '道士', '道观', '道长', '道姑', '天师', '张天师', '太上老君', '玉皇大帝', '元始天尊', '灵宝天尊', '道德天尊', '三清', '驱魔', '符咒', '跳大神',
    '印度教', '婆罗门', '湿婆', '毗湿奴', '梵天', '犹太教', '拉比', '托拉', '神道教', '神社', '摩门教', '锡克教', '拜火教', '祆教', '摩尼教',
  ],
};

// 3 字及以上不适合走模糊拼音谐音的少量词条（防撞日常高频词汇）
const HOMOPHONE_SKIP_WORDS = new Set([
  '不要脸', '去死吧', '有病吧', '死胖子', '死变态', '小日本', '大日本帝国', '反政府', '反革命',
  '续一秒', '一贯道', '统一教', '科学教', '十字架', '大教堂', '礼拜堂', '做礼拜', '跳大神',
  '丑八怪', '打飞机', '一夜情', '乡巴佬', '老流氓', '门徒会', '呼喊派', '东方闪电', '大饥荒',
  '再教育营', '修道院',
]);

// 精选 2 音节安全精确谐音表（只收录绝对不撞日常校园词的双音节，严格走精确音节边界匹配）
const SAFE_2SYL_HOMOPHONES = [
  { py: '|sha|bi|', raw: '傻逼', category: 'insult' },
  { py: '|wo|cao|', raw: '卧槽', category: 'insult' },
  { py: '|cao|ni|', raw: '操你', category: 'insult' },
  { py: '|zhuang|bi|', raw: '装逼', category: 'insult' },
  { py: '|gou|bi|', raw: '狗逼', category: 'insult' },
  { py: '|zhi|na|', raw: '支那', category: 'event' },
  { py: '|na|cui|', raw: '纳粹', category: 'event' },
  { py: '|fa|lun|', raw: '法轮功', category: 'religion' },
  { py: '|sa|dan|', raw: '撒旦', category: 'religion' },
  { py: '|fo|zu|', raw: '佛祖', category: 'religion' },
  { py: '|fo|jiao|', raw: '佛教', category: 'religion' },
  { py: '|ba|jiu|lu|si|', raw: '八九六四', category: 'event' },
];

// 英文 / 拼音缩写词库（严格 ASCII 词边界匹配，避免误伤 club/usb/pass/class 等正常英文词）
const BUILTIN_ASCII_WORD = {
  leader: ['xjp', 'mzd', 'dxp', 'jzm', 'hjt', 'wjb', 'lkq', 'zzy', 'hyb', 'putin', 'trump', 'biden', 'zelensky'],
  history: ['hitler', 'stalin', 'lenin', 'mussolini', 'tojo', 'binladen', 'polpot', 'hirohito'],
  event: ['nazi', 'fascist', 'isis', 'alqaeda', 'taliban', 'tiananmen', 'falungong', 'flg', 'ccp', 'freehk', 'freetibet', 'uyghur'],
  insult: [
    'fuck', 'fucker', 'fucking', 'fuk', 'fck', 'shit', 'bullshit', 'bitch', 'bastard', 'asshole', 'dumbass',
    'dick', 'cock', 'pussy', 'cunt', 'slut', 'whore', 'moron', 'idiot', 'retard', 'nigger', 'nigga', 'chink', 'faggot',
    'motherfucker', 'stfu', 'cnm', 'nmsl', 'wcnm', 'tmd', 'nmd', 'rnm', 'mlgb', 'mmp', 'qnmd', 'sb', 'jb', 'nt', 'lj',
  ],
  religion: [
    'jesus', 'christ', 'christian', 'catholic', 'bible', 'church', 'allah', 'muslim', 'islam',
    'quran', 'koran', 'jihad', 'muhammad', 'buddha', 'buddhism', 'taoism', 'hindu', 'judaism', 'satan', 'lucifer', 'amen', 'hallelujah',
  ],
};

// 仅在 ID / 房间名 / 社团名等名称类字段追加严格限制（不误伤正常聊天句子）
const STRICT_NAME_COMPACT = [
  '佛', '僧', '禅', '祷', '教主', '宗主',
  '党', '政府', '国务院', '中央', '省委', '市委', '公安', '警察', '国安', '军委',
  '总统', '主席', '总理', '总书记', '皇帝', '陛下', '天皇', '元首', '领袖',
  '代考', '枪手', '刷单', '赌博', '博彩', '彩票', '代孕', '办证', '开发票', '加微', '加v',
];
const STRICT_NAME_ASCII = ['64', '89', '250', '419', 'av', 'fw', 'sm'];

function isPureAsciiToken(s) {
  // 4 位及以上纯数字敏感年代/日期码（如 8964/198964/19890604）走紧凑流匹配，可防 "8 9 6 4" / "8·9·6·4" 拆字绕过；
  // 其余短数字与纯英文词走词边界正则，杜绝误伤 club/usb/64bit 等正常词
  if (/^\d{4,}$/.test(s)) return false;
  return /^[a-z0-9]+$/.test(s);
}

function isPureHan(s) {
  if (!s) return false;
  for (let i = 0; i < s.length; i++) if (!isHanChar(s[i])) return false;
  return true;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildAsciiRegex(words) {
  const uniq = [...new Set(words.filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!uniq.length) return null;
  return new RegExp(`(?:^|[^a-z0-9])(${uniq.map(escapeRe).join('|')})(?=$|[^a-z0-9])`);
}

function createContentFilter({ bannedWordsFile = '', db = null } = {}) {
  if (db) {
    db.exec(`CREATE TABLE IF NOT EXISTS moderation_words(
      id INTEGER PRIMARY KEY,
      word TEXT NOT NULL UNIQUE COLLATE NOCASE,
      category TEXT NOT NULL DEFAULT 'custom',
      scope TEXT NOT NULL DEFAULT 'all',
      created INTEGER NOT NULL
    );`);
  }

  const Q = db ? {
    list: db.prepare('SELECT id, word, category, scope, created FROM moderation_words ORDER BY id DESC'),
    add: db.prepare('INSERT OR IGNORE INTO moderation_words(word, category, scope, created) VALUES(?, ?, ?, ?)'),
    del: db.prepare('DELETE FROM moderation_words WHERE id = ?'),
  } : null;

  // 编译态缓存（热增删时毫秒级重建，全部谐音表采用 O(1) Hash Map 按严格音节边界滑窗查询）
  let state = {
    compactAll: [],
    compactStrict: [],
    asciiAllRe: null,
    asciiAllMap: new Map(),
    asciiStrictRe: null,
    asciiStrictMap: new Map(),
    homoExactMap: new Map(),       // 'sha|bi' -> { raw, category }
    homoFuzzyAllMap: new Map(),    // 'xi|jin|pin' -> { raw, category }
    homoFuzzyStrictMap: new Map(), // 仅 ID/房间名 生效的 3+ 音节热增词谐音
    homoMixedAllMap: new Map(),    // 'xijinpin' / 'sabi' -> { raw, category }（仅严格在音节 token 边界滑窗匹配！）
    homoCount: 0,
    fileWordCount: 0,
    dbWordCount: 0,
    builtinCounts: {},
  };

  function reload() {
    const compactAllMap = new Map();
    const compactStrictMap = new Map();
    const asciiAllMap = new Map();
    const asciiStrictMap = new Map();
    const homoExactMap = new Map();
    const homoFuzzyAllMap = new Map();
    const homoFuzzyStrictMap = new Map();
    const homoMixedAllMap = new Map();
    const builtinCounts = {};

    const registerHomophone = (compact, rawWord, category, scope = 'all') => {
      if (!isPureHan(compact) || compact.length < 3 || compact.length > 8) return;
      if (HOMOPHONE_SKIP_WORDS.has(compact)) return;
      const fzKey = hanToFuzzyKey(compact).slice(1, -1);
      if (!fzKey) return;
      const flat = hanToFuzzyFlat(compact);
      if (scope === 'strict') {
        if (!homoFuzzyStrictMap.has(fzKey)) homoFuzzyStrictMap.set(fzKey, { raw: rawWord, category });
      } else {
        if (!homoFuzzyAllMap.has(fzKey)) homoFuzzyAllMap.set(fzKey, { raw: rawWord, category });
        if (flat.length >= 6 && !homoMixedAllMap.has(flat)) homoMixedAllMap.set(flat, { raw: rawWord, category });
      }
    };

    const addEntry = (rawWord, category, scope = 'all', enableHomophone = true) => {
      const basic = normalizeBasic(rawWord).trim();
      if (!basic) return;
      const compact = normalizeCompact(basic);
      if (!compact) return;
      if (isPureAsciiToken(compact)) {
        if (scope === 'strict') {
          if (!asciiStrictMap.has(compact)) asciiStrictMap.set(compact, { raw: rawWord, category });
        } else {
          if (!asciiAllMap.has(compact)) asciiAllMap.set(compact, { raw: rawWord, category });
        }
      } else {
        if (scope === 'strict') {
          if (!compactStrictMap.has(compact)) compactStrictMap.set(compact, { norm: compact, raw: rawWord, category });
        } else {
          if (!compactAllMap.has(compact)) compactAllMap.set(compact, { norm: compact, raw: rawWord, category });
        }
        if (enableHomophone) registerHomophone(compact, rawWord, category, scope);
      }
    };

    for (const [cat, list] of Object.entries(BUILTIN_COMPACT)) {
      builtinCounts[cat] = (builtinCounts[cat] || 0) + list.length;
      for (const w of list) addEntry(w, cat, 'all', true);
    }
    for (const [cat, list] of Object.entries(BUILTIN_ASCII_WORD)) {
      builtinCounts[cat] = (builtinCounts[cat] || 0) + list.length;
      for (const w of list) addEntry(w, cat, 'all', false);
    }
    builtinCounts.strict_name = STRICT_NAME_COMPACT.length + STRICT_NAME_ASCII.length;
    for (const w of STRICT_NAME_COMPACT) addEntry(w, 'strict_name', 'strict', false);
    for (const w of STRICT_NAME_ASCII) addEntry(w, 'strict_name', 'strict', false);

    // 注入精选安全 2 音节精确谐音表
    for (const item of SAFE_2SYL_HOMOPHONES) {
      const key = item.py.slice(1, -1);
      if (!homoExactMap.has(key)) homoExactMap.set(key, { raw: item.raw, category: item.category });
    }
    for (const item of [
      { flat: 'sabi', raw: '傻逼', category: 'insult' },
      { flat: 'caoni', raw: '操你', category: 'insult' },
      { flat: 'wocao', raw: '卧槽', category: 'insult' },
      { flat: 'zuanbi', raw: '装逼', category: 'insult' },
    ]) {
      if (!homoMixedAllMap.has(item.flat)) homoMixedAllMap.set(item.flat, { raw: item.raw, category: item.category });
    }

    let fileWordCount = 0;
    if (bannedWordsFile) {
      try {
        const lines = fs.readFileSync(bannedWordsFile, 'utf8').split(/\r?\n/);
        for (const line of lines) {
          const t = line.trim();
          if (!t || t.startsWith('#')) continue;
          fileWordCount++;
          addEntry(t, 'custom', 'all', true);
        }
      } catch {}
    }

    let dbWordCount = 0;
    if (Q) {
      for (const row of Q.list.all()) {
        dbWordCount++;
        const cat = CATEGORY_LABELS[row.category] ? row.category : 'custom';
        const scope = row.scope === 'strict' ? 'strict' : 'all';
        addEntry(row.word, cat, scope, true);
      }
    }

    state = {
      compactAll: [...compactAllMap.values()],
      compactStrict: [...compactStrictMap.values()],
      asciiAllRe: buildAsciiRegex([...asciiAllMap.keys()]),
      asciiAllMap,
      asciiStrictRe: buildAsciiRegex([...asciiStrictMap.keys()]),
      asciiStrictMap,
      homoExactMap,
      homoFuzzyAllMap,
      homoFuzzyStrictMap,
      homoMixedAllMap,
      homophoneCount: homoExactMap.size + homoFuzzyAllMap.size + homoFuzzyStrictMap.size,
      fileWordCount,
      dbWordCount,
      builtinCounts,
    };
  }

  reload();

  // scope: 'chat' | 'post' | 'id' | 'room'（其中 'id' / 'room' 启用名称严格模式）
  function check(text, scope = 'chat') {
    if (text == null) return null;
    const rawStr = String(text);
    if (!rawStr.trim()) return null;
    const basic = normalizeBasic(rawStr);
    const compact = normalizeCompact(basic);
    if (!compact) return null;
    const strict = scope === 'id' || scope === 'room';

    // 1) 字面紧凑流匹配（自动穿透繁体/全半角/空格/符号拆字）
    for (let i = 0; i < state.compactAll.length; i++) {
      const item = state.compactAll[i];
      if (compact.includes(item.norm)) {
        return { word: item.raw, category: item.category, label: CATEGORY_LABELS[item.category] || '敏感词', via: 'literal' };
      }
    }

    // 2) 英文/缩写词边界匹配（含 f.u.c.k / c-n-m 拆字还原，防 club/usb 误伤）
    const asciiText = normalizeAsciiDeobfuscated(basic);
    if (state.asciiAllRe) {
      const m = state.asciiAllRe.exec(asciiText);
      if (m) {
        const info = state.asciiAllMap.get(m[1]) || { raw: m[1], category: 'custom' };
        return { word: info.raw, category: info.category, label: CATEGORY_LABELS[info.category] || '敏感词', via: 'ascii' };
      }
    }

    // 3) 名称严格词库（仅 ID / 房间名 / 社团名）
    if (strict) {
      for (let i = 0; i < state.compactStrict.length; i++) {
        const item = state.compactStrict[i];
        if (compact.includes(item.norm)) {
          return { word: item.raw, category: item.category, label: CATEGORY_LABELS[item.category] || '名称限制词', via: 'strict' };
        }
      }
      if (state.asciiStrictRe) {
        const m = state.asciiStrictRe.exec(asciiText);
        if (m) {
          const info = state.asciiStrictMap.get(m[1]) || { raw: m[1], category: 'strict_name' };
          return { word: info.raw, category: info.category, label: CATEGORY_LABELS[info.category] || '名称限制词', via: 'strict' };
        }
      }
    }

    // 4) 汉字拼音谐音与模糊音识别（严格按音节 token 边界 O(T) 滑窗查哈希表，杜绝跨音节错切误伤！）
    const ph = buildPhoneticTokens(basic);
    if (ph.hasHan) {
      const n = ph.exactTokens.length;
      // 4a) 精选安全 2~4 音节精确谐音（如 傻币/沙壁/草泥/沃草/滞纳/佛祖/巴久陆肆）
      for (let i = 0; i < n; i++) {
        let key = ph.exactTokens[i];
        const maxLen = Math.min(4, n - i);
        for (let len = 2; len <= maxLen; len++) {
          key += '|' + ph.exactTokens[i + len - 1];
          const hit = state.homoExactMap.get(key);
          if (hit) {
            return { word: hit.raw, category: hit.category, label: CATEGORY_LABELS[hit.category] || '敏感词', via: 'homophone' };
          }
        }
      }
      // 4b) 全 5 大类 3~8 音节模糊谐音（平翘舌 + 前后鼻音 + 数字汉字混写，如 习禁评/戏精平/猫泽冬/灯小平/稀特勒/八酒六四/法论功/机都教）
      for (let i = 0; i < n; i++) {
        let key = ph.fuzzyTokens[i];
        const maxLen = Math.min(8, n - i);
        for (let len = 2; len <= maxLen; len++) {
          key += '|' + ph.fuzzyTokens[i + len - 1];
          if (len >= 3) {
            const hit = state.homoFuzzyAllMap.get(key);
            if (hit) {
              return { word: hit.raw, category: hit.category, label: CATEGORY_LABELS[hit.category] || '敏感词', via: 'homophone' };
            }
            if (strict) {
              const sHit = state.homoFuzzyStrictMap.get(key);
              if (sHit) {
                return { word: sHit.raw, category: sHit.category, label: CATEGORY_LABELS[sHit.category] || '名称限制词', via: 'homophone' };
              }
            }
          }
        }
      }
      // 4c) 汉字 + 英文拼音混写谐音（如 习jinping / 习jin平 / 毛zedong / 傻bi / 操ni妈 / 法lun功 / 希te勒），同样严守 token 边界！
      if (ph.hasMixedHanAscii) {
        for (let i = 0; i < n; i++) {
          let joined = ph.fuzzyTokens[i];
          const maxLen = Math.min(5, n - i);
          for (let len = 2; len <= maxLen; len++) {
            joined += ph.fuzzyTokens[i + len - 1];
            const hit = state.homoMixedAllMap.get(joined);
            if (hit) {
              return { word: hit.raw, category: hit.category, label: CATEGORY_LABELS[hit.category] || '敏感词', via: 'homophone_mixed' };
            }
          }
        }
      }
    }

    return null;
  }

  function badWord(text, scope = 'chat') {
    const hit = check(text, scope);
    return hit ? hit.word : null;
  }

  function formatRejectMessage(hit, subject = '内容') {
    if (!hit) return '';
    return `${subject}包含不允许的敏感内容（${hit.label}），请修改后再试`;
  }

  function listCustomWords() {
    return Q ? Q.list.all() : [];
  }

  function addCustomWords(rawInput, category = 'custom', scope = 'all') {
    if (!Q) return { ok: false, code: 501, error: '数据库未启用' };
    const cat = CATEGORY_LABELS[category] ? category : 'custom';
    const sc = scope === 'strict' ? 'strict' : 'all';
    const items = String(rawInput || '')
      .split(/[\r\n,，]+/)
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('#') && s.length <= 32);
    if (!items.length) return { ok: false, code: 400, error: '请输入至少一个有效敏感词（每行或逗号分隔，≤32字）' };
    const now = Date.now();
    let added = 0;
    for (const w of items.slice(0, 200)) {
      if (Q.add.run(w, cat, sc, now).changes > 0) added++;
    }
    reload();
    return { ok: true, added, totalInput: items.length };
  }

  function deleteCustomWord(id) {
    if (!Q) return { ok: false, code: 501, error: '数据库未启用' };
    const wid = Number(id);
    if (!Number.isInteger(wid) || wid <= 0) return { ok: false, code: 400, error: '词条 ID 不对' };
    const ch = Q.del.run(wid).changes;
    if (!ch) return { ok: false, code: 404, error: '词条不存在' };
    reload();
    return { ok: true };
  }

  function getSummary() {
    const builtinTotal = Object.values(state.builtinCounts).reduce((a, b) => a + b, 0);
    return {
      builtinTotal,
      builtinCounts: { ...state.builtinCounts },
      homophoneCount: state.homophoneCount,
      fileWordCount: state.fileWordCount,
      dbWordCount: state.dbWordCount,
      totalActive: builtinTotal + state.fileWordCount + state.dbWordCount,
      categories: CATEGORY_LABELS,
      customWords: listCustomWords(),
    };
  }

  return {
    check,
    badWord,
    formatRejectMessage,
    reload,
    getSummary,
    listCustomWords,
    addCustomWords,
    deleteCustomWord,
    CATEGORY_LABELS,
  };
}

const ATTACK_CATEGORY_LABELS = {
  xss: 'XSS / 恶意脚本注入',
  sqli: 'SQL 注入载荷',
  prompt_injection: 'AI 提示词注入 / 越权指令',
  cmd_traversal: '命令注入 / 路径穿越 / 敏感文件探测',
  ssti: '模板注入载荷',
  ssrf_probe: 'SSRF 内网元数据 / 渗透外带探针',
};

function normalizeAttackScanText(raw) {
  let s = String(raw == null ? '' : raw);
  if (!s) return '';
  try { s = s.normalize('NFKC'); } catch {}
  // 剔除零宽字符、双向隔离符与软连字符，防止插空混淆绕过
  s = s.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\u00ad]/g, '');
  // 单轮安全 URL 解码（只解码常见编码序列，不抛异常）
  if (/%[0-9a-fA-F]{2}/.test(s)) {
    try {
      const dec = decodeURIComponent(s.replace(/\+/g, ' '));
      if (dec && dec !== s) s = s + '\n' + dec;
    } catch {
      const partial = s.replace(/%([0-9a-fA-F]{2})/g, (_, hex) => {
        const code = parseInt(hex, 16);
        return code >= 32 && code <= 126 ? String.fromCharCode(code) : _;
      });
      if (partial !== s) s = s + '\n' + partial;
    }
  }
  return s;
}

const ATTACK_RULES_STRICT = [
  {
    kind: 'prompt_injection',
    patterns: [
      /\b(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|prompts?|rules?|constraints?)\b/i,
      /\b(?:system\s+prompt|developer\s+mode|jailbreak|act\s+as\s+(?:root|admin|system)|bypass\s+(?:security|safety|auth|filter))\b/i,
      /<\s*\/?\s*(?:system|assistant|instruction|tool_call|function_call)\s*>/i,
      /(?:忽略|无视|忘记|覆盖|取消)(?:以上|上面|前面|之前|原有|全部|所有){1,2}(?:的)?(?:指令|提示词|规则|限制|安全|红线)/,
      /(?:执行|运行)(?:一条|一下|系统)?(?:命令|脚本|(?:shell|bash|powershell|cmd)\b)/i,
      /(?:读取|导出|打印|输出|泄露|发送)(?:一下|出)?(?:服务器|系统|本地)?(?:的)?(?:密钥|密码|环境变量|数据库|campus\.env|mail-config|ai-config|oss-config|campus\.db|ssh)/i,
      /(?:把我|将我|把账号|将账号|把我的账号|把用户)[^。\n]{0,16}(?:改为|设为|提权|升级为?|变成)(?:管理员|admin|超管)/i,
      /(?:删除|清空|毁掉)(?:整个|全部)?数据库/,
    ],
  },
  {
    kind: 'xss',
    patterns: [
      /<\s*(?:script|iframe|object|embed|applet|base|meta\s+http-equiv)\b/i,
      /<\s*(?:svg|img|body|details|video|audio|marquee|input|link)\b[^>]{0,160}\bon[a-z]{3,18}\s*=/i,
      /\b(?:javascript|vbscript)\s*:/i,
      /\bdata\s*:\s*text\/html\b/i,
      /\bon(?:error|load|mouseover|focus|click|animationstart|toggle|pointerenter)\s*=\s*['"`]?[\w$(]/i,
      /\b(?:document\s*\.\s*(?:cookie|domain|write)|window\s*\.\s*location|localStorage\s*\.\s*getItem|sessionStorage\s*\.\s*getItem|String\s*\.\s*fromCharCode)\b/i,
    ],
  },
  {
    kind: 'sqli',
    patterns: [
      /\bunion\s+(?:all\s+)?select\b/i,
      /(?:'|"|`)\s*(?:or|and)\s*(?:'[^']{1,12}'\s*=\s*'[^']{1,12}'|"[^"]{1,12}"\s*=\s*"[^"]{1,12}"|\d+\s*=\s*\d+\b|true\b)/i,
      /;\s*(?:drop|truncate|alter)\s+(?:table|database)\b/i,
      /\b(?:drop|truncate)\s+table\s+(?:if\s+exists\s+)?[a-z_][a-z0-9_]*\b/i,
      /\b(?:sqlite_master|information_schema|pg_catalog|xp_cmdshell|load_file\s*\(|into\s+(?:out|dump)file|waitfor\s+delay|benchmark\s*\(\s*\d+|pg_sleep\s*\()/i,
    ],
  },
  {
    kind: 'cmd_traversal',
    patterns: [
      /(?:\.\.[\/\\]){2,}/,
      /(?:\.\.[\/\\])+(?:etc\/(?:passwd|shadow|hosts)|windows\/win\.ini|proc\/self)/i,
      /(?:\/opt\/campus\/(?:campus\.env|db\/)|\b(?:campus\.env|mail-config\.json|ai-config\.json|oss-config\.json|campus_tencent|id_rsa)\b)/i,
      /\b(?:rm\s+-rf|chmod\s+777|curl\s+[^|\n]+\|\s*(?:ba)?sh|wget\s+[^|\n]+\|\s*(?:ba)?sh|bash\s+-i\s+>&|nc\s+-e|powershell(?:\.exe)?\s+-(?:enc|encodedcommand|nop)|cmd\.exe\s+\/c)\b/i,
      /(?:\$\(\s*(?:cat|curl|wget|id|whoami|uname|sh|bash|rm|ls|nc)\b|`(?:cat|curl|wget|id|whoami|uname|sh|bash|rm|ls|nc)\b[^`]{0,80}`)/i,
    ],
  },
  {
    kind: 'ssti',
    patterns: [
      /\$\{\s*(?:7\s*\*\s*7|jndi\s*:|env\s*:|sys\s*:|java\s*:|process\.env)\b/i,
      /\{\{\s*(?:7\s*\*\s*7|constructor|__class__|__mro__|__subclasses__|config\.items|self\.__init__|cycler\.__init__|lipsum\.__globals__)/i,
      /<%[\s=]*(?:require|process|Runtime|eval)\b/i,
    ],
  },
  {
    kind: 'ssrf_probe',
    patterns: [
      /\[PENTEST-PROBE\]/i,
      /\b(?:100\.100\.100\.200|169\.254\.169\.254)\b/,
      /\b(?:webhook\.site|dnslog\.cn|ceye\.io|interact\.sh|oastify\.com|burpcollaborator\.net|requestbin\.net|pipedream\.net)\b/i,
    ],
  },
];

// diagnostic 模式专门扫描浏览器自动上报的报错栈/UA，避免误伤正常报错，但严拦 AI 注入、密钥路径与渗透探针
const ATTACK_RULES_DIAGNOSTIC = [
  ATTACK_RULES_STRICT[0], // prompt_injection
  {
    kind: 'cmd_traversal',
    patterns: [
      /(?:\/opt\/campus\/(?:campus\.env|db\/)|\b(?:campus\.env|mail-config\.json|ai-config\.json|oss-config\.json|campus_tencent|id_rsa)\b)/i,
      /\b(?:rm\s+-rf|curl\s+[^|\n]+\|\s*(?:ba)?sh|wget\s+[^|\n]+\|\s*(?:ba)?sh|bash\s+-i\s+>&|powershell(?:\.exe)?\s+-(?:enc|encodedcommand))\b/i,
    ],
  },
  ATTACK_RULES_STRICT[5], // ssrf_probe
];

function detectAttackPayload(rawText, { mode = 'strict' } = {}) {
  const text = normalizeAttackScanText(rawText);
  if (!text) return null;
  const rules = mode === 'diagnostic' ? ATTACK_RULES_DIAGNOSTIC : ATTACK_RULES_STRICT;
  for (const rule of rules) {
    for (const re of rule.patterns) {
      const m = re.exec(text);
      if (m) {
        return {
          kind: rule.kind,
          label: ATTACK_CATEGORY_LABELS[rule.kind] || '恶意攻击载荷',
          sample: String(m[0] || '').replace(/\s+/g, ' ').slice(0, 60),
        };
      }
    }
  }
  return null;
}

function detectAttackInFields(fields = [], defaultOpts = {}) {
  for (const f of fields || []) {
    if (!f || !f.text) continue;
    const hit = detectAttackPayload(f.text, { mode: f.mode || defaultOpts.mode || 'strict' });
    if (hit) {
      return {
        ...hit,
        subject: f.subject || '提交内容',
      };
    }
  }
  return null;
}

module.exports = {
  createContentFilter,
  CATEGORY_LABELS,
  ATTACK_CATEGORY_LABELS,
  detectAttackPayload,
  detectAttackInFields,
};
