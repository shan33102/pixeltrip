import { useEffect, useMemo, useState } from 'react';
import type { Day, Expense, ExpenseCategory, SplitMode, Trip } from '../types';
import { formatShort, weekday } from '../lib/date';
import { computeBalances, computeSettlements, equalShares, parseYuan, yuan } from '../lib/money';
import { EXPENSE_CATEGORY_COLOR, EXPENSE_CATEGORY_ICON, PixelIcon } from '../components/PixelIcon';
import { PixelAvatar, SectionLabel } from '../components/Atoms';
import { Modal } from '../components/Modal';
import { uid } from '../lib/storage';

const CATEGORIES: ExpenseCategory[] = ['交通', '住宿', '餐饮', '门票', '购物', '其他'];
const SPLIT_LABEL: Record<SplitMode, string> = { equal: '均分', custom: '自定义', percent: '按比例' };

interface ExpenseForm {
  id?: string;
  title: string;
  amount: string;
  category: ExpenseCategory;
  payerId: string;
  date: string;
  note: string;
  participants: string[];
  splitMode: SplitMode;
  custom: Record<string, string>;
  percents: Record<string, string>;
  createdAt?: string;
}

interface LedgerPageProps {
  trip: Trip;
  currentMemberId: string;
  onSaveExpense: (expense: Expense, isNew: boolean) => void;
  onDeleteExpense: (id: string) => void;
  onToast: (text: string, actionLabel?: string, onAction?: () => void) => void;
}

function trimMoney(cents: number): string {
  return (cents / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

function equalPercents(ids: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (!ids.length) return out;
  const base = Math.floor((10000 / ids.length)) / 100;
  let rest = Math.round((100 - base * ids.length) * 100);
  ids.forEach((id) => {
    out[id] = (base + (rest > 0 ? 0.01 : 0)).toFixed(2);
    if (rest > 0) rest -= 1;
  });
  return out;
}

function newExpenseForm(trip: Trip, currentMemberId: string): ExpenseForm {
  const ids = trip.members.map((m) => m.id);
  return {
    title: '',
    amount: '',
    category: '餐饮',
    payerId: currentMemberId || ids[0],
    date: trip.days[0]?.date || trip.startDate,
    note: '',
    participants: ids,
    splitMode: 'equal',
    custom: Object.fromEntries(ids.map((id) => [id, ''])),
    percents: equalPercents(ids),
  };
}

function editExpenseForm(e: Expense, memberIds: string[]): ExpenseForm {
  return {
    id: e.id,
    title: e.title,
    amount: trimMoney(e.amountCents),
    category: e.category,
    payerId: e.payerId,
    date: e.date,
    note: e.note,
    participants: e.participants,
    splitMode: e.splitMode,
    custom: Object.fromEntries(memberIds.map((id) => [id, trimMoney(e.shares[id] || 0)])),
    percents: Object.fromEntries(
      memberIds.map((id) => [id, e.amountCents ? (((e.shares[id] || 0) / e.amountCents) * 100).toFixed(2) : '0.00']),
    ),
    createdAt: e.createdAt,
  };
}

export function LedgerPage({ trip, currentMemberId, onSaveExpense, onDeleteExpense, onToast }: LedgerPageProps) {
  const [form, setForm] = useState<ExpenseForm | null>(null);
  const [formError, setFormError] = useState('');
  const [catFilter, setCatFilter] = useState<'全部' | ExpenseCategory>('全部');
  const [dayFilter, setDayFilter] = useState<string>('all');

  useEffect(() => {
    setCatFilter('全部');
    setDayFilter('all');
  }, [trip.id]);

  const nameOf = (id: string) => trip.members.find((m) => m.id === id)?.name || '某人';
  const memberOf = (id: string) => trip.members.find((m) => m.id === id) || trip.members[0];
  const balances = useMemo(() => computeBalances(trip.members, trip.expenses), [trip.members, trip.expenses]);
  const settlements = useMemo(() => computeSettlements(balances), [balances]);

  const total = trip.expenses.reduce((a, e) => a + e.amountCents, 0);
  const perPerson = Math.round(total / Math.max(1, trip.members.length));
  const budgetPct = Math.min(100, Math.round((total / Math.max(1, trip.budgetCents)) * 100));
  const remaining = trip.budgetCents - total;

  const byCategory = CATEGORIES.map((c) => ({
    category: c,
    cents: trip.expenses.filter((e) => e.category === c).reduce((a, e) => a + e.amountCents, 0),
  }))
    .filter((x) => x.cents > 0)
    .sort((a, b) => b.cents - a.cents);

  const filtered = trip.expenses
    .filter((e) => (catFilter === '全部' ? true : e.category === catFilter))
    .filter((e) => (dayFilter === 'all' ? true : e.date === dayFilter))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt)));

  const dayOfDate = (date: string): Day | undefined => trip.days.find((d) => d.date === date);

  const openNew = () => {
    setFormError('');
    setForm(newExpenseForm(trip, currentMemberId));
  };

  const openEdit = (e: Expense) => {
    setFormError('');
    const snapshot = [...new Set([...e.participants, ...Object.keys(e.shares), e.payerId])];
    setForm(editExpenseForm(e, snapshot));
  };

  const amountCents = form ? parseYuan(form.amount) : null;
  const selectedIds = form?.participants || [];
  const customPreview = useMemo(() => {
    if (!form) return { valid: false, shares: {} as Record<string, number>, sum: 0 };
    let sum = 0;
    let valid = true;
    const shares: Record<string, number> = {};
    for (const id of form.participants) {
      const cents = parseYuan(form.custom[id] || '0');
      if (cents === null) {
        valid = false;
        break;
      }
      shares[id] = cents;
      sum += cents;
    }
    return { valid, shares, sum };
  }, [form]);

  const percentPreview = useMemo(() => {
    if (!form) return { valid: false, shares: {} as Record<string, number>, sum: 0 };
    let sum = 0;
    let valid = true;
    const vals: Record<string, number> = {};
    for (const id of form.participants) {
      const raw = form.percents[id] ?? '';
      const n = Number(raw);
      if (raw.trim() === '' || !Number.isFinite(n) || n < 0 || n > 100) {
        valid = false;
        break;
      }
      vals[id] = n;
      sum += n;
    }
    if (Math.abs(sum - 100) > 0.011) valid = false;
    const shares: Record<string, number> = {};
    if (valid && amountCents !== null && amountCents > 0) {
      let allocated = 0;
      form.participants.forEach((id, i) => {
        if (i === form.participants.length - 1) shares[id] = Math.max(0, amountCents - allocated);
        else {
          const c = Math.round((amountCents * vals[id]) / 100);
          shares[id] = c;
          allocated += c;
        }
      });
    }
    return { valid, shares, sum };
  }, [form, amountCents]);

  const computedShares: Record<string, number> = useMemo(() => {
    if (!form || amountCents === null || amountCents <= 0) return {};
    if (form.splitMode === 'equal') return equalShares(amountCents, form.participants);
    if (form.splitMode === 'custom') return customPreview.valid ? customPreview.shares : {};
    return percentPreview.valid ? percentPreview.shares : {};
  }, [form, amountCents, customPreview, percentPreview]);

  const canSave = (() => {
    if (!form) return false;
    if (!form.title.trim()) return false;
    if (amountCents === null || amountCents <= 0) return false;
    if (!form.participants.length) return false;
    if (!trip.members.some((m) => m.id === form.payerId)) return false;
    if (form.splitMode === 'custom') return customPreview.valid && customPreview.sum === amountCents;
    if (form.splitMode === 'percent') return percentPreview.valid;
    return true;
  })();

  const changeMode = (mode: SplitMode) => {
    if (!form) return;
    const ids = form.participants;
    if (mode === form.splitMode) return;
    if (mode === 'custom') {
      const cents = amountCents && amountCents > 0 ? amountCents : 0;
      const shares = equalShares(cents, ids);
      setForm({ ...form, splitMode: mode, custom: Object.fromEntries(ids.map((id) => [id, trimMoney(shares[id] || 0)])) });
    } else if (mode === 'percent') {
      setForm({ ...form, splitMode: mode, percents: equalPercents(ids) });
    } else {
      setForm({ ...form, splitMode: mode });
    }
  };

  const toggleParticipant = (id: string) => {
    if (!form) return;
    const exists = form.participants.includes(id);
    const nextParticipants = exists ? form.participants.filter((x) => x !== id) : [...form.participants, id];
    const nextPercents = equalPercents(nextParticipants);
    setForm({
      ...form,
      participants: nextParticipants,
      percents: nextPercents,
      custom: Object.fromEntries(nextParticipants.map((pid) => [pid, form.custom[pid] || ''])),
    });
  };

  const submit = () => {
    if (!form) return;
    if (!canSave || amountCents === null) {
      setFormError(
        !form.title.trim()
          ? '先写一下这笔钱花在哪儿了。'
          : amountCents === null || amountCents <= 0
            ? '金额要大于 0，最多保留两位小数。'
            : !form.participants.length
              ? '至少选择一个参与分摊的人。'
              : form.splitMode === 'custom'
                ? `自定义金额加起来要等于总额，现在还差 ${yuan(Math.abs((amountCents || 0) - customPreview.sum))}。`
                : '按比例分摊的百分比加起来要等于 100%。',
      );
      return;
    }
    if (form.splitMode === 'custom' && customPreview.sum !== amountCents) {
      setFormError('自定义金额加起来要等于总额。');
      return;
    }
    const shares =
      form.splitMode === 'equal'
        ? equalShares(amountCents, form.participants)
        : form.splitMode === 'custom'
          ? customPreview.shares
          : percentPreview.shares;
    const expense: Expense = {
      id: form.id || uid('exp'),
      title: form.title.trim(),
      amountCents,
      category: form.category,
      payerId: form.payerId,
      participants: form.participants,
      splitMode: form.splitMode,
      shares,
      date: form.date,
      note: form.note.trim(),
      createdAt: form.createdAt || new Date().toISOString(),
    };
    onSaveExpense(expense, !form.id);
    setForm(null);
    onToast(form.id ? '账目已更新' : '已记下这一笔');
  };

  return (
    <>
      <div className="page left-page ledger-left">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">TRAVEL LEDGER</span>
            <h2>旅行账本</h2>
            <p>谁先垫了钱、谁该转给谁，这里自动算清楚。</p>
          </div>
          <button className="pixel-btn primary small" onClick={openNew}>
            <PixelIcon name="plus" size={14} /> 记一笔
          </button>
        </div>

        <div className="ledger-hero">
          <div className="ledger-hero-top">
            <div>
              <small>总支出</small>
              <strong>{yuan(total)}</strong>
            </div>
            <span className="ledger-budget-badge">{total <= trip.budgetCents ? '预算内' : '已超支'}</span>
          </div>
          <div className="pixel-progress big">
            <span style={{ width: `${budgetPct}%`, background: budgetPct > 95 ? '#E86A5A' : '#7FA88B' }} />
          </div>
          <div className="ledger-hero-foot">
            <span>预算 {yuan(trip.budgetCents)}</span>
            <span>{remaining >= 0 ? `还剩 ${yuan(remaining)}` : `超支 ${yuan(-remaining)}`}</span>
          </div>
          <div className="ledger-hero-stats">
            <div>
              <small>人均</small>
              <b>{yuan(perPerson)}</b>
            </div>
            <div>
              <small>笔数</small>
              <b>{trip.expenses.length} 笔</b>
            </div>
            <div>
              <small>已用</small>
              <b>{budgetPct}%</b>
            </div>
          </div>
        </div>

        <div className="ledger-section">
          <div className="card-head">
            <SectionLabel color="#E3B34F">花在哪儿了</SectionLabel>
            <span className="muted-small">按分类</span>
          </div>
          {byCategory.length ? (
            <div className="category-bars">
              {byCategory.map((c) => {
                const pct = Math.round((c.cents / Math.max(1, total)) * 100);
                return (
                  <div className="category-bar-row" key={c.category}>
                    <span className="cat-icon" style={{ background: EXPENSE_CATEGORY_COLOR[c.category] }}>
                      <PixelIcon name={EXPENSE_CATEGORY_ICON[c.category]} size={14} />
                    </span>
                    <span className="cat-name">{c.category}</span>
                    <div className="cat-track">
                      <span style={{ width: `${Math.max(4, pct)}%`, background: EXPENSE_CATEGORY_COLOR[c.category] }} />
                    </div>
                    <span className="cat-amount">{yuan(c.cents)}</span>
                    <small>{pct}%</small>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted-small">还没有支出，点右上角「记一笔」开始。</p>
          )}
        </div>

        <div className="ledger-section settlement-section">
          <div className="card-head">
            <SectionLabel color="#E86A5A">谁欠谁 · 最少转账</SectionLabel>
            <span className="muted-small">自动结算</span>
          </div>
          <div className="balance-chips">
            {balances.map((b) => {
              const m = memberOf(b.memberId);
              return (
                <div className={`balance-chip ${b.netCents >= 0 ? 'positive' : 'negative'}`} key={b.memberId}>
                  <PixelAvatar member={m} size={24} />
                  <span>{m.name}</span>
                  <b>{b.netCents === 0 ? '已结清' : yuan(b.netCents, true)}</b>
                </div>
              );
            })}
          </div>
          {settlements.length ? (
            <div className="settlement-list">
              {settlements.map((s, i) => (
                <div className="settlement-row" key={i}>
                  <span className="settle-person">
                    <PixelAvatar member={memberOf(s.from)} size={26} /> {nameOf(s.from)}
                  </span>
                  <span className="settle-arrow">
                    <i>转给</i>
                    <PixelIcon name="arrowRight" size={18} />
                  </span>
                  <span className="settle-person">
                    <PixelAvatar member={memberOf(s.to)} size={26} /> {nameOf(s.to)}
                  </span>
                  <strong>{yuan(s.amountCents)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <div className="settled-empty">
              <PixelIcon name="check" size={18} /> 大家已经互不相欠，账目清清爽爽。
            </div>
          )}
          <p className="settlement-note">按「最少转账次数」贪心匹配，不一定是唯一方案，但每一笔都有据可查。</p>
        </div>
      </div>

      <div className="page right-page ledger-right">
        <div className="page-heading compact">
          <div>
            <span className="eyebrow">EXPENSE DETAILS</span>
            <h2>账目明细</h2>
            <p>每一笔都写清楚：谁付的、几个人分、怎么分。</p>
          </div>
        </div>

        <div className="ledger-filters">
          <div className="filter-chips scroll">
            <button className={`filter-chip ${catFilter === '全部' ? 'active' : ''}`} onClick={() => setCatFilter('全部')}>
              全部 {trip.expenses.length}
            </button>
            {CATEGORIES.map((c) => {
              const count = trip.expenses.filter((e) => e.category === c).length;
              if (!count) return null;
              return (
                <button
                  key={c}
                  className={`filter-chip ${catFilter === c ? 'active' : ''}`}
                  onClick={() => setCatFilter(c)}
                >
                  {c} {count}
                </button>
              );
            })}
          </div>
          <select className="tiny-select" value={dayFilter} onChange={(e) => setDayFilter(e.target.value)} aria-label="按日期筛选">
            <option value="all">全部日期</option>
            {trip.days.map((d, i) => (
              <option value={d.date} key={d.id}>
                Day {i + 1} · {formatShort(d.date)} {weekday(d.date)}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="empty-state-box">
            <PixelIcon name="wallet" size={32} />
            <h3>{trip.expenses.length ? '这个筛选下没有账目' : '账本还是空的'}</h3>
            <p>{trip.expenses.length ? '换一个分类或日期看看。' : '第一笔可以从一杯咖啡或一顿火锅开始。'}</p>
            {!trip.expenses.length && (
              <button className="pixel-btn primary small" onClick={openNew}>
                <PixelIcon name="plus" size={14} /> 记第一笔
              </button>
            )}
          </div>
        ) : (
          <div className="expense-list">
            {filtered.map((e) => {
              const d = dayOfDate(e.date);
              const di = d ? trip.days.findIndex((x) => x.id === d.id) : -1;
              const color = EXPENSE_CATEGORY_COLOR[e.category];
              return (
                <div className="expense-card" key={e.id}>
                  <span className="expense-cat-strip" style={{ background: color }} />
                  <span className="expense-icon" style={{ background: color }}>
                    <PixelIcon name={EXPENSE_CATEGORY_ICON[e.category]} size={18} />
                  </span>
                  <div className="expense-main">
                    <div className="expense-title-row">
                      <h4>{e.title}</h4>
                      <strong>{yuan(e.amountCents)}</strong>
                    </div>
                    <div className="expense-meta">
                      <span>
                        <PixelAvatar member={memberOf(e.payerId)} size={18} /> {nameOf(e.payerId)} 垫付
                      </span>
                      <span>{e.participants.length} 人 · {SPLIT_LABEL[e.splitMode]}</span>
                      <span>{di >= 0 ? `Day ${di + 1}` : ''} {formatShort(e.date)}</span>
                    </div>
                    {e.note && <p className="expense-note">{e.note}</p>}
                    <div className="expense-shares">
                      {e.participants.map((pid) => (
                        <span key={pid}>
                          {nameOf(pid)} {yuan(e.shares[pid] || 0)}
                        </span>
                      ))}
                      {!e.participants.includes(e.payerId) && <span>{nameOf(e.payerId)} 不参与分摊</span>}
                    </div>
                  </div>
                  <div className="expense-actions">
                    <button className="mini-icon-btn" onClick={() => openEdit(e)} aria-label={`编辑 ${e.title}`} title="编辑">
                      <PixelIcon name="edit" size={14} />
                    </button>
                    <button
                      className="mini-icon-btn danger"
                      onClick={() => {
                        const snapshot = e;
                        onDeleteExpense(e.id);
                        onToast(`已删除「${e.title}」`, '撤销', () => onSaveExpense(snapshot, true));
                      }}
                      aria-label={`删除 ${e.title}`}
                      title="删除"
                    >
                      <PixelIcon name="trash" size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
            <div className="ledger-list-foot">
              <span>当前筛选合计</span>
              <b>{yuan(filtered.reduce((a, e) => a + e.amountCents, 0))}</b>
            </div>
          </div>
        )}

        <div className="page-footnote">
          <span>金额以元展示，计算以「分」为单位</span>
          <span>改一笔账，余额和结算会自动重算</span>
        </div>
      </div>

      <Modal
        open={Boolean(form)}
        title={form?.id ? '编辑这一笔' : '记一笔'}
        eyebrow={form?.id ? 'EDIT EXPENSE' : 'NEW EXPENSE'}
        onClose={() => setForm(null)}
        size="lg"
      >
        {form && (
          <form
            className="pixel-form expense-form"
            onSubmit={(ev) => {
              ev.preventDefault();
              submit();
            }}
          >
            <div className="field-row">
              <label className="field grow">
                <span>花在哪儿了 *</span>
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="例如：奎星楼火锅"
                  autoFocus
                />
              </label>
              <label className="field amount-field">
                <span>金额（元）*</span>
                <input
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="0.00"
                  inputMode="decimal"
                />
              </label>
            </div>

            <div className="field-row three">
              <label className="field">
                <span>分类</span>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}>
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>谁垫付的</span>
                <select value={form.payerId} onChange={(e) => setForm({ ...form, payerId: e.target.value })}>
                  {trip.members.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>日期</span>
                <select value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}>
                  {trip.days.map((d, i) => (
                    <option value={d.date} key={d.id}>
                      Day {i + 1} · {formatShort(d.date)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="form-block">
              <div className="form-block-head">
                <span>谁参与分摊</span>
                <small>付款人也可以不参与分摊</small>
              </div>
              <div className="participant-row">
                {trip.members.map((m) => {
                  const active = form.participants.includes(m.id);
                  return (
                    <button
                      type="button"
                      key={m.id}
                      className={`participant-chip ${active ? 'active' : ''}`}
                      onClick={() => toggleParticipant(m.id)}
                    >
                      <span className={`pixel-checkbox ${active ? 'checked' : ''}`}>{active && <PixelIcon name="check" size={11} />}</span>
                      <PixelAvatar member={m} size={22} /> {m.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-block">
              <div className="form-block-head">
                <span>怎么分</span>
                <div className="mode-segmented">
                  {(['equal', 'custom', 'percent'] as SplitMode[]).map((m) => (
                    <button type="button" key={m} className={form.splitMode === m ? 'active' : ''} onClick={() => changeMode(m)}>
                      {SPLIT_LABEL[m]}
                    </button>
                  ))}
                </div>
              </div>

              {form.participants.length === 0 ? (
                <p className="form-error">至少选一个参与分摊的人。</p>
              ) : form.splitMode === 'equal' ? (
                <div className="split-preview equal">
                  {form.participants.map((pid) => (
                    <div key={pid}>
                      <span>{nameOf(pid)}</span>
                      <b>{amountCents && amountCents > 0 ? yuan(equalShares(amountCents, form.participants)[pid] || 0) : '—'}</b>
                    </div>
                  ))}
                  <p>除不尽的分币会自动分给前面的人，合计始终等于总额。</p>
                </div>
              ) : form.splitMode === 'custom' ? (
                <div className="split-editor">
                  <div className="split-editor-list">
                    {form.participants.map((pid) => (
                      <label key={pid} className="split-input-row">
                        <span>
                          <PixelAvatar member={memberOf(pid)} size={22} /> {nameOf(pid)}
                        </span>
                        <span className="input-with-prefix">
                          <i>¥</i>
                          <input
                            value={form.custom[pid] || ''}
                            onChange={(e) => setForm({ ...form, custom: { ...form.custom, [pid]: e.target.value } })}
                            placeholder="0.00"
                            inputMode="decimal"
                          />
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className={`split-sum ${customPreview.valid && amountCents !== null && customPreview.sum === amountCents ? 'ok' : 'bad'}`}>
                    <span>
                      已分配 {yuan(customPreview.sum)}
                      {amountCents !== null ? ` / 总额 ${yuan(amountCents)}` : ''}
                    </span>
                    <b>
                      {customPreview.valid && amountCents !== null
                        ? customPreview.sum === amountCents
                          ? '刚好分完'
                          : customPreview.sum < amountCents
                            ? `还差 ${yuan(amountCents - customPreview.sum)}`
                            : `超出 ${yuan(customPreview.sum - amountCents)}`
                        : '有金额没填对'}
                    </b>
                  </div>
                </div>
              ) : (
                <div className="split-editor">
                  <div className="split-editor-list">
                    {form.participants.map((pid) => (
                      <label key={pid} className="split-input-row">
                        <span>
                          <PixelAvatar member={memberOf(pid)} size={22} /> {nameOf(pid)}
                        </span>
                        <span className="input-with-prefix percent">
                          <input
                            value={form.percents[pid] || ''}
                            onChange={(e) => setForm({ ...form, percents: { ...form.percents, [pid]: e.target.value } })}
                            placeholder="0"
                            inputMode="decimal"
                          />
                          <i>%</i>
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className={`split-sum ${percentPreview.valid ? 'ok' : 'bad'}`}>
                    <span>比例合计 {percentPreview.sum.toFixed(2)}%</span>
                    <b>{percentPreview.valid ? '刚好 100%' : '需要等于 100%'}</b>
                  </div>
                  {percentPreview.valid && amountCents && amountCents > 0 && (
                    <div className="percent-result">
                      {form.participants.map((pid) => (
                        <span key={pid}>
                          {nameOf(pid)} <b>{yuan(percentPreview.shares[pid] || 0)}</b>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <label className="field">
              <span>备注（可选）</span>
              <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="例如：阿满买大件，小林只要一个冰箱贴" />
            </label>

            {formError && <div className="form-error">{formError}</div>}
            <div className="form-actions">
              <button type="button" className="pixel-btn ghost" onClick={() => setForm(null)}>
                取消
              </button>
              <button type="submit" className="pixel-btn primary" disabled={!canSave}>
                <PixelIcon name="check" size={15} /> {form.id ? '保存修改' : '记下这一笔'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
