// Shared by the web app and the mobile app.
// When the budget goes below zero, the shortfall can be moved into a repayment: the budget is set
// back to ¥0 and the shortfall is paid back out of the daily budget, a fixed amount each day.

export interface Repayment {
  remaining: number; // yen still to pay back
  perDay: number; // yen kept back from each day's daily budget
}

// Choose the repayment by how many days it takes, or by how much is repaid each day
export type RepaymentMode = 'days' | 'amount';

export const MAX_REPAYMENT_DAYS = 365;

export interface RepaymentPlan {
  perDay: number;
  days: number;
  lastAmount: number; // the last day repays only what is left
  endDate: string; // YYYY-MM-DD (JST) of the last repayment
}

export type PlanResult = { plan: RepaymentPlan } | { error: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const yen = (amount: number) => `¥${amount.toLocaleString('ja-JP')}`;

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().split('T')[0];

function planFor(total: number, perDay: number, today: string): RepaymentPlan {
  const days = Math.ceil(total / perDay);
  // Repaying starts with tomorrow's daily budget, so the last repayment is `days` days from today
  return { perDay, days, lastAmount: total - perDay * (days - 1), endDate: addDays(today, days) };
}

// Preview for the repayment form: `input` is a number of days or a yen amount per day.
// No more than the daily budget can be kept back per day, so a day never adds a negative amount.
export function planRepayment(total: number, mode: RepaymentMode, input: string, dailyBudget: number, today: string): PlanResult {
  if (total <= 0) return { error: 'There is nothing to repay.' };
  if (dailyBudget <= 0) return { error: 'Set a daily budget first: repayments come out of it.' };
  const value = Number(input);
  if (input.trim() === '' || !Number.isInteger(value) || value < 1) {
    return { error: mode === 'days' ? 'Enter the number of days.' : 'Enter the amount to repay per day.' };
  }
  const minDays = Math.ceil(total / dailyBudget);
  const minPerDay = Math.ceil(total / MAX_REPAYMENT_DAYS);
  if (mode === 'days') {
    if (value > MAX_REPAYMENT_DAYS) return { error: `Enter up to ${MAX_REPAYMENT_DAYS} days.` };
    if (value < minDays) {
      return { error: `It takes at least ${minDays} days: up to the daily budget (${yen(dailyBudget)}) can be repaid per day.` };
    }
    return { plan: planFor(total, Math.ceil(total / value), today) };
  }
  if (value > dailyBudget) return { error: `Enter up to the daily budget (${yen(dailyBudget)}).` };
  if (value < minPerDay) return { error: `Enter at least ${yen(minPerDay)}, to finish within ${MAX_REPAYMENT_DAYS} days.` };
  return { plan: planFor(total, Math.min(value, total), today) };
}

// One-line summary of a plan, e.g. "¥500/day for 6 days, paid off on 2026/12/20"
export function describePlan(plan: RepaymentPlan): string {
  const last = plan.lastAmount !== plan.perDay ? ` (last day ${yen(plan.lastAmount)})` : '';
  return `${yen(plan.perDay)}/day for ${plan.days} day${plan.days === 1 ? '' : 's'}${last}, paid off on ${plan.endDate.replace(/-/g, '/')}`;
}

// The current repayment as a plan, to show how it continues from today
export const getCurrentPlan = (repayment: Repayment, today: string) => planFor(repayment.remaining, repayment.perDay, today);

// Amount repaid when `days` days pass, each adding `dailyBudget`
export function getRepaidAmount(repayment: Repayment | null, days: number, dailyBudget: number): number {
  if (!repayment || days <= 0) return 0;
  return Math.min(repayment.remaining, days * Math.min(repayment.perDay, Math.max(0, dailyBudget)));
}

export function parseRepayment(raw: string | null): Repayment | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    const valid = Number.isInteger(value?.remaining) && value.remaining > 0 && Number.isInteger(value?.perDay) && value.perDay > 0;
    return valid ? { remaining: value.remaining, perDay: value.perDay } : null;
  } catch {
    return null;
  }
}
