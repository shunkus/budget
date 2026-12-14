'use client';

import { useState } from 'react';
import { useBudget } from '@/contexts/BudgetContext';
import { MAX_REPAYMENT_DAYS, RepaymentMode, describePlan, planRepayment } from '@/lib/repayment';
import { getTodayDateString } from '@/lib/storage';

interface RepaymentModalProps {
  onClose: () => void;
}

const yen = (amount: number) => `¥${amount.toLocaleString('ja-JP')}`;
const DEFAULT_DAYS = 7;

// Rendered only while open, so the form starts from the current budget every time
export default function RepaymentModal({ onClose }: RepaymentModalProps) {
  const { budgetData, repayment, startRepayment, endRepayment } = useBudget();
  const today = getTodayDateString();
  const shortfall = Math.max(0, -budgetData.currentBudget);
  const total = (repayment?.remaining ?? 0) + shortfall;
  const minDays = budgetData.dailyBudget > 0 ? Math.ceil(total / budgetData.dailyBudget) : DEFAULT_DAYS;
  const initialDays = Math.min(MAX_REPAYMENT_DAYS, Math.max(DEFAULT_DAYS, minDays));

  const [mode, setMode] = useState<RepaymentMode>('days');
  const [days, setDays] = useState(String(initialDays));
  const [amount, setAmount] = useState(String(repayment?.perDay ?? Math.ceil(total / initialDays)));
  const [confirmEnd, setConfirmEnd] = useState(false);

  const result = planRepayment(total, mode, mode === 'days' ? days : amount, budgetData.dailyBudget, today);
  const plan = 'plan' in result ? result.plan : null;

  const handleStart = () => {
    if (!plan) return;
    startRepayment(plan.perDay);
    onClose();
  };

  const handleEnd = () => {
    endRepayment();
    onClose();
  };

  const modeButton = (value: RepaymentMode, label: string) => (
    <button
      type="button"
      onClick={() => setMode(value)}
      aria-pressed={mode === value}
      className={`flex-1 py-1.5 rounded-md text-sm font-medium transition-colors ${
        mode === value ? 'bg-orange-500 text-white shadow-sm' : 'text-gray-600 hover:text-gray-800'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-lg p-6 w-full max-w-md mx-4 max-h-[90dvh] overflow-y-auto">
        <h2 className="text-xl font-bold mb-2 text-gray-800">Repay over several days</h2>
        <p className="text-sm text-gray-600 mb-4">
          {shortfall > 0
            ? `Your budget goes back to ¥0, and ${yen(shortfall)} is paid back out of your daily budget (${yen(budgetData.dailyBudget)}/day).`
            : `Change how fast the rest is paid back out of your daily budget (${yen(budgetData.dailyBudget)}/day).`}
          {repayment && shortfall > 0 && ` It is added to the ${yen(repayment.remaining)} you are already repaying.`}
        </p>
        <p className="text-sm text-gray-700 mb-3">
          To repay: <span className="font-bold">{yen(total)}</span>
        </p>

        <div className="flex gap-1 p-1 mb-3 bg-gray-100 rounded-lg">
          {modeButton('days', 'Number of days')}
          {modeButton('amount', 'Amount per day')}
        </div>

        {mode === 'days' ? (
          <div className="flex items-center gap-2 mb-3">
            <input
              type="number"
              inputMode="numeric"
              aria-label="Number of days"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              min={1}
              max={MAX_REPAYMENT_DAYS}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500 text-gray-800"
            />
            <span className="text-gray-600">days</span>
          </div>
        ) : (
          <div className="relative mb-3">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">¥</span>
            <input
              type="number"
              inputMode="numeric"
              aria-label="Amount per day"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min={1}
              className="w-full pl-8 pr-14 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500 text-gray-800"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">/ day</span>
          </div>
        )}

        {/* Preview: what each day looks like and when it is paid back */}
        <div
          role="status"
          className={`p-3 mb-4 rounded-lg text-sm ${plan ? 'bg-orange-50 text-orange-800' : 'bg-red-50 text-red-700'}`}
        >
          {plan ? (
            <>
              <p className="font-medium">{describePlan(plan)}</p>
              <p className="mt-1">Added each day while repaying: {yen(budgetData.dailyBudget - plan.perDay)}</p>
            </>
          ) : (
            <p>{'error' in result && result.error}</p>
          )}
        </div>

        {repayment && (
          <div className="mb-4 pt-3 border-t border-gray-200">
            {!confirmEnd ? (
              <button
                type="button"
                onClick={() => setConfirmEnd(true)}
                className="text-sm text-red-600 hover:text-red-700"
              >
                End repayment now
              </button>
            ) : (
              <div className="text-sm">
                <p className="text-gray-700 mb-2">
                  The remaining {yen(repayment.remaining)} comes out of your budget now.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmEnd(false)}
                    className="px-3 py-1.5 text-gray-600 hover:text-gray-800"
                  >
                    Keep repaying
                  </button>
                  <button
                    type="button"
                    onClick={handleEnd}
                    className="px-3 py-1.5 bg-red-500 text-white rounded-md hover:bg-red-600"
                  >
                    End and deduct {yen(repayment.remaining)}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end space-x-3">
          <button onClick={onClose} className="px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors">
            Cancel
          </button>
          <button
            onClick={handleStart}
            disabled={!plan}
            className="px-4 py-2 bg-orange-500 text-white rounded-md hover:bg-orange-600 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
          >
            {shortfall > 0 ? 'Start repaying' : 'Update'}
          </button>
        </div>
      </div>
    </div>
  );
}
