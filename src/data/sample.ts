import type { AppData, Day, Expense, ExpenseCategory, JournalEntry, Member, PackingItem, Place, Trip } from '../types';
import { addDays, todayStr } from '../lib/date';
import { equalShares } from '../lib/money';

const IDS = {
  trip: 'trip-chengdu',
  lin: 'm-lin',
  man: 'm-man',
  qi: 'm-qi',
};

const members: Member[] = [
  { id: IDS.lin, name: '小林', color: '#E86A5A', face: 1, role: 'owner' },
  { id: IDS.man, name: '阿满', color: '#7FA88B', face: 2, role: 'editor' },
  { id: IDS.qi, name: '七七', color: '#9C8FC4', face: 3, role: 'editor' },
];

function emptyJournal(): JournalEntry {
  return { title: '', body: '', mood: '平静', photos: [], stickers: [], updatedAt: new Date().toISOString() };
}

function place(
  id: string,
  name: string,
  address: string,
  lng: number,
  lat: number,
  category: Place['category'],
  startTime: string,
  duration: number,
  ticket: number,
  note: string,
  photo?: string,
): Place {
  return { id, name, address, lng, lat, category, startTime, duration, ticket, note, photo };
}

export function createSampleTrip(): Trip {
  const start = addDays(todayStr(), 8);
  const dates = [0, 1, 2].map((offset) => addDays(start, offset));

  const days: Day[] = [
    {
      id: 'day-cd-1',
      date: dates[0],
      title: '落地成都 · 老城慢逛',
      places: [
        place('p-cd-1', '成都太古里', '锦江区中纱帽街8号', 104.0832, 30.6531, '街区', '10:30', 90, 0, '大慈寺与快慢里交界处最好拍，下午光线柔和。', 'street'),
        place('p-cd-2', '宽窄巷子', '青羊区金河路口宽窄巷子', 104.0536, 30.6651, '景点', '14:00', 120, 0, '从窄巷子逛到宽巷子，井巷子人少一些，适合拍砖墙。', 'lantern'),
        place('p-cd-3', '奎星楼街', '青羊区奎星楼街', 104.0501, 30.6693, '美食', '18:00', 90, 0, '冒椒火辣、糖油果子、蛋烘糕，排队要趁早。', 'hotpot'),
      ],
      journal: {
        title: '落地先吃一顿火锅',
        body: '高铁到成都的时候刚好中午，民宿放下行李就冲去奎星楼街。第一口牛油锅底辣得直吸气，但冰粉一上来又满血复活。晚上沿着宽窄巷子慢慢走，砖墙上的灯一盏一盏亮起来，突然觉得“来都来了”这四个字特别幸福。',
        mood: '满足',
        photos: ['street', 'hotpot'],
        stickers: ['heart', 'star'],
        updatedAt: new Date(Date.now() - 1000 * 60 * 40).toISOString(),
      },
    },
    {
      id: 'day-cd-2',
      date: dates[1],
      title: '熊猫与烟火 · 成都的一日两面',
      places: [
        place('p-cd-4', '成都大熊猫繁育研究基地', '成华区熊猫大道1375号', 104.1452, 30.7332, '景点', '08:00', 180, 55, '建议 8:00 前到，熊猫早餐时间最活跃；穿好走的鞋。', 'panda'),
        place('p-cd-5', '武侯祠', '武侯区武侯祠大街231号', 104.0464, 30.6473, '景点', '14:00', 120, 50, '红墙竹影在惠陵旁，早上人少；和锦里连着逛。', 'camera'),
        place('p-cd-6', '锦里古街', '武侯区武侯祠大街231号附1号', 104.0447, 30.6454, '街区', '16:30', 90, 0, '傍晚亮灯后最有氛围，小吃别一次买太多。', 'lantern'),
        place('p-cd-7', '建设路小吃街', '成华区建设路', 104.1065, 30.6712, '美食', '19:00', 90, 0, '烤苕皮、锅巴土豆、钵钵鸡，晚上 19:00 后最热闹。', 'hotpot'),
      ],
      journal: {
        title: '被熊猫治愈的早晨',
        body: '七点半到熊猫基地，第一批熊猫正在认真啃竹子，圆滚滚的背影看了半小时都不腻。下午去武侯祠，红墙配竹影，怎么拍都像明信片。锦里的灯笼亮起来以后，忍不住又吃了一碗冰粉。',
        mood: '开心',
        photos: ['panda'],
        stickers: ['flower', 'heart'],
        updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString(),
      },
    },
    {
      id: 'day-cd-3',
      date: dates[2],
      title: '公园喝茶 · 把成都装进口袋',
      places: [
        place('p-cd-8', '人民公园鹤鸣茶社', '青羊区少城路12号人民公园内', 104.0566, 30.6538, '体验', '10:00', 120, 30, '点一碗盖碗茶，体验一次采耳；周末要早点占座。', 'tea'),
        place('p-cd-9', '杜甫草堂', '青羊区青华路37号', 104.0283, 30.6601, '景点', '14:00', 120, 50, '茅屋故居和花径很出片，带驱蚊水。', 'camera'),
        place('p-cd-10', '玉林路', '武侯区玉林西路', 104.0601, 30.6322, '街区', '17:00', 90, 0, '小酒馆、咖啡店和社区菜市场混在一起，适合慢慢走。', 'street'),
      ],
      journal: emptyJournal(),
    },
  ];

  const mkExpense = (
    id: string,
    title: string,
    amountYuan: number,
    category: ExpenseCategory,
    payerId: string,
    participants: string[],
    dayOffset: number,
    options?: { customShares?: Record<string, number>; note?: string },
  ): Expense => {
    const amountCents = Math.round(amountYuan * 100);
    const shares = options?.customShares
      ? Object.fromEntries(Object.entries(options.customShares).map(([k, v]) => [k, Math.round(v * 100)]))
      : equalShares(amountCents, participants);
    return {
      id,
      title,
      amountCents,
      category,
      payerId,
      participants,
      splitMode: options?.customShares ? 'custom' : 'equal',
      shares,
      date: dates[dayOffset],
      note: options?.note || '',
      createdAt: new Date(Date.now() - 1000 * 60 * (30 + Number(id.replace(/\D/g, '')) * 13)).toISOString(),
    };
  };

  const all = [IDS.lin, IDS.man, IDS.qi];
  const expenses: Expense[] = [
    mkExpense('e-cd-1', '民宿定金（两晚）', 680, '住宿', IDS.lin, all, 0, { note: '春熙路附近，两室一厅' }),
    mkExpense('e-cd-2', '地铁充值', 150, '交通', IDS.lin, all, 0),
    mkExpense('e-cd-3', '奎星楼火锅', 268, '餐饮', IDS.man, all, 0, { note: '微辣也很有存在感' }),
    mkExpense('e-cd-4', '太古里咖啡', 96, '餐饮', IDS.qi, all, 0),
    mkExpense('e-cd-5', '高铁站打车', 64, '交通', IDS.lin, all, 0),
    mkExpense('e-cd-6', '熊猫基地门票 ×3', 165, '门票', IDS.lin, all, 1),
    mkExpense('e-cd-7', '武侯祠门票 ×3', 150, '门票', IDS.lin, all, 1),
    mkExpense('e-cd-8', '锦里冰粉与小吃', 78, '餐饮', IDS.man, all, 1),
    mkExpense('e-cd-9', '建设路小吃', 210, '餐饮', IDS.man, all, 1),
    mkExpense('e-cd-10', '熊猫周边', 128, '购物', IDS.man, [IDS.man, IDS.lin], 1, {
      customShares: { [IDS.man]: 88, [IDS.lin]: 40 },
      note: '阿满买大件，小林只要一个冰箱贴',
    }),
    mkExpense('e-cd-11', '民宿尾款（两晚）', 920, '住宿', IDS.qi, all, 1),
    mkExpense('e-cd-12', '人民公园喝茶', 84, '餐饮', IDS.qi, all, 2, { note: '三杯盖碗茶' }),
    mkExpense('e-cd-13', '玉林路晚餐', 236, '餐饮', IDS.man, all, 2),
  ];

  const packing: PackingItem[] = [
    { id: 'pk-1', category: '证件', name: '身份证', quantity: '1 张', reason: '住店和高铁都要用', checked: true },
    { id: 'pk-2', category: '证件', name: '学生证 / 优惠证件', quantity: '1 本', reason: '部分景点可半价', checked: false },
    { id: 'pk-3', category: '衣物', name: '换洗内衣', quantity: '3 套', reason: '3 天 2 夜，按每天一套', checked: true },
    { id: 'pk-4', category: '衣物', name: '毛衣 / 卫衣', quantity: '2 件', reason: '12 月成都湿冷，早晚温差大', checked: false },
    { id: 'pk-5', category: '衣物', name: '保暖外套', quantity: '1 件', reason: '看熊猫要早起，风大', checked: true },
    { id: 'pk-6', category: '衣物', name: '舒适运动鞋', quantity: '1 双', reason: '日均一万五千步', checked: true },
    { id: 'pk-7', category: '洗护', name: '牙刷牙膏', quantity: '1 套', reason: '民宿不一定是好用的旅行装', checked: true },
    { id: 'pk-8', category: '洗护', name: '洗面奶 / 护肤小样', quantity: '1 套', reason: '出行减负', checked: false },
    { id: 'pk-9', category: '洗护', name: '润唇膏', quantity: '1 支', reason: '湿冷天气嘴唇容易干', checked: false },
    { id: 'pk-10', category: '电子', name: '手机充电器', quantity: '1 套', reason: '每天都要用', checked: true },
    { id: 'pk-11', category: '电子', name: '充电宝', quantity: '1 个', reason: '导航和拍照很耗电', checked: false },
    { id: 'pk-12', category: '电子', name: '相机 / 备用电池', quantity: '1 台', reason: '你选了「拍照」', checked: false },
    { id: 'pk-13', category: '药品', name: '肠胃药', quantity: '1 盒', reason: '你选了「美食」，火锅串串都安排上了', checked: false },
    { id: 'pk-14', category: '药品', name: '感冒药', quantity: '1 盒', reason: '12 月成都湿冷', checked: false },
    { id: 'pk-15', category: '药品', name: '创可贴', quantity: '4 片', reason: '暴走备用', checked: false },
    { id: 'pk-16', category: '其他', name: '折叠雨伞', quantity: '1 把', reason: '成都冬天常有小雨', checked: false },
    { id: 'pk-17', category: '其他', name: '折叠购物袋', quantity: '1 个', reason: '买伴手礼用', checked: false },
    { id: 'pk-18', category: '其他', name: '手帐贴纸 / 小本子', quantity: '1 套', reason: '把票根和回忆贴起来', checked: true },
  ];

  return {
    id: IDS.trip,
    title: '成都 · 慢一点，吃一点',
    destination: '成都',
    cityCode: 'chengdu',
    center: { lng: 104.0665, lat: 30.6575 },
    startDate: dates[0],
    endDate: dates[2],
    budgetCents: 360000,
    cover: 'coral',
    inviteCode: 'PANDA7',
    members,
    days,
    expenses,
    packing,
    packingProfile: { activities: ['Citywalk', '美食', '拍照'], luggage: '常规' },
    activities: [
      {
        id: 'act-1',
        memberId: IDS.man,
        text: '把「熊猫基地」提前到了 Day 2 早上 08:00',
        time: new Date(Date.now() - 1000 * 60 * 55).toISOString(),
      },
      {
        id: 'act-2',
        memberId: IDS.qi,
        text: '新增了一笔支出「人民公园喝茶」',
        time: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
      },
      {
        id: 'act-3',
        memberId: IDS.lin,
        text: '写好了 Day 1 的手帐「落地先吃一顿火锅」',
        time: new Date(Date.now() - 1000 * 60 * 60 * 9).toISOString(),
      },
      {
        id: 'act-4',
        memberId: IDS.lin,
        text: '创建了旅程「成都 · 慢一点，吃一点」',
        time: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
      },
    ],
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(),
  };
}

export function createSampleData(): AppData {
  const trip = createSampleTrip();
  return {
    version: 1,
    trips: [trip],
    activeTripId: trip.id,
    currentMemberId: IDS.lin,
    settings: {
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      model: '',
      apiKey: '',
    },
  };
}

export const SAMPLE_MEMBER_IDS = IDS;
