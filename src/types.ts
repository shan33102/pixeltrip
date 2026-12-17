export type TabKey = 'trip' | 'plan' | 'map' | 'journal' | 'ledger' | 'packing' | 'share';
export type CoverTheme = 'coral' | 'sage' | 'sky' | 'mustard' | 'lavender';
export type PlaceCategory = '景点' | '美食' | '街区' | '住宿' | '交通' | '购物' | '体验' | '其他';
export type ExpenseCategory = '交通' | '住宿' | '餐饮' | '门票' | '购物' | '其他';
export type SplitMode = 'equal' | 'custom' | 'percent';
export type Mood = '开心' | '满足' | '平静' | '惊喜' | '疲惫';
export type TransportMode = 'walk' | 'transit' | 'drive';

export interface Member {
  id: string;
  name: string;
  color: string;
  face: number;
  role: 'owner' | 'editor' | 'viewer';
}

export interface Place {
  id: string;
  name: string;
  address: string;
  lng: number;
  lat: number;
  category: PlaceCategory;
  startTime: string;
  duration: number; // minutes
  ticket: number; // yuan per person, 0 = free
  note: string;
  photo?: string; // builtin pixel scene id or data URL
}

export interface JournalEntry {
  title: string;
  body: string;
  mood: Mood;
  photos: string[];
  stickers: string[];
  updatedAt: string;
}

export interface Day {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  places: Place[];
  journal: JournalEntry;
}

export interface Expense {
  id: string;
  title: string;
  amountCents: number;
  category: ExpenseCategory;
  payerId: string;
  participants: string[];
  splitMode: SplitMode;
  shares: Record<string, number>; // memberId -> cents
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: string;
}

export interface PackingItem {
  id: string;
  category: string;
  name: string;
  quantity?: string;
  reason?: string;
  checked: boolean;
  custom?: boolean;
}

export interface PackingProfile {
  activities: string[];
  luggage: '轻装' | '常规' | '大箱';
}

export interface ActivityLog {
  id: string;
  memberId: string;
  text: string;
  time: string; // ISO
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  cityCode: string;
  center: { lng: number; lat: number };
  startDate: string;
  endDate: string;
  budgetCents: number;
  cover: CoverTheme;
  inviteCode: string;
  members: Member[];
  days: Day[];
  expenses: Expense[];
  packing: PackingItem[];
  packingProfile: PackingProfile;
  activities: ActivityLog[];
  createdAt: string;
}

export interface WeatherDay {
  date: string;
  code: number;
  type: 'sun' | 'cloud' | 'rain' | 'storm' | 'snow' | 'fog';
  label: string;
  tmax: number;
  tmin: number;
  rain: number;
  wind: number;
  uv: number;
}

export interface WeatherState {
  status: 'idle' | 'loading' | 'ok' | 'error';
  days: Record<string, WeatherDay>;
  current?: { temp: number; code: number; wind: number };
  source: 'open-meteo' | 'demo' | 'none';
  message?: string;
}

export interface AISettings {
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface AppData {
  version: number;
  trips: Trip[];
  activeTripId: string;
  currentMemberId: string;
  settings: AISettings;
}

export interface ShareOptions {
  cover: boolean;
  map: boolean;
  itinerary: boolean;
  weather: boolean;
  packing: boolean;
  ledger: boolean;
  journal: boolean;
  tips: boolean;
  template: 'card' | 'long';
}

export interface ToastMessage {
  id: number;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface CityPreset {
  name: string;
  code: string;
  center: { lng: number; lat: number };
  latin: string;
  tagline: string;
  food: string;
  spots: Array<{
    name: string;
    address: string;
    lng: number;
    lat: number;
    category: PlaceCategory;
    duration: number;
    ticket: number;
    note: string;
  }>;
}
