/**
 * 北航热血大运动会 · 10 大必杀技 MOBA 风格圆形技能徽章（王者荣耀质感矢量精绘 v3）
 * - 强化人体武术解剖结构：拳峰四指节+横扣拇指+护腕、标准 L 形高帮球鞋+脚踝白袜+小腿、五指推掌、低头铁额猛撞
 * - 统一鎏金浮雕圆环 + 四向宝石卡扣 + 元素辉光能量底，在大厅 38px 与高清大图下均一眼秒认
*/

const SKILL_ART_META = {
  mach_punch: {
    bg0: '#ff9648', bg1: '#c8261a', bg2: '#2b0505',
    ring0: '#fff2b8', ring1: '#e69c2e', ring2: '#7a3b0e',
    fg0: '#fff6d6', fg1: '#ffb266', fg2: '#d95826',
    art: (p) => `
      <!-- 高速连打后方双层拳影与疾风线 -->
      <path d="M8 20 L26 20 M6 32 L20 32 M9 44 L25 44" stroke="#ffcf70" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
      <path d="M15 24 C15 20 18 18 22 18 L28 18 C32 18 35 21 35 25 L35 37 C35 41 32 43 28 43 L20 43 Z"
        fill="#ff8533" opacity="0.42"/>
      <!-- 前方破空月牙音爆波 -->
      <path d="M46 12 C56 21 56 43 46 52 C52 42 52 22 46 12 Z" fill="#fff8d6"/>
      <path d="M42 17 C50 24 50 40 42 47 C46 39 46 25 42 17 Z" fill="#ffbe48" opacity="0.88"/>

      <!-- 主体：向右猛冲的立体握拳（红金护腕 + 四颗清晰指节凸峰 + 下侧横扣大拇指） -->
      <g filter="url(#${p}_sh)">
        <path d="M9 26 L21 25 L21 39 L9 38 Z" fill="#b81d18" stroke="#3a0805" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M17 24.5 L22 24.5 L22 39.5 L17 39.5 Z" fill="#ffd86b" stroke="#3a0805" stroke-width="1.5"/>
        <path d="M21 24 C23 20 26 19 30 19 L39 19 C42 19 44 21 44 23.5 C45.5 24.5 46 26.8 44.5 28.5 C45.8 29.8 45.8 32.2 44.2 33.8 C45.2 35.2 44.8 37.5 43 39 C41 40.8 37 41.5 32 41.5 L23 40 C21 39.5 20.5 37 21 34 Z"
          fill="url(#${p}_fg)" stroke="#3a0805" stroke-width="2" stroke-linejoin="round"/>
        <path d="M35 23.5 L43.5 23.5 M35 28.5 L44 28.5 M34.5 33.8 L43.5 33.8"
          stroke="#6b1d0c" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M35 21 L35 37" stroke="#7a2410" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M23 33 C25 31 30 31 35 32.5 C37.5 33.2 38.5 35.5 37.5 37.8 C36.5 40 33 40.8 28 40.5 C24 40.2 22 38 22 35.5 Z"
          fill="#ffc980" stroke="#3a0805" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M26 21.5 L40 21.5" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
      </g>
    `,
  },

  mach_kick: {
    bg0: '#ffd35c', bg1: '#d96214', bg2: '#331104',
    ring0: '#fff4c2', ring1: '#ea9b28', ring2: '#783c0c',
    fg0: '#fff8dc', fg1: '#ff9424', fg2: '#c4380c',
    art: (p) => `
      <!-- 连环快踢后方残影靴 + 水平疾风速度线 -->
      <path d="M8 21 L25 21 M7 45 L26 45" stroke="#ffe694" stroke-width="2.2" stroke-linecap="round" opacity="0.82"/>
      <path d="M22 28 L29 28 L31 16 L36 16 L35 42 L22 40 Z" fill="#ff962c" opacity="0.38"/>

      <!-- 鞋底正前方踹爆的双层月牙音爆气浪（与马赫拳成套呼应！） -->
      <path d="M47 11 C57 20 57 44 47 53 C53 43 53 21 47 11 Z" fill="#fff8d6"/>
      <path d="M43 16 C51 23 51 41 43 48 C47 40 47 24 43 16 Z" fill="#ffbe45" opacity="0.88"/>

      <!-- 主体：原版国夫招牌「水平连环正蹬脚」——腿水平伸直、跟腱顺接后跟、脚尖向上勾起、厚白鞋底朝右猛踹！ -->
      <g filter="url(#${p}_sh)">
        <!-- 笔直发力的小腿与蓝色运动裤管（零折断感！） -->
        <path d="M7 29 L19 28.5 L19 40.5 L7 41 Z" fill="#2b5ec4" stroke="#241208" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M18 29.2 L26 29 L26 39.8 L18 40 Z" fill="#f6cca5" stroke="#3d1506" stroke-width="1.7"/>
        <!-- 包裹脚腕的白运动袜（无缝插进鞋帮） -->
        <path d="M24 28.8 L31 28.5 L31 40.2 L24 40 Z" fill="#ffffff" stroke="#3d1506" stroke-width="1.6"/>
        <path d="M26.5 29 L26.5 39.8" stroke="#d94832" stroke-width="1.5"/>

        <!-- 勾脚正蹬的橙白运动鞋（下侧跟腱平滑过渡到圆脚后跟，上侧脚背 ~90° 勾起至圆白鞋头！） -->
        <path d="M29 28 C31 27.5 32 25 32.5 20 L33 15.5 C33.5 13 37 12.5 39.5 14 L41.5 15.5 L40.5 42.5 C37 43.5 32 43 30 40.5 L29 38 Z"
          fill="url(#${p}_fg)" stroke="#3d1506" stroke-width="2" stroke-linejoin="round"/>
        <!-- 上方圆润白色帆布鞋头 -->
        <path d="M32.8 19.5 L33.2 15.5 C33.6 13 37.2 12.6 39.8 14.2 L41.2 15.5 L41 20.5 Z"
          fill="#ffffff" stroke="#3d1506" stroke-width="1.5" stroke-linejoin="round"/>
        <!-- 鞋背三道清晰横向白鞋带 -->
        <path d="M32.2 22.5 L36.5 23 M31.8 26 L36.2 26.5 M31.2 29.5 L35.8 30"
          stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
        <!-- 正对右侧猛踹的纯白防滑厚橡胶鞋底（带防滑齿纹） -->
        <rect x="39.8" y="14.5" width="4.2" height="28.5" rx="1.3"
          fill="#ffffff" stroke="#3d1506" stroke-width="1.7"/>
        <path d="M40 21 L42.2 21 M40 27 L42.2 27 M40 33 L42.2 33 M40 38.5 L42.2 38.5"
          stroke="#3d1506" stroke-width="1.3"/>
      </g>
    `,
  },

  dragon_kick: {
    bg0: '#ff6c96', bg1: '#a81442', bg2: '#250412',
    ring0: '#ffe8b8', ring1: '#e07a52', ring2: '#6b182e',
    fg0: '#fff4c2', fg1: '#ff4d68', fg2: '#9e1034',
    art: (p) => `
      <!-- 从左上向右下俯冲轰击的赤金龙炎气浪 -->
      <path d="M10 12 C25 10 41 18 53 33 C43 27 33 25 23 28 Z" fill="#ff4d73" opacity="0.9"/>
      <path d="M11 23 C22 24 33 32 45 47 C33 44 22 40 13 35 Z" fill="#ffbe40" opacity="0.86"/>
      <path d="M24 11 L34 10 L31 15 L42 16 L37 21 L27 18 Z" fill="#ffe98f"/>

      <!-- 主体：45° 从天而降的勾脚猛踹飞踢腿（裤腿→小腿→白袜→鞋帮跟腱一体顺滑连贯！） -->
      <g filter="url(#${p}_sh)">
        <path d="M9 17 L21 27 L14 35 L5 26 Z" fill="#2c2036" stroke="#2b0410" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M19 25.5 L27 32.5 L20.5 39.8 L13 33 Z" fill="#f6cca5" stroke="#2b0410" stroke-width="1.6"/>
        <path d="M24 30 L31 36 L24.5 43.2 L18 37.2 Z" fill="#ffffff" stroke="#2b0410" stroke-width="1.5"/>
        <!-- 跟腱顺滑接后跟 (28,45)，脚背在 (30,33) 向上勾起至鞋尖 (43,21) -->
        <path d="M29 33 C31 32 34 28 38 23.5 L41 20.5 C43.5 18.5 47.5 19.5 49 23 L50.2 26.5 L34.5 45.5 C31.5 48 27 47 24.8 43.5 Z"
          fill="url(#${p}_fg)" stroke="#2b0410" stroke-width="2" stroke-linejoin="round"/>
        <path d="M41 20.8 C43.8 18.5 47.8 19.8 49.2 23.5 L50.2 26.5 L44.8 32.8 C42.2 29.5 40.8 25 41 20.8 Z"
          fill="#ffffff" stroke="#2b0410" stroke-width="1.5"/>
        <path d="M33.5 44.8 L49.8 25.8 L52.8 28.5 L36.5 47.5 Z" fill="#ffffff" stroke="#2b0410" stroke-width="1.7" stroke-linejoin="round"/>
        <path d="M34 29 L38 32 M37.5 25 L41.5 28" stroke="#fff9d6" stroke-width="1.8" stroke-linecap="round"/>
      </g>
      <polygon points="48,44 52,38 53,44 59,45 53,48 52,54 49,48 43,47" fill="#fff7c2"/>
    `,
  },

  dragon_feet: {
    bg0: '#ffe570', bg1: '#b8760e', bg2: '#261504',
    ring0: '#fff8cf', ring1: '#f0b838', ring2: '#7a480a',
    fg0: '#fff9dc', fg1: '#ffb82e', fg2: '#c45e0a',
    art: (p) => `
      <!-- 360° 岚金飓风外环刀弧 -->
      <path d="M32 8 C47 8 57 19 56 34 C54 22 44 14 32 14 C22 14 15 19 12 28 C13 16 21 8 32 8 Z" fill="#fff6bf" opacity="0.95"/>
      <path d="M32 56 C17 56 7 45 8 30 C10 42 20 50 32 50 C42 50 49 45 52 36 C51 48 43 56 32 56 Z" fill="#ffbe32" opacity="0.95"/>

      <!-- 主体：凌空一字马大回旋劈叉的左右双腿 + 两只反向旋转 L 形白底球鞋 -->
      <g filter="url(#${p}_sh)">
        <path d="M21 29 L43 29 L41 36 L23 36 Z" fill="#2b3a58" stroke="#3b1d04" stroke-width="1.7" stroke-linejoin="round"/>

        <!-- 右脚：白袜 + 鞋头朝上的高帮橙白球鞋 -->
        <rect x="39.5" y="28.5" width="5.5" height="6.8" fill="#ffffff" stroke="#3b1d04" stroke-width="1.4"/>
        <path d="M44 28 L44 18.5 C44 15.8 47.8 15.5 49.8 17.8 L52 21.5 L52 35.8 L43.5 35.8 Z"
          fill="url(#${p}_fg)" stroke="#3b1d04" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M44 20.5 C44 16.5 48.2 16 50.5 18.8 L51.8 21.5 L44 22.5 Z" fill="#ffffff" stroke="#3b1d04" stroke-width="1.3"/>
        <rect x="51" y="18.5" width="3.6" height="17.3" rx="1" fill="#ffffff" stroke="#3b1d04" stroke-width="1.4"/>

        <!-- 左脚：白袜 + 鞋头朝下的反向回旋球鞋 -->
        <rect x="19" y="28.8" width="5.5" height="6.8" fill="#ffffff" stroke="#3b1d04" stroke-width="1.4"/>
        <path d="M20 36 L20 45.5 C20 48.2 16.2 48.5 14.2 46.2 L12 42.5 L12 28.2 L20.5 28.2 Z"
          fill="url(#${p}_fg)" stroke="#3b1d04" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M20 43.5 C20 47.5 15.8 48 13.5 45.2 L12.2 42.5 L20 41.5 Z" fill="#ffffff" stroke="#3b1d04" stroke-width="1.3"/>
        <rect x="9.4" y="28.2" width="3.6" height="17.3" rx="1" fill="#ffffff" stroke="#3b1d04" stroke-width="1.4"/>

        <circle cx="32" cy="32.5" r="4.2" fill="#fff9cc" stroke="#3b1d04" stroke-width="1.5"/>
      </g>
    `,
  },

  headbutt: {
    bg0: '#6bf0a6', bg1: '#1a7d4a', bg2: '#072214',
    ring0: '#e8ffe6', ring1: '#48c87e', ring2: '#135230',
    fg0: '#ffe4c4', fg1: '#f0b88c', fg2: '#b8784e',
    art: (p) => `
      <!-- 后方霸体猛冲速度线 -->
      <path d="M8 22 L20 22 M7 32 L17 32 M9 42 L21 42" stroke="#9effc8" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>
      <!-- 右侧被铁头撞碎的金色霸体光盾与冲击波星芒 -->
      <path d="M44 12 L51 22 L51 42 L44 52" fill="none" stroke="#ffe875" stroke-width="2.8" stroke-linecap="round"/>
      <polygon points="48,32 54,25 52,31 58,32 52,34 54,40" fill="#fff9c4"/>

      <!-- 主体：向前低头猛顶的角色侧面头颅 + 金钢霸体铁额护带 -->
      <g filter="url(#${p}_sh)">
        <path d="M11 47 L20 36 L30 41 L25 51 Z" fill="#237a4b" stroke="#0b2e1b" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M17 24 C19 16 29 14 38 17 C43 19 46 25 45 32 C44 38 40 42 33 42 L23 40 C18 38 16 31 17 24 Z"
          fill="url(#${p}_fg)" stroke="#0b2e1b" stroke-width="2" stroke-linejoin="round"/>
        <path d="M16 27 C16 16 26 12 38 16 C35 19 29 20 24 23 L21 31 L16 29 Z" fill="#232028" stroke="#0b2e1b" stroke-width="1.5"/>
        <path d="M20 21 L45 23 L46 29 L21 27 Z" fill="#ffe055" stroke="#4a3006" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M11 18 L20 22 L18 26 L9 24 Z" fill="#ffe055" stroke="#4a3006" stroke-width="1.4" stroke-linejoin="round"/>
        <circle cx="43.5" cy="26" r="2.5" fill="#ffffff"/>
        <rect x="35" y="31" width="3.5" height="4" rx="1" fill="#1e1c24"/>
      </g>
    `,
  },

  bomb_punch: {
    bg0: '#ffea80', bg1: '#cf281c', bg2: '#290505',
    ring0: '#fff4c4', ring1: '#e87830', ring2: '#6e160d',
    fg0: '#fff7c8', fg1: '#ff7a28', fg2: '#a8180e',
    art: (p) => `
      <!-- 熔岩超新星炸裂背景芒 -->
      <polygon points="34,7 39,19 52,13 46,25 57,30 46,36 53,48 40,44 35,56 29,45 17,51 22,39 10,34 21,27 15,15 27,20"
        fill="#ffaa2b" stroke="#5c0d08" stroke-width="1.3" opacity="0.94"/>
      <circle cx="35" cy="30" r="13" fill="#fff6bd"/>

      <!-- 主体：从左下向右上透视放大轰出的巨型蓄力重拳（前臂护腕 + 阶梯四指节 + 横扣大拇指） -->
      <g filter="url(#${p}_sh)">
        <path d="M11 50 L21 37 L31 44 L21 55 Z" fill="#7d140d" stroke="#360604" stroke-width="1.9"/>
        <path d="M18 40 L23 35 L33 42 L28 47 Z" fill="#ffd454" stroke="#360604" stroke-width="1.5"/>
        <path d="M21 30 C20 26 22 22 25 21 C26 18 30 17 33 18 C35 16 39 16 41 19 C44 18.5 47 21 47 24.5 L46 34 C45 39 40 43 34 43 L25 40 C22 38 21 34 21 30 Z"
          fill="url(#${p}_fg)" stroke="#360604" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="M28 20 L29 31 M34 18.5 L35 31 M40 19.5 L40.5 31.5" stroke="#631008" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M24 30.5 C30 29.5 38 30 44 31.5" fill="none" stroke="#631008" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M24 34 C26 31.5 32 31.5 37 33.5 C39.5 34.5 40 37.5 38 39.5 C35.5 41.5 29 41.5 25 39 C23 37.5 23 35.5 24 34 Z"
          fill="#ffbe66" stroke="#360604" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M26 22 C31 19.5 38 19.5 43 22" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
      </g>
    `,
  },

  human_torpedo: {
    bg0: '#82ebff', bg1: '#1868b8', bg2: '#061936',
    ring0: '#e2f7ff', ring1: '#4aa8e8', ring2: '#143c70',
    fg0: '#ffffff', fg1: '#6cc8ff', fg2: '#1754a8',
    art: (p) => `
      <ellipse cx="26" cy="38" rx="6" ry="15" transform="rotate(-38 26 38)"
        fill="none" stroke="#9cf0ff" stroke-width="2.2" opacity="0.85"/>
      <ellipse cx="35" cy="29" rx="5" ry="12" transform="rotate(-38 35 29)"
        fill="none" stroke="#ffffff" stroke-width="2" opacity="0.9"/>
      <path d="M11 49 L25 36 L28 39 L15 53 Z" fill="#7ceeff" opacity="0.9"/>
      <path d="M16 53 L29 40 L31 42 L20 54 Z" fill="#ffffff" opacity="0.8"/>
      <g filter="url(#${p}_sh)">
        <path d="M51 13 C48 24 41 33 32 40 L24 32 C31 23 40 16 51 13 Z"
          fill="url(#${p}_fg)" stroke="#092348" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="24,32 16,33 21,39" fill="#32a4f0" stroke="#092348" stroke-width="1.4"/>
        <polygon points="32,40 31,48 25,43" fill="#32a4f0" stroke="#092348" stroke-width="1.4"/>
        <path d="M39 20 L44 25" stroke="#ff5c5c" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M30 30 L45 17" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.88"/>
      </g>
    `,
  },

  nitro_dash: {
    bg0: '#9cffff', bg1: '#10849c', bg2: '#041f28',
    ring0: '#e0ffff', ring1: '#3ed4de', ring2: '#0f4c5c',
    fg0: '#ffffff', fg1: '#72f6ff', fg2: '#148aa8',
    art: (p) => `
      <path d="M9 22 L27 22 L23 26 L9 26 Z" fill="#82f8ff" opacity="0.78"/>
      <path d="M7 33 L24 33 L20 37 L7 37 Z" fill="#ffffff" opacity="0.82"/>
      <path d="M10 43 L28 43 L24 47 L10 47 Z" fill="#82f8ff" opacity="0.75"/>
      <g filter="url(#${p}_sh)">
        <path d="M14 16 L33 21 L27 26 L11 23 Z" fill="#ffffff" stroke="#063442" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M16 24 L31 26 L26 31 L14 29 Z" fill="#64f4ff" stroke="#063442" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M24 27 L35 27 L42 33 L50 35 C53 36 54 39.5 52 42 L23 42 C20.5 42 20 38.5 21 35 Z"
          fill="url(#${p}_fg)" stroke="#063442" stroke-width="2" stroke-linejoin="round"/>
        <path d="M21 41.5 L52.5 41.5 L52 45 L21 45 Z" fill="#ffffff" stroke="#063442" stroke-width="1.5"/>
        <polygon points="36,30 31,37 36,37 33,42 43,35 38,35" fill="#ffe854" stroke="#063442" stroke-width="0.9"/>
      </g>
      <path d="M45 17 L51 24 L45 31" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    `,
  },

  qi_wave: {
    bg0: '#e4b8ff', bg1: '#6432c8', bg2: '#160834',
    ring0: '#f5e4ff', ring1: '#a878f0', ring2: '#3f1e7a',
    fg0: '#ffffff', fg1: '#ca92ff', fg2: '#5a24c2',
    art: (p) => `
      <path d="M39 17 C47 23 47 41 39 47" fill="none" stroke="#e8c8ff" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M45 13 C55 21 55 43 45 51" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.94"/>
      <path d="M51 19 C57 25 57 39 51 45" fill="none" stroke="#b680ff" stroke-width="2" stroke-linecap="round" opacity="0.82"/>
      <!-- 左侧饱满自然的五指发功推掌手型 + 掌心耀眼气功光球 -->
      <g filter="url(#${p}_sh)">
        <path d="M8 27 L14 27 L15.5 16.5 C16 14.5 18.8 14.5 19 16.8 L19.2 22 L20.8 14.2 C21.3 12.2 24.2 12.4 24.2 14.6 L23.8 22.5 L25.8 15.8 C26.5 14 29 14.6 28.6 16.8 L27.2 24.5 L29.2 19.5 C30 18 32 18.8 31.4 20.8 L28.5 30.5 L31.5 36.5 C32.5 38.5 30.8 40.8 28.6 39.8 L22.5 36.8 C19.5 39.5 15.5 40 13.5 37 L8 36.5 Z"
          fill="#ffd9b3" stroke="#2c0e60" stroke-width="1.7" stroke-linejoin="round"/>
        <path d="M18 26 C21 28 21 33 18.5 35.5" fill="none" stroke="#b57b52" stroke-width="1.3" stroke-linecap="round"/>
        <rect x="7.5" y="26.5" width="5.5" height="10.5" rx="1.2" fill="#7c3aed" stroke="#2c0e60" stroke-width="1.5"/>
        <circle cx="33" cy="31.5" r="8.8" fill="url(#${p}_fg)" stroke="#2c0e60" stroke-width="1.7"/>
        <circle cx="33" cy="31.5" r="5" fill="#ffffff"/>
      </g>
      <circle cx="44" cy="24" r="1.7" fill="#ffffff"/>
      <circle cx="42" cy="41" r="1.5" fill="#e6c4ff"/>
    `,
  },

  weapon_magic: {
    bg0: '#ff9ee8', bg1: '#9c24b8', bg2: '#23062e',
    ring0: '#ffe8fa', ring1: '#df78e0', ring2: '#5c146e',
    fg0: '#8a48c8', fg1: '#3b2458', fg2: '#1a0c2e',
    art: (p) => `
      <circle cx="32" cy="34" r="19" fill="none" stroke="#f6b2ff" stroke-width="1.6" stroke-dasharray="5 4" opacity="0.72"/>
      <g filter="url(#${p}_sh)">
        <rect x="33" y="18" width="8" height="6" rx="1.5" transform="rotate(24 37 21)"
          fill="#ffcf54" stroke="#360a42" stroke-width="1.6"/>
        <circle cx="29" cy="37" r="14" fill="url(#${p}_fg)" stroke="#250730" stroke-width="2"/>
        <path d="M21 31 C23 26 28 24 33 25" fill="none" stroke="#f2c8ff" stroke-width="2.4" stroke-linecap="round" opacity="0.88"/>
        <circle cx="23" cy="35" r="2" fill="#ffffff" opacity="0.85"/>
        <path d="M29 32 C33 35 34 40 31 43 C29 45 26 44 25 41 C24 38 27 36 29 32 Z" fill="#ff70b8"/>
        <circle cx="29" cy="40.5" r="2" fill="#ffe680"/>
      </g>
      <path d="M39 19 C43 14 47 14 48 18" fill="none" stroke="#ffe28a" stroke-width="2.2" stroke-linecap="round"/>
      <polygon points="48,10 50,15 55,15 51,18 52,23 48,20 44,23 45,18 41,15 46,15"
        fill="#fff5a8" stroke="#c84c14" stroke-width="0.9"/>
      <path d="M16 17 L17.5 13 L19 17 L23 18.5 L19 20 L17.5 24 L16 20 L12 18.5 Z" fill="#fff2ff"/>
      <circle cx="48" cy="44" r="2" fill="#ffdf78"/>
    `,
  },
};

let _uidSeq = 1;

export function getSkillIconSvg(skillId, size = 40, extraClass = '') {
  const meta = SKILL_ART_META[skillId] || SKILL_ART_META.dragon_feet;
  const p = `nksk_${skillId}_${_uidSeq++}`;
  const cls = extraClass ? `nk-skill-svg ${extraClass}` : 'nk-skill-svg';
  return `
<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="${p}_bg" cx="38%" cy="32%" r="68%">
      <stop offset="0%" stop-color="${meta.bg0}"/>
      <stop offset="56%" stop-color="${meta.bg1}"/>
      <stop offset="100%" stop-color="${meta.bg2}"/>
    </radialGradient>
    <linearGradient id="${p}_ring" x1="12%" y1="6%" x2="88%" y2="94%">
      <stop offset="0%" stop-color="${meta.ring0}"/>
      <stop offset="32%" stop-color="${meta.ring1}"/>
      <stop offset="68%" stop-color="${meta.ring2}"/>
      <stop offset="100%" stop-color="${meta.ring0}"/>
    </linearGradient>
    <linearGradient id="${p}_fg" x1="18%" y1="12%" x2="82%" y2="88%">
      <stop offset="0%" stop-color="${meta.fg0}"/>
      <stop offset="52%" stop-color="${meta.fg1}"/>
      <stop offset="100%" stop-color="${meta.fg2}"/>
    </linearGradient>
    <linearGradient id="${p}_gloss" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="${p}_clip">
      <circle cx="32" cy="32" r="25.5"/>
    </clipPath>
    <filter id="${p}_sh" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="1.4" stdDeviation="1.2" flood-color="#000000" flood-opacity="0.52"/>
    </filter>
  </defs>

  <circle cx="32" cy="32" r="31" fill="#1d140e"/>
  <circle cx="32" cy="32" r="29.6" fill="url(#${p}_ring)"/>
  <circle cx="32" cy="32" r="26.6" fill="#23160d"/>

  <g clip-path="url(#${p}_clip)">
    <circle cx="32" cy="32" r="26" fill="url(#${p}_bg)"/>
    <ellipse cx="32" cy="17" rx="22" ry="12" fill="url(#${p}_gloss)"/>
    ${meta.art(p)}
    <circle cx="32" cy="32" r="25.3" fill="none" stroke="#000000" stroke-opacity="0.35" stroke-width="1.6"/>
  </g>

  <circle cx="32" cy="32" r="26" fill="none" stroke="${meta.ring0}" stroke-opacity="0.72" stroke-width="0.9"/>
  <polygon points="32,1.2 35,4.6 32,7.4 29,4.6" fill="${meta.ring0}" stroke="#3e2408" stroke-width="0.8"/>
  <polygon points="32,62.8 35,59.4 32,56.6 29,59.4" fill="${meta.ring0}" stroke="#3e2408" stroke-width="0.8"/>
  <polygon points="1.2,32 4.6,29 7.4,32 4.6,35" fill="${meta.ring0}" stroke="#3e2408" stroke-width="0.8"/>
  <polygon points="62.8,32 59.4,29 56.6,32 59.4,35" fill="${meta.ring0}" stroke="#3e2408" stroke-width="0.8"/>
</svg>`.trim();
}

const BASIC_ACTION_ART = {
  jump: (p) => `
    <!-- 脚底双层银白弹簧气浪圆环 + 蹬地腾空上升气流 -->
    <ellipse cx="26" cy="45.6" rx="13.8" ry="2.3" fill="none" stroke="#aebfd4" stroke-width="1.6" opacity="0.72"/>
    <ellipse cx="26" cy="41.6" rx="9.8" ry="1.8" fill="none" stroke="#eef5fc" stroke-width="1.9" opacity="0.92"/>
    <path d="M19.5 40.2 L20.2 37.2 M26.5 39.6 L27.2 36 M33.2 38.5 L34.2 34.2"
      stroke="#ffffff" stroke-width="1.7" stroke-linecap="round" opacity="0.88"/>

    <g filter="url(#${p}_sh)">
      <!-- 整体仰角 -14° 蹬地腾空跃起的运动鞋特写（袜筒与鞋身同体仰跃，骨骼顺直自然） -->
      <g transform="rotate(-14 26 27)">
        <!-- 条纹运动袜筒 -->
        <path d="M15 12.8 L23.8 12.8 L24.4 22 L14.5 22 Z"
          fill="#cfdbe8" stroke="#18202c" stroke-width="1.7" stroke-linejoin="round"/>
        <path d="M15.3 16 L23.7 16" stroke="#687a92" stroke-width="2" stroke-linecap="round"/>
        <!-- 立体系带运动鞋身 -->
        <path d="M13.5 20.5 C16.5 20 22 20 25.8 19.2 L27.2 21.5 L35.2 25.2 C38.5 26.2 40.4 27.6 40.2 30.2 L39 32.5 L13.2 33.8 C12.2 31 12.3 24.5 13.5 20.5 Z"
          fill="url(#${p}_fg)" stroke="#18202c" stroke-width="1.9" stroke-linejoin="round"/>
        <!-- 鞋侧动感饰条与鞋带 -->
        <path d="M16.8 29.6 C21.2 29.2 25.6 27.3 29.2 24.6 L31.6 26 C27.2 29.4 22.2 31.2 16.4 31.4 Z" fill="#5c6c82"/>
        <path d="M26.5 22.2 L29.2 20.8 M29.4 23.8 L32 22.4 M32.2 25.2 L34.8 23.9"
          stroke="#485668" stroke-width="1.5" stroke-linecap="round"/>
        <!-- 厚白微翘跑鞋大底 -->
        <path d="M13 32.2 L34.2 31.4 C36.8 31.2 38.8 30 40.2 28.6 L40.6 31 C39.4 33.2 36.8 34.5 33.5 34.7 L13.5 35.1 C12.4 35.1 12.2 33.4 13 32.2 Z"
          fill="#ffffff" stroke="#18202c" stroke-width="1.7" stroke-linejoin="round"/>
      </g>

      <!-- 右侧醒目腾空上冲箭头 ↑ -->
      <path d="M49.5 33 L49.5 16.2 M44.8 21 L49.5 15.5 L54.2 21"
        fill="none" stroke="#18202c" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M49.5 33 L49.5 16.2 M44.8 21 L49.5 15.5 L54.2 21"
        fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  `,

  punch: (p) => `
    <!-- 锐利破风速度流线 -->
    <path d="M6 20 L25 18.5 M5 32 L16 31.2 M7 44 L24 42.5" stroke="#c2d3e6" stroke-width="2" stroke-linecap="round" opacity="0.85"/>

    <!-- 第 1 层远端残影拳 -->
    <g transform="translate(-10, 2) rotate(-8 28 31)" opacity="0.28">
      <path d="M19 23 C22 19.5 27 18.5 34 18.5 L41 19 C44 20 45 25 44 35 C42 39.5 36 40.5 25 39.5 L19 37 Z"
        fill="#9cb2cc" stroke="#18202c" stroke-width="1.5"/>
    </g>
    <!-- 第 2 层中段残影拳 -->
    <g transform="translate(-5, 1) rotate(-8 28 31)" opacity="0.52">
      <path d="M19 23 C22 19.5 27 18.5 34 18.5 L41 19 C44 20 45 25 44 35 C42 39.5 36 40.5 25 39.5 L19 37 Z"
        fill="#c6d6ea" stroke="#18202c" stroke-width="1.6"/>
    </g>

    <!-- 第 3 层主体高速冲拳 + 贯通全圆的双层刀锋破风气刃 -->
    <g filter="url(#${p}_sh)">
      <g transform="rotate(-8 28 31)">
        <rect x="10.5" y="26.5" width="7.5" height="10.5" rx="1.4" fill="#75879e" stroke="#18202c" stroke-width="1.7"/>
        <rect x="16.2" y="25.2" width="4" height="13" rx="1.1" fill="#e6eef8" stroke="#18202c" stroke-width="1.5"/>
        <path d="M19.8 24.5 C22.5 20.2 28 18.2 34.5 18.2 L41.2 18.6 C43.8 19 45.2 21.2 44.2 23.6 C46 24.8 46.2 27.5 44.8 29.5 C45.8 31 45.4 33.6 43.8 35.2 C44.2 37 43 39.4 40.5 40.4 C37 41.5 30.5 41.2 25 39.8 L19.8 37.5 Z"
          fill="url(#${p}_fg)" stroke="#18202c" stroke-width="2" stroke-linejoin="round"/>
        <path d="M34.8 23.6 L44 23.6 M35 29.4 L44.4 29.4 M34.4 35 L43.2 35 M34.8 20.2 L34.4 37.5"
          stroke="#425062" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M21 33.5 C24 31 30.5 31 35.8 33 C38 34 38.5 36.5 37 38.6 C35 40.6 30 41 25 40.2 C21.5 39.5 20 37 21 33.5 Z"
          fill="#c9d6e6" stroke="#18202c" stroke-width="1.7" stroke-linejoin="round"/>
        <path d="M22 23.2 L34 19.8 L41.5 20.2" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
      </g>

      <!-- 双层新月刀锋拳压气刃 -->
      <path d="M40.5 9.5 C55.5 17.5 58 36.5 45.5 51.5 C51.2 36.5 49.2 20.5 40.5 9.5 Z"
        fill="#ffffff" stroke="#18202c" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M37.5 14 C48.5 20.5 50 34.5 41.5 46 C45.2 34.5 44 22.5 37.5 14 Z"
        fill="#b8cce2" opacity="0.85"/>
    </g>
  `,

  kick: (p) => `
    <!-- 扇形上抽疾风轨迹线 -->
    <path d="M7 43 C18 42 29 38 39 31 M8 34 C17 31 26 26 35 19"
      fill="none" stroke="#b8cce2" stroke-width="1.9" stroke-linecap="round" opacity="0.75"/>

    <!-- 第 1 帧低位起腿残影（-2°） -->
    <g transform="translate(-3, 5) rotate(-2 24 34)" opacity="0.26">
      <path d="M12 29 L28 28 L31 15 L41 16 L40 40 L26 39 L12 38 Z"
        fill="#9cb2cc" stroke="#18202c" stroke-width="1.4" stroke-linejoin="round"/>
    </g>
    <!-- 第 2 帧中位抽腿残影（-11°） -->
    <g transform="translate(-1.5, 2.5) rotate(-11 24 33)" opacity="0.5">
      <path d="M12 29 L28 28 L31 15 L41 16 L40 40 L26 39 L12 38 Z"
        fill="#c6d6ea" stroke="#18202c" stroke-width="1.5" stroke-linejoin="round"/>
    </g>

    <!-- 第 3 帧高位鞭腿主踢（-21°，小腿与跟腱顺直）+ 双层旋斩破风气刃 -->
    <g filter="url(#${p}_sh)">
      <g transform="rotate(-21 26 31)">
        <path d="M7.5 29.8 L17 28.8 L17 38.5 L7.5 37.8 Z" fill="#75879e" stroke="#18202c" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M16.5 28.8 L26.2 27.8 L26.2 39.2 L16.5 38.5 Z" fill="#cfdbe8" stroke="#18202c" stroke-width="1.7" stroke-linejoin="round"/>
        <path d="M25 27.5 C27.5 26.8 29 23.5 29.8 18 L30.5 13.8 C31 11.2 34.8 10.8 37.5 12.5 L39.5 14.2 L39 40.8 C35 41.8 29.5 41.4 26.8 39.2 L25 37.2 Z"
          fill="url(#${p}_fg)" stroke="#18202c" stroke-width="2" stroke-linejoin="round"/>
        <path d="M29.6 21 L34.5 21.6 M29.2 25.2 L34.2 25.8 M28.8 29.2 L34 29.8" stroke="#465466" stroke-width="1.7" stroke-linecap="round"/>
        <rect x="38.2" y="13" width="4.8" height="28.2" rx="1.4" fill="#ffffff" stroke="#18202c" stroke-width="1.8"/>
      </g>

      <!-- 大弧度鞭腿旋斩刀锋气刃 -->
      <path d="M42.5 50 C56.5 41 59.5 22 48.5 8.5 C53.5 22.5 51 38.5 42.5 50 Z"
        fill="#ffffff" stroke="#18202c" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M39.5 44.5 C49.5 37.5 52 24 44.5 13.5 C47.8 24 46 36.5 39.5 44.5 Z"
        fill="#b8cce2" opacity="0.88"/>
    </g>
  `,

  pickup: (p) => `
    <!-- 地面道具微影 -->
    <ellipse cx="28.5" cy="46.2" rx="12.5" ry="2.1" fill="#0d1218" opacity="0.45"/>
    <g filter="url(#${p}_sh)">
      <!-- 下方经典热血哑铃/器械道具（双侧圆角配重片 + 中央横握杆） -->
      <rect x="19.5" y="38.2" width="18" height="3.6" rx="1.2"
        fill="#cfdbe8" stroke="#18202c" stroke-width="1.6"/>
      <rect x="14.5" y="34.5" width="6" height="11" rx="2.2"
        fill="url(#${p}_fg)" stroke="#18202c" stroke-width="1.8"/>
      <rect x="36.5" y="34.5" width="6" height="11" rx="2.2"
        fill="url(#${p}_fg)" stroke="#18202c" stroke-width="1.8"/>
      <path d="M17.5 36.6 L17.5 40.2 M39.5 36.6 L39.5 40.2" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>

      <!-- 左上探入的护腕袖口 + 自然侧面 C 形张开抓握手掌（左拇指对握 + 右侧并拢弯曲四指） -->
      <path d="M10.5 17.5 L17 11.5 L22.5 17 L16 23 Z"
        fill="#7c8da3" stroke="#18202c" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="M14.8 21.8 L21.3 15.8 L23.6 18.2 L17.1 24.2 Z"
        fill="#e6eef8" stroke="#18202c" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M22.8 17.5 C27 17.4 32.5 18.5 35.5 21.5 C38.2 24.2 38.8 28.8 36.8 32.8 C35.5 35 32.6 35.2 31.2 33.6 C29.8 34.8 27.6 34.4 27 32.4 C26.6 29.6 26.2 27.2 24.8 26.4 C23.3 25.8 23 28.5 23.2 31.5 C23.4 34 21 34.8 19.4 33.2 C17.6 31.2 17.1 27.4 17.6 23.6 Z"
        fill="url(#${p}_fg)" stroke="#18202c" stroke-width="1.9" stroke-linejoin="round"/>
      <!-- 并拢四指关节分界线与手背高光 -->
      <path d="M30.5 22.8 C31.7 26.2 31.7 30 30.8 33.2 M33.8 23.5 C34.9 26.8 34.9 30.2 34 33.2"
        stroke="#485668" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M23.5 19.6 C27.5 19.6 31.5 20.5 34 22.5" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round"/>

      <!-- 右侧醒目拾取上提箭头 ↑ -->
      <path d="M49.5 32.5 L49.5 17.5 M44.8 22.2 L49.5 16.8 L54.2 22.2"
        fill="none" stroke="#18202c" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M49.5 32.5 L49.5 17.5 M44.8 22.2 L49.5 16.8 L54.2 22.2"
        fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  `,
};

