export const CATEGORIES = [
  'Groceries',
  'Food',
  'Transport',
  'Home',
  'Bills',
  'Health',
  'Shopping',
  'Other',
] as const;

export type PresetExpenseCategory = (typeof CATEGORIES)[number];
export type ExpenseCategory = PresetExpenseCategory | (string & {});

export const SUBCATEGORIES: Record<PresetExpenseCategory, readonly string[]> = {
  Groceries: [
    'Vegetables',
    'Fruits',
    'Chicken',
    'Mutton',
    'Beef',
    'Fish & seafood',
    'Eggs',
    'Milk & dairy',
    'Bakery & bread',
    'Rice & grains',
    'Pulses & spices',
    'Oil & ghee',
    'Beverages',
    'Pantry',
    'Household',
  ],
  Food: [
    'Restaurant',
    'Takeaway',
    'Food delivery',
    'Cafe & coffee',
    'Bakery & desserts',
    'Street food',
    'Snacks',
    'Breakfast',
    'Lunch & dinner',
  ],
  Transport: [
    'Petrol',
    'Diesel',
    'EV charging',
    'Bus & metro',
    'Train',
    'Auto & taxi',
    'Flight',
    'Parking & toll',
    'Vehicle service',
  ],
  Home: [
    'Rent',
    'Maintenance',
    'Plumbing & electrical',
    'Appliances',
    'Furniture',
    'Cleaning supplies',
    'Maid & help',
    'Gardening',
  ],
  Bills: [
    'Electricity',
    'Water',
    'Gas / LPG',
    'Internet & Wi-Fi',
    'Mobile recharge',
    'DTH & streaming',
    'Society & HOA',
  ],
  Health: [
    'Pharmacy & medicines',
    'Doctor consultation',
    'Lab tests & diagnostics',
    'Dental & optical',
    'Medical supplies',
    'Fitness & gym',
    'Health insurance',
  ],
  Shopping: [
    'Clothing',
    'Footwear',
    'Electronics',
    'Cosmetics & skincare',
    'Personal care',
    'Home decor',
    'Toys & baby',
    'Other shopping',
  ],
  Other: [
    'General',
    'School & tuition',
    'Books & stationery',
    'Movies & outings',
    'Travel & stays',
    'Gifts & celebrations',
    'Donations & charity',
    'Pet care',
  ],
};

/** Builds category options combining presets, saved custom categories, categories used in expenses, and an optional current value. */
export function buildCategoryList(
  expenses: readonly { category: string }[] = [],
  currentCategory?: string,
  customCategories: readonly string[] = []
): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  const add = (value?: string) => {
    const trimmed = value?.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    list.push(trimmed);
  };
  for (const preset of CATEGORIES) add(preset);
  for (const custom of customCategories) add(custom);
  for (const expense of expenses) add(expense.category);
  add(currentCategory);
  return list;
}

/** Returns subcategory options for a category, preserving saved custom values and expense values. */
export function buildSubcategoryList(
  category: ExpenseCategory,
  currentSubcategory?: string,
  expenses: readonly { category: string; subcategory: string }[] = [],
  customSubcategories: Readonly<Record<string, readonly string[]>> = {}
): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  const add = (value?: string) => {
    const trimmed = value?.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    list.push(trimmed);
  };
  const presets = SUBCATEGORIES[category as PresetExpenseCategory] ?? [];
  for (const preset of presets) add(preset);
  const customList = customSubcategories[category] ?? [];
  for (const custom of customList) add(custom);
  const targetCat = category.trim().toLowerCase();
  for (const expense of expenses) {
    if (expense.category.trim().toLowerCase() === targetCat) {
      add(expense.subcategory);
    }
  }
  add(currentSubcategory);
  if (list.length === 0) {
    list.push('General');
  }
  return list;
}

export const UNITS = [
  'pc',
  'kg',
  'g',
  'L',
  'mL',
  'pack',
  'box',
  'bottle',
  'dozen',
  'unit',
  'item',
  'km',
] as const;

export type ExpenseUnit = (typeof UNITS)[number];

export const UNIT_LABELS: Record<ExpenseUnit, string> = {
  pc: 'Piece (pc)',
  kg: 'Kilogram (kg)',
  g: 'Gram (g)',
  L: 'Liter (L)',
  mL: 'Milliliter (mL)',
  pack: 'Pack (pack)',
  box: 'Box (box)',
  bottle: 'Bottle (bottle)',
  dozen: 'Dozen (dozen)',
  unit: 'Unit (unit)',
  item: 'Item (item)',
  km: 'Kilometer (km)',
};

/** Strips non-numeric characters from a decimal input while keeping at most one decimal point. */
export function sanitizeDecimalInput(value: string): string {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const dotIndex = cleaned.indexOf('.');
  if (dotIndex === -1) return cleaned;
  return `${cleaned.slice(0, dotIndex + 1)}${cleaned.slice(dotIndex + 1).replace(/\./g, '')}`;
}

/** Strips non-numeric characters from a quantity input while keeping at most one decimal point. */
export const sanitizeQuantityInput = sanitizeDecimalInput;

/** Builds unit dropdown options, preserving any custom or legacy unit on an existing expense. */
export function buildUnitOptions(
  currentUnit?: string
): { value: string; label: string; shortLabel: string }[] {
  const options: { value: string; label: string; shortLabel: string }[] = UNITS.map((unit) => ({
    value: unit,
    label: UNIT_LABELS[unit],
    shortLabel: unit,
  }));
  const trimmed = currentUnit?.trim();
  if (trimmed && !options.some((option) => option.value === trimmed)) {
    options.push({
      value: trimmed,
      label: trimmed,
      shortLabel: trimmed,
    });
  }
  return options;
}

export type ProductSuggestion = {
  title: string;
  category: ExpenseCategory;
  subcategory: string;
  unit: string;
  count: number;
  lastDate: string;
  lastCreatedAt: string;
};

/** Builds deduplicated product autocomplete suggestions ordered by frequency and recency. */
export function buildProductSuggestions(expenses: Expense[]): ProductSuggestion[] {
  const byTitle = new Map<string, ProductSuggestion>();

  for (const expense of expenses) {
    const trimmed = expense.title.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    const existing = byTitle.get(key);
    if (!existing) {
      byTitle.set(key, {
        title: trimmed,
        category: expense.category,
        subcategory: expense.subcategory,
        unit: expense.unit,
        count: 1,
        lastDate: expense.date,
        lastCreatedAt: expense.createdAt,
      });
      continue;
    }

    existing.count += 1;
    const isNewer =
      expense.date > existing.lastDate ||
      (expense.date === existing.lastDate && expense.createdAt > existing.lastCreatedAt);
    if (isNewer) {
      existing.title = trimmed;
      existing.category = expense.category;
      existing.subcategory = expense.subcategory;
      existing.unit = expense.unit;
      existing.lastDate = expense.date;
      existing.lastCreatedAt = expense.createdAt;
    }
  }

  return [...byTitle.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (b.lastDate !== a.lastDate) return b.lastDate.localeCompare(a.lastDate);
    return b.lastCreatedAt.localeCompare(a.lastCreatedAt);
  });
}

/** Filters product suggestions, ranking prefix matches before substring matches. */
export function filterProductSuggestions(
  suggestions: ProductSuggestion[],
  query: string,
  limit = 6
): ProductSuggestion[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return suggestions.slice(0, limit);

  const prefixMatches: ProductSuggestion[] = [];
  const substringMatches: ProductSuggestion[] = [];

  for (const item of suggestions) {
    const lower = item.title.toLowerCase();
    if (lower.startsWith(normalized)) {
      prefixMatches.push(item);
    } else if (lower.includes(normalized)) {
      substringMatches.push(item);
    }
  }

  return [...prefixMatches, ...substringMatches].slice(0, limit);
}

export type ShopSuggestion = {
  shop: string;
  count: number;
  lastDate: string;
  lastCreatedAt: string;
};

/** Builds deduplicated shop autocomplete suggestions ordered by frequency and recency. */
export function buildShopSuggestions(expenses: Expense[]): ShopSuggestion[] {
  const byShop = new Map<string, ShopSuggestion>();

  for (const expense of expenses) {
    const trimmed = expense.shop?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    const existing = byShop.get(key);
    if (!existing) {
      byShop.set(key, {
        shop: trimmed,
        count: 1,
        lastDate: expense.date,
        lastCreatedAt: expense.createdAt,
      });
      continue;
    }

    existing.count += 1;
    const isNewer =
      expense.date > existing.lastDate ||
      (expense.date === existing.lastDate && expense.createdAt > existing.lastCreatedAt);
    if (isNewer) {
      existing.shop = trimmed;
      existing.lastDate = expense.date;
      existing.lastCreatedAt = expense.createdAt;
    }
  }

  return [...byShop.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (b.lastDate !== a.lastDate) return b.lastDate.localeCompare(a.lastDate);
    return b.lastCreatedAt.localeCompare(a.lastCreatedAt);
  });
}

/** Filters shop suggestions, ranking prefix matches before substring matches. */
export function filterShopSuggestions(
  suggestions: ShopSuggestion[],
  query: string,
  limit = 6
): ShopSuggestion[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return suggestions.slice(0, limit);

  const prefixMatches: ShopSuggestion[] = [];
  const substringMatches: ShopSuggestion[] = [];

  for (const item of suggestions) {
    const lower = item.shop.toLowerCase();
    if (lower.startsWith(normalized)) {
      prefixMatches.push(item);
    } else if (lower.includes(normalized)) {
      substringMatches.push(item);
    }
  }

  return [...prefixMatches, ...substringMatches].slice(0, limit);
}

export type CurrencyCode =
  | 'INR'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'AED'
  | 'SAR'
  | 'QAR'
  | 'KWD'
  | 'OMR'
  | 'SGD'
  | 'MYR'
  | 'JPY'
  | 'CNY'
  | 'HKD'
  | 'TWD'
  | 'KRW'
  | 'THB'
  | 'IDR'
  | 'PHP'
  | 'VND'
  | 'CAD'
  | 'AUD'
  | 'NZD'
  | 'CHF'
  | 'SEK'
  | 'NOK'
  | 'DKK'
  | 'PLN'
  | 'TRY'
  | 'BRL'
  | 'MXN'
  | 'ZAR';
export type ThemeMode = 'light' | 'dark';
export type ThemePreference = 'auto' | ThemeMode;

export const LIGHT_THEME_START_HOUR = 6;
export const DARK_THEME_START_HOUR = 18;

/** Resolves the active light or dark theme from user preference and local clock hour. */
export function resolveThemeMode(
  preference: ThemePreference | undefined,
  now = new Date()
): ThemeMode {
  if (preference === 'light' || preference === 'dark') {
    return preference;
  }
  const hour = now.getHours();
  return hour >= LIGHT_THEME_START_HOUR && hour < DARK_THEME_START_HOUR
    ? 'light'
    : 'dark';
}

/** Returns milliseconds until the next automatic 6:00 AM or 6:00 PM theme boundary. */
export function getNextThemeChangeDelayMs(now = new Date()): number {
  const hour = now.getHours();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (hour < LIGHT_THEME_START_HOUR) {
    next.setHours(LIGHT_THEME_START_HOUR, 0, 0, 0);
  } else if (hour < DARK_THEME_START_HOUR) {
    next.setHours(DARK_THEME_START_HOUR, 0, 0, 0);
  } else {
    next.setDate(next.getDate() + 1);
    next.setHours(LIGHT_THEME_START_HOUR, 0, 0, 0);
  }
  return Math.max(1000, next.getTime() - now.getTime() + 500);
}

export type Expense = {
  id: string;
  title: string;
  amount: number;
  quantity: number;
  unit: string;
  category: ExpenseCategory;
  subcategory: string;
  date: string;
  paidBy: string;
  shop?: string;
  notes: string;
  createdAt: string;
};

export type FamilyMember = {
  id: string;
  name: string;
};

export type Preferences = {
  currency: CurrencyCode;
  displayName: string;
  selfId: string;
  monthlyBudget?: number;
  theme?: ThemePreference;
  customCategories?: string[];
  customSubcategories?: Record<string, string[]>;
};

export type BackupDocument = {
  app: 'family-expense-tracker';
  version: 2;
  exportedAt: string;
  preferences: Pick<Preferences, 'currency' | 'displayName'>;
  members: FamilyMember[];
  expenses: Expense[];
};

export type SyncMemberRecord = FamilyMember & {
  updatedAt: string;
};

export type SyncExpenseRecord = Expense & {
  updatedAt: string;
  deletedAt: string | null;
};

export type SyncSnapshot = {
  app: 'family-expense-tracker';
  syncVersion: 1;
  deviceId: string;
  exportedAt: string;
  currency: CurrencyCode;
  members: SyncMemberRecord[];
  expenses: SyncExpenseRecord[];
};

export type SyncMergeStats = {
  membersAdded: number;
  membersUpdated: number;
  expensesAdded: number;
  expensesUpdated: number;
  expensesDeleted: number;
  currencyAdopted: boolean;
};

export const CURRENCIES: CurrencyCode[] = [
  'INR',
  'USD',
  'EUR',
  'GBP',
  'AED',
  'SAR',
  'QAR',
  'KWD',
  'OMR',
  'SGD',
  'MYR',
  'JPY',
  'CNY',
  'HKD',
  'TWD',
  'KRW',
  'THB',
  'IDR',
  'PHP',
  'VND',
  'CAD',
  'AUD',
  'NZD',
  'CHF',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'TRY',
  'BRL',
  'MXN',
  'ZAR',
];

export const CURRENCY_NAMES: Record<CurrencyCode, string> = {
  INR: 'Indian Rupee',
  USD: 'US Dollar',
  EUR: 'Euro',
  GBP: 'British Pound',
  AED: 'UAE Dirham',
  SAR: 'Saudi Riyal',
  QAR: 'Qatari Riyal',
  KWD: 'Kuwaiti Dinar',
  OMR: 'Omani Rial',
  SGD: 'Singapore Dollar',
  MYR: 'Malaysian Ringgit',
  JPY: 'Japanese Yen',
  CNY: 'Chinese Yuan',
  HKD: 'Hong Kong Dollar',
  TWD: 'New Taiwan Dollar',
  KRW: 'South Korean Won',
  THB: 'Thai Baht',
  IDR: 'Indonesian Rupiah',
  PHP: 'Philippine Peso',
  VND: 'Vietnamese Dong',
  CAD: 'Canadian Dollar',
  AUD: 'Australian Dollar',
  NZD: 'New Zealand Dollar',
  CHF: 'Swiss Franc',
  SEK: 'Swedish Krona',
  NOK: 'Norwegian Krone',
  DKK: 'Danish Krone',
  PLN: 'Polish Zloty',
  TRY: 'Turkish Lira',
  BRL: 'Brazilian Real',
  MXN: 'Mexican Peso',
  ZAR: 'South African Rand',
};

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
  SAR: 'SAR ',
  QAR: 'QAR ',
  KWD: 'KD ',
  OMR: 'OMR ',
  SGD: 'S$',
  MYR: 'RM',
  JPY: '¥',
  CNY: 'CN¥',
  HKD: 'HK$',
  TWD: 'NT$',
  KRW: '₩',
  THB: '฿',
  IDR: 'Rp',
  PHP: '₱',
  VND: '₫',
  CAD: 'C$',
  AUD: 'A$',
  NZD: 'NZ$',
  CHF: 'CHF ',
  SEK: 'kr ',
  NOK: 'NOK ',
  DKK: 'DKK ',
  PLN: 'zł',
  TRY: '₺',
  BRL: 'R$',
  MXN: 'MX$',
  ZAR: 'R',
};

export const CURRENCY_LOCALES: Record<CurrencyCode, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'en-IE',
  GBP: 'en-GB',
  AED: 'en-AE',
  SAR: 'en-SA',
  QAR: 'en-QA',
  KWD: 'en-KW',
  OMR: 'en-OM',
  SGD: 'en-SG',
  MYR: 'en-MY',
  JPY: 'ja-JP',
  CNY: 'zh-CN',
  HKD: 'en-HK',
  TWD: 'zh-TW',
  KRW: 'ko-KR',
  THB: 'th-TH',
  IDR: 'id-ID',
  PHP: 'en-PH',
  VND: 'vi-VN',
  CAD: 'en-CA',
  AUD: 'en-AU',
  NZD: 'en-NZ',
  CHF: 'de-CH',
  SEK: 'sv-SE',
  NOK: 'nb-NO',
  DKK: 'da-DK',
  PLN: 'pl-PL',
  TRY: 'tr-TR',
  BRL: 'pt-BR',
  MXN: 'es-MX',
  ZAR: 'en-ZA',
};

const ZERO_DECIMAL_CURRENCIES = new Set<CurrencyCode>(['JPY', 'KRW', 'VND', 'IDR']);
const THREE_DECIMAL_CURRENCIES = new Set<CurrencyCode>(['KWD', 'OMR']);

/** Returns the formatting locale associated with a currency code. */
export function getCurrencyLocale(currency: CurrencyCode): string {
  return CURRENCY_LOCALES[currency] || 'en-US';
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const symbol = CURRENCY_SYMBOLS[currency];
  const locale = getCurrencyLocale(currency);
  const decimals = ZERO_DECIMAL_CURRENCIES.has(currency)
    ? 0
    : THREE_DECIMAL_CURRENCIES.has(currency)
      ? 3
      : 2;
  return `${symbol}${amount.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/** Formats large amounts compactly for chart labels (uses L for INR, M/k elsewhere). */
export function formatCompactMoney(amount: number, currency: CurrencyCode): string {
  const symbol = CURRENCY_SYMBOLS[currency];
  if (currency === 'INR' && amount >= 100_000) {
    return `${symbol}${(amount / 100_000).toFixed(1)}L`;
  }
  if (amount >= 1_000_000) {
    return `${symbol}${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    return `${symbol}${(amount / 1_000).toFixed(1)}k`;
  }
  return `${symbol}${Math.round(amount)}`;
}

export function todayString(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

export function displayDate(value: string, locale = 'en-GB'): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (
    date.getFullYear() !== Number(match[1]) ||
    date.getMonth() !== Number(match[2]) - 1 ||
    date.getDate() !== Number(match[3])
  ) {
    return value;
  }
  return date.toLocaleDateString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatMonthLabel(value: string, locale = 'en-GB'): string {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return value;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return date.toLocaleDateString(locale, {
    month: 'short',
    year: '2-digit',
  });
}
