import { useId, useMemo, useState } from 'react';
import type { Place, Trip, TransportMode } from '../types';
import { amapMarkerUrl, legKm, projectPlaces, routeStats, TRANSPORT_LABEL } from '../lib/geo';
import { formatShort, weekday } from '../lib/date';
import { yuan } from '../lib/money';
import { PixelIcon, PLACE_CATEGORY_ICON } from './PixelIcon';

export const DAY_COLORS = ['#E86A5A', '#7FA88B', '#E3B34F', '#9C8FC4', '#7FB5D6', '#E58FA6', '#D48B4A'];

const W = 1000;
const H = 620;

interface PixelMapProps {
  trip: Trip;
  dayFilter: string | 'all';
  selectedPlaceId?: string | null;
  onSelect?: (place: Place | null) => void;
  mode?: TransportMode;
  compact?: boolean;
  showPopup?: boolean;
  className?: string;
}

function seeded(seed: number) {
  let t = seed + 0x6d2b79f5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function MapBackdrop({ seed }: { seed: number }) {
  const blocks = useMemo(() => {
    const rnd = seeded(seed);
    const xs = [0, 128, 274, 405, 548, 690, 826, 1000];
    const ys = [0, 118, 252, 378, 488, 620];
    const palette = ['#E6DABD', '#E0D2B2', '#EADFC4', '#DDD0B1', '#E4D6B6'];
    const out: Array<{ x: number; y: number; w: number; h: number; fill: string; park?: boolean; marks: Array<{ x: number; y: number; w: number; h: number; fill: string }> }> = [];
    for (let r = 0; r < ys.length - 1; r++) {
      for (let c = 0; c < xs.length - 1; c++) {
        const x = xs[c] + 12;
        const y = ys[r] + 12;
        const w = xs[c + 1] - xs[c] - 24;
        const h = ys[r + 1] - ys[r] - 24;
        const park = (r === 1 && c === 4) || (r === 3 && c === 1);
        const water = r >= 3 && c >= 4;
        if (water) continue;
        const fill = park ? '#B7CEA9' : palette[Math.floor(rnd() * palette.length)];
        const marks = [];
        if (park) {
          for (let i = 0; i < 4; i++) {
            marks.push({ x: x + 16 + i * 24 + Math.floor(rnd() * 5), y: y + 18 + (i % 2) * 26, w: 8, h: 8, fill: '#6F9876' });
          }
        } else {
          const count = 1 + Math.floor(rnd() * 3);
          for (let i = 0; i < count; i++) {
            const mw = 18 + Math.floor(rnd() * 28);
            const mh = 12 + Math.floor(rnd() * 22);
            marks.push({
              x: x + 10 + Math.floor(rnd() * Math.max(8, w - mw - 20)),
              y: y + 10 + Math.floor(rnd() * Math.max(8, h - mh - 20)),
              w: mw,
              h: mh,
              fill: rnd() > 0.5 ? '#F1E7CF' : '#D3C4A4',
            });
          }
        }
        out.push({ x, y, w, h, fill, park, marks });
      }
    }
    return out;
  }, [seed]);

  return (
    <g>
      <rect width={W} height={H} fill="#F7F0DE" />
      {blocks.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={b.fill} />
          {b.marks.map((m, j) => (
            <rect key={j} x={m.x} y={m.y} width={m.w} height={m.h} fill={m.fill} />
          ))}
        </g>
      ))}
      {/* Stitched river crossing the lower right */}
      <path
        d={`M ${W + 10} 392 H 872 V 432 H 802 V 476 H 726 V 520 H 660 V 562 H 584 V ${H + 10}`}
        fill="none"
        stroke="#7FB5D6"
        strokeWidth="46"
        strokeLinejoin="miter"
      />
      <path
        d={`M ${W + 10} 392 H 872 V 432 H 802 V 476 H 726 V 520 H 660 V 562 H 584 V ${H + 10}`}
        fill="none"
        stroke="#B9DCE8"
        strokeWidth="34"
        strokeLinejoin="miter"
      />
      <path
        d={`M ${W + 10} 392 H 872 V 432 H 802 V 476 H 726 V 520 H 660 V 562 H 584 V ${H + 10}`}
        fill="none"
        stroke="#E4F2F5"
        strokeWidth="4"
        strokeDasharray="10 12"
        opacity="0.8"
      />
      {/* Main road center lines */}
      <line x1="0" y1="252" x2={W} y2="252" stroke="#D8C7A4" strokeWidth="3" strokeDasharray="14 14" />
      <line x1="548" y1="0" x2="548" y2={H} stroke="#D8C7A4" strokeWidth="3" strokeDasharray="14 14" />
      {/* River label */}
      <text x="902" y="470" fontFamily="Silkscreen, monospace" fontSize="11" fill="#4D89AF" opacity="0.75" transform="rotate(90 902 470)">
        PIXEL RIVER
      </text>
      {/* Park pixels */}
      <g fill="#7FA88B">
        <rect x="302" y="418" width="10" height="10" />
        <rect x="318" y="438" width="10" height="10" />
        <rect x="286" y="454" width="10" height="10" />
      </g>
    </g>
  );
}

export function PixelMap({
  trip,
  dayFilter,
  selectedPlaceId,
  onSelect,
  mode = 'transit',
  compact = false,
  showPopup = true,
  className,
}: PixelMapProps) {
  const uid = useId().replace(/:/g, '');
  const [bgSeed] = useState(() => hashText(trip.id + trip.destination));

  const visibleDays = useMemo(() => {
    if (dayFilter === 'all') return trip.days;
    const d = trip.days.find((x) => x.id === dayFilter);
    return d ? [d] : [];
  }, [trip, dayFilter]);

  const allVisiblePlaces = useMemo(() => visibleDays.flatMap((d) => d.places), [visibleDays]);
  const validPlaces = allVisiblePlaces.filter((p) => Number.isFinite(p.lng) && Number.isFinite(p.lat) && p.lng !== 0 && p.lat !== 0);
  const projected = useMemo(
    () => projectPlaces(validPlaces, trip.center, W, H, compact ? 70 : 78),
    [validPlaces, trip.center, compact],
  );

  const selected = useMemo(() => {
    if (!selectedPlaceId) return null;
    for (let di = 0; di < trip.days.length; di++) {
      const idx = trip.days[di].places.findIndex((p) => p.id === selectedPlaceId);
      if (idx >= 0) return { place: trip.days[di].places[idx], dayIndex: di, stopIndex: idx, day: trip.days[di] };
    }
    return null;
  }, [selectedPlaceId, trip.days]);

  const markers: Array<{ place: Place; dayIndex: number; stopIndex: number; color: string; x: number; y: number }> = [];
  visibleDays.forEach((d) => {
    const dayIndex = trip.days.findIndex((x) => x.id === d.id);
    d.places.forEach((p, stopIndex) => {
      const pt = projected[p.id];
      if (!pt) return;
      markers.push({ place: p, dayIndex, stopIndex, color: DAY_COLORS[dayIndex % DAY_COLORS.length], x: pt.x, y: pt.y });
    });
  });
  markers.sort((a, b) => Number(a.place.id === selectedPlaceId) - Number(b.place.id === selectedPlaceId));

  const routes = visibleDays
    .map((d) => {
      const di = trip.days.findIndex((x) => x.id === d.id);
      const pts = d.places.map((p) => projected[p.id]).filter(Boolean) as Array<{ x: number; y: number }>;
      const placesWithPoints = d.places.filter((p) => projected[p.id]);
      return { day: d, dayIndex: di, color: DAY_COLORS[di % DAY_COLORS.length], pts, placesWithPoints };
    })
    .filter((r) => r.pts.length >= 2);

  const handleBgClick = () => {
    if (onSelect) onSelect(null);
  };

  const selectedDayLabel = selected
    ? `${formatShort(selected.day.date)} ${weekday(selected.day.date)} · 第 ${selected.stopIndex + 1} 站`
    : '';

  return (
    <div className={`pixel-map ${compact ? 'compact' : ''} ${className || ''}`}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
        className="pixel-map-svg"
        role="img"
        aria-label={`${trip.destination}行程示意地图`}
        onClick={handleBgClick}
      >
        <MapBackdrop seed={bgSeed} />
        <defs>
          {routes.map((r) => (
            <marker
              key={r.day.id}
              id={`arrow-${uid}-${r.day.id}`}
              viewBox="0 0 10 10"
              refX="7"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill={r.color} stroke="#3B3228" strokeWidth="1.2" />
            </marker>
          ))}
        </defs>

        {/* routes */}
        {routes.map((r) => {
          const d = r.pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
          return (
            <g key={r.day.id}>
              <path d={d} fill="none" stroke="#3B3228" strokeWidth={compact ? 10 : 12} strokeLinecap="square" strokeLinejoin="miter" opacity="0.22" />
              <path
                d={d}
                fill="none"
                stroke={r.color}
                strokeWidth={compact ? 4 : 5}
                strokeLinecap="square"
                strokeLinejoin="miter"
                strokeDasharray={compact ? undefined : '13 8'}
                markerMid={`url(#arrow-${uid}-${r.day.id})`}
                markerEnd={`url(#arrow-${uid}-${r.day.id})`}
              />
              {!compact &&
                r.placesWithPoints.slice(0, -1).map((p, i) => {
                  const a = r.pts[i];
                  const b = r.pts[i + 1];
                  const km = legKm(p, r.placesWithPoints[i + 1], mode);
                  if (km < 0.9) return null;
                  return (
                    <g key={`${p.id}-leg`} transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2})`}>
                      <rect x={-25} y={-10} width={50} height={18} fill="#FFF8E8" stroke="#3B3228" strokeWidth="2" />
                      <text x="0" y="3" textAnchor="middle" fontFamily="Silkscreen, monospace" fontSize="10" fill="#3B3228">
                        {km.toFixed(1)}km
                      </text>
                    </g>
                  );
                })}
            </g>
          );
        })}

        {/* pins */}
        {markers.map((m) => {
          const isSelected = m.place.id === selectedPlaceId;
          const textColor = m.color === '#E3B34F' || m.color === '#E58FA6' ? '#3B3228' : '#FFF8E8';
          return (
            <g
              key={m.place.id}
              transform={`translate(${m.x} ${m.y}) ${isSelected ? 'scale(1.08)' : ''}`}
              className={`map-pin ${isSelected ? 'selected' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                if (onSelect) onSelect(m.place);
              }}
              style={{ cursor: onSelect ? 'pointer' : 'default' }}
            >
              {isSelected && (
                <rect className="pin-pulse" x="-22" y="-50" width="44" height="58" fill="none" stroke="#3B3228" strokeWidth="3" strokeDasharray="5 4" />
              )}
              <rect x="-12" y="-31" width="28" height="28" fill="#3B3228" opacity="0.22" />
              <polygon points="-8,-10 0,3 8,-10" fill={m.color} stroke="#3B3228" strokeWidth="2.6" />
              <rect x="-16" y="-46" width="32" height="36" fill={m.color} stroke="#3B3228" strokeWidth="3" />
              <rect x="-12" y="-42" width="5" height="5" fill="#FFF8E8" opacity="0.45" />
              <text
                x="0"
                y="-21"
                textAnchor="middle"
                fontFamily="Silkscreen, monospace"
                fontWeight="700"
                fontSize="15"
                fill={textColor}
              >
                {m.stopIndex + 1}
              </text>
            </g>
          );
        })}

        {/* compass + map label */}
        <g transform="translate(26 24)">
          <rect x="0" y="0" width="88" height="28" fill="#FFF8E8" stroke="#3B3228" strokeWidth="2.5" />
          <text x="10" y="19" fontFamily="Silkscreen, monospace" fontSize="12" fill="#3B3228">
            PIXEL MAP
          </text>
        </g>
        <g transform="translate(922 42)">
          <rect x="-16" y="-22" width="42" height="58" fill="#FFF8E8" stroke="#3B3228" strokeWidth="2.5" />
          <polygon points="5,-16 -5,4 5,0 15,4" fill="#E86A5A" stroke="#3B3228" strokeWidth="2" />
          <text x="5" y="30" textAnchor="middle" fontFamily="Silkscreen, monospace" fontSize="12" fill="#3B3228">
            N
          </text>
        </g>
        <g transform="translate(800 578)">
          <rect x="0" y="0" width="168" height="26" fill="#FFF8E8" stroke="#3B3228" strokeWidth="2" opacity="0.96" />
          <rect x="10" y="10" width="46" height="6" fill="#3B3228" />
          <rect x="56" y="10" width="22" height="6" fill="#FFF8E8" stroke="#3B3228" strokeWidth="1.5" />
          <rect x="78" y="10" width="46" height="6" fill="#3B3228" />
          <text x="134" y="17" fontFamily="Silkscreen, monospace" fontSize="9" fill="#3B3228">
            1 KM
          </text>
        </g>
      </svg>

      {compact && (
        <div className="map-legend">
          {trip.days.map((d, i) => (
            <span key={d.id}>
              <i style={{ background: DAY_COLORS[i % DAY_COLORS.length] }} />
              D{i + 1}
            </span>
          ))}
        </div>
      )}

      {!compact && validPlaces.length === 0 && (
        <div className="map-empty">
          <PixelIcon name="map" size={30} />
          <p>地图上还没有点位</p>
          <small>去「行程」添加地点和坐标，路线就会出现在这里。</small>
        </div>
      )}

      {showPopup && selected && (
        <div className="map-popup">
          <button className="map-popup-close" onClick={() => onSelect && onSelect(null)} aria-label="关闭地点卡片">
            <PixelIcon name="close" size={14} />
          </button>
          <div className="map-popup-top">
            <span className="map-popup-icon" style={{ background: DAY_COLORS[selected.dayIndex % DAY_COLORS.length] }}>
              <PixelIcon name={PLACE_CATEGORY_ICON[selected.place.category] || 'pin'} size={18} />
            </span>
            <div>
              <strong>{selected.place.name}</strong>
              <small>{selectedDayLabel} · {selected.place.startTime}</small>
            </div>
          </div>
          <p className="map-popup-address">
            <PixelIcon name="pin" size={13} /> {selected.place.address}
          </p>
          <div className="map-popup-meta">
            <span>停留 {selected.place.duration} 分钟</span>
            <span>{selected.place.ticket > 0 ? `门票 ${yuan(selected.place.ticket * 100)}` : '免费'}</span>
            <span>{selected.place.category}</span>
          </div>
          <div className="map-popup-actions">
            <button
              className="pixel-btn primary small"
              onClick={() => window.open(amapMarkerUrl(selected.place), '_blank', 'noopener,noreferrer')}
            >
              <PixelIcon name="navigation" size={14} /> 高德导航
            </button>
            <button
              className="pixel-btn small ghost"
              onClick={() => {
                if (navigator.clipboard) navigator.clipboard.writeText(selected.place.address).catch(() => {});
              }}
            >
              <PixelIcon name="copy" size={14} /> 复制地址
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function RouteSummary({
  trip,
  dayId,
  mode,
}: {
  trip: Trip;
  dayId: string;
  mode: TransportMode;
}) {
  const day = trip.days.find((d) => d.id === dayId);
  if (!day || day.places.length < 2) return null;
  const stats = routeStats(day.places, mode);
  return (
    <div className="route-summary">
      <div className="route-summary-head">
        <span>
          <PixelIcon name="navigation" size={15} /> 当天路线 · {day.places.length} 站
        </span>
        <span>
          约 {stats.totalKm.toFixed(1)} km · {TRANSPORT_LABEL[mode]}约 {stats.totalMinutes} 分钟
        </span>
      </div>
      <div className="route-steps">
        {day.places.map((p, i) => (
          <span key={p.id} className="route-step">
            <b>{i + 1}</b> {p.name}
            {i < day.places.length - 1 && (
              <em>
                <PixelIcon name="arrowRight" size={13} />
              </em>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
