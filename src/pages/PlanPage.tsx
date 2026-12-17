import { useEffect, useMemo, useState } from 'react';
import type { Day, Place, PlaceCategory, TransportMode, Trip, WeatherState } from '../types';
import { getCityByCode } from '../data/cities';
import { addMinutes, formatCN, formatShort, weekday } from '../lib/date';
import { amapMarkerUrl, legKm, optimizeDay, timeToMinutes, TRANSPORT_LABEL, type OptimizeResult } from '../lib/geo';
import { yuan } from '../lib/money';
import { BUILTIN_SCENES, builtinSceneLabel, PixelArt } from '../components/PixelArt';
import { PixelIcon, PLACE_CATEGORY_ICON } from '../components/PixelIcon';
import { Modal } from '../components/Modal';
import { PixelMap, RouteSummary } from '../components/PixelMap';
import { SectionLabel } from '../components/Atoms';
import { uid } from '../lib/storage';

const CATEGORIES: PlaceCategory[] = ['景点', '美食', '街区', '体验', '住宿', '交通', '购物', '其他'];

function photoForPreset(name: string, category: PlaceCategory): string {
  if (name.includes('熊猫')) return 'panda';
  if (name.includes('茶')) return 'tea';
  if (category === '美食') return 'hotpot';
  if (category === '街区') return 'street';
  return 'camera';
}
const MODES: TransportMode[] = ['walk', 'transit', 'drive'];

interface PlaceFormState {
  id?: string;
  name: string;
  address: string;
  category: PlaceCategory;
  startTime: string;
  duration: string;
  ticket: string;
  lng: string;
  lat: string;
  note: string;
  photo: string;
}

interface PlanPageProps {
  trip: Trip;
  activeDayId: string;
  weather: WeatherState;
  transportMode: TransportMode;
  onTransportModeChange: (mode: TransportMode) => void;
  onSelectDay: (dayId: string) => void;
  onRenameDay: (dayId: string, title: string) => void;
  onAddPlace: (dayId: string, place: Place) => void;
  onUpdatePlace: (dayId: string, place: Place) => void;
  onDeletePlace: (dayId: string, placeId: string) => void;
  onReorder: (dayId: string, places: Place[], activity?: string) => void;
  onApplySort: (dayId: string, result: OptimizeResult) => void;
  onToast: (text: string, actionLabel?: string, onAction?: () => void) => void;
}

function defaultPlaceForm(day: Day | undefined): PlaceFormState {
  let start = '09:00';
  if (day && day.places.length) {
    const last = day.places[day.places.length - 1];
    start = addMinutes(last.startTime, last.duration + 30);
  }
  return {
    name: '',
    address: '',
    category: '景点',
    startTime: start,
    duration: '90',
    ticket: '0',
    lng: '',
    lat: '',
    note: '',
    photo: 'camera',
  };
}

function formFromPlace(p: Place): PlaceFormState {
  return {
    id: p.id,
    name: p.name,
    address: p.address,
    category: p.category,
    startTime: p.startTime,
    duration: String(p.duration),
    ticket: String(p.ticket),
    lng: p.lng ? String(p.lng) : '',
    lat: p.lat ? String(p.lat) : '',
    note: p.note,
    photo: p.photo || 'camera',
  };
}

export function PlanPage({
  trip,
  activeDayId,
  transportMode,
  onTransportModeChange,
  onSelectDay,
  onRenameDay,
  onAddPlace,
  onUpdatePlace,
  onDeletePlace,
  onReorder,
  onApplySort,
  onToast,
}: PlanPageProps) {
  const day = trip.days.find((d) => d.id === activeDayId) || trip.days[0];
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [sortResult, setSortResult] = useState<OptimizeResult | null>(null);
  const [placeForm, setPlaceForm] = useState<PlaceFormState | null>(null);
  const [formError, setFormError] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [presetIndex, setPresetIndex] = useState('');
  const city = getCityByCode(trip.cityCode);

  useEffect(() => {
    setSelectedPlaceId(null);
    setSortResult(null);
  }, [day?.id]);

  useEffect(() => {
    if (selectedPlaceId && day && !day.places.some((p) => p.id === selectedPlaceId)) setSelectedPlaceId(null);
  }, [day, selectedPlaceId]);

  const warnings = useMemo(() => {
    if (!day) return [];
    const list: string[] = [];
    const missing = day.places.filter((p) => !p.lng || !p.lat).length;
    if (missing > 0) list.push(`有 ${missing} 个地点还没定位，地图上不会显示；点编辑补上经纬度即可。`);
    for (let i = 0; i < day.places.length - 1; i++) {
      const a = day.places[i];
      const b = day.places[i + 1];
      if (!a.lng || !a.lat || !b.lng || !b.lat) continue;
      const km = legKm(a, b, transportMode);
      if (km > 8.5) list.push(`第 ${i + 1} 站「${a.name}」到第 ${i + 2} 站「${b.name}」约 ${km.toFixed(1)} km，跨度较大，可以试试顺路排一排。`);
      const end = timeToMinutes(a.startTime) + a.duration;
      if (timeToMinutes(b.startTime) < end) list.push(`「${a.name}」预计 ${addMinutes(a.startTime, a.duration)} 结束，晚于下一站开始时间，可能来不及。`);
    }
    return list.slice(0, 2);
  }, [day, transportMode]);

  if (!day) return null;

  const openAdd = () => {
    setPresetIndex('');
    setFormError('');
    setPlaceForm(defaultPlaceForm(day));
  };

  const openEdit = (p: Place) => {
    setPresetIndex('');
    setFormError('');
    setPlaceForm(formFromPlace(p));
  };

  const handlePreset = (value: string) => {
    setPresetIndex(value);
    if (value === '') return;
    const spot = city.spots[Number(value)];
    if (!spot || !placeForm) return;
    setPlaceForm({
      ...placeForm,
      name: spot.name,
      address: spot.address,
      category: spot.category,
      duration: String(spot.duration),
      ticket: String(spot.ticket),
      lng: String(spot.lng),
      lat: String(spot.lat),
      note: spot.note,
      photo: photoForPreset(spot.name, spot.category),
    });
  };

  const submitPlace = () => {
    if (!placeForm) return;
    const name = placeForm.name.trim();
    if (!name) {
      setFormError('先给这个地点起个名字吧。');
      return;
    }
    const duration = Number(placeForm.duration);
    if (!Number.isFinite(duration) || duration < 5) {
      setFormError('停留时间至少填 5 分钟。');
      return;
    }
    const ticket = Number(placeForm.ticket || 0);
    if (!Number.isFinite(ticket) || ticket < 0) {
      setFormError('门票金额不能是负数。');
      return;
    }
    const lngStr = placeForm.lng.trim();
    const latStr = placeForm.lat.trim();
    if ((lngStr && !latStr) || (!lngStr && latStr)) {
      setFormError('经度和纬度要么都填，要么都先留空。');
      return;
    }
    let lng = 0;
    let lat = 0;
    if (lngStr && latStr) {
      lng = Number(lngStr);
      lat = Number(latStr);
      if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) {
        setFormError('经纬度看起来不太对：经度 -180~180，纬度 -90~90。');
        return;
      }
    }
    const place: Place = {
      id: placeForm.id || uid('place'),
      name,
      address: placeForm.address.trim() || '地址待补充',
      category: placeForm.category,
      startTime: placeForm.startTime || '09:00',
      duration: Math.round(duration),
      ticket: Math.max(0, Math.round(ticket)),
      lng,
      lat,
      note: placeForm.note.trim(),
      photo: placeForm.photo,
    };
    if (placeForm.id) {
      onUpdatePlace(day.id, place);
      onToast('地点信息已更新');
    } else {
      onAddPlace(day.id, place);
      onToast('已把新地点贴进行程');
    }
    setPlaceForm(null);
    setSelectedPlaceId(place.id);
  };

  const handleDrop = (target: number) => {
    if (dragIndex === null || dragIndex === target) {
      setDragIndex(null);
      setDragOver(null);
      return;
    }
    const next = [...day.places];
    const [moved] = next.splice(dragIndex, 1);
    next.splice(target, 0, moved);
    onReorder(day.id, next, `调整了 Day ${trip.days.findIndex((d) => d.id === day.id) + 1} 的地点顺序`);
    setDragIndex(null);
    setDragOver(null);
  };

  const movePlace = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= day.places.length) return;
    const next = [...day.places];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onReorder(day.id, next, `调整了 Day ${trip.days.findIndex((d) => d.id === day.id) + 1} 的地点顺序`);
  };

  const handleSortClick = () => {
    if (day.places.length < 2) {
      onToast('至少添加两个地点，才能帮你顺路排序');
      return;
    }
    setSortResult(optimizeDay(day.places, transportMode));
  };

  const selectedPlace = day.places.find((p) => p.id === selectedPlaceId) || null;
  const dayIndex = trip.days.findIndex((d) => d.id === day.id);

  return (
    <>
      <div className="page left-page plan-left">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">DAY {String(dayIndex + 1).padStart(2, '0')} · {formatShort(day.date)} {weekday(day.date)}</span>
            <h2>行程规划</h2>
          </div>
          <button className="pixel-btn primary small" onClick={openAdd}>
            <PixelIcon name="plus" size={14} /> 添加地点
          </button>
        </div>

        <div className="day-tabs" role="tablist" aria-label="选择行程日期">
          {trip.days.map((d, i) => (
            <button
              key={d.id}
              role="tab"
              aria-selected={d.id === day.id}
              className={`day-tab ${d.id === day.id ? 'active' : ''}`}
              onClick={() => onSelectDay(d.id)}
            >
              <b>DAY {i + 1}</b>
              <span>{formatShort(d.date)} {weekday(d.date)}</span>
            </button>
          ))}
        </div>

        <div className="day-title-row">
          <input
            className="day-title-input"
            value={day.title}
            onChange={(e) => onRenameDay(day.id, e.target.value)}
            aria-label="当天主题"
            placeholder="给这一天起个主题…"
          />
          <span className="day-count">{day.places.length} 站</span>
        </div>

        <div className="plan-toolbar">
          <button className="ai-sort-btn" onClick={handleSortClick}>
            <PixelIcon name="sparkle" size={16} />
            <span>
              <b>AI 顺路排一排</b>
              <small>少折返 · 尽量卡饭点</small>
            </span>
          </button>
          <div className="mode-segmented" aria-label="交通方式">
            {MODES.map((m) => (
              <button
                key={m}
                className={transportMode === m ? 'active' : ''}
                onClick={() => onTransportModeChange(m)}
                title={TRANSPORT_LABEL[m]}
              >
                {m === 'walk' ? '走' : m === 'transit' ? '公交' : '打车'}
              </button>
            ))}
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="plan-warnings">
            {warnings.map((w, i) => (
              <div className="plan-warning" key={i}>
                <PixelIcon name="info" size={14} /> <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        <div className="timeline">
          {day.places.length === 0 ? (
            <div className="empty-day">
              <div className="empty-day-art">
                <PixelArt name="panda" size={86} />
              </div>
              <h3>这一天还空着</h3>
              <p>先贴一个最想去的地方，路线可以慢慢排。</p>
              <button className="pixel-btn primary" onClick={openAdd}>
                <PixelIcon name="plus" size={15} /> 添加第一站
              </button>
            </div>
          ) : (
            day.places.map((p, i) => {
              const end = addMinutes(p.startTime, p.duration);
              const hasCoords = Boolean(p.lng && p.lat);
              const isSelected = selectedPlaceId === p.id;
              return (
                <div
                  key={p.id}
                  className={`timeline-item ${isSelected ? 'selected' : ''} ${dragOver === i ? 'drag-over' : ''}`}
                  draggable
                  onDragStart={() => setDragIndex(i)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(i);
                  }}
                  onDragLeave={() => setDragOver((cur) => (cur === i ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDrop(i);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOver(null);
                  }}
                  onClick={() => setSelectedPlaceId(p.id)}
                >
                  <div className="timeline-rail">
                    <span className="timeline-num" style={{ background: ['#E86A5A', '#7FA88B', '#E3B34F', '#9C8FC4'][dayIndex % 4] }}>
                      {i + 1}
                    </span>
                    <span className="timeline-line" />
                  </div>
                  <div className="place-card">
                    <div className="place-card-head">
                      <div className="place-time">
                        <b>{p.startTime}</b>
                        <span>— {end}</span>
                      </div>
                      <span className="place-cat">
                        <PixelIcon name={PLACE_CATEGORY_ICON[p.category] || 'pin'} size={13} /> {p.category}
                      </span>
                      <span className="drag-handle" title="拖动排序">
                        <PixelIcon name="grip" size={16} />
                      </span>
                    </div>
                    <h3>{p.name}</h3>
                    <p className="place-address">
                      <PixelIcon name="pin" size={13} /> {p.address}
                      {!hasCoords && <em className="unlocated">待定位</em>}
                    </p>
                    <div className="place-meta">
                      <span>
                        <PixelIcon name="clock" size={13} /> 停留 {p.duration} 分钟
                      </span>
                      <span>
                        <PixelIcon name="ticket" size={13} /> {p.ticket > 0 ? `${yuan(p.ticket * 100)} / 人` : '免费'}
                      </span>
                    </div>
                    {p.note && <p className="place-note">“{p.note}”</p>}
                    <div className="place-actions">
                      <button
                        className="mini-btn nav"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!hasCoords) {
                            onToast('这个地点还没有坐标，先编辑补上再导航');
                            return;
                          }
                          window.open(amapMarkerUrl(p), '_blank', 'noopener,noreferrer');
                        }}
                      >
                        <PixelIcon name="navigation" size={13} /> 导航
                      </button>
                      <button
                        className="mini-icon-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(p);
                        }}
                        aria-label={`编辑 ${p.name}`}
                        title="编辑"
                      >
                        <PixelIcon name="edit" size={14} />
                      </button>
                      <button
                        className="mini-icon-btn"
                        disabled={i === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          movePlace(i, -1);
                        }}
                        aria-label="上移"
                        title="上移"
                      >
                        <PixelIcon name="chevronLeft" size={14} style={{ transform: 'rotate(90deg)' }} />
                      </button>
                      <button
                        className="mini-icon-btn"
                        disabled={i === day.places.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          movePlace(i, 1);
                        }}
                        aria-label="下移"
                        title="下移"
                      >
                        <PixelIcon name="chevronRight" size={14} style={{ transform: 'rotate(90deg)' }} />
                      </button>
                      <button
                        className="mini-icon-btn danger"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePlace(day.id, p.id);
                          onToast(`已移除「${p.name}」`);
                        }}
                        aria-label={`删除 ${p.name}`}
                        title="删除"
                      >
                        <PixelIcon name="trash" size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {day.places.length > 0 && (
          <button className="add-place-dashed" onClick={openAdd}>
            <PixelIcon name="plus" size={15} /> 再加一个地点
          </button>
        )}
      </div>

      <div className="page right-page plan-right">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">ROUTE & DIRECTION</span>
            <h2>地图上看方位</h2>
            <p>编号与左页一致，点一点图钉看详情，再点「高德导航」出发。</p>
          </div>
        </div>

        <div className="map-shell">
          <PixelMap
            trip={trip}
            dayFilter={day.id}
            selectedPlaceId={selectedPlaceId}
            onSelect={(p) => setSelectedPlaceId(p ? p.id : null)}
            mode={transportMode}
            showPopup
          />
        </div>

        <RouteSummary trip={trip} dayId={day.id} mode={transportMode} />

        <div className="map-tip-strip">
          <PixelIcon name="info" size={15} />
          <span>
            地图是根据经纬度绘制的<strong>像素示意图</strong>，用于判断相对方位和顺路程度；真实道路与导航请点击「高德导航」。
          </span>
        </div>

        {selectedPlace && (
          <div className="selected-place-strip">
            <div className="selected-place-thumb">
              <PixelArt name={BUILTIN_SCENES.includes(selectedPlace.photo || '') ? selectedPlace.photo : 'camera'} size={58} />
            </div>
            <div>
              <small>正在看 · 第 {day.places.findIndex((p) => p.id === selectedPlace.id) + 1} 站</small>
              <b>{selectedPlace.name}</b>
              <span>{selectedPlace.startTime} · {selectedPlace.address}</span>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(placeForm)}
        title={placeForm?.id ? '编辑地点' : '添加想去的地方'}
        eyebrow={placeForm?.id ? 'EDIT PLACE' : 'NEW PLACE'}
        onClose={() => setPlaceForm(null)}
        size="md"
      >
        {placeForm && (
          <form
            className="pixel-form"
            onSubmit={(e) => {
              e.preventDefault();
              submitPlace();
            }}
          >
            {!placeForm.id && (
              <label className="field">
                <span>从灵感地点选（可选）</span>
                <select value={presetIndex} onChange={(e) => handlePreset(e.target.value)}>
                  <option value="">自己填一个</option>
                  {city.spots.map((s, i) => (
                    <option value={String(i)} key={s.name}>
                      {s.name} · {s.category}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="field-row">
              <label className="field grow">
                <span>地点名称 *</span>
                <input
                  value={placeForm.name}
                  onChange={(e) => setPlaceForm({ ...placeForm, name: e.target.value })}
                  placeholder="例如：望平街"
                  autoFocus
                />
              </label>
              <label className="field narrow">
                <span>分类</span>
                <select
                  value={placeForm.category}
                  onChange={(e) => setPlaceForm({ ...placeForm, category: e.target.value as PlaceCategory })}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              <span>地址</span>
              <input
                value={placeForm.address}
                onChange={(e) => setPlaceForm({ ...placeForm, address: e.target.value })}
                placeholder="街道 / 门牌号"
              />
            </label>
            <div className="field-row three">
              <label className="field">
                <span>开始时间</span>
                <input
                  type="time"
                  value={placeForm.startTime}
                  onChange={(e) => setPlaceForm({ ...placeForm, startTime: e.target.value })}
                />
              </label>
              <label className="field">
                <span>停留（分钟）</span>
                <input
                  type="number"
                  min={5}
                  step={5}
                  value={placeForm.duration}
                  onChange={(e) => setPlaceForm({ ...placeForm, duration: e.target.value })}
                />
              </label>
              <label className="field">
                <span>门票（元/人）</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={placeForm.ticket}
                  onChange={(e) => setPlaceForm({ ...placeForm, ticket: e.target.value })}
                />
              </label>
            </div>
            <div className="field-row">
              <label className="field grow">
                <span>经度（lng）</span>
                <input
                  value={placeForm.lng}
                  onChange={(e) => setPlaceForm({ ...placeForm, lng: e.target.value })}
                  placeholder="例如 104.0665"
                  inputMode="decimal"
                />
              </label>
              <label className="field grow">
                <span>纬度（lat）</span>
                <input
                  value={placeForm.lat}
                  onChange={(e) => setPlaceForm({ ...placeForm, lat: e.target.value })}
                  placeholder="例如 30.6575"
                  inputMode="decimal"
                />
              </label>
            </div>
            <p className="field-hint">经纬度可以留空，但留空的地点不会出现在地图上。灵感地点会自动填好坐标。</p>
            <div className="field-row">
              <label className="field grow">
                <span>照片贴纸</span>
                <select value={placeForm.photo} onChange={(e) => setPlaceForm({ ...placeForm, photo: e.target.value })}>
                  {BUILTIN_SCENES.map((s) => (
                    <option value={s} key={s}>
                      {builtinSceneLabel(s)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              <span>备注 / 小提醒</span>
              <textarea
                rows={2}
                value={placeForm.note}
                onChange={(e) => setPlaceForm({ ...placeForm, note: e.target.value })}
                placeholder="例如：提前预约、靠窗位置、必点菜…"
              />
            </label>
            {formError && <div className="form-error">{formError}</div>}
            <div className="form-actions">
              <button type="button" className="pixel-btn ghost" onClick={() => setPlaceForm(null)}>
                取消
              </button>
              <button type="submit" className="pixel-btn primary">
                <PixelIcon name="check" size={15} /> {placeForm.id ? '保存修改' : '贴进行程'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(sortResult)}
        title="橘皮的建议顺序"
        eyebrow="AI ROUTE SORT"
        onClose={() => setSortResult(null)}
        size="lg"
        footer={
          sortResult ? (
            <>
              <button className="pixel-btn ghost" onClick={() => setSortResult(null)}>
                先不改
              </button>
              <button
                className="pixel-btn primary"
                disabled={!sortResult.changed}
                onClick={() => {
                  onApplySort(day.id, sortResult);
                  setSortResult(null);
                }}
              >
                <PixelIcon name="check" size={15} /> {sortResult.changed ? '应用新顺序' : '当前顺序已是最优'}
              </button>
            </>
          ) : null
        }
      >
        {sortResult && (
          <div className="sort-modal">
            <div className="sort-banner">
              <PixelIcon name="sparkle" size={18} />
              <div>
                <b>{sortResult.reason}</b>
                <small>按「{TRANSPORT_LABEL[transportMode]}」估算，综合了距离、折返和美食的用餐时段。</small>
              </div>
            </div>
            <div className="sort-stats">
              <div className="sort-stat">
                <small>调整前</small>
                <b>{sortResult.originalKm.toFixed(1)} km</b>
                <span>路上约 {sortResult.originalMinutes} 分钟</span>
              </div>
              <PixelIcon name="arrowRight" size={20} />
              <div className="sort-stat after">
                <small>调整后</small>
                <b>{sortResult.newKm.toFixed(1)} km</b>
                <span>路上约 {sortResult.newMinutes} 分钟</span>
              </div>
              <div className="sort-stat saved">
                <small>少走</small>
                <b>{sortResult.savedKm.toFixed(1)} km</b>
                <span>省下 {sortResult.savedMinutes} 分钟</span>
              </div>
            </div>
            <div className="sort-compare">
              <div className="sort-col">
                <h4>现在的顺序</h4>
                {day.places.map((p, i) => (
                  <div className="sort-row" key={p.id}>
                    <span>{i + 1}</span>
                    <div>
                      <b>{p.name}</b>
                      <small>{p.startTime} · {p.category}</small>
                    </div>
                  </div>
                ))}
              </div>
              <div className="sort-arrow">→</div>
              <div className="sort-col suggested">
                <h4>橘皮建议</h4>
                {sortResult.order.map((p, i) => {
                  const oldIdx = day.places.findIndex((x) => x.id === p.id);
                  const moved = oldIdx !== i;
                  return (
                    <div className={`sort-row ${moved ? 'moved' : ''}`} key={p.id}>
                      <span>{i + 1}</span>
                      <div>
                        <b>{p.name}</b>
                        <small>{sortResult.times[p.id]} · {p.category}{moved ? ' · 有调整' : ''}</small>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <p className="sort-footnote">
              应用后会更新地点顺序和建议时间，不会改动你的门票、备注或账本；可在底部提示条里一键撤销。
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
