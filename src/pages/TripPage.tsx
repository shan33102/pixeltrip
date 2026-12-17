import { useEffect, useMemo, useState } from 'react';
import type { TabKey, Trip, WeatherState } from '../types';
import { getCityByCode } from '../data/cities';
import { countdownText, formatCN, formatDateRange, formatShort, weekday } from '../lib/date';
import { amapMarkerUrl, routeStats } from '../lib/geo';
import { yuan } from '../lib/money';
import { generateTips, type Tip } from '../lib/assistant';
import { seasonalClothing, weatherForDate, weatherInfo } from '../lib/weather';
import { CoverScene, MiniWeather, PixelAvatar, SectionLabel, Tape, WeatherIcon, themeOf } from '../components/Atoms';
import { PixelArt, BUILTIN_SCENES } from '../components/PixelArt';
import { PixelIcon, PLACE_CATEGORY_ICON } from '../components/PixelIcon';
import { PixelMap } from '../components/PixelMap';

const STAMPS: Record<string, string> = {
  成都: '巴适',
  重庆: '要得',
  西安: '长安',
  大理: '自在',
  长沙: '韵味',
};

interface TripPageProps {
  trip: Trip;
  weather: WeatherState;
  currentMemberId: string;
  activeDayId: string;
  onSelectDay: (dayId: string) => void;
  onGo: (tab: TabKey) => void;
  onEditTrip: () => void;
  onNewTrip: () => void;
  onSaveTips: (dayId: string, tips: Tip[]) => void;
  onToast: (text: string) => void;
}

export function TripPage({
  trip,
  weather,
  currentMemberId,
  activeDayId,
  onSelectDay,
  onGo,
  onEditTrip,
  onNewTrip,
  onSaveTips,
  onToast,
}: TripPageProps) {
  const city = getCityByCode(trip.cityCode);
  const theme = themeOf(trip.cover);
  const day = trip.days.find((d) => d.id === activeDayId) || trip.days[0];
  const [tipVariant, setTipVariant] = useState(0);
  useEffect(() => setTipVariant(0), [day?.id]);

  const dayWeather = day ? weatherForDate(weather, day.date, trip.cityCode) : null;
  const tips = useMemo(
    () => (day ? generateTips(trip, day, dayWeather, tipVariant) : []),
    [trip, day, dayWeather, tipVariant],
  );

  const allPlaces = trip.days.flatMap((d) => d.places);
  const totalSpent = trip.expenses.reduce((a, e) => a + e.amountCents, 0);
  const budgetPercent = Math.min(100, Math.round((totalSpent / Math.max(1, trip.budgetCents)) * 100));
  const journalCount = trip.days.filter((d) => d.journal.body.trim().length > 0).length;
  const cd = countdownText(trip.startDate, trip.endDate);
  const currentMember = trip.members.find((m) => m.id === currentMemberId) || trip.members[0];
  const nextDay = trip.days.find((d) => d.places.length > 0) || null;
  const nextPlace = nextDay?.places[0] || null;
  const recentJournal = [...trip.days].reverse().find((d) => d.journal.body.trim().length > 0);
  const mapStats = nextDay ? routeStats(nextDay.places, 'transit') : null;
  const todayWeather = weather.current ? weatherInfo(weather.current.code) : null;

  return (
    <>
      <div className="page left-page trip-cover-page">
        <div className="cover-card" style={{ background: theme.soft }}>
          <Tape color={theme.color} rotate={-5} width={104} style={{ top: 14, left: 24 }} />
          <div className="cover-topline">
            <span>TRAVEL JOURNAL</span>
            <span>NO. {String(trip.days.length).padStart(2, '0')}</span>
          </div>
          <div className="cover-art-wrap">
            <CoverScene themeId={trip.cover} className="cover-art" />
            <span className="cover-stamp" style={{ color: theme.deep, borderColor: theme.deep }}>
              {STAMPS[trip.destination] || '出发'}
            </span>
          </div>
          <div className="cover-body">
            <span className="cover-latin" style={{ color: theme.deep }}>
              {city.latin} · {trip.days.length}D{trip.days.length - 1}N
            </span>
            <h1>{trip.title}</h1>
            <p className="cover-tagline">{city.tagline}</p>
            <div className="cover-date">
              <PixelIcon name="calendar" size={15} />
              {formatDateRange(trip.startDate, trip.endDate)}
            </div>
          </div>
          <div className="cover-corner" style={{ background: theme.color }} />
        </div>

        <div className="countdown-strip">
          <div className="countdown-number">
            <span>{cd.label}</span>
            <strong>{String(cd.number).padStart(2, '0')}</strong>
            <em>{cd.label.includes('距离') ? '天' : cd.label.includes('进行中') ? '天' : '天'}</em>
          </div>
          <div className="countdown-info">
            <div>
              <small>出发</small>
              <b>{formatShort(trip.startDate)} {weekday(trip.startDate)}</b>
            </div>
            <div>
              <small>返程</small>
              <b>{formatShort(trip.endDate)} {weekday(trip.endDate)}</b>
            </div>
            <div>
              <small>同行</small>
              <b>{trip.members.length} 人</b>
            </div>
          </div>
        </div>

        <div className="weather-strip">
          <div className="strip-head">
            <SectionLabel>旅行天气</SectionLabel>
            <span className={`source-tag ${weather.source === 'open-meteo' ? 'live' : 'demo'}`}>
              {weather.status === 'loading' ? '更新中' : weather.source === 'open-meteo' ? '实时 · Open-Meteo' : '演示数据'}
            </span>
          </div>
          {weather.status === 'loading' ? (
            <div className="weather-loading">
              <span className="pixel-skeleton" /> <span>正在看窗外的天气…</span>
            </div>
          ) : (
            <div className="weather-days">
              {trip.days.slice(0, 4).map((d) => {
                const w = weatherForDate(weather, d.date, trip.cityCode);
                return w ? (
                  <MiniWeather key={d.id} weather={w} dateLabel={`${formatShort(d.date)} ${weekday(d.date)}`} compact />
                ) : (
                  <div className="mini-weather compact no-forecast" key={d.id}>
                    <span className="mini-weather-date">{formatShort(d.date)}</span>
                    <PixelIcon name="calendar" size={20} />
                    <span className="no-forecast-text">暂未到预报期</span>
                  </div>
                );
              })}
            </div>
          )}
          {!weatherForDate(weather, trip.startDate, trip.cityCode) && (
            <p className="seasonal-note">{seasonalClothing(Number(trip.startDate.split('-')[1]), trip.cityCode)}</p>
          )}
        </div>

        <div className="travel-party">
          <div className="strip-head">
            <SectionLabel>同行的人</SectionLabel>
            <span className="current-view-tag">当前视角：{currentMember?.name}</span>
          </div>
          <div className="member-row">
            {trip.members.map((m) => (
              <div className={`member-chip ${m.id === currentMemberId ? 'is-me' : ''}`} key={m.id}>
                <PixelAvatar member={m} size={30} />
                <div>
                  <b>{m.name}</b>
                  <small>{m.id === trip.members[0].id ? '旅长' : m.role === 'viewer' ? '围观' : '编辑'}</small>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="cover-actions">
          <button className="pixel-btn ghost" onClick={onNewTrip}>
            <PixelIcon name="plus" size={15} /> 新建旅程
          </button>
          <button className="pixel-btn ghost" onClick={onEditTrip}>
            <PixelIcon name="edit" size={15} /> 编辑信息
          </button>
        </div>
      </div>

      <div className="page right-page trip-overview-page">
        <div className="page-heading">
          <div>
            <span className="eyebrow">TRIP OVERVIEW</span>
            <h2>旅程总览</h2>
            <p>把行程、地图、账本和回忆，贴进同一本手帐。</p>
          </div>
          <div className="page-heading-actions">
            {todayWeather && (
              <span className="today-weather">
                <WeatherIcon type={todayWeather.type} size={18} />
                {trip.destination}此刻 {weather.current?.temp}°C · {todayWeather.label}
              </span>
            )}
          </div>
        </div>

        <div className="stat-tickets">
          <div className="stat-ticket" style={{ background: '#F6D0C8' }}>
            <span>行程</span>
            <strong>{trip.days.length}</strong>
            <small>天 {trip.days.length - 1} 夜</small>
          </div>
          <div className="stat-ticket" style={{ background: '#D3E1D2' }}>
            <span>地点</span>
            <strong>{allPlaces.length}</strong>
            <small>个想去的地方</small>
          </div>
          <div className="stat-ticket" style={{ background: '#D3E5EF' }}>
            <span>手帐</span>
            <strong>{journalCount}</strong>
            <small>/ {trip.days.length} 篇已写</small>
          </div>
          <div className="stat-ticket" style={{ background: '#F3E0B0' }}>
            <span>花销</span>
            <strong>{Math.round(totalSpent / 100)}</strong>
            <small>元 / 预算 {Math.round(trip.budgetCents / 100)}</small>
          </div>
        </div>

        <div className="overview-grid">
          <div className="next-stop-card">
            <div className="card-head">
              <SectionLabel color="#E86A5A">下一站</SectionLabel>
              {nextDay && <span className="mini-date">{formatShort(nextDay.date)} {weekday(nextDay.date)}</span>}
            </div>
            {nextPlace && nextDay ? (
              <>
                <div className="next-stop-main">
                  <div className="next-stop-art">
                    <PixelArt name={BUILTIN_SCENES.includes(nextPlace.photo || '') ? nextPlace.photo : 'street'} size={92} />
                  </div>
                  <div className="next-stop-info">
                    <span className="place-cat-tag">
                      <PixelIcon name={PLACE_CATEGORY_ICON[nextPlace.category] || 'pin'} size={13} /> {nextPlace.category}
                    </span>
                    <h3>{nextPlace.name}</h3>
                    <p>
                      <PixelIcon name="clock" size={13} /> {nextPlace.startTime} · 停留 {nextPlace.duration} 分钟
                    </p>
                    <p className="next-address">
                      <PixelIcon name="pin" size={13} /> {nextPlace.address}
                    </p>
                  </div>
                </div>
                <div className="next-stop-actions">
                  <button className="pixel-btn primary small" onClick={() => onGo('plan')}>
                    <PixelIcon name="book" size={14} /> 看完整行程
                  </button>
                  <button
                    className="pixel-btn small"
                    onClick={() => window.open(amapMarkerUrl(nextPlace), '_blank', 'noopener,noreferrer')}
                  >
                    <PixelIcon name="navigation" size={14} /> 导航
                  </button>
                </div>
              </>
            ) : (
              <div className="empty-inline">
                <PixelArt name="panda" size={68} />
                <div>
                  <b>这一天还空着</b>
                  <p>把第一个想去的地方贴进行程吧。</p>
                  <button className="pixel-btn primary small" onClick={() => onGo('plan')}>
                    <PixelIcon name="plus" size={14} /> 添加第一站
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="overview-map-card">
            <div className="card-head">
              <SectionLabel color="#7FA88B">路线一览</SectionLabel>
              <button className="text-link" onClick={() => onGo('map')}>
                打开大地图 <PixelIcon name="arrowRight" size={13} />
              </button>
            </div>
            <div className="mini-map-wrap" onClick={() => onGo('map')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onGo('map')}>
              <PixelMap trip={trip} dayFilter="all" mode="transit" compact showPopup={false} />
            </div>
            <div className="mini-map-foot">
              <span>
                <b>{allPlaces.length}</b> 个点位
              </span>
              <span>
                <b>{trip.days.length}</b> 天路线
              </span>
              <span>{mapStats ? `首日约 ${mapStats.totalKm.toFixed(1)} km` : '等待添加地点'}</span>
            </div>
          </div>

          <div className="tips-card">
            <div className="card-head">
              <SectionLabel color="#9C8FC4">
                橘皮的今日小贴士
                {day && <small className="tip-day"> · Day {trip.days.findIndex((d) => d.id === day.id) + 1}</small>}
              </SectionLabel>
              <div className="tips-actions">
                {trip.days.length > 1 && (
                  <select
                    className="tiny-select"
                    value={day?.id || ''}
                    onChange={(e) => onSelectDay(e.target.value)}
                    aria-label="选择小贴士对应的日期"
                  >
                    {trip.days.map((d, i) => (
                      <option value={d.id} key={d.id}>
                        Day {i + 1} · {formatShort(d.date)}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <div className="tips-list">
              {tips.map((t, i) => (
                <div className={`tip-row tip-${i}`} key={t.id}>
                  <span className={`tip-cat cat-${t.category}`}>{t.category}</span>
                  <p>{t.text}</p>
                </div>
              ))}
            </div>
            <div className="tips-foot">
              <button className="pixel-btn small ghost" onClick={() => setTipVariant((v) => v + 1)}>
                <PixelIcon name="refresh" size={13} /> 换一批
              </button>
              <button
                className="pixel-btn small primary"
                onClick={() => {
                  if (!day) return;
                  onSaveTips(day.id, tips);
                  onToast('小贴士已贴进当天手帐');
                }}
              >
                <PixelIcon name="book" size={13} /> 存入手帐
              </button>
            </div>
          </div>

          <div className="journal-mini-card">
            <div className="card-head">
              <SectionLabel color="#E3B34F">最近的手帐</SectionLabel>
              <button className="text-link" onClick={() => onGo('journal')}>
                翻一翻 <PixelIcon name="arrowRight" size={13} />
              </button>
            </div>
            {recentJournal ? (
              <div className="journal-mini">
                <span className="journal-mini-date">
                  DAY {trip.days.findIndex((d) => d.id === recentJournal.id) + 1} · {formatCN(recentJournal.date)}
                </span>
                <h4>{recentJournal.journal.title || '未命名的一页'}</h4>
                <p>
                  {recentJournal.journal.body.slice(0, 62)}
                  {recentJournal.journal.body.length > 62 ? '…' : ''}
                </p>
                <div className="journal-mini-stickers">
                  {recentJournal.journal.stickers.slice(0, 4).map((s, i) => (
                    <span key={s + i} className={`mini-sticker sticker-${i % 4}`}>
                      <PixelIcon name={s} size={15} />
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="journal-mini empty">
                <p>还没有写下第一页。</p>
                <button className="text-link" onClick={() => onGo('journal')}>
                  去写手帐 <PixelIcon name="arrowRight" size={13} />
                </button>
              </div>
            )}
          </div>

          <div className="budget-mini-card">
            <div className="card-head">
              <SectionLabel color="#7FB5D6">旅费进度</SectionLabel>
              <button className="text-link" onClick={() => onGo('ledger')}>
                看账本 <PixelIcon name="arrowRight" size={13} />
              </button>
            </div>
            <div className="budget-mini">
              <div className="budget-mini-num">
                <strong>{yuan(totalSpent)}</strong>
                <small>/ {yuan(trip.budgetCents)}</small>
              </div>
              <div className="pixel-progress">
                <span style={{ width: `${budgetPercent}%`, background: budgetPercent > 95 ? '#E86A5A' : '#7FA88B' }} />
              </div>
              <div className="budget-mini-foot">
                <span>已用 {budgetPercent}%</span>
                <span>{totalSpent <= trip.budgetCents ? `还剩 ${yuan(trip.budgetCents - totalSpent)}` : `超支 ${yuan(totalSpent - trip.budgetCents)}`}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="page-footnote">
          <span>PIXELTRIP · {String(trip.days.length).padStart(2, '0')} DAYS</span>
          <span>所有改动会自动保存到这台设备</span>
        </div>
      </div>
    </>
  );
}

