import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCategoryList,
  buildProductSuggestions,
  buildShopSuggestions,
  buildSubcategoryList,
  buildUnitOptions,
  displayDate,
  filterProductSuggestions,
  filterShopSuggestions,
  formatCompactMoney,
  formatMoney,
  getCurrencyLocale,
  getNextThemeChangeDelayMs,
  resolveThemeMode,
  sanitizeDecimalInput,
  sanitizeQuantityInput,
  SUBCATEGORIES,
  todayString,
} from '../src/domain';
import type { Expense } from '../src/domain';

test('formatMoney formats each currency with its appropriate locale grouping', () => {
  assert.equal(formatMoney(100000, 'INR'), '₹1,00,000.00');
  assert.equal(formatMoney(100000, 'USD'), '$100,000.00');
  assert.equal(formatMoney(100000, 'GBP'), '£100,000.00');
  assert.equal(formatMoney(100000, 'EUR'), '€100,000.00');
  assert.equal(formatMoney(1500, 'JPY'), '¥1,500');
  assert.equal(formatMoney(1250.5, 'AED'), 'AED 1,250.50');
  assert.equal(formatMoney(500, 'SGD'), 'S$500.00');
  assert.equal(formatMoney(12.345, 'KWD'), 'KD 12.345');
  assert.equal(formatMoney(50000, 'VND'), '₫50.000');
  assert.equal(formatMoney(100, 'CNY'), 'CN¥100.00');
});

test('formatCompactMoney formats INR with Lakhs and other currencies with k/M', () => {
  assert.equal(formatCompactMoney(150000, 'INR'), '₹1.5L');
  assert.equal(formatCompactMoney(150000, 'USD'), '$150.0k');
  assert.equal(formatCompactMoney(1500000, 'USD'), '$1.5M');
});

test('getCurrencyLocale maps currencies consistently', () => {
  assert.equal(getCurrencyLocale('INR'), 'en-IN');
  assert.equal(getCurrencyLocale('USD'), 'en-US');
  assert.equal(getCurrencyLocale('EUR'), 'en-IE');
  assert.equal(getCurrencyLocale('GBP'), 'en-GB');
  assert.equal(getCurrencyLocale('JPY'), 'ja-JP');
  assert.equal(getCurrencyLocale('AED'), 'en-AE');
});

test('displayDate validates calendar dates and leaves invalid strings untouched', () => {
  assert.match(displayDate('2026-02-15'), /15\s+Feb\s+2026/);
  assert.equal(displayDate('2026-02-30'), '2026-02-30');
  assert.equal(displayDate('not-a-date'), 'not-a-date');
});

test('todayString formats local YYYY-MM-DD', () => {
  const sample = new Date(2026, 0, 5);
  assert.equal(todayString(sample), '2026-01-05');
});

test('sanitizeQuantityInput strips non-numeric characters and keeps a single decimal point', () => {
  assert.equal(sanitizeQuantityInput('abc'), '');
  assert.equal(sanitizeQuantityInput('12abc.34xyz'), '12.34');
  assert.equal(sanitizeQuantityInput('1.2.3'), '1.23');
  assert.equal(sanitizeQuantityInput('-5.5 kg'), '5.5');
  assert.equal(sanitizeDecimalInput('₹1,250.75'), '1250.75');
});

test('buildUnitOptions includes standard units and preserves custom legacy units', () => {
  const standard = buildUnitOptions('kg');
  assert.ok(standard.some((option) => option.value === 'kg' && option.shortLabel === 'kg'));
  assert.equal(standard.filter((option) => option.value === 'kg').length, 1);

  const withCustom = buildUnitOptions('cup');
  assert.ok(withCustom.some((option) => option.value === 'cup' && option.label === 'cup'));
});

test('resolveThemeMode switches between light and dark by local clock when auto', () => {
  assert.equal(resolveThemeMode('auto', new Date(2026, 10, 26, 5, 59)), 'dark');
  assert.equal(resolveThemeMode('auto', new Date(2026, 10, 26, 6, 0)), 'light');
  assert.equal(resolveThemeMode('auto', new Date(2026, 10, 26, 17, 59)), 'light');
  assert.equal(resolveThemeMode('auto', new Date(2026, 10, 26, 18, 0)), 'dark');
  assert.equal(resolveThemeMode(undefined, new Date(2026, 10, 26, 12, 0)), 'light');
  assert.equal(resolveThemeMode('dark', new Date(2026, 10, 26, 12, 0)), 'dark');
  assert.equal(resolveThemeMode('light', new Date(2026, 10, 26, 22, 0)), 'light');
});

test('getNextThemeChangeDelayMs targets the upcoming 6 AM or 6 PM boundary', () => {
  const beforeDawn = new Date(2026, 10, 26, 5, 30, 0, 0);
  assert.equal(getNextThemeChangeDelayMs(beforeDawn), 30 * 60 * 1000 + 500);

  const midday = new Date(2026, 10, 26, 17, 0, 0, 0);
  assert.equal(getNextThemeChangeDelayMs(midday), 60 * 60 * 1000 + 500);

  const night = new Date(2026, 10, 26, 23, 0, 0, 0);
  assert.equal(getNextThemeChangeDelayMs(night), 7 * 60 * 60 * 1000 + 500);
});

test('buildProductSuggestions deduplicates by title and preserves latest metadata ordered by frequency', () => {
  const sample: Expense[] = [
    {
      id: '1',
      title: 'milk',
      amount: 60,
      quantity: 1,
      unit: 'L',
      category: 'Groceries',
      subcategory: 'Pantry',
      date: '2026-11-10',
      paidBy: 'm1',
      notes: '',
      createdAt: '2026-11-10T08:00:00Z',
    },
    {
      id: '2',
      title: 'Organic Milk',
      amount: 75,
      quantity: 1,
      unit: 'L',
      category: 'Groceries',
      subcategory: 'Dairy & bakery',
      date: '2026-11-12',
      paidBy: 'm1',
      notes: '',
      createdAt: '2026-11-12T08:00:00Z',
    },
    {
      id: '3',
      title: 'Milk',
      amount: 65,
      quantity: 1,
      unit: 'L',
      category: 'Groceries',
      subcategory: 'Dairy & bakery',
      date: '2026-11-20',
      paidBy: 'm1',
      notes: '',
      createdAt: '2026-11-20T08:00:00Z',
    },
  ];

  const suggestions = buildProductSuggestions(sample);
  assert.equal(suggestions.length, 2);
  assert.equal(suggestions[0].title, 'Milk');
  assert.equal(suggestions[0].count, 2);
  assert.equal(suggestions[0].subcategory, 'Dairy & bakery');

  const filtered = filterProductSuggestions(suggestions, 'milk');
  assert.deepEqual(
    filtered.map((item) => item.title),
    ['Milk', 'Organic Milk']
  );
});

test('SUBCATEGORIES provide granular meat/item options and buildSubcategoryList preserves legacy values', () => {
  assert.ok(SUBCATEGORIES.Groceries.includes('Chicken'));
  assert.ok(SUBCATEGORIES.Groceries.includes('Mutton'));
  assert.ok(SUBCATEGORIES.Groceries.includes('Beef'));

  const standard = buildSubcategoryList('Groceries', 'Chicken');
  assert.equal(standard.filter((item) => item === 'Chicken').length, 1);

  const legacy = buildSubcategoryList('Groceries', 'Meat & seafood');
  assert.ok(legacy.includes('Meat & seafood'));
});


test('buildCategoryList and buildSubcategoryList include custom categories and subcategories', () => {
  const sample: Pick<Expense, 'category' | 'subcategory'>[] = [
    { category: 'Pets', subcategory: 'Vet visit' },
    { category: 'Groceries', subcategory: 'Organic produce' },
  ];

  const categories = buildCategoryList(sample, 'Hobbies');
  assert.ok(categories.includes('Groceries'));
  assert.ok(categories.includes('Pets'));
  assert.ok(categories.includes('Hobbies'));
  assert.equal(categories.filter((c) => c === 'Groceries').length, 1);

  const petSubs = buildSubcategoryList('Pets', undefined, sample);
  assert.deepEqual(petSubs, ['Vet visit']);

  const emptyCustomSubs = buildSubcategoryList('Travel');
  assert.deepEqual(emptyCustomSubs, ['General']);

  const grocerySubs = buildSubcategoryList('Groceries', 'Dry fruits', sample);
  assert.ok(grocerySubs.includes('Organic produce'));
  assert.ok(grocerySubs.includes('Dry fruits'));

  const savedCats = buildCategoryList([], undefined, ['Investments', 'Pets']);
  assert.ok(savedCats.includes('Investments'));
  assert.ok(savedCats.includes('Pets'));

  const savedSubs = buildSubcategoryList('Investments', undefined, [], {
    Investments: ['Mutual Funds', 'Gold'],
  });
  assert.deepEqual(savedSubs, ['Mutual Funds', 'Gold']);
});


test('buildShopSuggestions and filterShopSuggestions deduplicate and rank shops by frequency and query', () => {
  const sample: Expense[] = [
    {
      id: '1',
      title: 'Milk',
      amount: 60,
      quantity: 1,
      unit: 'L',
      category: 'Groceries',
      subcategory: 'Milk & dairy',
      date: '2026-11-10',
      paidBy: 'm1',
      shop: 'reliance fresh',
      notes: '',
      createdAt: '2026-11-10T08:00:00Z',
    },
    {
      id: '2',
      title: 'Vegetables',
      amount: 120,
      quantity: 1,
      unit: 'kg',
      category: 'Groceries',
      subcategory: 'Vegetables',
      date: '2026-11-15',
      paidBy: 'm1',
      shop: 'Amazon Fresh',
      notes: '',
      createdAt: '2026-11-15T08:00:00Z',
    },
    {
      id: '3',
      title: 'Bread',
      amount: 45,
      quantity: 1,
      unit: 'pc',
      category: 'Groceries',
      subcategory: 'Bakery & bread',
      date: '2026-11-20',
      paidBy: 'm1',
      shop: 'Reliance Fresh',
      notes: '',
      createdAt: '2026-11-20T08:00:00Z',
    },
  ];

  const suggestions = buildShopSuggestions(sample);
  assert.equal(suggestions.length, 2);
  assert.equal(suggestions[0].shop, 'Reliance Fresh');
  assert.equal(suggestions[0].count, 2);

  const filtered = filterShopSuggestions(suggestions, 'fresh');
  assert.deepEqual(
    filtered.map((item) => item.shop),
    ['Reliance Fresh', 'Amazon Fresh']
  );

  const prefixFiltered = filterShopSuggestions(suggestions, 'ama');
  assert.deepEqual(
    prefixFiltered.map((item) => item.shop),
    ['Amazon Fresh']
  );
});
