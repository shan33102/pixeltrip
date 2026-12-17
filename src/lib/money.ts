import type { Expense, Member } from '../types';

export function yuan(cents: number, withSign = false): string {
  const sign = cents < 0 ? '-' : withSign && cents > 0 ? '+' : '';
  const abs = Math.abs(cents);
  const hasFraction = abs % 100 !== 0;
  const text = (abs / 100).toLocaleString('zh-CN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${sign}¥${text}`;
}

export function parseYuan(input: string): number | null {
  const clean = input.replace(/[¥,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const n = Number(clean);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export function equalShares(amountCents: number, participantIds: string[]): Record<string, number> {
  const shares: Record<string, number> = {};
  if (!participantIds.length) return shares;
  const base = Math.floor(amountCents / participantIds.length);
  let rest = amountCents - base * participantIds.length;
  for (const id of participantIds) {
    shares[id] = base + (rest > 0 ? 1 : 0);
    if (rest > 0) rest -= 1;
  }
  return shares;
}

export interface BalanceRow {
  memberId: string;
  paidCents: number;
  owedCents: number;
  netCents: number;
}

export function computeBalances(members: Member[], expenses: Expense[]): BalanceRow[] {
  const rows: Record<string, BalanceRow> = {};
  for (const m of members) {
    rows[m.id] = { memberId: m.id, paidCents: 0, owedCents: 0, netCents: 0 };
  }
  for (const e of expenses) {
    if (rows[e.payerId]) rows[e.payerId].paidCents += e.amountCents;
    for (const [memberId, share] of Object.entries(e.shares)) {
      if (rows[memberId]) rows[memberId].owedCents += share;
    }
  }
  for (const row of Object.values(rows)) row.netCents = row.paidCents - row.owedCents;
  return Object.values(rows);
}

export interface Settlement {
  from: string;
  to: string;
  amountCents: number;
}

/** Greedy minimal-ish transfer suggestion: always clear the largest debtor against the largest creditor. */
export function computeSettlements(balances: BalanceRow[]): Settlement[] {
  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({ id: b.memberId, amount: -b.netCents }))
    .sort((a, b) => b.amount - a.amount);
  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({ id: b.memberId, amount: b.netCents }))
    .sort((a, b) => b.amount - a.amount);
  const result: Settlement[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    if (pay > 0) result.push({ from: debtors[i].id, to: creditors[j].id, amountCents: pay });
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount === 0) i += 1;
    if (creditors[j].amount === 0) j += 1;
  }
  return result;
}

export function sumCents(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
