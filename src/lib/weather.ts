import type { WeatherDay, WeatherState } from '../types';
import { addDays, monthOf, pad2, todayStr } from './date';

export function weatherInfo(code: number): { type: WeatherDay['type']; label: string } {
  if (code === 0) return { type: 'sun', label: '晴' };
  if (code === 1) return { type: 'sun', label: '大部晴' };
  if (code === 2) return { type: 'cloud', label: '多云' };
  if (code === 3) return { type: 'cloud', label: '阴' };
  if (code === 45 || code === 48) return { type: 'fog', label: '有雾' };
  if ([51, 53, 55, 56, 57].includes(code)) return { type: 'rain', label: '毛毛雨' };
  if ([61, 80].includes(code)) return { type: 'rain', label: '小雨' };
  if ([63, 81].includes(code)) return { type: 'rain', label: '中雨' };
  if ([65, 82].includes(code)) return { type: 'rain', label: '大雨' };
  if ([66, 67].includes(code)) return { type: 'rain', label: '冻雨' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { type: 'snow', label: '雪' };
  if ([95, 96, 99].includes(code)) return { type: 'storm', label: '雷雨' };
  return { type: 'cloud', label: '多云' };
}

interface OpenMeteoResponse {
  current?: { temperature_2m: number; weather_code: number; wind_speed_10m: number };
  daily?: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: (number | null)[];
    wind_speed_10m_max: (number | null)[];
    uv_index_max: (number | null)[];
  };
}

export async function fetchWeather(center: { lng: number; lat: number }, signal?: AbortSignal): Promise<WeatherState> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${center.lat}&longitude=${center.lng}` +
    `&current=temperature_2m,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,uv_index_max` +
    `&timezone=auto&forecast_days=16`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`weather http ${res.status}`);
  const json = (await res.json()) as OpenMeteoResponse;
  if (!json.daily || !json.daily.time?.length) throw new Error('weather empty');
  const days: Record<string, WeatherDay> = {};
  json.daily.time.forEach((date, i) => {
    const info = weatherInfo(json.daily!.weather_code[i]);
    days[date] = {
      date,
      code: json.daily!.weather_code[i],
      type: info.type,
      label: info.label,
      tmax: Math.round(json.daily!.temperature_2m_max[i]),
      tmin: Math.round(json.daily!.temperature_2m_min[i]),
      rain: Math.round(json.daily!.precipitation_probability_max[i] ?? 0),
      wind: Math.round(json.daily!.wind_speed_10m_max[i] ?? 0),
      uv: Math.round(json.daily!.uv_index_max[i] ?? 0),
    };
  });
  return {
    status: 'ok',
    days,
    current: json.current
      ? {
          temp: Math.round(json.current.temperature_2m),
          code: json.current.weather_code,
          wind: Math.round(json.current.wind_speed_10m),
        }
      : undefined,
    source: 'open-meteo',
  };
}

function cityOffset(cityCode: string): number {
  switch (cityCode) {
    case 'xian':
      return -3;
    case 'dali':
      return 4;
    case 'changsha':
      return 2;
    case 'chongqing':
      return 2;
    default:
      return 0;
  }
}

function demoWeatherFor(date: string, cityCode: string): WeatherDay {
  const month = monthOf(date);
  const offset = cityOffset(cityCode);
  let tmax = 20;
  let tmin = 13;
  let code = 2;
  if (month === 12 || month === 1 || month === 2) {
    tmax = 11 + offset;
    tmin = 5 + offset;
    code = month === 12 ? 3 : 2;
  } else if (month >= 3 && month <= 5) {
    tmax = 22 + offset;
    tmin = 14 + offset;
    code = 2;
  } else if (month >= 6 && month <= 8) {
    tmax = 31 + offset;
    tmin = 24 + offset;
    code = 80;
  } else {
    tmax = 23 + offset;
    tmin = 15 + offset;
    code = 2;
  }
  const info = weatherInfo(code);
  return {
    date,
    code,
    type: info.type,
    label: info.label,
    tmax,
    tmin,
    rain: code >= 61 ? 65 : 18,
    wind: 9,
    uv: month >= 6 && month <= 8 ? 7 : 3,
  };
}

export function demoWeatherState(cityCode = 'chengdu'): WeatherState {
  const days: Record<string, WeatherDay> = {};
  const start = todayStr();
  for (let i = 0; i < 8; i++) {
    const date = addDays(start, i);
    days[date] = demoWeatherFor(date, cityCode);
  }
  const first = days[start];
  return {
    status: 'ok',
    days,
    current: { temp: Math.round((first.tmax + first.tmin) / 2), code: first.code, wind: first.wind },
    source: 'demo',
    message: '实时天气暂时没连上，正在用演示数据',
  };
}

export function weatherForDate(state: WeatherState, date: string, cityCode: string): WeatherDay | null {
  if (state.days[date]) return state.days[date];
  if (state.status === 'ok' && state.source === 'demo') return demoWeatherFor(date, cityCode);
  return null;
}

export function seasonalClothing(month: number, cityCode: string): string {
  const cold = ['chengdu', 'chongqing', 'xian', 'changsha'].includes(cityCode);
  if (month === 12 || month === 1 || month === 2) {
    return cold
      ? `${month} 月这边湿冷，早晚大概 3–10°C，建议毛衣 + 防风外套，带把折叠伞。`
      : `${month} 月早晚偏凉，带一件薄羽绒或厚外套，白天阳光下会暖一些。`;
  }
  if (month >= 3 && month <= 5) return `${month} 月昼夜温差大，建议洋葱式穿搭：薄内搭 + 轻外套，带防晒。`;
  if (month >= 6 && month <= 8) return `${month} 月炎热多雨，穿透气速干衣，防晒霜、帽子和驱蚊水别忘了。`;
  return `${month} 月天气舒服，早晚加一件薄外套，适合 Citywalk。`;
}

export function weatherTip(w: WeatherDay): string {
  const tips: string[] = [];
  if (w.rain >= 50) tips.push('降雨概率高，折叠伞和防水鞋安排上');
  if (w.tmax - w.tmin >= 8) tips.push('昼夜温差大，带件可穿脱的外套');
  if (w.uv >= 6) tips.push('紫外线偏强，记得补防晒');
  if (w.tmin <= 3) tips.push('早晚很冷，围巾手套可以带上');
  if (!tips.length) tips.push('天气整体友好，适合按计划出门');
  return tips.join('；') + '。';
}

export function timeLabel(date: string): string {
  const m = monthOf(date);
  const d = Number(date.split('-')[2]);
  return `${m}/${pad2(d)}`;
}
