import { useEffect, useMemo, useState } from 'react';
import type { PackingItem, PackingProfile, Trip } from '../types';
import { monthOf } from '../lib/date';
import { generatePackingDrafts, LUGGAGE_OPTIONS, mergePacking, PACKING_ACTIVITIES } from '../lib/packing';
import { PixelIcon } from '../components/PixelIcon';
import { SectionLabel } from '../components/Atoms';
import { Modal } from '../components/Modal';
import { uid } from '../lib/storage';

const CATEGORY_ORDER = ['证件', '衣物', '洗护', '电子', '药品', '其他'];
const CATEGORY_ICON: Record<string, string> = {
  证件: 'ticket',
  衣物: 'bag',
  洗护: 'cloud',
  电子: 'camera',
  药品: 'heart',
  其他: 'star',
};
const CATEGORY_COLOR: Record<string, string> = {
  证件: '#E3B34F',
  衣物: '#E86A5A',
  洗护: '#7FB5D6',
  电子: '#9C8FC4',
  药品: '#7FA88B',
  其他: '#D48B4A',
};

interface PackingPageProps {
  trip: Trip;
  onUpdatePacking: (items: PackingItem[], activity?: string) => void;
  onToast: (text: string) => void;
}

export function PackingPage({ trip, onUpdatePacking, onToast }: PackingPageProps) {
  const [genOpen, setGenOpen] = useState(false);
  const [activities, setActivities] = useState<string[]>(trip.packingProfile.activities);
  const [luggage, setLuggage] = useState<PackingProfile['luggage']>(trip.packingProfile.luggage);
  const [newCategory, setNewCategory] = useState('其他');
  const [newName, setNewName] = useState('');

  useEffect(() => {
    setActivities(trip.packingProfile.activities);
    setLuggage(trip.packingProfile.luggage);
  }, [trip.id]);

  const total = trip.packing.length;
  const checked = trip.packing.filter((p) => p.checked).length;
  const pct = total ? Math.round((checked / total) * 100) : 0;
  const month = monthOf(trip.startDate);

  const groups = useMemo(() => {
    const names = [...CATEGORY_ORDER, ...Array.from(new Set(trip.packing.map((p) => p.category))).filter((c) => !CATEGORY_ORDER.includes(c))];
    return names
      .map((cat) => ({ category: cat, items: trip.packing.filter((p) => p.category === cat) }))
      .filter((g) => g.items.length > 0);
  }, [trip.packing]);

  const openGen = () => {
    setActivities(trip.packingProfile.activities);
    setLuggage(trip.packingProfile.luggage);
    setGenOpen(true);
  };

  const runGenerate = () => {
    const profile: PackingProfile = { activities, luggage };
    const nextTrip: Trip = { ...trip, packingProfile: profile };
    const drafts = generatePackingDrafts(nextTrip);
    const merged = mergePacking(trip.packing, drafts);
    onUpdatePacking(merged, '让橘皮重新整理了行李清单');
    setGenOpen(false);
    onToast(checked > 0 ? '清单已更新，已勾选的物品帮你留着' : '行李清单已生成，可以开始打勾了');
  };

  const toggle = (id: string) => {
    onUpdatePacking(trip.packing.map((p) => (p.id === id ? { ...p, checked: !p.checked } : p)));
  };

  const removeItem = (id: string) => {
    onUpdatePacking(trip.packing.filter((p) => p.id !== id));
  };

  const addCustom = () => {
    const name = newName.trim();
    if (!name) {
      onToast('先写一下要带什么');
      return;
    }
    if (trip.packing.some((p) => p.name === name)) {
      onToast('清单里已经有这一项了');
      return;
    }
    const item: PackingItem = {
      id: uid('pk'),
      category: newCategory,
      name,
      quantity: '1',
      reason: '自己加的',
      checked: false,
      custom: true,
    };
    onUpdatePacking([...trip.packing, item], `在行李清单里加了「${name}」`);
    setNewName('');
    onToast('已加入清单');
  };

  return (
    <>
      <div className="page left-page packing-left">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">PACKING LIST</span>
            <h2>行李清单</h2>
            <p>按天数、季节、目的地和活动生成，不再靠临出门前硬想。</p>
          </div>
          <button className="pixel-btn primary small" onClick={openGen}>
            <PixelIcon name="sparkle" size={14} /> AI 生成
          </button>
        </div>

        <div className="packing-hero">
          <div className="packing-case">
            <div className="packing-case-handle" />
            <div className="packing-case-body">
              <div className="packing-case-top">
                <PixelIcon name="suitcase" size={22} /> PACKING
              </div>
              <div className="packing-case-grid">
                {Array.from({ length: 12 }).map((_, i) => (
                  <span key={i} className={i < Math.round((pct / 100) * 12) ? 'filled' : ''} />
                ))}
              </div>
              <strong>{pct}%</strong>
              <small>{checked} / {total} 件已打包</small>
            </div>
            <span className="packing-case-wheel left" />
            <span className="packing-case-wheel right" />
          </div>
          <div className="packing-profile-list">
            <div>
              <small>行程</small>
              <b>{trip.days.length} 天 {trip.days.length - 1} 夜 · {trip.destination}</b>
            </div>
            <div>
              <small>季节</small>
              <b>{month} 月 · {month === 12 || month <= 2 ? '冬季' : month >= 6 && month <= 8 ? '夏季' : '春秋'}</b>
            </div>
            <div>
              <small>活动</small>
              <b>{trip.packingProfile.activities.join(' · ') || '未选择'}</b>
            </div>
            <div>
              <small>行李规格</small>
              <b>{trip.packingProfile.luggage}</b>
            </div>
            <button className="text-link" onClick={openGen}>
              调整条件，重新生成 <PixelIcon name="arrowRight" size={13} />
            </button>
          </div>
        </div>

        <div className="packing-stats">
          <div>
            <strong>{checked}</strong>
            <small>已打包</small>
          </div>
          <div>
            <strong>{total - checked}</strong>
            <small>还没装</small>
          </div>
          <div>
            <strong>{total}</strong>
            <small>清单总数</small>
          </div>
        </div>

        <div className="packing-rules">
          <SectionLabel color="#7FA88B">打包小原则</SectionLabel>
          <ul>
            <li><b>证件和充电宝</b>放随身包，不塞进托运箱。</li>
            <li>液体分装，<b>雨伞</b>看天气最后确认一次。</li>
            <li>每勾掉一件，就离出发更近一点。</li>
          </ul>
        </div>

        <div className="packing-tip-card">
          <PixelIcon name="sparkle" size={18} />
          <p>
            {total === 0
              ? '清单还是空的。点「AI 生成」，橘皮会根据你的行程列一份。'
              : checked === total
                ? '全部打包完成！可以合上箱子，安心等出发了。'
                : `还有 ${total - checked} 件没装。${month === 12 || month <= 2 ? '厚外套和润唇膏别忘了。' : month >= 6 && month <= 8 ? '防晒和驱蚊水记得放最外面。' : '薄外套和雨具可以最后检查一遍。'}`}
          </p>
        </div>
      </div>

      <div className="page right-page packing-right">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">CHECK BY CATEGORY</span>
            <h2>一件一件打勾</h2>
            <p>已勾选的状态会保留，重新生成也不会丢。</p>
          </div>
          <span className="packing-progress-text">{checked} / {total}</span>
        </div>

        <div className="pixel-progress packing-progress">
          <span style={{ width: `${pct}%`, background: '#7FA88B' }} />
        </div>

        {total === 0 ? (
          <div className="empty-state-box">
            <PixelIcon name="suitcase" size={34} />
            <h3>还没有行李清单</h3>
            <p>让橘皮按 3 天 2 夜、12 月和你们的玩法，先列一份基础清单。</p>
            <button className="pixel-btn primary" onClick={openGen}>
              <PixelIcon name="sparkle" size={15} /> 让橘皮生成清单
            </button>
          </div>
        ) : (
          <div className="packing-groups">
            {groups.map((g) => {
              const gChecked = g.items.filter((p) => p.checked).length;
              const color = CATEGORY_COLOR[g.category] || '#8B8273';
              return (
                <div className="packing-group" key={g.category}>
                  <div className="packing-group-head">
                    <span className="packing-cat-icon" style={{ background: color }}>
                      <PixelIcon name={CATEGORY_ICON[g.category] || 'star'} size={15} />
                    </span>
                    <h3>{g.category}</h3>
                    <small>{gChecked} / {g.items.length}</small>
                    <span className="packing-group-line" />
                  </div>
                  <div className="packing-items">
                    {g.items.map((item) => (
                      <div className={`packing-item ${item.checked ? 'checked' : ''}`} key={item.id}>
                        <button
                          className={`pixel-checkbox big ${item.checked ? 'checked' : ''}`}
                          onClick={() => toggle(item.id)}
                          aria-label={item.checked ? `取消勾选 ${item.name}` : `勾选 ${item.name}`}
                        >
                          {item.checked && <PixelIcon name="check" size={14} />}
                        </button>
                        <button className="packing-item-main" onClick={() => toggle(item.id)}>
                          <span className="packing-item-name">
                            {item.name}
                            {item.quantity && <em>× {item.quantity}</em>}
                          </span>
                          {item.reason && <small>{item.reason}</small>}
                        </button>
                        <button className="mini-icon-btn danger packing-del" onClick={() => removeItem(item.id)} aria-label={`删除 ${item.name}`} title="从清单移除">
                          <PixelIcon name="close" size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="packing-add-row">
          <select value={newCategory} onChange={(e) => setNewCategory(e.target.value)} aria-label="自定义物品分类">
            {CATEGORY_ORDER.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addCustom();
            }}
            placeholder="自己再加一件，比如：晕车药"
            aria-label="自定义物品名称"
          />
          <button className="pixel-btn small" onClick={addCustom}>
            <PixelIcon name="plus" size={14} /> 添加
          </button>
        </div>

        <div className="page-footnote">
          <span>清单会随行程天数与月份变化</span>
          <span>勾选状态自动保存</span>
        </div>
      </div>

      <Modal open={genOpen} title="让橘皮整理行李" eyebrow="AI PACKING" onClose={() => setGenOpen(false)} size="md">
        <div className="packing-modal">
          <div className="packing-modal-summary">
            <PixelIcon name="sparkle" size={20} />
            <p>
              我会参考 <b>{trip.days.length} 天 {trip.days.length - 1} 夜</b>、<b>{month} 月</b>、<b>{trip.destination}</b> 和下面的活动类型来列清单。
              {total > 0 && ' 已有的物品会保留勾选状态，只补充或调整数量。'}
            </p>
          </div>
          <div className="form-block">
            <div className="form-block-head">
              <span>这次旅行会做些什么？</span>
              <small>可多选</small>
            </div>
            <div className="activity-chips">
              {PACKING_ACTIVITIES.map((a) => {
                const active = activities.includes(a);
                return (
                  <button
                    key={a}
                    className={`activity-chip ${active ? 'active' : ''}`}
                    onClick={() => setActivities((prev) => (active ? prev.filter((x) => x !== a) : [...prev, a]))}
                  >
                    <span className={`pixel-checkbox ${active ? 'checked' : ''}`}>{active && <PixelIcon name="check" size={10} />}</span>
                    {a}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="form-block">
            <div className="form-block-head">
              <span>行李规格</span>
            </div>
            <div className="luggage-options">
              {LUGGAGE_OPTIONS.map((l) => (
                <button key={l} className={`luggage-option ${luggage === l ? 'active' : ''}`} onClick={() => setLuggage(l)}>
                  <PixelIcon name="suitcase" size={18} />
                  <b>{l}</b>
                  <small>{l === '轻装' ? '一个登机箱' : l === '常规' ? '24 寸左右' : '托运大箱'}</small>
                </button>
              ))}
            </div>
          </div>
          <p className="field-hint">生成基于本地规则，不会把数据发到外部；清单可以继续手动增删。</p>
          <div className="form-actions">
            <button className="pixel-btn ghost" onClick={() => setGenOpen(false)}>
              取消
            </button>
            <button className="pixel-btn primary" onClick={runGenerate}>
              <PixelIcon name="sparkle" size={15} /> {total > 0 ? '更新清单' : '生成清单'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
