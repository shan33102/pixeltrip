import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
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

function emptyJournal(): JournalEntry {
  return { title: '', body: '', mood: '平静', photos: [], stickers: [], updatedAt: new Date().toISOString() };
}

function randomInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData());
  const [tab, setTab] = useState<TabKey>('trip');
  const [activeDayId, setActiveDayId] = useState<string>(() => {
    const d = loadData();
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

  const trip = data.trips.find((t) => t.id === data.activeTripId) || data.trips[0];
  const activeDay = trip.days.find((d) => d.id === activeDayId) || trip.days[0];
  const activeDayWeather = activeDay ? weatherForDate(weather, activeDay.date, trip.cityCode) : null;
  const currentMember = trip.members.find((m) => m.id === data.currentMemberId) || trip.members[0];

  // Persist with a short debounce so typing in the journal stays smooth.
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
      setData((prev) => ({ ...prev, currentMemberId: trip.members[0].id }));
    }
  }, [trip.id, trip.members, data.currentMemberId]);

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

  const mutateTrip = useCallback(
    (updater: (t: Trip) => Trip, activityText?: string, memberId?: string) => {
      setData((prev) => {
        const activeId = prev.activeTripId;
        return {
          ...prev,
          trips: prev.trips.map((t) => {
            if (t.id !== activeId) return t;
            let next = updater(t);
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
            return next;
          }),
        };
      });
    },
    [],
  );

  const dayNumber = (dayId: string) => trip.days.findIndex((d) => d.id === dayId) + 1;

  // ---------- Trip switching / creating / editing ----------
  const switchTrip = (id: string) => {
    const next = data.trips.find((t) => t.id === id);
    if (!next) return;
    setData((prev) => ({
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
    setData((prev) => ({
      ...prev,
      trips: [...prev.trips, newTrip],
      activeTripId: newTrip.id,
      currentMemberId: newTrip.members[0]?.id || '',
    }));
    setActiveDayId(newTrip.days[0]?.id || '');
    setTab('trip');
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
          old.id !== data.currentMemberId &&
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
    setData((prev) => ({ ...prev, settings }));
  };

  const handleResetData = () => {
    const fresh = resetData();
    setData(fresh);
    setActiveDayId(fresh.trips[0].days[0]?.id || '');
    setTab('trip');
    setAiOpen(false);
  };

  const switchMember = (id: string) => {
    setData((prev) => ({ ...prev, currentMemberId: id }));
  };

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
            onToast={(text) => showToast(text)}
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
            onToast={showToast}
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
            onToast={(text) => showToast(text)}
          />
        );
      case 'ledger':
        return (
          <LedgerPage
            trip={trip}
            currentMemberId={data.currentMemberId}
            onSaveExpense={saveExpense}
            onDeleteExpense={deleteExpense}
            onToast={showToast}
          />
        );
      case 'packing':
        return <PackingPage trip={trip} onUpdatePacking={updatePacking} onToast={(text) => showToast(text)} />;
      case 'share':
        return <SharePage trip={trip} weather={weather} onToast={(text) => showToast(text)} />;
      default:
        return null;
    }
  })();

  const activeTabMeta = TABS.find((t) => t.key === tab) || TABS[0];
  const moreActive = MOBILE_MORE.includes(tab);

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
          <span>天气 Open-Meteo · 地图为经纬度像素示意 · 导航跳转高德</span>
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
        onSwitchMember={switchMember}
        onToast={(text) => showToast(text)}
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
