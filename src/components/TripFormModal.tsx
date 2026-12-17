import { useEffect, useState } from 'react';
import type { CoverTheme, Member, Trip } from '../types';
import { CITY_PRESETS, COVER_THEMES, getCityByCode } from '../data/cities';
import { addDays, diffDays, todayStr } from '../lib/date';
import { parseYuan, yuan } from '../lib/money';
import { Modal } from './Modal';
import { PixelIcon } from './PixelIcon';
import { CoverScene, Tape } from './Atoms';

export interface TripFormInput {
  title: string;
  destination: string;
  cityCode: string;
  center: { lng: number; lat: number };
  startDate: string;
  endDate: string;
  budgetCents: number;
  cover: CoverTheme;
  members: Array<Pick<Member, 'id' | 'name' | 'color' | 'face' | 'role'>>;
}

interface TripFormModalProps {
  open: boolean;
  mode: 'new' | 'edit';
  trip?: Trip | null;
  onClose: () => void;
  onSubmit: (input: TripFormInput) => void;
  onToast: (text: string) => void;
}

export function TripFormModal({ open, mode, trip, onClose, onSubmit, onToast }: TripFormModalProps) {
  const [title, setTitle] = useState('');
  const [cityCode, setCityCode] = useState('chengdu');
  const [startDate, setStartDate] = useState(addDays(todayStr(), 7));
  const [endDate, setEndDate] = useState(addDays(todayStr(), 9));
  const [budget, setBudget] = useState('3000');
  const [cover, setCover] = useState<CoverTheme>('coral');
  const [membersText, setMembersText] = useState('我, 旅伴');
  const [error, setError] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setTitleTouched(mode === 'edit');
    if (mode === 'edit' && trip) {
      setTitle(trip.title);
      setCityCode(trip.cityCode);
      setStartDate(trip.startDate);
      setEndDate(trip.endDate);
      setBudget(String(trip.budgetCents / 100));
      setCover(trip.cover);
      setMembersText(trip.members.map((m) => m.name).join('、'));
    } else {
      const start = addDays(todayStr(), 7);
      setTitle('');
      setCityCode('chengdu');
      setStartDate(start);
      setEndDate(addDays(start, 2));
      setBudget('3000');
      setCover('coral');
      setMembersText('我、旅伴');
    }
  }, [open, mode, trip]);

  const city = getCityByCode(cityCode);
  const nights = Math.max(0, diffDays(startDate, endDate));

  const changeCity = (code: string) => {
    setCityCode(code);
    const next = getCityByCode(code);
    if (!titleTouched || !title.trim()) {
      setTitle(`${next.name} · 我的新旅程`);
    }
  };

  const changeStart = (v: string) => {
    setStartDate(v);
    if (!v) return;
    if (endDate < v || diffDays(v, endDate) > 14) setEndDate(addDays(v, 2));
  };

  const submit = () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('给旅程起个标题吧。');
      return;
    }
    if (!startDate || !endDate) {
      setError('出发和返程日期都要选。');
      return;
    }
    if (endDate < startDate) {
      setError('返程日期不能早于出发日期。');
      return;
    }
    if (diffDays(startDate, endDate) > 14) {
      setError('演示版最多规划 15 天，分两次旅程记录会更清爽。');
      return;
    }
    const budgetCents = parseYuan(budget);
    if (budgetCents === null || budgetCents < 0) {
      setError('预算请填 0 或正的金额，最多两位小数。');
      return;
    }
    const names = membersText
      .split(/[、,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!names.length) {
      setError('至少留一个同行人的名字。');
      return;
    }
    if (names.length > 6) {
      setError('演示版最多 6 位同行人。');
      return;
    }
    const colors = ['#E86A5A', '#7FA88B', '#9C8FC4', '#7FB5D6', '#E3B34F', '#E58FA6'];
    const members: TripFormInput['members'] = names.map((name, i) => {
      const old = mode === 'edit' ? trip?.members[i] : undefined;
      return {
        id: old?.id || `m-${Date.now().toString(36)}-${i}`,
        name,
        color: old?.color || colors[i % colors.length],
        face: old?.face ?? i % 4,
        role: i === 0 ? 'owner' : old?.role === 'owner' ? 'editor' : old?.role || 'editor',
      };
    });
    onSubmit({
      title: cleanTitle,
      destination: city.name,
      cityCode: city.code,
      center: city.center,
      startDate,
      endDate,
      budgetCents,
      cover,
      members,
    });
    onToast(mode === 'edit' ? '旅程信息已更新' : '新旅程已建好，去贴第一站吧');
    onClose();
  };

  return (
    <Modal
      open={open}
      title={mode === 'edit' ? '编辑旅程信息' : '新建一本旅行手帐'}
      eyebrow={mode === 'edit' ? 'EDIT TRIP' : 'NEW TRIP'}
      onClose={onClose}
      size="lg"
    >
      <form
        className="pixel-form trip-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="field-row">
          <label className="field grow">
            <span>旅程标题 *</span>
            <input
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setTitleTouched(true);
              }}
              placeholder="例如：成都 · 慢一点，吃一点"
              autoFocus
            />
          </label>
          <label className="field city-field">
            <span>目的地</span>
            <select value={cityCode} onChange={(e) => changeCity(e.target.value)}>
              {CITY_PRESETS.map((c) => (
                <option value={c.code} key={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="trip-cover-preview" style={{ background: COVER_THEMES.find((c) => c.id === cover)?.soft }}>
          <Tape color={COVER_THEMES.find((c) => c.id === cover)?.color} rotate={-4} width={70} style={{ top: -4, left: 18 }} />
          <div className="trip-cover-preview-art">
            <CoverScene themeId={cover} />
          </div>
          <div className="trip-cover-preview-text">
            <span>{city.latin} · {nights + 1}D{nights}N</span>
            <b>{title || '你的旅程标题'}</b>
            <small>{city.tagline}</small>
          </div>
        </div>

        <div className="field-row three">
          <label className="field">
            <span>出发日期</span>
            <input type="date" value={startDate} onChange={(e) => changeStart(e.target.value)} />
          </label>
          <label className="field">
            <span>返程日期</span>
            <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
          <label className="field">
            <span>总预算（元）</span>
            <input value={budget} onChange={(e) => setBudget(e.target.value)} inputMode="decimal" placeholder="3000" />
          </label>
        </div>
        <p className="field-hint">
          共 {nights + 1} 天 {nights} 夜，预算 {parseYuan(budget) !== null ? yuan(parseYuan(budget) as number) : '—'}。{mode === 'edit' ? '缩短天数会移除后面的日期和对应账目，请谨慎操作。' : '也支持成都、重庆、西安、大理、长沙等预设城市。'}
        </p>

        <div className="field-row">
          <label className="field grow">
            <span>同行的人（用顿号或逗号分隔，最多 6 人）</span>
            <input value={membersText} onChange={(e) => setMembersText(e.target.value)} placeholder="我、阿满、七七" />
          </label>
        </div>

        <div className="field">
          <span>封面主题</span>
          <div className="cover-theme-row">
            {COVER_THEMES.map((c) => (
              <button
                type="button"
                key={c.id}
                className={`cover-theme-choice ${cover === c.id ? 'active' : ''}`}
                onClick={() => setCover(c.id)}
                aria-label={c.name}
              >
                <span style={{ background: c.color }} />
                <small>{c.name}</small>
              </button>
            ))}
          </div>
        </div>

        {error && <div className="form-error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="pixel-btn ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="pixel-btn primary">
            <PixelIcon name="check" size={15} /> {mode === 'edit' ? '保存旅程信息' : '开始规划'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
