'use client';

import { useState } from 'react';
import { useBudget } from '@/contexts/BudgetContext';
import SettingsModal from './SettingsModal';
import Keypad from './Keypad';
import ExpenseHistoryModal from './ExpenseHistoryModal';
import SubscriptionsModal from './SubscriptionsModal';
import StatsModal from './StatsModal';
import RepaymentModal from './RepaymentModal';
import { getCurrentPlan } from '@/lib/repayment';
import { getDailySubscriptionTotal, getTodayDateString } from '@/lib/storage';

export default function Dashboard() {
  const { budgetData, subscriptions, repayment, isLoading, updateCurrentBudget } = useBudget();
  const [isRepaymentOpen, setIsRepaymentOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSubscriptionsOpen, setIsSubscriptionsOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState('');

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ja-JP', {
      style: 'currency',
      currency: 'JPY',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const handleBudgetClick = () => {
    setEditValue(String(budgetData.currentBudget));
    setIsEditing(true);
  };

  const handleEditSave = () => {
    // An emptied or invalid field keeps the current budget instead of setting it to ¥0
    const amount = Number(editValue);
    if (editValue.trim() !== '' && Number.isInteger(amount) && amount !== budgetData.currentBudget) {
      updateCurrentBudget(amount);
    }
    setIsEditing(false);
  };

  const handleEditKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleEditSave();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-gray-100">
      {/* Header */}
      <header className="bg-surface shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-lg sm:text-xl font-bold text-gray-800 whitespace-nowrap">Budget Manager</h1>
          <div className="flex items-center space-x-1">
            <button
              onClick={() => setIsSubscriptionsOpen(true)}
              className="p-2 text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-full transition-colors"
              aria-label="Subscriptions"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
            </button>
            <button
              onClick={() => setIsStatsOpen(true)}
              className="p-2 text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-full transition-colors"
              aria-label="Statistics"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>
            </button>
            <button
              onClick={() => setIsHistoryOpen(true)}
              className="p-2 text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-full transition-colors"
              aria-label="Expense History"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"
                />
              </svg>
            </button>
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-2 text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-full transition-colors"
              aria-label="Settings"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col w-full max-w-md mx-auto px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="bg-surface rounded-2xl shadow-lg px-6 py-4 text-center">
          <p className="text-sm text-gray-500 mb-1">
            Current Budget
            <span className="text-xs text-gray-300 ml-2">Updated {budgetData.lastUpdateDate}</span>
          </p>
          {isEditing ? (
            <div className="flex items-center justify-center">
              <span className="text-3xl font-bold text-gray-800 mr-2">¥</span>
              <input
                type="number"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={handleEditSave}
                onKeyDown={handleEditKeyDown}
                className="text-4xl font-bold text-gray-800 w-48 text-center border-b-2 border-blue-500 focus:outline-none"
                autoFocus
              />
            </div>
          ) : (
            <p
              className="text-4xl font-bold text-gray-800 cursor-pointer hover:text-blue-600 transition-colors"
              onClick={handleBudgetClick}
              title="Click to edit"
            >
              {formatCurrency(budgetData.currentBudget)}
            </p>
          )}
          <p className="text-sm text-gray-400 mt-2">
            Daily: {formatCurrency(budgetData.dailyBudget)} / day
            {subscriptions.length > 0 && (
              <button
                type="button"
                className="ml-3 text-purple-400 hover:text-purple-600 transition-colors"
                onClick={() => setIsSubscriptionsOpen(true)}
              >
                Subs: -{formatCurrency(getDailySubscriptionTotal(subscriptions))} / day
              </button>
            )}
          </p>
          {/* A negative budget can be paid back out of the coming days' daily budget */}
          {budgetData.currentBudget < 0 && (
            <button
              type="button"
              onClick={() => setIsRepaymentOpen(true)}
              className="mt-2 px-3 py-1 text-sm font-medium text-orange-700 bg-orange-100 rounded-full hover:bg-orange-200 transition-colors"
            >
              Repay {formatCurrency(-budgetData.currentBudget)} over several days
            </button>
          )}
          {repayment && (
            <button
              type="button"
              onClick={() => setIsRepaymentOpen(true)}
              className="block mx-auto mt-1 text-sm text-orange-600 hover:text-orange-700 transition-colors"
            >
              Repaying {formatCurrency(repayment.perDay)} / day · {formatCurrency(repayment.remaining)} left · until{' '}
              {getCurrentPlan(repayment, getTodayDateString()).endDate.replace(/-/g, '/')}
            </button>
          )}
        </div>

        {/* Transaction Input: pinned to the bottom; its resize handle sits in the top gap */}
        <div className="flex-1 flex flex-col">
          <Keypad />
        </div>
      </main>

      {/* Settings Modal */}
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />

      {/* Subscriptions Modal */}
      <SubscriptionsModal isOpen={isSubscriptionsOpen} onClose={() => setIsSubscriptionsOpen(false)} />

      {/* Statistics Modal */}
      <StatsModal isOpen={isStatsOpen} onClose={() => setIsStatsOpen(false)} />

      {/* Repayment Modal: mounted only while open so it starts from the current budget */}
      {isRepaymentOpen && <RepaymentModal onClose={() => setIsRepaymentOpen(false)} />}

      {/* Expense History Modal */}
      <ExpenseHistoryModal isOpen={isHistoryOpen} onClose={() => setIsHistoryOpen(false)} />
    </div>
  );
}
