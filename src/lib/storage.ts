import type { AppData } from '../types';
import { createSampleData } from '../data/sample';

const KEY = 'pixeltrip_v1';

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return createSampleData();
    const parsed = JSON.parse(raw) as AppData;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.trips) || !parsed.trips.length) {
      return createSampleData();
    }
    // Repair current member pointer if the active trip changed.
    const active = parsed.trips.find((t) => t.id === parsed.activeTripId) || parsed.trips[0];
    parsed.activeTripId = active.id;
    if (!active.members.some((m) => m.id === parsed.currentMemberId)) {
      parsed.currentMemberId = active.members[0]?.id || '';
    }
    parsed.settings = {
      baseUrl: parsed.settings?.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3',
      model: parsed.settings?.model || '',
      apiKey: parsed.settings?.apiKey || '',
    };
    return parsed;
  } catch {
    return createSampleData();
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (err) {
    // localStorage quota can be hit by uploaded photos.
    console.warn('PixelTrip: 保存本地数据失败', err);
  }
}

export function resetData(): AppData {
  const fresh = createSampleData();
  saveData(fresh);
  return fresh;
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
