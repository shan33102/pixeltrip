import { useEffect, useMemo, useState } from 'react';
import type { Place, TransportMode, Trip } from '../types';
import { formatShort, weekday } from '../lib/date';
import { amapMarkerUrl, routeStats, TRANSPORT_LABEL } from '../lib/geo';
import { PixelIcon, PLACE_CATEGORY_ICON } from '../components/PixelIcon';
import { PixelMap, DAY_COLORS } from '../components/PixelMap';
import { SectionLabel } from '../components/Atoms';

const MODES: TransportMode[] = ['walk', 'transit', 'drive'];

interface MapPageProps {
  trip: Trip;
  transportMode: TransportMode;
  onTransportModeChange: (mode: TransportMode) => void;
  onToast: (text: string) => void;
}

export function MapPage({ trip, transportMode, onTransportModeChange, onToast }: MapPageProps) {
  const [filter, setFilter] = useState<string | 'all'>('all');
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

  useEffect(() => {
    setFilter('all');
    setSelectedPlaceId(null);
  }, [trip.id]);

  const visibleDays = useMemo(() => {
    if (filter === 'all') return trip.days;
    return trip.days.filter((d) => d.id === filter);
  }, [trip.days, filter]);

  const allPlaces = trip.days.flatMap((d) => d.places);
  const totalKm = visibleDays.reduce((sum, d) => sum + routeStats(d.places, transportMode).totalKm, 0);

  const handleFilter = (next: string | 'all') => {
    setFilter(next);
    setSelectedPlaceId(null);
  };

  const handleSelect = (p: Place | null) => {
    if (!p) {
      setSelectedPlaceId(null);
      return;
    }
    setSelectedPlaceId(p.id);
    if (filter !== 'all') {
      const dayHasPlace = trip.days.some((d) => d.id === filter && d.places.some((x) => x.id === p.id));
      if (!dayHasPlace) setFilter('all');
    }
  };

  return (
    <>
      <div className="page left-page map-left">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">PIXEL CITY MAP</span>
            <h2>地图与路线</h2>
            <p>先把地点按天排好，再在地图上看它们到底顺不顺路。</p>
          </div>
        </div>

        <div className="filter-row">
          <div className="filter-chips">
            <button className={`filter-chip ${filter === 'all' ? 'active' : ''}`} onClick={() => handleFilter('all')}>
              全部
            </button>
            {trip.days.map((d, i) => (
              <button
                key={d.id}
                className={`filter-chip ${filter === d.id ? 'active' : ''}`}
                onClick={() => handleFilter(d.id)}
                style={filter === d.id ? { background: DAY_COLORS[i % DAY_COLORS.length] } : undefined}
              >
                D{i + 1}
              </button>
            ))}
          </div>
          <div className="mode-segmented" aria-label="交通方式">
            {MODES.map((m) => (
              <button key={m} className={transportMode === m ? 'active' : ''} onClick={() => onTransportModeChange(m)}>
                {m === 'walk' ? '走' : m === 'transit' ? '公交' : '打车'}
              </button>
            ))}
          </div>
        </div>

        <div className="map-summary-strip">
          <div>
            <small>筛选范围</small>
            <b>{filter === 'all' ? `全部 ${trip.days.length} 天` : `Day ${trip.days.findIndex((d) => d.id === filter) + 1}`}</b>
          </div>
          <div>
            <small>地点</small>
            <b>{visibleDays.reduce((a, d) => a + d.places.length, 0)} 个</b>
          </div>
          <div>
            <small>路线约</small>
            <b>{totalKm.toFixed(1)} km</b>
          </div>
          <div>
            <small>按</small>
            <b>{TRANSPORT_LABEL[transportMode]}</b>
          </div>
        </div>

        {allPlaces.length === 0 ? (
          <div className="empty-state-box">
            <PixelIcon name="map" size={32} />
            <h3>地图还是空白的</h3>
            <p>先到「行程」里添加带经纬度的地点，这里就会长出路线。</p>
          </div>
        ) : (
          <div className="map-place-groups">
            {visibleDays.map((d) => {
              const di = trip.days.findIndex((x) => x.id === d.id);
              const stats = routeStats(d.places, transportMode);
              if (!d.places.length) return null;
              return (
                <div className="map-day-group" key={d.id}>
                  <div className="map-day-head">
                    <div>
                      <span className="day-dot" style={{ background: DAY_COLORS[di % DAY_COLORS.length] }} />
                      <b>DAY {di + 1}</b>
                      <span>{formatShort(d.date)} {weekday(d.date)} · {d.title}</span>
                    </div>
                    {d.places.length > 1 && (
                      <small>{stats.totalKm.toFixed(1)} km · 约 {stats.totalMinutes} 分钟</small>
                    )}
                  </div>
                  <div className="map-place-list">
                    {d.places.map((p, i) => {
                      const hasCoords = Boolean(p.lng && p.lat);
                      return (
                        <div
                          key={p.id}
                          className={`map-place-row ${selectedPlaceId === p.id ? 'selected' : ''}`}
                          onClick={() => setSelectedPlaceId(p.id)}
                        >
                          <span className="map-place-num" style={{ background: DAY_COLORS[di % DAY_COLORS.length] }}>
                            {i + 1}
                          </span>
                          <div className="map-place-info">
                            <b>{p.name}</b>
                            <small>
                              <PixelIcon name={PLACE_CATEGORY_ICON[p.category] || 'pin'} size={12} /> {p.category} · {p.startTime}
                              {!hasCoords && <em className="unlocated"> · 待定位</em>}
                            </small>
                          </div>
                          <button
                            className="mini-btn nav"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!hasCoords) {
                                onToast('这个地点还没有坐标，先补上再导航');
                                return;
                              }
                              window.open(amapMarkerUrl(p), '_blank', 'noopener,noreferrer');
                            }}
                          >
                            <PixelIcon name="navigation" size={13} /> 导航
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="page right-page map-right">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">ALL STOPS AT A GLANCE</span>
            <h2>一眼看懂方位</h2>
            <p>图钉编号是当天第几站，线连起来就是路线；颜色代表不同天数。</p>
          </div>
          <span className="map-mode-hint">
            <PixelIcon name="compass" size={16} /> 上北下南
          </span>
        </div>

        <div className="map-shell large">
          <PixelMap
            trip={trip}
            dayFilter={filter}
            selectedPlaceId={selectedPlaceId}
            onSelect={handleSelect}
            mode={transportMode}
            showPopup
          />
        </div>

        <div className="map-legend-row">
          <SectionLabel>天数图例</SectionLabel>
          <div className="legend-items">
            {trip.days.map((d, i) => (
              <button
                key={d.id}
                className={`legend-item ${filter === d.id ? 'active' : ''}`}
                onClick={() => handleFilter(filter === d.id ? 'all' : d.id)}
              >
                <i style={{ background: DAY_COLORS[i % DAY_COLORS.length] }} />
                Day {i + 1} · {formatShort(d.date)}
              </button>
            ))}
          </div>
        </div>

        <div className="map-tip-strip">
          <PixelIcon name="info" size={15} />
          <span>
            想把某个地点挪到更顺路的位置？回到<strong>「行程」</strong>点「AI 顺路排一排」，或者直接拖动地点卡片。
          </span>
        </div>
      </div>
    </>
  );
}
