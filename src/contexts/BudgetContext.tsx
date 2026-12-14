'use client';

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { BudgetData, BillingCycle, ExpenseRecord, IncomeRecord, Subscription, saveBudgetData, calculateAndUpdateBudget, getBudgetData, getTodayDateString, getRepayment, saveRepayment, getExpenseHistory, addExpenseRecord, deleteExpenseRecord, getIncomeHistory, addIncomeRecord, deleteIncomeRecord, applyRecordChanges, RecordChanges, TransactionEdit, saveExpenseHistory, saveIncomeHistory, getSubscriptions, addSubscriptionRecord, deleteSubscriptionRecord, saveSubscriptions } from '@/lib/storage';
import { restoreBackup } from '@/lib/backup';
import type { Repayment } from '@/lib/repayment';
import type { TsvAddition } from '@/lib/tsv';

interface BudgetContextType {
  budgetData: BudgetData;
  expenseHistory: ExpenseRecord[];
  incomeHistory: IncomeRecord[];
  subscriptions: Subscription[];
  repayment: Repayment | null;
  isLoading: boolean;
  updateDailyBudget: (amount: number) => void;
  updateCurrentBudget: (amount: number) => void;
  updateLastUpdateDate: (date: string) => void;
  addExpense: (amount: number, note?: string, category?: string) => void;
  removeExpense: (id: string) => void;
  addIncome: (amount: number, note?: string, category?: string) => void;
  removeIncome: (id: string) => void;
  editTransaction: (type: 'expense' | 'income', id: string, changes: RecordChanges) => void;
  bulkEditTransactions: (edits: TransactionEdit[], additions?: TsvAddition[]) => void;
  addSubscription: (title: string, amount: number, cycle: BillingCycle, endDate?: string) => void;
  removeSubscription: (id: string) => void;
  replaceSubscriptions: (subscriptions: Subscription[]) => void;
  startRepayment: (perDay: number) => void;
  endRepayment: () => void;
  restoreData: (data: Record<string, string | null>) => void;
  refreshBudget: () => void;
}

const BudgetContext = createContext<BudgetContextType | null>(null);

export function BudgetProvider({ children }: { children: ReactNode }) {
  const [budgetData, setBudgetData] = useState<BudgetData>({
    currentBudget: 0,
    dailyBudget: 0,
    lastUpdateDate: '',
  });
  const [expenseHistory, setExpenseHistory] = useState<ExpenseRecord[]>([]);
  const [incomeHistory, setIncomeHistory] = useState<IncomeRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [repayment, setRepayment] = useState<Repayment | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Show what is in storage: other tabs may have written to it since this tab last read it
  const sync = useCallback(() => {
    setBudgetData(getBudgetData());
    setExpenseHistory(getExpenseHistory());
    setIncomeHistory(getIncomeHistory());
    setSubscriptions(getSubscriptions());
    setRepayment(getRepayment());
  }, []);

  const refreshBudget = useCallback(() => {
    calculateAndUpdateBudget();
    sync();
  }, [sync]);

  useEffect(() => {
    refreshBudget();
    setIsLoading(false);
  }, [refreshBudget]);

  // Another tab changed the data
  useEffect(() => {
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [sync]);

  // A tab left open for days: catch up when it comes back, and when the date changes while open
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshBudget();
    };
    document.addEventListener('visibilitychange', onVisible);
    let day = getTodayDateString();
    const timer = window.setInterval(() => {
      const today = getTodayDateString();
      if (today !== day) {
        day = today;
        refreshBudget();
      }
    }, 60 * 1000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [refreshBudget]);

  // Every change reads the latest stored values, after catching up on the days passed, so a stale
  // tab neither overwrites newer data nor charges a new subscription for days before it existed
  const mutate = (change: () => void) => {
    calculateAndUpdateBudget();
    change();
    refreshBudget();
  };

  const adjustBudget = (delta: number) => {
    if (delta !== 0) saveBudgetData({ currentBudget: getBudgetData().currentBudget + delta });
  };

  const updateDailyBudget = (amount: number) => mutate(() => saveBudgetData({ dailyBudget: amount }));

  const updateCurrentBudget = (amount: number) => mutate(() => saveBudgetData({ currentBudget: amount }));

  // Moving the date back adds the days in between again
  const updateLastUpdateDate = (date: string) => mutate(() => saveBudgetData({ lastUpdateDate: date }));

  const addExpense = (amount: number, note?: string, category?: string) => mutate(() => {
    addExpenseRecord(amount, note, category);
    adjustBudget(-amount);
  });

  // The amount comes from the stored record, so a record already deleted in another tab is not
  // refunded twice
  const removeExpense = (id: string) => mutate(() => {
    const record = getExpenseHistory().find(r => r.id === id);
    if (!record) return;
    deleteExpenseRecord(id);
    adjustBudget(record.amount);
  });

  const addIncome = (amount: number, note?: string, category?: string) => mutate(() => {
    addIncomeRecord(amount, note, category);
    adjustBudget(amount);
  });

  const removeIncome = (id: string) => mutate(() => {
    const record = getIncomeHistory().find(r => r.id === id);
    if (!record) return;
    deleteIncomeRecord(id);
    adjustBudget(-record.amount);
  });

  const editTransaction = (type: 'expense' | 'income', id: string, changes: RecordChanges) =>
    bulkEditTransactions([{ type, id, changes }]);

  // Apply many edits at once (e.g. from a pasted TSV): one write per history and one budget update
  // Added rows (e.g. history copied from another device) are recorded as history only; the budget
  // moves just by the amount differences of edited records
  const bulkEditTransactions = (edits: TransactionEdit[], additions: TsvAddition[] = []) => mutate(() => {
    let nextExpenses = getExpenseHistory();
    let nextIncome = getIncomeHistory();
    let budgetDelta = 0;

    for (const { type, id, changes } of edits) {
      const history = type === 'expense' ? nextExpenses : nextIncome;
      const original = history.find(r => r.id === id);
      if (!original) continue;
      const diff = changes.amount - original.amount;
      budgetDelta += type === 'expense' ? -diff : diff;
      if (type === 'expense') {
        nextExpenses = applyRecordChanges(nextExpenses, id, changes);
      } else {
        nextIncome = applyRecordChanges(nextIncome, id, changes);
      }
    }
    for (const { type, record } of additions) {
      if (type === 'expense') {
        nextExpenses = [...nextExpenses, record];
      } else {
        nextIncome = [...nextIncome, record];
      }
    }

    saveExpenseHistory(nextExpenses);
    saveIncomeHistory(nextIncome);
    adjustBudget(budgetDelta);
  });

  const addSubscription = (title: string, amount: number, cycle: BillingCycle, endDate?: string) =>
    mutate(() => addSubscriptionRecord(title, amount, cycle, endDate));

  const removeSubscription = (id: string) => mutate(() => deleteSubscriptionRecord(id));

  // Used by single edits and TSV bulk edits, which produce the full updated list
  const replaceSubscriptions = (next: Subscription[]) => mutate(() => saveSubscriptions(next));

  // Move a negative budget into the repayment (added to one already running) and set the budget
  // back to ¥0; `perDay` is kept back from each day's daily budget until it is paid back.
  // With the budget at ¥0 or more, this only changes the pace of the current repayment.
  const startRepayment = (perDay: number) => mutate(() => {
    const { currentBudget } = getBudgetData();
    const shortfall = Math.max(0, -currentBudget);
    const remaining = (getRepayment()?.remaining ?? 0) + shortfall;
    if (remaining <= 0 || perDay <= 0) return;
    saveRepayment({ remaining, perDay: Math.min(perDay, remaining) });
    if (shortfall > 0) saveBudgetData({ currentBudget: 0 });
  });

  // Stop repaying: what is left comes out of the budget at once
  const endRepayment = () => mutate(() => {
    const current = getRepayment();
    if (!current) return;
    saveRepayment(null);
    adjustBudget(-current.remaining);
  });

  // Replace all data with a backup, then catch up on days passed since its last update
  const restoreData = (data: Record<string, string | null>) => {
    restoreBackup(data, (key, value) => localStorage.setItem(key, value), key => localStorage.removeItem(key));
    refreshBudget();
  };

  return (
    <BudgetContext.Provider
      value={{ budgetData, expenseHistory, incomeHistory, subscriptions, repayment, isLoading, updateDailyBudget, updateCurrentBudget, updateLastUpdateDate, addExpense, removeExpense, addIncome, removeIncome, editTransaction, bulkEditTransactions, addSubscription, removeSubscription, replaceSubscriptions, startRepayment, endRepayment, restoreData, refreshBudget }}
    >
      {children}
    </BudgetContext.Provider>
  );
}

export function useBudget() {
  const context = useContext(BudgetContext);
  if (!context) {
    throw new Error('useBudget must be used within a BudgetProvider');
  }
  return context;
}
