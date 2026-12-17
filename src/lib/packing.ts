import type { PackingItem, Trip } from '../types';
import { monthOf } from './date';
import { uid } from './storage';

interface DraftItem {
  category: string;
  name: string;
  quantity?: string;
  reason?: string;
}

export function generatePackingDrafts(trip: Trip): DraftItem[] {
  const days = Math.max(1, trip.days.length);
  const nights = Math.max(0, days - 1);
  const month = monthOf(trip.startDate);
  const activities = trip.packingProfile.activities;
  const luggage = trip.packingProfile.luggage;
  const isCold = month === 12 || month === 1 || month === 2;
  const isHot = month >= 6 && month <= 8;
  const isRainy = isCold || month >= 6;
  const city = trip.destination;
  const items: DraftItem[] = [];

  items.push({ category: '证件', name: '身份证', quantity: '1 张', reason: '住店、交通和景区预约都要用' });
  items.push({ category: '证件', name: '学生证 / 优惠证件', quantity: '1 本', reason: '部分景点可享优惠，先查官方规则' });

  items.push({
    category: '衣物',
    name: '换洗内衣',
    quantity: `${Math.min(days + 1, 6)} 套`,
    reason: `${days} 天 ${nights} 夜，按每天一套再多备一套`,
  });
  items.push({
    category: '衣物',
    name: '上衣 / 毛衣',
    quantity: `${Math.min(Math.ceil(days * 0.8), 4)} 件`,
    reason: isCold ? `${month} 月${city}湿冷，建议叠穿` : '按行程天数搭配，拍照可以选亮色',
  });
  items.push({
    category: '衣物',
    name: '裤子 / 裙装',
    quantity: `${Math.min(Math.ceil(days / 2) + 1, 3)} 条`,
    reason: '选耐走、易搭配的款式',
  });
  if (isCold) {
    items.push({ category: '衣物', name: '保暖外套', quantity: '1 件', reason: `${month} 月${city}早晚温差大，防风很关键` });
    items.push({ category: '衣物', name: '围巾 / 手套', quantity: '1 套', reason: '早起看景点时挡风' });
  } else if (isHot) {
    items.push({ category: '衣物', name: '防晒衣 / 帽子', quantity: '1 套', reason: `${month} 月日照强，户外拍照用得上` });
  } else {
    items.push({ category: '衣物', name: '轻薄外套', quantity: '1 件', reason: '早晚加一件，洋葱式穿搭' });
  }
  items.push({ category: '衣物', name: '舒适运动鞋', quantity: '1 双', reason: '日均万步起，别穿新鞋' });

  items.push({ category: '洗护', name: '牙刷牙膏', quantity: '1 套', reason: '旅行装更省空间' });
  items.push({ category: '洗护', name: '洗面奶 / 护肤小样', quantity: '1 套', reason: '出行减负' });
  if (isCold) items.push({ category: '洗护', name: '润唇膏 / 护手霜', quantity: '1 支', reason: '湿冷天气容易干' });
  if (isHot || month >= 4) items.push({ category: '洗护', name: '防晒霜', quantity: '1 支', reason: '户外时间较长' });

  items.push({ category: '电子', name: '手机充电器', quantity: '1 套', reason: '每天都要用' });
  items.push({ category: '电子', name: '充电宝', quantity: '1 个', reason: '导航、拍照和记账都耗电' });
  items.push({ category: '电子', name: '耳机', quantity: '1 副', reason: '路上听歌或听讲解' });
  if (activities.includes('拍照')) {
    items.push({ category: '电子', name: '相机 / 备用电池', quantity: '1 套', reason: '你选了「拍照」' });
  }

  items.push({ category: '药品', name: '感冒药', quantity: '1 盒', reason: isCold ? `${month} 月${city}湿冷，备用` : '出行常备' });
  items.push({ category: '药品', name: '创可贴', quantity: '4 片', reason: '暴走备用' });
  if (activities.includes('美食')) {
    items.push({ category: '药品', name: '肠胃药', quantity: '1 盒', reason: '你选了「美食」，火锅小吃都安排上了' });
  }
  if (activities.includes('户外')) {
    items.push({ category: '药品', name: '驱蚊水', quantity: '1 瓶', reason: '户外活动用得上' });
  }

  if (isRainy) items.push({ category: '其他', name: '折叠雨伞', quantity: '1 把', reason: `${month} 月${city}可能有雨` });
  items.push({ category: '其他', name: '折叠购物袋', quantity: '1 个', reason: '买伴手礼用' });
  items.push({ category: '其他', name: '手帐贴纸 / 小本子', quantity: '1 套', reason: '把票根和回忆贴起来' });
  if (activities.includes('购物')) {
    items.push({ category: '其他', name: '额外折叠行李袋', quantity: '1 个', reason: '你选了「购物」，给战利品留位置' });
  }
  if (luggage === '轻装') {
    items.push({ category: '其他', name: '旅行装洗衣液', quantity: '1 小瓶', reason: '轻装出行，途中洗一次衣服' });
  }
  if (luggage === '大箱') {
    items.push({ category: '其他', name: '行李牌', quantity: '1 个', reason: '大箱子托运时更好认' });
  }

  return items;
}

/** Merge generated items into the existing list; names that already exist keep their checked state. */
export function mergePacking(existing: PackingItem[], drafts: DraftItem[]): PackingItem[] {
  const byKey = new Map<string, PackingItem>();
  for (const item of existing) byKey.set(`${item.category}|${item.name}`, item);
  const seen = new Set<string>();
  const merged: PackingItem[] = drafts.map((d) => {
    const key = `${d.category}|${d.name}`;
    seen.add(key);
    const prev = byKey.get(key);
    if (prev) return { ...prev, quantity: d.quantity ?? prev.quantity, reason: d.reason ?? prev.reason, custom: false };
    return {
      id: uid('pk'),
      category: d.category,
      name: d.name,
      quantity: d.quantity,
      reason: d.reason,
      checked: false,
    };
  });
  for (const item of existing) {
    const key = `${item.category}|${item.name}`;
    if (!seen.has(key) && item.custom) merged.push(item);
  }
  return merged;
}

export const PACKING_ACTIVITIES = ['Citywalk', '美食', '拍照', '户外', '购物', '看展'];
export const LUGGAGE_OPTIONS: Array<Trip['packingProfile']['luggage']> = ['轻装', '常规', '大箱'];
