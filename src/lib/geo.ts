import type { Place, TransportMode } from '../types';
import { addMinutes } from './date';

export interface LatLng {
  lng: number;
  lat: number;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const TRANSPORT_SPEED: Record<TransportMode, number> = {
  walk: 4.6,
  transit: 17,
  drive: 26,
};

export const TRANSPORT_LABEL: Record<TransportMode, string> = {
  walk: '步行',
  transit: '公交/地铁',
  drive: '打车',
};

export function legKm(a: LatLng, b: LatLng, mode: TransportMode): number {
  const straight = haversineKm(a, b);
  return straight * (mode === 'walk' ? 1.18 : 1.28);
}

export function legMinutes(km: number, mode: TransportMode): number {
  const raw = (km / TRANSPORT_SPEED[mode]) * 60 + (mode === 'transit' ? 6 : mode === 'drive' ? 3 : 0);
  if (mode === 'walk') return Math.max(2, Math.round(raw / 2) * 2);
  return Math.max(5, Math.round(raw / 5) * 5);
}

export interface RouteStats {
  legs: Array<{ from: string; to: string; km: number; minutes: number }>;
  totalKm: number;
  totalMinutes: number;
}

export function routeStats(places: Place[], mode: TransportMode): RouteStats {
  const legs: RouteStats['legs'] = [];
  let totalKm = 0;
  let totalMinutes = 0;
  for (let i = 0; i < places.length - 1; i++) {
    const km = legKm(places[i], places[i + 1], mode);
    const minutes = legMinutes(km, mode);
    legs.push({ from: places[i].id, to: places[i + 1].id, km, minutes });
    totalKm += km;
    totalMinutes += minutes;
  }
  return { legs, totalKm, totalMinutes };
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function isMealTime(minutes: number): boolean {
  return (minutes >= 660 && minutes <= 825) || (minutes >= 1020 && minutes <= 1230);
}

export interface ScheduleResult {
  times: string[];
  legs: Array<{ minutes: number; km: number }>;
  score: number;
  totalKm: number;
  travelMinutes: number;
  mealPenalty: number;
}

export function buildSchedule(places: Place[], mode: TransportMode): ScheduleResult {
  const times: string[] = [];
  const legs: Array<{ minutes: number; km: number }> = [];
  let totalKm = 0;
  let travelMinutes = 0;
  let mealPenalty = 0;
  let cursor = places.length ? timeToMinutes(places[0].startTime) : 540;

  places.forEach((p, i) => {
    if (i === 0) {
      times.push(p.startTime || '09:00');
    } else {
      const prev = places[i - 1];
      const km = legKm(prev, p, mode);
      const mins = legMinutes(km, mode);
      legs.push({ minutes: mins, km });
      totalKm += km;
      travelMinutes += mins;
      cursor = cursor + prev.duration + mins;
      times.push(`${String(Math.floor((cursor % 1440) / 60)).padStart(2, '0')}:${String(cursor % 60).padStart(2, '0')}`);
    }
    if (p.category === '美食' && !isMealTime(cursor)) mealPenalty += 1;
    cursor += p.duration;
  });

  return { times, legs, score: totalKm + mealPenalty * 0.9, totalKm, travelMinutes, mealPenalty };
}

export interface OptimizeResult {
  order: Place[];
  originalKm: number;
  newKm: number;
  savedKm: number;
  originalMinutes: number;
  newMinutes: number;
  savedMinutes: number;
  times: Record<string, string>;
  reason: string;
  changed: boolean;
}

function permutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr];
  const out: T[][] = [];
  arr.forEach((item, idx) => {
    const rest = [...arr.slice(0, idx), ...arr.slice(idx + 1)];
    for (const p of permutations(rest)) out.push([item, ...p]);
  });
  return out;
}

/**
 * Keep the first place as the anchor; optimize the remaining order.
 * For up to 7 places we exhaustively search, scoring distance + a meal-time penalty.
 */
export function optimizeDay(places: Place[], mode: TransportMode): OptimizeResult {
  const base = buildSchedule(places, mode);
  if (places.length <= 2) {
    return {
      order: places,
      originalKm: base.totalKm,
      newKm: base.totalKm,
      savedKm: 0,
      originalMinutes: base.travelMinutes,
      newMinutes: base.travelMinutes,
      savedMinutes: 0,
      times: Object.fromEntries(places.map((p, i) => [p.id, base.times[i]])),
      reason: '这一天已经很顺路啦，不用调整。',
      changed: false,
    };
  }

  const anchor = places[0];
  const rest = places.slice(1);
  let bestOrder: Place[] | null = null;
  let best: ScheduleResult | null = null;

  if (rest.length <= 7) {
    for (const perm of permutations(rest)) {
      const candidate = [anchor, ...perm];
      const sched = buildSchedule(candidate, mode);
      if (!best || sched.score < best.score - 1e-9) {
        best = sched;
        bestOrder = candidate;
      }
    }
  } else {
    // Greedy nearest neighbour fallback for very long days.
    let current = anchor;
    const pool = [...rest];
    const order: Place[] = [anchor];
    while (pool.length) {
      pool.sort((a, b) => legKm(current, a, mode) - legKm(current, b, mode));
      const next = pool.shift() as Place;
      order.push(next);
      current = next;
    }
    bestOrder = order;
    best = buildSchedule(order, mode);
  }

  const finalOrder = bestOrder || places;
  const finalSched = best || base;
  const changed = finalOrder.some((p, i) => p.id !== places[i].id) && finalSched.score < base.score - 0.05;
  const resultOrder = changed ? finalOrder : places;
  const resultSched = changed ? finalSched : base;
  const savedKm = Math.max(0, base.totalKm - resultSched.totalKm);
  const savedMinutes = Math.max(0, base.travelMinutes - resultSched.travelMinutes);
  const moved = changed ? resultOrder.filter((p, i) => p.id !== places[i]?.id).length : 0;

  let reason = '当前顺序已经很顺路，没有更优调整。';
  if (changed) {
    const parts: string[] = [];
    if (savedKm > 0.3) parts.push(`少走约 ${savedKm.toFixed(1)} km`);
    if (savedMinutes > 2) parts.push(`节省约 ${savedMinutes} 分钟在路上`);
    if (base.mealPenalty > resultSched.mealPenalty) parts.push('把美食安排进了饭点');
    if (!parts.length) parts.push(`调整了 ${moved} 个地点，减少来回折返`);
    reason = parts.join('，');
  }

  return {
    order: resultOrder,
    originalKm: base.totalKm,
    newKm: resultSched.totalKm,
    savedKm,
    originalMinutes: base.travelMinutes,
    newMinutes: resultSched.travelMinutes,
    savedMinutes,
    times: Object.fromEntries(resultOrder.map((p, i) => [p.id, resultSched.times[i]])),
    reason,
    changed,
  };
}

export interface ProjectedPoint {
  id: string;
  x: number;
  y: number;
}

export function projectPlaces(
  places: Place[],
  fallback: LatLng,
  width: number,
  height: number,
  padding = 54,
): Record<string, { x: number; y: number }> {
  const valid = places.filter((p) => Number.isFinite(p.lng) && Number.isFinite(p.lat) && p.lng !== 0 && p.lat !== 0);
  if (!valid.length) return {};
  let minLng = Math.min(fallback.lng, ...valid.map((p) => p.lng));
  let maxLng = Math.max(fallback.lng, ...valid.map((p) => p.lng));
  let minLat = Math.min(fallback.lat, ...valid.map((p) => p.lat));
  let maxLat = Math.max(fallback.lat, ...valid.map((p) => p.lat));
  const minSpanLng = 0.035;
  const minSpanLat = 0.035;
  if (maxLng - minLng < minSpanLng) {
    const mid = (maxLng + minLng) / 2;
    minLng = mid - minSpanLng / 2;
    maxLng = mid + minSpanLng / 2;
  }
  if (maxLat - minLat < minSpanLat) {
    const mid = (maxLat + minLat) / 2;
    minLat = mid - minSpanLat / 2;
    maxLat = mid + minSpanLat / 2;
  }
  const spanLng = maxLng - minLng;
  const spanLat = maxLat - minLat;
  const out: Record<string, { x: number; y: number }> = {};
  for (const p of valid) {
    if (!Number.isFinite(p.lng) || !Number.isFinite(p.lat) || p.lng === 0 || p.lat === 0) continue;
    const x = padding + ((p.lng - minLng) / spanLng) * (width - padding * 2);
    const y = padding + ((maxLat - p.lat) / spanLat) * (height - padding * 2);
    out[p.id] = { x, y };
  }
  return out;
}

export function amapMarkerUrl(place: Pick<Place, 'name' | 'lng' | 'lat'>): string {
  return `https://uri.amap.com/marker?position=${place.lng},${place.lat}&name=${encodeURIComponent(place.name)}&src=pixeltrip&coordinate=gaode&callnative=1`;
}

export function amapSearchUrl(keyword: string): string {
  return `https://uri.amap.com/search?keyword=${encodeURIComponent(keyword)}&src=pixeltrip`;
}
