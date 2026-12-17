import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type {
  AppData,
  AISettings,
  Day,
  Expense,
  JournalEntry,
  PackingItem,
  Place,
  TabKey,
  ToastMessage,
  TransportMode,
  Trip,
  WeatherState,
} from './types';
import { loadData, resetData, saveData, uid } from './lib/storage';
import { eachDate, formatShort, todayStr } from './lib/date';
import { fetchWeather, demoWeatherState, weatherForDate } from './lib/weather';
import { yuan } from './lib/money';
import type { OptimizeResult } from './lib/geo';
import type { Tip, ChatReply } from './lib/assistant';
import {
  createTripRemote,
  fetchMyTrips,
  fetchTripRemote,
  getCloud,
  isCloudConfigured,
  joinTripByCode,
  pushTripRemote,
  setInviteRoleRemote,
  subscribeTrip,
  uploadTripPhoto,
  type CloudTripBundle,
  type CloudTripRow,
  type InviteRole,
  type TripRole,
} from './lib/cloud';
import { createSampleData } from './data/sample';
import { BrandMark, PixelAvatar, PixelCat, WeatherIcon } from './components/Atoms';
import { PixelIcon, type IconName } from './components/PixelIcon';
import { TripPage } from './pages/TripPage';
import { PlanPage } from './pages/PlanPage';
import { MapPage } from './pages/MapPage';
import { JournalPage } from './pages/JournalPage';
import { LedgerPage } from './pages/LedgerPage';
import { PackingPage } from './pages/PackingPage';
import { SharePage } from './pages/SharePage';
import { AiDrawer } from './components/AiDrawer';
import { SettingsModal } from './components/SettingsModal';
import { CollaborateModal } from './components/CollaborateModal';
import { JoinModal } from './components/JoinModal';
import { TripFormModal, type TripFormInput } from './components/TripFormModal';

const TABS: Array<{ key: TabKey; label: string; icon: IconName; color: string; short: string }> = [
  { key: 'trip', label: '旅程', icon: 'book', color: '#E86A5A', short: '旅程' },
  { key: 'plan', label: '行程', icon: 'calendar', color: '#7FA88B', short: '行程' },
  { key: 'map', label: '地图', icon: 'map', color: '#7FB5D6', short: '地图' },
  { key: 'journal', label: '手帐', icon: 'edit', color: '#E3B34F', short: '手帐' },
  { key: 'ledger', label: '账本', icon: 'wallet', color: '#9C8FC4', short: '账本' },
  { key: 'packing', label: '行李', icon: 'suitcase', color: '#D48B4A', short: '行李' },
  { key: 'share', label: '分享', icon: 'share', color: '#E58FA6', short: '分享' },
];

const MOBILE_MAIN: TabKey[] = ['trip', 'plan', 'journal', 'ledger'];
const MOBILE_MORE: TabKey[] = ['map', 'packing', 'share'];

const EMPTY_WEATHER: WeatherState = { status: 'idle', days: {}, source: 'none' };
const MEMBER_COLORS = ['#E86A5A', '#7FA88B', '#7FB5D6', '#E3B34F', '#9C8FC4', '#E58FA6', '#D48B4A'];

type CloudStatus = 'local' | 'connecting' | 'online' | 'error';
type SyncState = 'idle' | 'saving' | 'saved' | 'error';

function emptyJournal(): JournalEntry {
  return { title: '', body: '', mood: '平静', photos: [], stickers: [], updatedAt: new Date().toISOString() };
}

function randomInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function readJoinCodeFromHash(): string | null {
  const m = window.location.hash.match(/[#&?]join=([A-Za-z0-9]+)/);
  return m ? m[1].toUpperCase() : null;
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData());
  const dataRef = useRef(data);
  const commitData = useCallback((updater: (prev: AppData) => AppData) => {
    const next = updater(dataRef.current);
    dataRef.current = next;
    setData(next);
  }, []);

  const [tab, setTab] = useState<TabKey>('trip');
  const [activeDayId, setActiveDayId] = useState<string>(() => {
    const d = dataRef.current;
    return d.trips.find((t) => t.id === d.activeTripId)?.days[0]?.id || '';
  });
  const [transportMode, setTransportMode] = useState<TransportMode>('transit');
  const [weather, setWeather] = useState<WeatherState>(EMPTY_WEATHER);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [tripForm, setTripForm] = useState<{ open: boolean; mode: 'new' | 'edit' }>({ open: false, mode: 'new' });
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  // ---------- Cloud (Supabase) state ----------
  const [cloudState, setCloudState] = useState<CloudStatus>(() => (isCloudConfigured() ? 'connecting' : 'local'));
  const cloudStateRef = useRef<CloudStatus>(cloudState);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [inviteRoles, setInviteRoles] = useState<Record<string, InviteRole>>({});
  const [onlineMembers, setOnlineMembers] = useState<string[]>([]);
  const [joinRequest, setJoinRequest] = useState<{ code: string } | null>(null);
  const [pendingJoinCode, setPendingJoinCode] = useState<string | null>(() => readJoinCodeFromHash());

  const revRef = useRef<Record<string, number>>({});
  const membershipRef = useRef<Record<string, { memberId: string; role: TripRole }>>({});
  const pendingTripRef = useRef<Record<string, Trip>>({});
  const pushTimerRef = useRef<Record<string, number>>({});
  const pushingRef = useRef<Record<string, boolean>>({});
  const againRef = useRef<Record<string, boolean>>({});
  const retryRef = useRef<Record<string, number>>({});
  const deferredRemoteRef = useRef<Record<string, CloudTripRow>>({});

  const trip = data.trips.find((t) => t.id === data.activeTripId) || data.trips[0];
  const activeDay = trip.days.find((d) => d.id === activeDayId) || trip.days[0];
  const activeDayWeather = activeDay ? weatherForDate(weather, activeDay.date, trip.cityCode) : null;
  const currentMember = trip.members.find((m) => m.id === data.currentMemberId) || trip.members[0];
  const readOnly = cloudState === 'online' && membershipRef.current[trip.id]?.role === 'viewer';

  // Persist a local cache with a short debounce so typing in the journal stays smooth.
  useEffect(() => {
    const timer = window.setTimeout(() => saveData(data), 120);
    return () => window.clearTimeout(timer);
  }, [data]);

  // Keep day/member pointers valid after switching or editing trips.
  useEffect(() => {
    if (!trip.days.some((d) => d.id === activeDayId)) setActiveDayId(trip.days[0]?.id || '');
  }, [trip.id, trip.days, activeDayId]);

  useEffect(() => {
    if (trip.members.length && !trip.members.some((m) => m.id === data.currentMemberId)) {
      commitData((prev) => ({ ...prev, currentMemberId: trip.members[0].id }));
    }
  }, [trip.id, trip.members, data.currentMemberId, commitData]);

  // Weather follows the active destination.
  useEffect(() => {
    const ctrl = new AbortController();
    setWeather({ status: 'loading', days: {}, source: 'none' });
    fetchWeather(trip.center, ctrl.signal)
      .then((res) => setWeather(res))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const demo = demoWeatherState(trip.cityCode);
        setWeather({ ...demo, message: '实时天气暂时没连上，先用演示数据' });
      });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id, trip.center.lat, trip.center.lng, trip.cityCode]);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.actionLabel ? 6500 : 3400;
    const timer = window.setTimeout(() => setToast((cur) => (cur && cur.id === toast.id ? null : cur)), ms);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback((text: string, actionLabel?: string, onAction?: () => void) => {
    setToast({ id: Date.now() + Math.random(), text, actionLabel, onAction });
  }, []);

  // 仅查看成员做写操作时，统一给出明确提示，避免页面误显示「已保存」之类的话
  const guardToast = useCallback(
    (text: string) => {
      const activeId = dataRef.current.activeTripId;
      const viewer = cloudStateRef.current === 'online' && membershipRef.current[activeId]?.role === 'viewer';
      showToast(viewer ? '你在这段旅程里是「仅查看」权限，只能看不能改' : text);
    },
    [showToast],
  );

  // ---------- Cloud sync core ----------
  const setCloud = (status: CloudStatus) => {
    cloudStateRef.current = status;
    setCloudState(status);
  };

  const handleRemoteRowRef = useRef<(row: CloudTripRow) => void>(() => {});
  handleRemoteRowRef.current = (row: CloudTripRow) => {
    const localRev = revRef.current[row.id] ?? 0;
    if (row.rev <= localRev) return;
    if (pushingRef.current[row.id] || pendingTripRef.current[row.id]) {
      deferredRemoteRef.current[row.id] = row;
      return;
    }
    revRef.current[row.id] = row.rev;
    setInviteRoles((prev) => ({ ...prev, [row.id]: row.invite_role }));
    commitData((prev) => ({
      ...prev,
      trips: prev.trips.some((t) => t.id === row.id)
        ? prev.trips.map((t) => (t.id === row.id ? row.data : t))
        : [...prev.trips, row.data],
    }));
  };

  const applyCloudTrips = (bundles: CloudTripBundle[]) => {
    bundles.forEach((b) => {
      revRef.current[b.trip.id] = b.rev;
      membershipRef.current[b.trip.id] = { memberId: b.memberId, role: b.role };
    });
    setInviteRoles((prev) => {
      const next = { ...prev };
      bundles.forEach((b) => {
        next[b.trip.id] = b.inviteRole;
      });
      return next;
    });
    commitData((prev) => {
      const trips = bundles.map((b) => b.trip);
      if (!trips.length) return prev;
      const active = trips.find((t) => t.id === prev.activeTripId) || trips[0];
      const mine = membershipRef.current[active.id]?.memberId;
      const currentMemberId =
        mine && active.members.some((m) => m.id === mine)
          ? mine
          : active.members.some((m) => m.id === prev.currentMemberId)
            ? prev.currentMemberId
            : active.members[0]?.id || '';
      return { ...prev, trips, activeTripId: active.id, currentMemberId };
    });
  };

  const queueCloudPush = (next: Trip) => {
    if (cloudStateRef.current !== 'online') return;
    pendingTripRef.current[next.id] = next;
    const timer = pushTimerRef.current[next.id];
    if (timer) window.clearTimeout(timer);
    setSyncState('saving');
    pushTimerRef.current[next.id] = window.setTimeout(() => {
      delete pushTimerRef.current[next.id];
      void flushRef.current(next.id);
    }, 420);
  };

  const flushRef = useRef<(tripId: string) => Promise<void>>(async () => {});
  flushRef.current = async (tripId: string) => {
    if (cloudStateRef.current !== 'online') return;
    if (pushingRef.current[tripId]) {
      againRef.current[tripId] = true;
      return;
    }
    const nextTrip = pendingTripRef.current[tripId];
    if (!nextTrip) return;
    delete pendingTripRef.current[tripId];
    pushingRef.current[tripId] = true;
    setSyncState('saving');
    let retryDelay = 0;
    const baseRev = revRef.current[tripId] ?? 0;

    try {
      const res = await pushTripRemote(nextTrip, baseRev);
      if (res.ok && res.rev) {
        revRef.current[tripId] = res.rev;
        retryRef.current[tripId] = 0;
        setSyncState('saved');
      } else if (res.latest) {
        // 冲突：另一位旅伴已经先写入了新版本，以云端为准
        const latest = res.latest;
        retryRef.current[tripId] = 0;
        revRef.current[tripId] = latest.rev;
        setInviteRoles((prev) => ({ ...prev, [latest.id]: latest.invite_role }));
        commitData((prev) => ({
          ...prev,
          trips: prev.trips.map((t) => (t.id === latest.id ? latest.data : t)),
        }));
        showToast('另一位旅伴刚刚更新了这份手帐，已同步到最新版本');
      } else {
        // 记录可能还在写入中，稍后重试
        const tries = (retryRef.current[tripId] ?? 0) + 1;
        retryRef.current[tripId] = tries;
        if (tries <= 3) {
          pendingTripRef.current[tripId] = nextTrip;
          retryDelay = 1200;
        } else {
          setSyncState('error');
        }
      }
    } catch (err) {
      console.warn('PixelTrip: 云端保存失败', err);
      const tries = (retryRef.current[tripId] ?? 0) + 1;
      retryRef.current[tripId] = tries;
      pendingTripRef.current[tripId] = nextTrip;
      setSyncState('error');
      if (tries === 1) showToast('云端保存失败，改动先存在本机，稍后自动重试');
      if (tries <= 4) retryDelay = 3000 * tries;
    } finally {
      pushingRef.current[tripId] = false;
      const deferred = deferredRemoteRef.current[tripId];
      if (deferred) {
        delete deferredRemoteRef.current[tripId];
        if ((revRef.current[tripId] ?? 0) < deferred.rev) handleRemoteRowRef.current(deferred);
      }
      const needMore = Boolean(pendingTripRef.current[tripId]) || againRef.current[tripId];
      againRef.current[tripId] = false;
      if (needMore && cloudStateRef.current === 'online') {
        pushTimerRef.current[tripId] = window.setTimeout(() => {
          delete pushTimerRef.current[tripId];
          void flushRef.current(tripId);
        }, retryDelay || 260);
      }
    }
  };

  const mutateTrip = useCallback(
    (updater: (t: Trip) => Trip, activityText?: string, memberId?: string) => {
      const prev = dataRef.current;
      const activeId = prev.activeTripId;
      const existing = prev.trips.find((t) => t.id === activeId);
      if (!existing) return;
      if (cloudStateRef.current === 'online' && membershipRef.current[activeId]?.role === 'viewer') {
        showToast('你在这段旅程里是「仅查看」权限，不能修改内容');
        return;
      }
      let next = updater(existing);
      if (activityText) {
        next = {
          ...next,
          activities: [
            {
              id: uid('act'),
              memberId: memberId || prev.currentMemberId,
              text: activityText,
              time: new Date().toISOString(),
            },
            ...next.activities,
          ].slice(0, 80),
        };
      }
      commitData((p) => ({ ...p, trips: p.trips.map((t) => (t.id === activeId ? next : t)) }));
      queueCloudPush(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commitData, showToast],
  );

  const bootstrapCloud = async () => {
    if (!isCloudConfigured()) return;
    try {
      setCloud('connecting');
      const cloud = await getCloud();
      let bundles = await fetchMyTrips();
      const migrateKey = `pixeltrip_cloud_migrated_${cloud.userId}`;
      const joiningByLink = Boolean(readJoinCodeFromHash());
      if (!bundles.length && !localStorage.getItem(migrateKey) && !joiningByLink) {
        // 第一次接入云端：把本机的旅程搬上去（换新 id / 邀请码，避免和别人撞）
        const uploaded: CloudTripBundle[] = [];
        for (const localTrip of dataRef.current.trips) {
          const fresh: Trip = { ...localTrip, id: uid('trip'), inviteCode: randomInviteCode() };
          const ownerMemberId = fresh.members[0]?.id || '';
          const res = await createTripRemote(fresh, ownerMemberId);
          uploaded.push({
            trip: res.trip,
            rev: res.rev,
            inviteRole: 'editor',
            memberId: ownerMemberId,
            role: 'owner',
            ownerId: cloud.userId,
          });
        }
        bundles = uploaded;
      }
      if (bundles.length) localStorage.setItem(migrateKey, '1');
      setCloud('online');
      setSyncState('saved');
      applyCloudTrips(bundles);
      showToast(bundles.length ? `已连接云端，${bundles.length} 段旅程实时同步中` : '已连接云端，点右上角「＋」新建旅程吧');
    } catch (err) {
      console.warn('PixelTrip: 云端连接失败，使用本地模式', err);
      const msg = err instanceof Error ? err.message : '';
      setCloud('error');
      showToast(
        /anonymous/i.test(msg)
          ? '云端连接失败：请在 Supabase 开启 Anonymous Sign-ins 后刷新'
          : '云端连接失败，已切回本地模式',
      );
    }
  };

  useEffect(() => {
    void bootstrapCloud();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 页面已经打开时，再点开邀请链接（只改 hash）也能响应
  useEffect(() => {
    const onHashChange = () => {
      const code = readJoinCodeFromHash();
      if (code) setPendingJoinCode(code);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // 处理邀请链接 #join=邀请码
  useEffect(() => {
    if (!pendingJoinCode) return;
    const clearHash = () => {
      if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search);
    };
    if (cloudState === 'online') {
      setJoinRequest({ code: pendingJoinCode });
      setPendingJoinCode(null);
      clearHash();
    } else if (cloudState === 'error') {
      showToast('邀请链接需要连接云端，当前云端暂时不可用');
      setPendingJoinCode(null);
      clearHash();
    } else if (cloudState === 'local') {
      showToast('当前是本地演示模式，配置 Supabase 后邀请链接才能加入旅程');
      setPendingJoinCode(null);
      clearHash();
    }
  }, [pendingJoinCode, cloudState, showToast]);

  // 订阅当前旅程的实时更新与在线状态
  useEffect(() => {
    if (cloudState !== 'online') return;
    const tripId = trip.id;
    const mine = membershipRef.current[tripId];
    if (!mine) return;
    const me = trip.members.find((m) => m.id === mine.memberId);
    setOnlineMembers([]);
    const unsub = subscribeTrip(
      tripId,
      { memberId: mine.memberId, name: me?.name || '旅伴' },
      {
        onTrip: (row) => handleRemoteRowRef.current(row),
        onPresence: (ids) => setOnlineMembers(ids),
      },
    );
    fetchTripRemote(tripId)
      .then((row) => {
        if (row) handleRemoteRowRef.current(row);
      })
      .catch(() => {});
    return () => {
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudState, trip.id]);

  const dayNumber = (dayId: string) => trip.days.findIndex((d) => d.id === dayId) + 1;

  // ---------- Trip switching / creating / editing ----------
  const switchTrip = (id: string) => {
    const next = dataRef.current.trips.find((t) => t.id === id);
    if (!next) return;
    commitData((prev) => ({
      ...prev,
      activeTripId: id,
      currentMemberId: next.members.some((m) => m.id === prev.currentMemberId) ? prev.currentMemberId : next.members[0].id,
    }));
    setActiveDayId(next.days[0]?.id || '');
    setTab('trip');
  };

  const createTrip = (input: TripFormInput) => {
    const now = new Date().toISOString();
    const dates = eachDate(input.startDate, input.endDate);
    const newTrip: Trip = {
      id: uid('trip'),
      title: input.title,
      destination: input.destination,
      cityCode: input.cityCode,
      center: input.center,
      startDate: input.startDate,
      endDate: input.endDate,
      budgetCents: input.budgetCents,
      cover: input.cover,
      inviteCode: randomInviteCode(),
      members: input.members,
      days: dates.map((date, i) => ({
        id: uid('day'),
        date,
        title: i === 0 ? '抵达日 · 慢慢开始' : i === dates.length - 1 ? '返程日 · 把回忆装好' : `自由探索 · Day ${i + 1}`,
        places: [],
        journal: emptyJournal(),
      })),
      expenses: [],
      packing: [],
      packingProfile: { activities: ['Citywalk', '美食', '拍照'], luggage: '常规' },
      activities: [
        {
          id: uid('act'),
          memberId: input.members[0]?.id || '',
          text: `创建了旅程「${input.title}」`,
          time: now,
        },
      ],
      createdAt: now,
    };
    const ownerMemberId = newTrip.members[0]?.id || '';
    const online = cloudStateRef.current === 'online';
    if (online) {
      revRef.current[newTrip.id] = 1;
      membershipRef.current[newTrip.id] = { memberId: ownerMemberId, role: 'owner' };
      setInviteRoles((prev) => ({ ...prev, [newTrip.id]: 'editor' }));
    }
    commitData((prev) => ({
      ...prev,
      trips: [...prev.trips, newTrip],
      activeTripId: newTrip.id,
      currentMemberId: ownerMemberId,
    }));
    setActiveDayId(newTrip.days[0]?.id || '');
    setTab('trip');
    if (online) {
      createTripRemote(newTrip, ownerMemberId)
        .then((res) => {
          if (res.rev > (revRef.current[newTrip.id] ?? 0)) revRef.current[newTrip.id] = res.rev;
          if (res.trip.inviteCode !== newTrip.inviteCode) {
            commitData((prev) => ({
              ...prev,
              trips: prev.trips.map((t) => (t.id === newTrip.id ? { ...t, inviteCode: res.trip.inviteCode } : t)),
            }));
          }
          setSyncState('saved');
        })
        .catch((err) => {
          console.warn('PixelTrip: 新旅程上传云端失败', err);
          showToast('新旅程先存在本机，上传云端失败了，稍后请再试一次');
        });
    }
  };

  const editTrip = (input: TripFormInput) => {
    mutateTrip((t) => {
      const dates = eachDate(input.startDate, input.endDate);
      const oldDateIndex = new Map(t.days.map((d, i) => [d.date, i]));
      const days = dates.map((date, i) => {
        const old = t.days[i];
        if (old) return { ...old, date };
        return { id: uid('day'), date, title: `自由探索 · Day ${i + 1}`, places: [], journal: emptyJournal() };
      });
      const expenses = t.expenses
        .filter((e) => (oldDateIndex.get(e.date) ?? -1) >= 0 && (oldDateIndex.get(e.date) as number) < dates.length)
        .map((e) => ({ ...e, date: dates[oldDateIndex.get(e.date) as number] }));
      const keptIds = new Set(input.members.map((m) => m.id));
      const removable = t.members.filter(
        (old) =>
          !keptIds.has(old.id) &&
          old.id !== dataRef.current.currentMemberId &&
          !t.expenses.some((e) => e.payerId === old.id || e.participants.includes(old.id)),
      );
      const removableIds = new Set(removable.map((m) => m.id));
      const members = [
        ...input.members.map((m) => {
          const old = t.members.find((o) => o.id === m.id);
          return { ...m, color: old?.color || m.color, face: old?.face ?? m.face };
        }),
        ...t.members.filter((m) => removableIds.has(m.id)),
      ];
      return {
        ...t,
        title: input.title,
        destination: input.destination,
        cityCode: input.cityCode,
        center: input.center,
        startDate: input.startDate,
        endDate: input.endDate,
        budgetCents: input.budgetCents,
        cover: input.cover,
        members,
        days,
        expenses,
      };
    });
  };

  // ---------- Plan handlers ----------
  const addPlace = (dayId: string, place: Place) => {
    mutateTrip(
      (t) => ({
        ...t,
        days: t.days.map((d) => (d.id === dayId ? { ...d, places: [...d.places, place] } : d)),
      }),
      `在 Day ${dayNumber(dayId)} 添加了「${place.name}」`,
    );
  };

  const updatePlace = (dayId: string, place: Place) => {
    mutateTrip(
      (t) => ({
        ...t,
        days: t.days.map((d) => (d.id === dayId ? { ...d, places: d.places.map((p) => (p.id === place.id ? place : p)) } : d)),
      }),
      `更新了 Day ${dayNumber(dayId)} 的「${place.name}」`,
    );
  };

  const deletePlace = (dayId: string, placeId: string) => {
    const p = activeDay.places.find((x) => x.id === placeId);
    mutateTrip(
      (t) => ({
        ...t,
        days: t.days.map((d) => (d.id === dayId ? { ...d, places: d.places.filter((x) => x.id !== placeId) } : d)),
      }),
      p ? `移除了 Day ${dayNumber(dayId)} 的「${p.name}」` : undefined,
    );
  };

  const reorderPlaces = (dayId: string, places: Place[], activity?: string) => {
    mutateTrip(
      (t) => ({
        ...t,
        days: t.days.map((d) => (d.id === dayId ? { ...d, places } : d)),
      }),
      activity,
    );
  };

  const applySort = (dayId: string, result: OptimizeResult) => {
    const prevDay = trip.days.find((d) => d.id === dayId);
    if (!prevDay) return;
    const previousPlaces = prevDay.places;
    const newPlaces = result.order.map((p) => ({ ...p, startTime: result.times[p.id] || p.startTime }));
    mutateTrip(
      (t) => ({
        ...t,
        days: t.days.map((d) => (d.id === dayId ? { ...d, places: newPlaces } : d)),
      }),
      `用 AI 顺路排序优化了 Day ${dayNumber(dayId)} 的路线`,
    );
    showToast(`已应用新顺序：${result.reason}`, '撤销', () => {
      mutateTrip(
        (t) => ({
          ...t,
          days: t.days.map((d) => (d.id === dayId ? { ...d, places: previousPlaces } : d)),
        }),
        `撤销了 Day ${dayNumber(dayId)} 的路线排序`,
      );
      showToast('已恢复原来的顺序');
    });
  };

  const renameDay = (dayId: string, title: string) => {
    mutateTrip((t) => ({
      ...t,
      days: t.days.map((d) => (d.id === dayId ? { ...d, title } : d)),
    }));
  };

  const saveTips = (dayId: string, tips: Tip[]) => {
    const d = trip.days.find((x) => x.id === dayId);
    if (!d) return;
    const block = `\n\n[橘皮小贴士 · ${formatShort(d.date)}]\n${tips.map((t) => `· ${t.category}｜${t.text}`).join('\n')}`;
    mutateTrip(
      (t) => ({
        ...t,
        days: t.days.map((x) =>
          x.id === dayId
            ? { ...x, journal: { ...x.journal, body: `${x.journal.body.trimEnd()}${block}`, updatedAt: new Date().toISOString() } }
            : x,
        ),
      }),
      `把橘皮的小贴士贴进了 Day ${dayNumber(dayId)} 手帐`,
    );
  };

  // ---------- Journal ----------
  const updateJournal = (dayId: string, patch: Partial<JournalEntry>, activity?: string) => {
    mutateTrip(
      (t) => ({
        ...t,
        days: t.days.map((d) =>
          d.id === dayId ? { ...d, journal: { ...d.journal, ...patch, updatedAt: new Date().toISOString() } } : d,
        ),
      }),
      activity,
    );
  };

  // ---------- Ledger ----------
  const saveExpense = (expense: Expense, isNew: boolean) => {
    mutateTrip(
      (t) => ({
        ...t,
        expenses: isNew ? [...t.expenses, expense] : t.expenses.map((e) => (e.id === expense.id ? expense : e)),
      }),
      isNew
        ? `记了一笔「${expense.title}」${yuan(expense.amountCents)}`
        : `修改了账目「${expense.title}」`,
    );
  };

  const deleteExpense = (id: string) => {
    const exp = trip.expenses.find((e) => e.id === id);
    mutateTrip(
      (t) => ({ ...t, expenses: t.expenses.filter((e) => e.id !== id) }),
      exp ? `删除了一笔账目「${exp.title}」` : undefined,
    );
  };

  // ---------- Packing ----------
  const updatePacking = (items: PackingItem[], activity?: string) => {
    mutateTrip((t) => ({ ...t, packing: items }), activity);
  };

  // ---------- Settings / collab / AI ----------
  const saveSettings = (settings: AISettings) => {
    commitData((prev) => ({ ...prev, settings }));
  };

  const handleResetData = () => {
    if (cloudStateRef.current === 'online') {
      const fresh = createSampleData();
      const sampleTrip: Trip = { ...fresh.trips[0], id: uid('trip'), inviteCode: randomInviteCode() };
      const ownerMemberId = sampleTrip.members[0]?.id || '';
      revRef.current[sampleTrip.id] = 1;
      membershipRef.current[sampleTrip.id] = { memberId: ownerMemberId, role: 'owner' };
      setInviteRoles((prev) => ({ ...prev, [sampleTrip.id]: 'editor' }));
      commitData((prev) => ({
        ...prev,
        trips: [...prev.trips, sampleTrip],
        activeTripId: sampleTrip.id,
        currentMemberId: ownerMemberId,
      }));
      setActiveDayId(sampleTrip.days[0]?.id || '');
      setTab('trip');
      setAiOpen(false);
      createTripRemote(sampleTrip, ownerMemberId)
        .then((res) => {
          if (res.rev > (revRef.current[sampleTrip.id] ?? 0)) revRef.current[sampleTrip.id] = res.rev;
          setSyncState('saved');
        })
        .catch((err) => {
          console.warn('PixelTrip: 示例旅程上传失败', err);
          showToast('示例旅程先存在本机，上传云端失败了');
        });
      showToast('已新建一段示例旅程，原来的旅程还留在云端');
      return;
    }
    const fresh = resetData();
    commitData(() => fresh);
    setActiveDayId(fresh.trips[0].days[0]?.id || '');
    setTab('trip');
    setAiOpen(false);
  };

  const switchMember = (id: string) => {
    commitData((prev) => ({ ...prev, currentMemberId: id }));
  };

  const handleJoin = async (name: string): Promise<string | null> => {
    const code = joinRequest?.code;
    if (!code) return '邀请码缺失';
    try {
      const membersCount = dataRef.current.trips.reduce((max, t) => Math.max(max, t.members.length), 0);
      const profile = {
        name: name.trim() || '新旅伴',
        color: MEMBER_COLORS[membersCount % MEMBER_COLORS.length],
        face: Math.floor(Math.random() * 8),
        memberId: uid('m'),
      };
      const res = await joinTripByCode(code, profile);
      revRef.current[res.trip.id] = res.rev;
      membershipRef.current[res.trip.id] = { memberId: res.memberId, role: res.role };
      setInviteRoles((prev) => ({ ...prev, [res.trip.id]: res.inviteRole }));
      commitData((prev) => {
        const exists = prev.trips.some((t) => t.id === res.trip.id);
        const syncedOthers = prev.trips.filter((t) => t.id !== res.trip.id && Boolean(membershipRef.current[t.id]));
        return {
          ...prev,
          trips: exists
            ? prev.trips.map((t) => (t.id === res.trip.id ? res.trip : t))
            : [...syncedOthers, res.trip],
          activeTripId: res.trip.id,
          currentMemberId: res.memberId,
        };
      });
      setActiveDayId(res.trip.days[0]?.id || '');
      setTab('trip');
      setJoinRequest(null);
      setSyncState('saved');
      showToast(
        res.already
          ? `你已经在「${res.trip.title}」里了，已切换过去`
          : res.role === 'viewer'
            ? `已加入「${res.trip.title}」，本次是仅查看权限`
            : `已加入「${res.trip.title}」，可以一起编辑了`,
      );
      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('INVITE_NOT_FOUND')) return '邀请码不存在或已失效，请确认链接是否完整';
      if (msg.includes('NOT_AUTHENTICATED')) return '登录状态失效了，请刷新页面重试';
      console.warn('PixelTrip: 加入旅程失败', err);
      return '加入失败，请检查网络后重试';
    }
  };

  const changeInviteRole = async (role: InviteRole) => {
    const tripId = trip.id;
    const prev = inviteRoles[tripId] || 'editor';
    if (prev === role) return;
    if (cloudStateRef.current !== 'online') {
      setInviteRoles((p) => ({ ...p, [tripId]: role }));
      showToast(role === 'viewer' ? '已设为仅查看（本地演示）' : '已设为可编辑（本地演示）');
      return;
    }
    setInviteRoles((p) => ({ ...p, [tripId]: role }));
    try {
      const saved = await setInviteRoleRemote(tripId, role);
      setInviteRoles((p) => ({ ...p, [tripId]: saved }));
      showToast(saved === 'viewer' ? '之后打开链接的朋友只能查看，不能修改' : '之后打开链接的朋友可以一起编辑');
    } catch (err) {
      console.warn('PixelTrip: 修改邀请权限失败', err);
      setInviteRoles((p) => ({ ...p, [tripId]: prev }));
      showToast('权限修改失败，请稍后再试');
    }
  };

  const uploadPhotoForCloud = useCallback(async (dataUrl: string) => {
    return uploadTripPhoto(dataRef.current.activeTripId, dataUrl);
  }, []);

  const handleChatAction = (action: NonNullable<ChatReply['action']>) => {
    setAiOpen(false);
    if (action.type === 'fill-journal' && action.payload && activeDay) {
      updateJournal(
        activeDay.id,
        { body: action.payload },
        `让橘皮代笔了 Day ${dayNumber(activeDay.id)} 的手帐`,
      );
      setTab('journal');
      showToast('已填入手帐正文，可以继续改');
      return;
    }
    if (action.type === 'go-plan') {
      setTab('plan');
      showToast('已到行程页，点「AI 顺路排一排」就能应用');
    } else if (action.type === 'go-packing') {
      setTab('packing');
    } else if (action.type === 'go-ledger') {
      setTab('ledger');
    } else if (action.type === 'go-map') {
      setTab('map');
    }
  };

  const selectTab = (next: TabKey) => {
    setTab(next);
    setMobileMoreOpen(false);
  };

  const currentWeatherChip = useMemo(() => {
    if (weather.status === 'loading') return '正在看天气…';
    if (weather.current) {
      const info = weather.days[todayStr()];
      const label = info ? info.label : '实时';
      return `${trip.destination} ${weather.current.temp}°C · ${label}`;
    }
    const w = weatherForDate(weather, trip.startDate, trip.cityCode);
    return w ? `${trip.destination} ${w.tmax}°/${w.tmin}° ${w.label}` : `${trip.destination} · 季节参考`;
  }, [weather, trip.destination, trip.cityCode, trip.startDate]);

  const page = (() => {
    switch (tab) {
      case 'trip':
        return (
          <TripPage
            trip={trip}
            weather={weather}
            currentMemberId={data.currentMemberId}
            activeDayId={activeDayId}
            onSelectDay={setActiveDayId}
            onGo={selectTab}
            onEditTrip={() => setTripForm({ open: true, mode: 'edit' })}
            onNewTrip={() => setTripForm({ open: true, mode: 'new' })}
            onSaveTips={saveTips}
            onToast={guardToast}
          />
        );
      case 'plan':
        return (
          <PlanPage
            trip={trip}
            activeDayId={activeDayId}
            weather={weather}
            transportMode={transportMode}
            onTransportModeChange={setTransportMode}
            onSelectDay={setActiveDayId}
            onRenameDay={renameDay}
            onAddPlace={addPlace}
            onUpdatePlace={updatePlace}
            onDeletePlace={deletePlace}
            onReorder={reorderPlaces}
            onApplySort={applySort}
            onToast={guardToast}
          />
        );
      case 'map':
        return (
          <MapPage
            trip={trip}
            transportMode={transportMode}
            onTransportModeChange={setTransportMode}
            onToast={(text) => showToast(text)}
          />
        );
      case 'journal':
        return (
          <JournalPage
            trip={trip}
            activeDayId={activeDayId}
            weather={weather}
            currentMemberId={data.currentMemberId}
            onSelectDay={setActiveDayId}
            onUpdateJournal={updateJournal}
            onUploadPhoto={isCloudConfigured() ? uploadPhotoForCloud : undefined}
            onToast={guardToast}
          />
        );
      case 'ledger':
        return (
          <LedgerPage
            trip={trip}
            currentMemberId={data.currentMemberId}
            onSaveExpense={saveExpense}
            onDeleteExpense={deleteExpense}
            onToast={guardToast}
          />
        );
      case 'packing':
        return <PackingPage trip={trip} onUpdatePacking={updatePacking} onToast={guardToast} />;
      case 'share':
        return <SharePage trip={trip} weather={weather} onToast={(text) => showToast(text)} />;
      default:
        return null;
    }
  })();

  const activeTabMeta = TABS.find((t) => t.key === tab) || TABS[0];
  const moreActive = MOBILE_MORE.includes(tab);

  const footerStatus =
    cloudState === 'online'
      ? `${
          syncState === 'saving'
            ? '云端同步中…'
            : syncState === 'error'
              ? '云端保存失败，已先存本机'
              : '云端已同步 · 实时协作'
        } · 天气 Open-Meteo · 导航跳转高德`
      : cloudState === 'connecting'
        ? '正在连接云端…'
        : cloudState === 'error'
          ? '云端未连接 · 当前保存在本机 · 天气 Open-Meteo'
          : '天气 Open-Meteo · 地图为经纬度像素示意 · 导航跳转高德';

  return (
    <div className={`app-shell ${aiOpen ? 'ai-open' : ''}`}>
      <header className="topbar">
        <BrandMark />
        <div className="trip-switch">
          <span className="trip-switch-label">当前旅程</span>
          <div className="trip-select-wrap">
            <select value={trip.id} onChange={(e) => switchTrip(e.target.value)} aria-label="切换旅程">
              {data.trips.map((t) => (
                <option value={t.id} key={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            <PixelIcon name="chevronDown" size={13} />
          </div>
          <button className="icon-btn new-trip-btn" onClick={() => setTripForm({ open: true, mode: 'new' })} aria-label="新建旅程" title="新建旅程">
            <PixelIcon name="plus" size={16} />
          </button>
        </div>

        <div className="topbar-actions">
          <span className={`weather-chip ${weather.source === 'open-meteo' ? 'live' : ''}`} title={weather.message || '来自 Open-Meteo 的天气'}>
            {weather.current ? (
              <WeatherIcon type={weatherInfoType(weather.current.code)} size={18} />
            ) : (
              <PixelIcon name="sun" size={18} />
            )}
            <span>{currentWeatherChip}</span>
          </span>
          <div className="avatar-stack" title={trip.members.map((m) => m.name).join('、')}>
            {trip.members.slice(0, 3).map((m) => (
              <span key={m.id} className={m.id === data.currentMemberId ? 'is-current' : ''}>
                <PixelAvatar member={m} size={30} />
              </span>
            ))}
            {trip.members.length > 3 && <i>+{trip.members.length - 3}</i>}
          </div>
          {readOnly && (
            <span className="readonly-chip" title="你在这段旅程里是仅查看权限">
              <PixelIcon name="eye" size={13} /> 仅查看
            </span>
          )}
          <button className="pixel-btn small collab-btn" onClick={() => setCollabOpen(true)}>
            <PixelIcon name="users" size={15} /> <span>一起编辑</span>
          </button>
          <button className="icon-btn settings-btn" onClick={() => setSettingsOpen(true)} aria-label="设置" title="设置">
            <PixelIcon name="settings" size={18} />
          </button>
        </div>
      </header>

      <main className="notebook-shell">
        <nav className="notebook-tabs" aria-label="手帐分区">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`notebook-tab ${tab === t.key ? 'active' : ''}`}
              style={{ '--tab-color': t.color } as CSSProperties}
              onClick={() => selectTab(t.key)}
              aria-current={tab === t.key ? 'page' : undefined}
            >
              <PixelIcon name={t.icon} size={17} />
              <span>{t.label}</span>
              {t.key === 'packing' && trip.packing.length > 0 && (
                <i className="tab-badge">{trip.packing.filter((p) => !p.checked).length}</i>
              )}
            </button>
          ))}
        </nav>

        <div className="book-wrap">
          <div className="book-shadow" aria-hidden="true" />
          <div className="book" data-tab={tab}>
            <div className="book-spine" aria-hidden="true" />
            {page}
          </div>
          <div className="book-ribbon" aria-hidden="true">
            <span>{activeTabMeta.label}</span>
          </div>
        </div>

        <footer className="desk-footer">
          <span>PixelTrip · 把旅程贴进手帐里</span>
          <span>{footerStatus}</span>
        </footer>
      </main>

      <nav className="mobile-nav" aria-label="移动端导航">
        {MOBILE_MAIN.map((key) => {
          const t = TABS.find((x) => x.key === key)!;
          return (
            <button key={key} className={tab === key ? 'active' : ''} onClick={() => selectTab(key)}>
              <PixelIcon name={t.icon} size={19} />
              <span>{t.short}</span>
            </button>
          );
        })}
        <button className={moreActive ? 'active' : ''} onClick={() => setMobileMoreOpen(true)}>
          <PixelIcon name="map" size={19} />
          <span>更多</span>
        </button>
      </nav>

      <button
        className={`cat-fab ${aiOpen ? 'hidden' : ''}`}
        onClick={() => setAiOpen(true)}
        aria-label="打开橘皮 AI 旅伴"
      >
        <span className="cat-fab-label">问橘皮</span>
        <span className="cat-fab-body">
          <PixelCat size={62} />
        </span>
      </button>

      <AiDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        trip={trip}
        day={activeDay}
        dayWeather={activeDayWeather}
        weatherState={weather}
        settings={data.settings}
        onAction={handleChatAction}
      />

      {mobileMoreOpen && (
        <div className="more-sheet-overlay" onClick={() => setMobileMoreOpen(false)}>
          <div className="more-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="more-sheet-handle" />
            <h4>更多手帐分区</h4>
            <div className="more-sheet-grid">
              {MOBILE_MORE.map((key) => {
                const t = TABS.find((x) => x.key === key)!;
                return (
                  <button key={key} onClick={() => selectTab(key)} style={{ '--tab-color': t.color } as CSSProperties}>
                    <span>
                      <PixelIcon name={t.icon} size={22} />
                    </span>
                    <b>{t.label}</b>
                    <small>{key === 'map' ? '看方位和路线' : key === 'packing' ? '一件件打勾' : '生成攻略图'}</small>
                  </button>
                );
              })}
            </div>
            <button className="pixel-btn ghost" onClick={() => setMobileMoreOpen(false)}>
              收起
            </button>
          </div>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={data.settings}
        onSave={saveSettings}
        onResetData={handleResetData}
        onToast={(text) => showToast(text)}
      />

      <CollaborateModal
        open={collabOpen}
        onClose={() => setCollabOpen(false)}
        trip={trip}
        currentMemberId={data.currentMemberId}
        cloudOnline={cloudState === 'online'}
        inviteRole={inviteRoles[trip.id] || 'editor'}
        onChangeInviteRole={(role) => void changeInviteRole(role)}
        onlineMemberIds={onlineMembers}
        onSwitchMember={switchMember}
        onToast={(text) => showToast(text)}
      />

      <JoinModal
        open={Boolean(joinRequest)}
        code={joinRequest?.code || ''}
        onClose={() => setJoinRequest(null)}
        onJoin={handleJoin}
      />

      <TripFormModal
        open={tripForm.open}
        mode={tripForm.mode}
        trip={trip}
        onClose={() => setTripForm({ open: false, mode: tripForm.mode })}
        onSubmit={(input) => {
          if (tripForm.mode === 'edit') editTrip(input);
          else createTrip(input);
        }}
        onToast={(text) => showToast(text)}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <PixelIcon name="info" size={15} />
          <span>{toast.text}</span>
          {toast.actionLabel && (
            <button
              onClick={() => {
                toast.onAction?.();
                setToast(null);
              }}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function weatherInfoType(code: number): 'sun' | 'cloud' | 'rain' | 'storm' | 'snow' | 'fog' {
  if (code === 0 || code === 1) return 'sun';
  if (code === 2 || code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
  if ([95, 96, 99].includes(code)) return 'storm';
  if (code >= 51) return 'rain';
  return 'cloud';
}
