'use client';

import { useEffect, useRef, useState } from 'react';
import { useBudget } from '@/contexts/BudgetContext';
import { getKeypadKeyHeight, saveKeypadKeyHeight } from '@/lib/storage';
import { AMOUNT_WINDOW_DAYS, AmountMatch, MAX_CATEGORY_LENGTH, MAX_NOTE_LENGTH, getFrequentCategories, getFrequentNotes, getFrequentValues, getLastCategoryForNote, getTopEntriesForAmount } from '@/lib/suggestions';
import { appendKey, backspace, evaluate, hasOperator } from '@/lib/calculator';

const MAX_FREQUENT_AMOUNTS = 4;
const MAX_NOTE_SUGGESTIONS = 6;

// Key height (px) is adjustable via the resize handle; the grid still shrinks to fit small screens
const DEFAULT_KEY_HEIGHT = 54;
const MIN_KEY_HEIGHT = 40;
const MAX_KEY_HEIGHT = 96;
const KEY_ROWS = 5;
const KEY_GAP = 8;
const clampKeyHeight = (height: number) => Math.min(MAX_KEY_HEIGHT, Math.max(MIN_KEY_HEIGHT, height));

const formatYen = (value: number) => `¥${value.toLocaleString()}`;

// Show the expression with thousands separators, e.g. "12000-980" -> "12,000−980"
const formatExpression = (expression: string) =>
  expression.replace(/\d+/g, (digits) => Number(digits).toLocaleString()).replace(/-/g, '−');

type KeyStyle = 'digit' | 'operator' | 'action' | 'equals';

const KEY_STYLES: Record<KeyStyle, string> = {
  digit: 'bg-surface text-gray-800 hover:bg-gray-50',
  operator: 'bg-gray-100 text-blue-600 hover:bg-gray-200',
  action: 'bg-gray-100 text-gray-600 hover:bg-gray-200',
  equals: 'bg-blue-500 text-white hover:bg-blue-600',
};

export default function Keypad() {
  const { budgetData, expenseHistory, incomeHistory, addExpense, addIncome } = useBudget();
  const [expression, setExpression] = useState('');
  const [note, setNote] = useState('');
  const [keyHeight, setKeyHeight] = useState(() => getKeypadKeyHeight() ?? DEFAULT_KEY_HEIGHT);
  const gridRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startY: number; startHeight: number; previousKeyHeight: number } | null>(null);
  const [category, setCategory] = useState('');
  // Once the user types a category, memo changes stop overwriting it
  const [isCategoryTouched, setIsCategoryTouched] = useState(false);
  const [focusedField, setFocusedField] = useState<'note' | 'category' | null>(null);
  const noteInputRef = useRef<HTMLInputElement>(null);
  const categoryInputRef = useRef<HTMLInputElement>(null);
  const blurTimerRef = useRef<number | null>(null);

  const cancelBlurTimer = () => {
    if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
    blurTimerRef.current = null;
  };
  const focusField = (field: 'note' | 'category') => {
    cancelBlurTimer();
    setFocusedField(field);
  };
  // Keep the suggestions for a moment after the field loses focus: on iOS Safari a tap on a chip
  // blurs the field before the click arrives, and hiding the chips at blur swallows the tap
  const blurField = () => {
    cancelBlurTimer();
    blurTimerRef.current = window.setTimeout(() => {
      blurTimerRef.current = null;
      setFocusedField(null);
    }, 300);
  };
  useEffect(() => cancelBlurTimer, []);

  const result = evaluate(expression);
  const amount = result === null ? 0 : Math.round(result);
  const canSubmit = amount > 0;
  const frequentAmounts = getFrequentValues(expenseHistory, AMOUNT_WINDOW_DAYS, r => (r.isSubscription ? undefined : r.amount))
    .slice(0, MAX_FREQUENT_AMOUNTS);

  const allRecords = [...expenseHistory, ...incomeHistory];
  const trimmedNote = note.trim();
  const trimmedCategory = category.trim();
  const matching = (values: string[], current: string) =>
    values.filter(v => v !== current && v.toLowerCase().includes(current.toLowerCase())).slice(0, MAX_NOTE_SUGGESTIONS);
  // While typing, the OS keyboard covers the keypad, so the chip row offers memos or categories instead.
  // A category filled in from the memo isn't a search term, so every other category is offered.
  const textSuggestions =
    focusedField === 'note' ? matching(getFrequentNotes(allRecords), trimmedNote)
    : focusedField === 'category' ? matching(getFrequentCategories(allRecords), isCategoryTouched ? trimmedCategory : '').filter(v => v !== trimmedCategory)
    : [];
  // Once an amount is typed, offer the memos most often recorded with that (or a nearby) amount
  const amountMatches = canSubmit && !trimmedNote ? getTopEntriesForAmount(allRecords, amount) : [];

  const press = (key: string) => setExpression(prev => appendKey(prev, key));

  const handleEquals = () => {
    if (result !== null && amount >= 0) setExpression(amount === 0 ? '' : String(amount));
  };

  // Replace the current number, or complete a pending operation such as "980+"
  const handleFrequentAmount = (value: number) => {
    setExpression(prev => (/[+\-×÷]$/.test(prev) ? prev + value : String(value)));
  };

  const handleSubmit = (type: 'expense' | 'income') => {
    if (!canSubmit) return;
    const memo = trimmedNote || undefined;
    const categoryValue = trimmedCategory || undefined;
    if (type === 'expense') {
      addExpense(amount, memo, categoryValue);
    } else {
      addIncome(amount, memo, categoryValue);
    }
    setExpression('');
    setNote('');
    setCategory('');
    setIsCategoryTouched(false);
  };

  // A memo used before brings back its last category, unless the user picked one
  const updateNote = (value: string) => {
    setNote(value);
    if (!isCategoryTouched) setCategory(getLastCategoryForNote(allRecords, value) ?? '');
  };

  const updateCategory = (value: string) => {
    setCategory(value);
    // Clearing the field hands control back to the memo-based auto fill
    setIsCategoryTouched(value.trim() !== '');
  };

  // Height actually rendered, which can be less than requested when the screen is short
  const measureKeyHeight = () => {
    const grid = gridRef.current;
    return grid ? (grid.clientHeight - KEY_GAP * (KEY_ROWS - 1)) / KEY_ROWS : keyHeight;
  };

  const commitKeyHeight = (height: number) => {
    const rounded = Math.round(clampKeyHeight(height));
    setKeyHeight(rounded);
    saveKeypadKeyHeight(rounded === DEFAULT_KEY_HEIGHT ? null : rounded);
  };

  const handleResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startHeight: measureKeyHeight(), previousKeyHeight: keyHeight };
  };

  // The keypad is anchored to the bottom, so dragging up by N px grows the grid by N px
  const handleResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setKeyHeight(clampKeyHeight(drag.startHeight + (drag.startY - e.clientY) / KEY_ROWS));
  };

  // Save what fits on screen rather than an unreachable requested height
  const handleResizeEnd = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    const rendered = measureKeyHeight();
    // No visible change (e.g. no spare room): keep the previous preference untouched
    if (Math.round(rendered) === Math.round(drag.startHeight)) {
      setKeyHeight(drag.previousKeyHeight);
      return;
    }
    commitKeyHeight(rendered);
  };

  const handleResizeKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      commitKeyHeight(measureKeyHeight() + (e.key === 'ArrowUp' ? 2 : -2));
    }
  };

  const handleAmountMatch = (match: AmountMatch) => {
    setNote(match.note);
    if (!isCategoryTouched) setCategory(match.category ?? '');
  };

  const handleTextSuggestion = (value: string) => {
    if (focusedField === 'note') {
      updateNote(value);
      noteInputRef.current?.blur();
    } else {
      updateCategory(value);
      categoryInputRef.current?.blur();
    }
    cancelBlurTimer();
    setFocusedField(null);
  };

  const renderKey = (label: string, onClick: () => void, style: KeyStyle, extraClass = '', ariaLabel?: string) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`h-full min-h-10 rounded-lg text-xl font-medium shadow-sm active:scale-95 transition ${KEY_STYLES[style]} ${extraClass}`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex-1 flex flex-col justify-end gap-2">
      {/* Resize handle: drag to change key height, double-tap to reset */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize keypad"
        aria-valuemin={MIN_KEY_HEIGHT}
        aria-valuemax={MAX_KEY_HEIGHT}
        aria-valuenow={Math.round(keyHeight)}
        tabIndex={0}
        onPointerDown={handleResizeStart}
        onPointerMove={handleResizeMove}
        onPointerUp={handleResizeEnd}
        onPointerCancel={handleResizeEnd}
        onDoubleClick={() => commitKeyHeight(DEFAULT_KEY_HEIGHT)}
        onKeyDown={handleResizeKey}
        className="relative h-4 -mb-2 flex items-center justify-center cursor-ns-resize touch-none select-none before:absolute before:inset-x-0 before:-inset-y-2 focus:outline-none group"
      >
        <div className="w-10 h-1 rounded-full bg-gray-300 group-hover:bg-gray-400 group-focus-visible:bg-blue-500 transition-colors" />
      </div>
      {/* Display */}
      <div className="bg-surface rounded-xl shadow-sm px-4 py-1.5 text-right">
        <div className="flex gap-3 border-b border-gray-200 pb-1 mb-0.5 focus-within:border-blue-500">
          <input
            ref={noteInputRef}
            type="text"
            value={note}
            onChange={(e) => updateNote(e.target.value)}
            onFocus={() => focusField('note')}
            onBlur={blurField}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            maxLength={MAX_NOTE_LENGTH}
            placeholder="Memo (optional)"
            aria-label="Memo"
            enterKeyHint="done"
            className="flex-1 w-0 bg-transparent text-sm text-gray-700 placeholder:text-gray-300 focus:outline-none"
          />
          <input
            ref={categoryInputRef}
            type="text"
            value={category}
            onChange={(e) => updateCategory(e.target.value)}
            onFocus={(e) => {
              focusField('category');
              // Typing replaces an auto-filled category instead of appending to it
              if (!isCategoryTouched) e.target.select();
            }}
            onBlur={blurField}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            maxLength={MAX_CATEGORY_LENGTH}
            placeholder="Category"
            aria-label="Category"
            enterKeyHint="done"
            className="w-28 bg-transparent text-sm text-right text-gray-700 placeholder:text-gray-300 focus:outline-none"
          />
        </div>
        <p className="text-2xl font-bold text-gray-800 truncate min-h-8">
          {expression ? `¥${formatExpression(expression)}` : <span className="text-gray-300">¥0</span>}
        </p>
        <p className="text-sm text-gray-400 min-h-5">
          {hasOperator(expression) && result !== null && <span className="mr-2 text-gray-600">= {formatYen(amount)}</span>}
          {canSubmit && <span>After use: {formatYen(budgetData.currentBudget - amount)}</span>}
        </p>
      </div>

      {/* Suggestions: memos/categories while typing them, otherwise frequent amounts */}
      {textSuggestions.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto">
          {textSuggestions.map(value => (
            <button
              key={value}
              type="button"
              // Keep the input focused until the click lands (mousedown for Safari)
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleTextSuggestion(value)}
              className="shrink-0 px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-full text-sm text-blue-700 hover:bg-blue-100 active:scale-95 transition"
            >
              {value}
            </button>
          ))}
        </div>
      ) : (amountMatches.length > 0 || frequentAmounts.length > 0) && (
        <div className="flex gap-2 overflow-x-auto">
          {amountMatches.map(match => (
            <button
              key={match.note}
              type="button"
              onClick={() => handleAmountMatch(match)}
              aria-label={`Use memo ${match.note}`}
              className="shrink-0 px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-full text-sm text-blue-700 hover:bg-blue-100 active:scale-95 transition"
            >
              {match.approximate && <span className="text-blue-400">≈ </span>}
              {match.note}
              {match.category && <span className="text-blue-400"> · {match.category}</span>}
            </button>
          ))}
          {frequentAmounts.map(value => (
            <button
              key={value}
              type="button"
              onClick={() => handleFrequentAmount(value)}
              className="shrink-0 px-3 py-1.5 bg-surface border border-gray-200 rounded-full text-sm text-gray-700 hover:bg-gray-50 active:scale-95 transition"
            >
              {formatYen(value)}
            </button>
          ))}
        </div>
      )}

      {/* Keys: rows share the spare height, up to the chosen key height */}
      <div
        ref={gridRef}
        className="flex-1 min-h-58 grid grid-cols-4 grid-rows-5 gap-2"
        style={{ maxHeight: keyHeight * KEY_ROWS + KEY_GAP * (KEY_ROWS - 1) }}
      >
        {renderKey('÷', () => press('÷'), 'operator')}
        {renderKey('×', () => press('×'), 'operator')}
        {renderKey('C', () => setExpression(''), 'action', '', 'Clear')}
        {renderKey('⌫', () => setExpression(prev => backspace(prev)), 'action', '', 'Backspace')}
        {['7', '8', '9'].map(d => renderKey(d, () => press(d), 'digit'))}
        {renderKey('−', () => press('-'), 'operator', '', 'Minus')}
        {['4', '5', '6'].map(d => renderKey(d, () => press(d), 'digit'))}
        {renderKey('+', () => press('+'), 'operator', '', 'Plus')}
        {['1', '2', '3'].map(d => renderKey(d, () => press(d), 'digit'))}
        {renderKey('=', handleEquals, 'equals', 'row-span-2', 'Equals')}
        {renderKey('0', () => press('0'), 'digit', 'col-span-2')}
        {renderKey('00', () => press('00'), 'digit')}
      </div>

      {/* Actions: Use on the right, where the thumb rests for right-handed use */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleSubmit('income')}
          disabled={!canSubmit}
          className="py-2.5 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed font-medium"
        >
          + Add
        </button>
        <button
          type="button"
          onClick={() => handleSubmit('expense')}
          disabled={!canSubmit}
          className="py-2.5 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed font-medium"
        >
          − Use
        </button>
      </div>
    </div>
  );
}
