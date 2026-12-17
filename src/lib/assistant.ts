import type { AISettings, Day, Trip, WeatherDay, WeatherState } from '../types';
import { getCityByCode } from '../data/cities';
import { formatDateRange, formatShort, monthOf, weekday } from './date';
import { optimizeDay, routeStats, TRANSPORT_LABEL, type OptimizeResult } from './geo';
import { computeBalances, computeSettlements, yuan } from './money';
import { seasonalClothing, weatherForDate, weatherTip } from './weather';

export interface Tip {
  id: string;
  category: '天气' | '交通' | '美食' | '预约' | '拍照' | '提醒';
  text: string;
}

export function generateTips(trip: Trip, day: Day, weather: WeatherDay | null, variant = 0): Tip[] {
  const tips: Tip[] = [];
  const city = getCityByCode(trip.cityCode);

  if (weather) {
    tips.push({
      id: `tip-weather-${variant}`,
      category: '天气',
      text: `当天${weather.label}，${weather.tmin}–${weather.tmax}°C，降水概率 ${weather.rain}%。${weatherTip(weather)}`,
    });
  } else {
    tips.push({
      id: `tip-weather-${variant}`,
      category: '天气',
      text: seasonalClothing(monthOf(day.date), trip.cityCode),
    });
  }

  if (day.places.length >= 2) {
    const stats = routeStats(day.places, 'transit');
    const longest = [...stats.legs].sort((a, b) => b.km - a.km)[0];
    if (longest && longest.km > 8) {
      const from = day.places.find((p) => p.id === longest.from)?.name || '';
      const to = day.places.find((p) => p.id === longest.to)?.name || '';
      tips.push({
        id: `tip-traffic-${variant}`,
        category: '交通',
        text: `从「${from}」到「${to}」约 ${longest.km.toFixed(1)} km，跨度较大，建议地铁或打车，别把体力耗在路上。`,
      });
    } else {
      tips.push({
        id: `tip-traffic-${variant}`,
        category: '交通',
        text: `今天各站比较集中，全程约 ${stats.totalKm.toFixed(1)} km。${variant % 2 === 0 ? '步行 + 地铁' : '地铁 + 短途打车'}的组合最省心。`,
      });
    }
  } else {
    tips.push({
      id: `tip-traffic-${variant}`,
      category: '交通',
      text: `今天安排很松，出门前看一眼实时路况；${variant % 2 === 0 ? '把想去的小店存进地图收藏。' : '留一点空白给路上的偶遇。'}`,
    });
  }

  const ticketed = day.places.filter((p) => p.ticket > 0);
  if (ticketed.length) {
    const sum = ticketed.reduce((a, p) => a + p.ticket, 0);
    tips.push({
      id: `tip-book-${variant}`,
      category: '预约',
      text: `「${ticketed[0].name}」等 ${ticketed.length} 个点位需购票（单人合计约 ${yuan(sum * 100)}）。建议提前在官方渠道预约，开放时间以官方当天公告为准。`,
    });
  } else {
    tips.push({
      id: `tip-book-${variant}`,
      category: '预约',
      text: `今天没有付费景点，但热门餐厅和体验项目周末容易排队，${variant % 2 === 0 ? '能预约就先预约。' : '错峰 30 分钟体验更好。'}`,
    });
  }

  const foodPlaces = day.places.filter((p) => p.category === '美食');
  if (foodPlaces.length) {
    tips.push({
      id: `tip-food-${variant}`,
      category: '美食',
      text: `今天的美食站是「${foodPlaces[0].name}」。${variant % 2 === 0 ? '尽量卡在 11:30 或 17:30 前到，少排一会儿队。' : '小吃可以少点多样，给后面的店留点肚子。'}`,
    });
  } else {
    tips.push({
      id: `tip-food-${variant}`,
      category: '美食',
      text: `${city.name}的胃口清单：${city.food}。${variant % 2 === 0 ? '挑一家离当晚落脚点近的，吃完刚好散步回去。' : '别一次点太多，留点余地给路边小店。'}`,
    });
  }

  const scenic = day.places.find((p) => ['景点', '街区', '体验'].includes(p.category));
  if (scenic) {
    tips.push({
      id: `tip-photo-${variant}`,
      category: '拍照',
      text: `「${scenic.name}」建议预留约 ${scenic.duration} 分钟。${variant % 2 === 0 ? '下午 4 点后的侧光最柔和，砖墙和树影都好看。' : '刚到时不急着拍，先往前走 200 米，人通常会少一半。'}`,
    });
  }

  return tips.slice(0, 5);
}

export type JournalTone = '温柔' | '搞怪' | '文艺';

export function generateJournalDraft(params: {
  trip: Trip;
  day: Day;
  weather: WeatherDay | null;
  keywords?: string;
  tone?: JournalTone;
  mood?: string;
}): string {
  const { trip, day, weather, keywords = '', tone = '温柔' } = params;
  const places = day.places;
  const city = trip.destination;
  const wLabel = weather ? weather.label : '舒服的天气';
  const range = weather ? `${weather.tmin}–${weather.tmax}°C` : '';
  const food = places.find((p) => p.category === '美食');
  const first = places[0]?.name;
  const last = places[places.length - 1]?.name;
  const middle = places[1]?.name;
  const kw = keywords.trim();

  if (!places.length) {
    return `${city}的这一天还空着。${kw ? `不过我已经记下了：${kw}。` : ''}不赶景点，睡到自然醒，在附近随便走走，把没安排的时间留给偶遇。旅行不一定要填满，留白也是行程的一部分。`;
  }

  if (tone === '搞怪') {
    return `报告！今日份的${city}已被我们成功逛吃。天气${wLabel}，${range ? `气温 ${range}，` : ''}体感刚刚好。第一站冲向「${first}」${middle ? `，接着又晃到「${middle}」` : ''}，步数一路狂飙但嘴角没下来过。${food ? `在「${food.name}」完成了今天最重要的事——认真干饭。` : ''}${kw ? `高光时刻必须记一笔：${kw}。` : ''}${last && last !== first ? `最后一站「${last}」收尾，完美！` : ''}旅行嘛，累是累的，开心也是真的。明天继续。`;
  }

  if (tone === '文艺') {
    return `${city}的${wLabel}，像一张被晒暖的旧车票。我们从「${first}」出发，${middle ? `在「${middle}」停了一会儿，` : ''}${last && last !== first ? `最后走到「${last}」。` : '把脚步放得很慢。'}${food ? `「${food.name}」的烟火气把这一页手帐熏得香喷喷的。` : ''}${kw ? `${kw}——这是今天最想留住的画面。` : '原来记住一座城市，不需要记住所有路名，只需要记住当时的光。'}风从街角吹过来的时候，我想，这就是出发的意义。`;
  }

  return `今天的${city}是${wLabel}的，${range ? `${range}，` : ''}很适合慢慢走。我们先去了「${first}」${middle ? `，又一路晃到「${middle}」` : ''}${last && last !== first ? `，最后一站停在「${last}」。` : '。'}${food ? `在「${food.name}」把肚子填得圆滚滚，` : ''}${kw ? `印象最深的是${kw}。` : '路上没赶时间，看到好看的小店就进去坐一会儿。'}回住处的时候天已经暗了，写下这一页，觉得今天过得很扎实。希望以后翻到这里，还能想起此刻的风。`;
}

export type ChatActionType = 'go-plan' | 'go-map' | 'go-packing' | 'go-ledger' | 'fill-journal';

export interface ChatReply {
  text: string;
  action?: { type: ChatActionType; label: string; payload?: string };
}

function shortPlaceLine(day: Pick<Day, 'places'>, times?: Record<string, string>): string {
  return day.places
    .map((p, i) => `${i + 1}. ${times?.[p.id] || p.startTime} ${p.name}`)
    .join('\n');
}

export function answerLocally(
  question: string,
  trip: Trip,
  day: Day,
  weatherState: WeatherState,
): ChatReply {
  const q = question.trim();
  const city = getCityByCode(trip.cityCode);
  const dayIndex = trip.days.findIndex((d) => d.id === day.id);
  let targetDay = day;
  if (q.includes('后天') && dayIndex >= 0 && trip.days[dayIndex + 2]) targetDay = trip.days[dayIndex + 2];
  else if (q.includes('明天') && dayIndex >= 0 && trip.days[dayIndex + 1]) targetDay = trip.days[dayIndex + 1];
  const weather = weatherForDate(weatherState, targetDay.date, trip.cityCode);
  const wText = weather ? `${weather.label}，${weather.tmin}–${weather.tmax}°C，降水概率 ${weather.rain}%` : seasonalClothing(monthOf(targetDay.date), trip.cityCode);

  if (/顺路|排序|路线|折返|怎么走/.test(q)) {
    const result: OptimizeResult = optimizeDay(targetDay.places, 'transit');
    if (!targetDay.places.length) {
      return { text: `${formatShort(targetDay.date)} 这天还没加地点呢。先去行程页把想去的地方加进去，我再来帮你排。`, action: { type: 'go-plan', label: '去添加地点' } };
    }
    if (!result.changed) {
      return {
        text: `我看了看 ${formatShort(targetDay.date)} 的 ${targetDay.places.length} 个地点：现在的顺序已经挺顺了，预计路程约 ${result.originalKm.toFixed(1)} km，不用折腾。\n\n${shortPlaceLine({ places: result.order }, result.times)}`,
        action: { type: 'go-plan', label: '查看行程地图' },
      };
    }
    return {
      text: `我按「少折返 + 尽量卡饭点」排了一下 ${formatShort(targetDay.date)} 的路线：\n\n${shortPlaceLine({ places: result.order }, result.times)}\n\n${result.reason}。要不要去行程页应用？`,
      action: { type: 'go-plan', label: '去行程页排一排' },
    };
  }

  if (/雨|天气|降温|穿什么|怎么调整/.test(q)) {
    const isRain = weather ? weather.rain >= 45 || ['rain', 'storm', 'snow'].includes(weather.type) : false;
    if (isRain) {
      const indoor = trip.days
        .flatMap((d) => d.places)
        .filter((p) => ['体验', '美食', '购物'].includes(p.category))
        .slice(0, 3)
        .map((p) => p.name);
      return {
        text: `${formatShort(targetDay.date)} 预计${wText}。建议把户外点位挪到雨小的时间段，中午到下午留给室内：${indoor.length ? indoor.join('、') : `${city.name}的博物馆、商场或茶馆`}。折叠伞和防水一点的鞋记得带上。`,
        action: { type: 'go-plan', label: '去调整行程' },
      };
    }
    return {
      text: `${formatShort(targetDay.date)} 预计${wText}，暂时没有明显的雨。${weather ? weatherTip(weather) : '按原计划出门问题不大。'}如果要早起，记得多带一件外套。`,
      action: { type: 'go-plan', label: '看看当天行程' },
    };
  }

  if (/好吃|吃什么|美食|餐厅|小吃/.test(q)) {
    const foodSpots = trip.days.flatMap((d) =>
      d.places.filter((p) => p.category === '美食').map((p) => ({ name: p.name, date: d.date })),
    );
    if (foodSpots.length) {
      return {
        text: `你们已经收进手帐的美食站有：${foodSpots.slice(0, 4).map((f) => `${f.name}（${formatShort(f.date)}）`).join('、')}。\n\n如果还想加餐，${city.name}可以试试：${city.food}。建议挑离当天最后一站近的，吃完刚好散步回去。`,
        action: { type: 'go-plan', label: '去加一个美食站' },
      };
    }
    return {
      text: `${city.name}的胃口清单：${city.food}。可以挑 1–2 样最想吃的记进行程，别把每顿都塞满，留点肚子给路边偶遇。`,
      action: { type: 'go-plan', label: '去加一个美食站' },
    };
  }

  if (/手帐|写一段|记录|文案/.test(q)) {
    const draft = generateJournalDraft({ trip, day: targetDay, weather, tone: '温柔' });
    return {
      text: `我照你们 ${formatShort(targetDay.date)} 的行程起了一段，你可以直接改改：\n\n${draft}`,
      action: { type: 'fill-journal', label: '填入今日手帐', payload: draft },
    };
  }

  if (/行李|带什么|收拾/.test(q)) {
    const total = trip.packing.length;
    const checked = trip.packing.filter((p) => p.checked).length;
    return {
      text: `行李清单现在有 ${total} 件，已经打包 ${checked} 件。记得重点检查：身份证、充电宝、${monthOf(trip.startDate) <= 2 || monthOf(trip.startDate) === 12 ? '保暖外套和润唇膏' : '防晒和雨具'}。需要我按活动重新生成一份吗？`,
      action: { type: 'go-packing', label: '打开行李清单' },
    };
  }

  if (/账|花销|预算|多少钱|谁欠/.test(q)) {
    const total = trip.expenses.reduce((a, e) => a + e.amountCents, 0);
    const balances = computeBalances(trip.members, trip.expenses);
    const settlements = computeSettlements(balances);
    const nameOf = (id: string) => trip.members.find((m) => m.id === id)?.name || '某人';
    const settleText = settlements.length
      ? settlements.map((s) => `${nameOf(s.from)} 转给 ${nameOf(s.to)} ${yuan(s.amountCents)}`).join('；')
      : '目前互不相欠';
    return {
      text: `目前一共记了 ${trip.expenses.length} 笔，总支出 ${yuan(total)}，预算还剩 ${yuan(Math.max(0, trip.budgetCents - total))}。3 个人的人均大约是 ${yuan(Math.round(total / Math.max(1, trip.members.length)))}。\n\n结清建议：${settleText}。`,
      action: { type: 'go-ledger', label: '打开账本看明细' },
    };
  }

  const next = targetDay.places[0];
  return {
    text: `我在呢。现在看的是 ${formatShort(targetDay.date)} ${weekday(targetDay.date)}「${targetDay.title}」，天气${wText}。${next ? `第一站是 ${next.startTime} 的「${next.name}」，记得预留 ${next.duration} 分钟。` : '这天还没排地点，可以从第一站开始加。'}\n\n你可以问我：怎么排更顺路、下雨怎么调整、附近吃什么、帮我写今日手帐。`,
    action: { type: 'go-plan', label: '查看当天行程' },
  };
}

export function buildTripContext(trip: Trip, day: Day, weather: WeatherDay | null): string {
  const total = trip.expenses.reduce((a, e) => a + e.amountCents, 0);
  const places = day.places
    .map((p, i) => `${i + 1}. ${p.startTime} ${p.name}（${p.category}，停留${p.duration}分钟，门票¥${p.ticket}）`)
    .join('；');
  return [
    `旅程：${trip.title}，目的地${trip.destination}，${formatDateRange(trip.startDate, trip.endDate)}，共${trip.days.length}天，${trip.members.length}人。`,
    `当前页：${formatShort(day.date)} ${weekday(day.date)}「${day.title}」。`,
    `当天行程：${places || '暂无安排'}。`,
    `当天天气：${weather ? `${weather.label} ${weather.tmin}~${weather.tmax}°C 降水${weather.rain}%` : seasonalClothing(monthOf(day.date), trip.cityCode)}。`,
    `账本：总支出${yuan(total)}，预算${yuan(trip.budgetCents)}。`,
    `行李清单：${trip.packing.length}件，已打包${trip.packing.filter((p) => p.checked).length}件。`,
  ].join('\n');
}

export function hasAI(settings: AISettings): boolean {
  return Boolean(settings.apiKey.trim() && settings.model.trim() && settings.baseUrl.trim());
}

function endpoint(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
}

export async function callAI(
  settings: AISettings,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  signal?: AbortSignal,
): Promise<string> {
  if (!hasAI(settings)) throw new Error('还没有配置 AI 接口');
  const res = await fetch(endpoint(settings.baseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model: settings.model.trim(),
      messages,
      temperature: 0.75,
      stream: false,
    }),
    signal,
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 180);
    throw new Error(`接口返回 ${res.status}${detail ? `：${detail}` : ''}`);
  }
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = json.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('接口没有返回内容');
  return text;
}

const CAT_SYSTEM = `你是「像素旅记 PixelTrip」里的橘皮猫，一只住在旅行手帐里的 AI 旅伴。你说话温暖、简短、可执行，偶尔带上一点手帐感，但不要卖萌过度。回答控制在 180 字以内，可以用短列表。不要编造门票、营业时间等事实，不确定时提醒以官方为准。`;

export async function askCat(
  settings: AISettings,
  question: string,
  trip: Trip,
  day: Day,
  weather: WeatherDay | null,
): Promise<string> {
  const context = buildTripContext(trip, day, weather);
  return callAI(settings, [
    { role: 'system', content: `${CAT_SYSTEM}\n\n以下是用户当前的手帐上下文：\n${context}` },
    { role: 'user', content: question },
  ]);
}

export function readError(err: unknown): string {
  if (err instanceof Error) {
    if (/Failed to fetch|NetworkError|Load failed/i.test(err.message)) {
      return '请求没有到达接口，可能是网络或浏览器跨域限制；可改用后端代理。';
    }
    return err.message;
  }
  return '未知错误';
}

export function buildShareCaption(trip: Trip): string {
  const total = trip.expenses.reduce((a, e) => a + e.amountCents, 0);
  const spots = trip.days.reduce((a, d) => a + d.places.length, 0);
  return `把「${trip.title}」做成了一本像素手帐：${trip.days.length} 天、${spots} 个地点、${trip.members.length} 个人，花了 ${yuan(total)}。行程、地图、账本和回忆都贴在一起了，来抄作业吧～ #像素旅记 #旅行手帐 #${trip.destination}`;
}
