/**
 * 北航学院路校区 · 校园建筑分论坛层级配置表（手动增删改只需编辑本文件）
 *
 * 使用说明（前后端自动共用本文件，无需再改其他地方）：
 * 1. 顶层数组（第 1 级）固定为「校园建筑」一级分论坛；
 * 2. 每个建筑下可通过 `children: [ ... ]` 无限嵌套任意多层子版块（2 级、3 级、4 级……不限深度）；
 * 3. 每个节点字段：
 * - id: 唯一英文/数字标识（仅限小写字母、数字、下划线 _、短横线 -，长度 ≤ 48，创建发帖后请勿改名以免旧帖脱钩）
 * - name: 界面显示的版块名称
 * - desc: （可选）简短副标题说明
 * - children: （可选）下级子版块数组，可继续嵌套 children
*/
export const FORUM_BUILDING_TREE = [
  {
    id: 'feedback',
    name: '意见反馈',
    desc: '给站长留言 · Bug 反馈、功能建议与体验吐槽',
    icon: '📮',
  },
  {
    id: 'newmain',
    name: '新主楼',
    desc: 'A～H 座教学科研、自习室与二层大平台',
    children: [
      {
        id: 'newmain-a',
        name: 'A 座',
        desc: '大厅、咖啡角与公共教室',
        children: [
          { id: 'newmain-a-1f', name: '一层大厅与咖啡' },
          { id: 'newmain-a-study', name: 'A 座自习与课程讨论' },
        ],
      },
      {
        id: 'newmain-bcd',
        name: 'B / C / D 座',
        children: [
          { id: 'newmain-b', name: 'B 座' },
          { id: 'newmain-c', name: 'C 座' },
          { id: 'newmain-d', name: 'D 座' },
        ],
      },
      {
        id: 'newmain-efgh',
        name: 'E / F / G / H 座',
        children: [
          { id: 'newmain-e', name: 'E 座' },
          { id: 'newmain-f', name: 'F 座' },
          { id: 'newmain-g', name: 'G 座' },
          { id: 'newmain-h', name: 'H 座' },
        ],
      },
      { id: 'newmain-deck', name: '二层平台与大台阶' },
    ],
  },
  {
    id: 'zhixing',
    name: '知行楼',
    desc: '知行北楼（艺术馆/共享大厅）与知行南楼',
    children: [
      {
        id: 'zhixing-north',
        name: '知行北楼',
        children: [
          { id: 'zhixing-north-1f', name: '1 层 · 北航艺术馆与展厅' },
          { id: 'zhixing-north-2f', name: '2 层 · 共享研讨大厅' },
          { id: 'zhixing-north-3f', name: '3 层 · 办公与服务区' },
        ],
      },
      { id: 'zhixing-south', name: '知行南楼' },
    ],
  },
  {
    id: 'oldmain',
    name: '老主楼群',
    desc: '主 M、主南、主北与晨读园 / 静园',
    children: [
      { id: 'oldmain-m', name: '主 M（中央主楼）' },
      { id: 'oldmain-ns', name: '主南 / 主北翼楼' },
      { id: 'oldmain-gardens', name: '晨读园与静园' },
    ],
  },
  {
    id: 'library',
    name: '图书馆',
    desc: '馆藏借阅、阅览室选座与求是广场',
    children: [
      { id: 'library-study', name: '自习阅览与选座交流' },
      { id: 'library-books', name: '图书荐购与资料互助' },
      { id: 'library-plaza', name: '求是广场日常' },
    ],
  },
  {
    id: 'heyi',
    name: '合一楼',
    desc: '食堂餐饮、茶百道、物美、银行与修车摊',
    children: [
      {
        id: 'heyi-food',
        name: '餐饮美食',
        children: [
          { id: 'heyi-food-canteen', name: '合一楼食堂窗口测评' },
          { id: 'heyi-food-chapanda', name: '茶百道与水吧甜品' },
        ],
      },
      {
        id: 'heyi-service',
        name: '生活服务',
        children: [
          { id: 'heyi-srv-wumart', name: '物美超市（合一楼店）' },
          { id: 'heyi-srv-bank', name: '工商银行 / 农业银行' },
          { id: 'heyi-srv-repair', name: '北角修车与配钥匙' },
        ],
      },
    ],
  },
  {
    id: 'canteens',
    name: '南区 / 北区食堂',
    desc: '学二食堂、航味烘焙与新北食堂',
    children: [
      {
        id: 'canteen-south',
        name: '南区食堂（第二食堂）',
        children: [
          { id: 'canteen-south-hall', name: '一二层档口与菜品' },
          { id: 'canteen-south-bakery', name: '航味星语烘焙坊' },
        ],
      },
      {
        id: 'canteen-north',
        name: '北区食堂（新北食堂）',
        children: [
          { id: 'canteen-north-hall', name: '新北各层美食' },
          { id: 'canteen-north-climb', name: '户外攀岩墙约伴' },
        ],
      },
    ],
  },
  {
    id: 'dorms',
    name: '学生公寓',
    desc: '南北公寓楼生活互助、失物招领与地下物美',
    children: [
      {
        id: 'dorms-south',
        name: '南区公寓群',
        children: [
          { id: 'dorms-s-1', name: '1 公寓' },
          { id: 'dorms-s-4', name: '4 公寓' },
          {
            id: 'dorms-s-5',
            name: '5 公寓',
            children: [
              { id: 'dorms-s-5-life', name: '5 公寓日常' },
              { id: 'dorms-s-5-wumart', name: '地下物美与便民小店' },
            ],
          },
          { id: 'dorms-s-8910', name: '8 / 9 / 10 公寓' },
          { id: 'dorms-s-core', name: '2 / 3 / 6 / 7 / 11 / 20 / 21 公寓' },
        ],
      },
      {
        id: 'dorms-north',
        name: '北区公寓群',
        children: [
          { id: 'dorms-n-12', name: '12 公寓' },
          { id: 'dorms-n-1315', name: '13 / 15 公寓（下沉广场）' },
        ],
      },
    ],
  },
  {
    id: 'sports',
    name: '操场与体育馆',
    desc: '夜跑约球、体能走廊挑战、体育馆与游泳馆',
    children: [
      { id: 'sports-playground', name: '西操场（跑道 / 球场 / 体能走廊）' },
      { id: 'sports-gym', name: '北航体育馆' },
      { id: 'sports-pool', name: '北航游泳馆' },
    ],
  },
  {
    id: 'landmarks',
    name: '绿园与文化场馆',
    desc: '绿园、航空航天博物馆、晨兴音乐厅、海棠园',
    children: [
      { id: 'lm-greengarden', name: '绿园（赏景 / 鸭群 / 摄影）' },
      { id: 'lm-museum', name: '航空航天博物馆' },
      { id: 'lm-sunrise', name: '晨兴音乐厅（演出与讲座）' },
      { id: 'lm-haitang', name: '海棠园与海棠咖啡' },
    ],
  },
  {
    id: 'teaching-labs',
    name: '教学实验楼群',
    desc: '一至四号楼、五/七/九号楼、如心楼、逸夫馆、第五馆',
    children: [
      { id: 'tl-1234', name: '一号楼～四号楼' },
      { id: 'tl-579', name: '五号楼 / 七号楼 / 九号楼' },
      { id: 'tl-ruxin-yifu', name: '如心会议中心 / 逸夫科学馆 / 第五馆' },
    ],
  },
];
