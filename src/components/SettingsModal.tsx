'use client';

import { useState, useEffect } from 'react';
import { useBudget } from '@/contexts/BudgetContext';
import { useAuth } from '@/contexts/AuthContext';
import { ThemePreference, getThemePreference, setThemePreference } from '@/lib/theme';
import { createBackup, parseBackup } from '@/lib/backup';
import { useClipboardCopy } from '@/hooks/useClipboardCopy';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const { budgetData, restoreData, updateDailyBudget, updateCurrentBudget, updateLastUpdateDate } = useBudget();
  const { logout } = useAuth();
  const [dailyAmount, setDailyAmount] = useState('');
  const [lastUpdate, setLastUpdate] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [importText, setImportText] = useState<string | null>(null);
  const backupCopy = useClipboardCopy();
  const [theme, setTheme] = useState<ThemePreference>(getThemePreference);

  useEffect(() => {
    if (isOpen) {
      setDailyAmount(String(budgetData.dailyBudget));
      setLastUpdate(budgetData.lastUpdateDate);
      setShowResetConfirm(false);
      setShowLogoutConfirm(false);
      setImportText(null);
    }
  }, [isOpen, budgetData.dailyBudget, budgetData.lastUpdateDate]);

  const handleReset = () => {
    updateCurrentBudget(budgetData.dailyBudget);
    setShowResetConfirm(false);
    onClose();
  };

  const handleSave = () => {
    // An emptied or invalid field keeps the current daily budget instead of setting it to ¥0
    const amount = Number(dailyAmount);
    if (dailyAmount.trim() !== '' && Number.isInteger(amount) && amount >= 0 && amount !== budgetData.dailyBudget) {
      updateDailyBudget(amount);
    }
    if (lastUpdate && lastUpdate !== budgetData.lastUpdateDate) {
      updateLastUpdateDate(lastUpdate);
    }
    onClose();
  };

  // Theme is applied immediately, independent of Save/Cancel
  const handleThemeChange = (preference: ThemePreference) => {
    setTheme(preference);
    setThemePreference(preference);
  };

  if (!isOpen) return null;

  // Validated before anything is overwritten
  const parsedImport = importText && importText.trim() !== '' ? parseBackup(importText) : null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-surface rounded-lg p-6 w-full max-w-md mx-4 max-h-[90dvh] overflow-y-auto">
        <h2 className="text-xl font-bold mb-4 text-gray-800">Settings</h2>
        <div className="mb-4">
          <label htmlFor="dailyBudget" className="block text-sm font-medium text-gray-700 mb-2">
            Daily Budget (Yen)
          </label>
          <input
            type="number"
            id="dailyBudget"
            value={dailyAmount}
            onChange={(e) => setDailyAmount(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-800"
            min="0"
            step="1"
          />
          <p className="text-sm text-gray-500 mt-1">
            This amount will be added to your budget every day.
          </p>
        </div>

        {/* Last Update Date Section */}
        <div className="mb-4">
          <label htmlFor="lastUpdate" className="block text-sm font-medium text-gray-700 mb-2">
            Last Update Date
          </label>
          <input
            type="date"
            id="lastUpdate"
            value={lastUpdate}
            onChange={(e) => setLastUpdate(e.target.value)}
            className="block w-full min-w-0 appearance-none bg-surface px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-800"
          />
          <p className="text-sm text-gray-500 mt-1">
            Daily budget is calculated from this date.
          </p>
        </div>

        {/* Appearance Section */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Appearance
          </label>
          <div className="flex rounded-md border border-gray-300 overflow-hidden text-sm">
            {THEME_OPTIONS.map(option => (
              <button
                key={option.value}
                type="button"
                onClick={() => handleThemeChange(option.value)}
                aria-pressed={theme === option.value}
                className={`flex-1 py-2 transition-colors ${
                  theme === option.value
                    ? 'bg-blue-500 text-white'
                    : 'bg-surface text-gray-600 hover:bg-gray-50'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Reset Budget Section */}
        <div className="mb-6 pt-4 border-t border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Reset Budget
          </label>
          {showResetConfirm ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-red-600">Are you sure?</span>
              <button
                onClick={handleReset}
                className="px-3 py-1 bg-red-500 text-white text-sm rounded-md hover:bg-red-600 transition-colors"
              >
                Yes, Reset
              </button>
              <button
                onClick={() => setShowResetConfirm(false)}
                className="px-3 py-1 text-gray-600 text-sm hover:text-gray-800 transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowResetConfirm(true)}
              className="px-4 py-2 border border-red-300 text-red-600 rounded-md hover:bg-red-50 transition-colors text-sm"
            >
              Reset Budget
            </button>
          )}
          <p className="text-sm text-gray-500 mt-1">
            This will reset your budget to today&apos;s daily amount (¥{budgetData.dailyBudget.toLocaleString()}).
          </p>
        </div>

        {/* Data Section: move data between devices (e.g. to the mobile app) or keep a backup */}
        <div className="mb-6 pt-4 border-t border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Data
          </label>
          {importText === null ? (
            <div className="flex gap-2">
              <button
                onClick={() => backupCopy.copy(createBackup(key => localStorage.getItem(key)))}
                className="px-4 py-2 border border-gray-300 text-gray-600 rounded-md hover:bg-gray-50 transition-colors text-sm"
              >
                {backupCopy.status === 'copied' ? 'Copied!' : backupCopy.status === 'failed' ? 'Copy failed' : 'Copy all data'}
              </button>
              <button
                onClick={() => setImportText('')}
                className="px-4 py-2 border border-gray-300 text-gray-600 rounded-md hover:bg-gray-50 transition-colors text-sm"
              >
                Import data
              </button>
            </div>
          ) : (
            (
              <div className="space-y-2">
                <textarea
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Paste the copied data here"
                  aria-label="Backup data"
                  spellCheck={false}
                  className="w-full h-24 p-2 bg-surface border border-gray-300 rounded-md font-mono text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {parsedImport && 'error' in parsedImport && <p className="text-sm text-red-600">{parsedImport.error}</p>}
                {parsedImport && 'summary' in parsedImport && (
                  <p className="text-sm text-gray-600">
                    {parsedImport.summary.expenseCount} expenses, {parsedImport.summary.incomeCount} income records,{' '}
                    {parsedImport.summary.subscriptionCount} subscriptions, budget ¥{parsedImport.summary.currentBudget.toLocaleString()}.
                    {' '}<span className="text-red-600">This replaces all current data.</span>
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      if (parsedImport && 'data' in parsedImport) {
                        restoreData(parsedImport.data);
                        onClose();
                      }
                    }}
                    disabled={!parsedImport || !('data' in parsedImport)}
                    className="px-3 py-1 bg-red-500 text-white text-sm rounded-md hover:bg-red-600 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
                  >
                    Replace all data
                  </button>
                  <button onClick={() => setImportText(null)} className="px-3 py-1 text-gray-600 text-sm hover:text-gray-800">
                    Cancel
                  </button>
                </div>
              </div>
            )
          )}
          <p className="text-sm text-gray-500 mt-1">
            Copy all data to move it to another device or the mobile app.
          </p>
        </div>

        {/* Logout Section */}
        <div className="mb-6 pt-4 border-t border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Account
          </label>
          {showLogoutConfirm ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">Are you sure you want to logout?</span>
              <button
                onClick={logout}
                className="px-3 py-1 bg-gray-600 text-white text-sm rounded-md hover:bg-gray-700 transition-colors"
              >
                Yes, Logout
              </button>
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="px-3 py-1 text-gray-600 text-sm hover:text-gray-800 transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowLogoutConfirm(true)}
              className="px-4 py-2 border border-gray-300 text-gray-600 rounded-md hover:bg-gray-50 transition-colors text-sm"
            >
              Logout
            </button>
          )}
        </div>

        <div className="flex justify-end space-x-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
