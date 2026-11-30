import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {
  Expense,
  ExpenseCategory,
  FamilyMember,
  Preferences,
  PresetExpenseCategory,
  ProductSuggestion,
  ShopSuggestion,
} from '../models';
import {
  buildCategoryList,
  buildProductSuggestions,
  buildShopSuggestions,
  buildSubcategoryList,
  buildUnitOptions,
  createId,
  filterProductSuggestions,
  filterShopSuggestions,
  sanitizeDecimalInput,
  sanitizeQuantityInput,
  SUBCATEGORIES,
  todayString,
} from '../models';
import type { ReceiptScanResult } from '../receipt';
import { DatePickerField, Dropdown, parseDate } from '../controls';
import { useTheme, useThemedStyles } from '../theme';
import type { ThemeColors } from '../theme';
import { AppIcon } from '../components/AppIcon';
import { ChoiceChip } from '../components/ChoiceChip';
import { getCategoryIcon, getSubcategoryIcon } from '../components/categoryIcons';

type ReceiptDraftItem = {
  id: string;
  title: string;
  amount: string;
  quantityText: string;
  unit: string;
  category: ExpenseCategory;
  subcategory: string;
};

type AddExpenseProps = {
  expenses: Expense[];
  members: FamilyMember[];
  preferences: Preferences;
  editingExpense?: Expense | null;
  onCancel: () => void;
  onSave: (expenses: Omit<Expense, 'id'>[]) => Promise<void>;
  onUpdate: (expense: Expense) => Promise<void>;
  onScanReceipt: (source: 'camera' | 'library' | 'pdf') => Promise<ReceiptScanResult | null>;
  onAddCustomCategory?: (name: string) => Promise<string>;
  onAddCustomSubcategory?: (category: string, name: string) => Promise<string>;
};

export function AddExpenseScreen({
  expenses,
  members,
  preferences,
  editingExpense,
  onCancel,
  onSave,
  onUpdate,
  onScanReceipt,
  onAddCustomCategory,
  onAddCustomSubcategory,
}: AddExpenseProps) {
  const { colors, categoryColors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isEditing = Boolean(editingExpense);
  const [title, setTitle] = useState(editingExpense?.title ?? '');
  const [amount, setAmount] = useState(editingExpense ? editingExpense.amount.toFixed(2) : '');
  const [quantity, setQuantity] = useState(editingExpense ? String(editingExpense.quantity) : '1');
  const [unit, setUnit] = useState(editingExpense?.unit ?? 'pc');
  const [category, setCategory] = useState<ExpenseCategory>(editingExpense?.category ?? 'Other');
  const [subcategory, setSubcategory] = useState<string>(
    editingExpense?.subcategory ?? SUBCATEGORIES.Other[0]
  );
  const [date, setDate] = useState(editingExpense?.date ?? todayString());
  const [paidBy, setPaidBy] = useState(
    editingExpense?.paidBy ?? (preferences.selfId || members[0]?.id || '')
  );
  const [shop, setShop] = useState(editingExpense?.shop ?? '');
  const [notes, setNotes] = useState(editingExpense?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{ message: string; isError: boolean } | null>(null);
  const [receiptItems, setReceiptItems] = useState<ReceiptDraftItem[] | null>(null);
  const [manualSuggestionsOpen, setManualSuggestionsOpen] = useState(false);
  const [shopSuggestionsOpen, setShopSuggestionsOpen] = useState(false);
  const [activeReceiptItemId, setActiveReceiptItemId] = useState<string | null>(null);
  const blurTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const productSuggestions = useMemo(
    () => buildProductSuggestions(expenses),
    [expenses]
  );

  const shopSuggestions = useMemo(
    () => buildShopSuggestions(expenses),
    [expenses]
  );

  const manualMatches = useMemo(
    () =>
      manualSuggestionsOpen
        ? filterProductSuggestions(productSuggestions, title)
        : [],
    [manualSuggestionsOpen, productSuggestions, title]
  );

  const shopMatches = useMemo(
    () =>
      shopSuggestionsOpen
        ? filterShopSuggestions(shopSuggestions, shop)
        : [],
    [shop, shopSuggestions, shopSuggestionsOpen]
  );

  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
    };
  }, []);

  const cancelPendingBlur = () => {
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current);
      blurTimeoutRef.current = null;
    }
  };

  const scheduleCloseSuggestions = (closer: () => void) => {
    cancelPendingBlur();
    blurTimeoutRef.current = setTimeout(closer, 160);
  };

  const applyManualProductSuggestion = (suggestion: ProductSuggestion) => {
    cancelPendingBlur();
    setTitle(suggestion.title);
    setCategory(suggestion.category);
    setSubcategory(suggestion.subcategory);
    setUnit(suggestion.unit);
    setManualSuggestionsOpen(false);
  };

  const applyShopSuggestion = (suggestion: ShopSuggestion) => {
    cancelPendingBlur();
    setShop(suggestion.shop);
    setShopSuggestionsOpen(false);
  };

  const applyReceiptProductSuggestion = (itemId: string, suggestion: ProductSuggestion) => {
    cancelPendingBlur();
    updateReceiptItem(itemId, (row) => ({
      ...row,
      title: suggestion.title,
      category: suggestion.category,
      subcategory: suggestion.subcategory,
      unit: suggestion.unit,
    }));
    setActiveReceiptItemId(null);
  };

  useEffect(() => {
    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmount(editingExpense.amount.toFixed(2));
      setQuantity(String(editingExpense.quantity));
      setUnit(editingExpense.unit);
      setCategory(editingExpense.category);
      setSubcategory(editingExpense.subcategory);
      setDate(editingExpense.date);
      setPaidBy(editingExpense.paidBy);
      setShop(editingExpense.shop ?? '');
      setNotes(editingExpense.notes);
      setReceiptItems(null);
      setScanFeedback(null);
    } else {
      setTitle('');
      setAmount('');
      setQuantity('1');
      setUnit('pc');
      setCategory('Other');
      setSubcategory(SUBCATEGORIES.Other[0]);
      setDate(todayString());
      setPaidBy(preferences.selfId || members[0]?.id || '');
      setShop('');
      setNotes('');
      setReceiptItems(null);
      setScanFeedback(null);
    }
  }, [editingExpense, members, preferences.selfId]);

    const ADD_CUSTOM = '__add_custom__';
    const [customModal, setCustomModal] = useState<
      | { kind: 'category'; receiptItemId?: string }
      | { kind: 'subcategory'; category: ExpenseCategory; receiptItemId?: string }
      | null
    >(null);
    const [customInput, setCustomInput] = useState('');
    const [sessionCustomCategories, setSessionCustomCategories] = useState<string[]>([]);
    const [sessionCustomSubcategories, setSessionCustomSubcategories] = useState<
      Record<string, string[]>
    >({});

    const allCategories = useMemo(() => {
      const base = buildCategoryList(expenses, category, preferences.customCategories);
      for (const item of sessionCustomCategories) {
        if (!base.some((existing) => existing.toLowerCase() === item.toLowerCase())) {
          base.push(item);
        }
      }
      return base;
    }, [category, expenses, preferences.customCategories, sessionCustomCategories]);

    const categoryDropdownOptions = useMemo(
      () => [
        ...allCategories.map((value) => ({
          label: value,
          value,
          icon: getCategoryIcon(value),
          iconColor: categoryColors[value]?.fg ?? colors.primary,
          iconBg: categoryColors[value]?.bg ?? colors.primaryLight,
        })),
        {
          label: '+ Add custom category',
          value: ADD_CUSTOM,
          icon: 'add' as const,
          iconColor: colors.primary,
          iconBg: colors.primaryLight,
        },
      ],
      [allCategories, categoryColors, colors.primary, colors.primaryLight]
    );

    const getSubcategoryOptions = (targetCategory: ExpenseCategory, currentSub?: string) => {
      const base = buildSubcategoryList(
        targetCategory,
        currentSub,
        expenses,
        preferences.customSubcategories
      );
      const extras = sessionCustomSubcategories[targetCategory] ?? [];
      for (const extra of extras) {
        if (!base.some((existing) => existing.toLowerCase() === extra.toLowerCase())) {
          base.push(extra);
        }
      }
      return [
        ...base.map((value) => ({
          label: value,
          value,
          icon: getSubcategoryIcon(value, targetCategory),
          iconColor: categoryColors[targetCategory]?.fg ?? colors.primary,
          iconBg: categoryColors[targetCategory]?.bg ?? colors.primaryLight,
        })),
        {
          label: '+ Add custom subcategory',
          value: ADD_CUSTOM,
          icon: 'add' as const,
          iconColor: colors.primary,
          iconBg: colors.primaryLight,
        },
      ];
    };

    const subcategoryOptions = getSubcategoryOptions(category, subcategory);

    const getDefaultSubcategory = (targetCategory: ExpenseCategory): string => {
      const preset = SUBCATEGORIES[targetCategory as PresetExpenseCategory]?.[0];
      if (preset) return preset;
      const list = buildSubcategoryList(
        targetCategory,
        undefined,
        expenses,
        preferences.customSubcategories
      );
      return list[0] ?? 'General';
    };

    const selectCategory = (value: ExpenseCategory) => {
      if (value === ADD_CUSTOM) {
        setCustomInput('');
        setCustomModal({ kind: 'category' });
        return;
      }
      setCategory(value);
      setSubcategory(getDefaultSubcategory(value));
    };

    const selectSubcategory = (value: string) => {
      if (value === ADD_CUSTOM) {
        setCustomInput('');
        setCustomModal({ kind: 'subcategory', category });
        return;
      }
      setSubcategory(value);
    };

    const confirmCustomValue = () => {
      const trimmed = customInput.trim();
      if (!trimmed) {
        Alert.alert('Enter a name', 'Please type a name before adding.');
        return;
      }
      if (!customModal) return;

      if (customModal.kind === 'category') {
        const matched = allCategories.find(
          (item) => item.toLowerCase() === trimmed.toLowerCase()
        );
        const resolved = matched ?? trimmed;
        if (!matched) {
          setSessionCustomCategories((prev) => [...prev, resolved]);
          void onAddCustomCategory?.(resolved);
        }
        const defaultSub = getDefaultSubcategory(resolved);
        if (customModal.receiptItemId) {
          updateReceiptItem(customModal.receiptItemId, (row) => ({
            ...row,
            category: resolved,
            subcategory: defaultSub,
          }));
        } else {
          setCategory(resolved);
          setSubcategory(defaultSub);
        }
      } else {
        const targetCat = customModal.category;
        const existingList = buildSubcategoryList(
          targetCat,
          undefined,
          expenses,
          preferences.customSubcategories
        );
        const matched = existingList.find(
          (item) => item.toLowerCase() === trimmed.toLowerCase()
        );
        const resolved = matched ?? trimmed;
        if (!matched) {
          setSessionCustomSubcategories((prev) => ({
            ...prev,
            [targetCat]: [...(prev[targetCat] ?? []), resolved],
          }));
          void onAddCustomSubcategory?.(targetCat, resolved);
        }
        if (customModal.receiptItemId) {
          updateReceiptItem(customModal.receiptItemId, (row) => ({
            ...row,
            subcategory: resolved,
          }));
        } else {
          setSubcategory(resolved);
        }
      }
      setCustomModal(null);
      setCustomInput('');
    };

    const applyScan = async (source: 'camera' | 'library' | 'pdf') => {
      setScanning(true);
      setScanFeedback(null);
      try {
        const result = await onScanReceipt(source);
        if (result) {
          const suggestion = result.suggestions[0];
          if (result.itemized) {
            setReceiptItems(
              result.suggestions.map((item) => ({
                id: createId(),
                title: item.title,
                amount: item.amount,
                quantityText: String(item.quantity),
                unit: item.unit,
                category: item.category,
                subcategory:
                  item.category === 'Groceries' ? 'Pantry' : getDefaultSubcategory(item.category),
              }))
            );
          } else {
            setReceiptItems(null);
            if (suggestion.title) setTitle(suggestion.title);
            if (suggestion.amount) setAmount(suggestion.amount);
            setQuantity(String(suggestion.quantity));
            setUnit(suggestion.unit);
            selectCategory(suggestion.category);
          }
          if (suggestion.shop) setShop(suggestion.shop);
          if (suggestion.date) setDate(suggestion.date);
          setScanFeedback({
            message: result.itemized
              ? `Found ${result.suggestions.length} bill items. Review each item below before saving.`
              : 'Receipt details suggested. Review them below before saving.',
            isError: false,
          });
        }
      } catch (error) {
        setScanFeedback({
          message:
            error instanceof Error
              ? error.message
              : 'Could not scan the receipt. Please try again or enter the details manually.',
          isError: true,
        });
      } finally {
        setScanning(false);
      }
    };

    const updateReceiptItem = (
      id: string,
      updater: (item: ReceiptDraftItem) => ReceiptDraftItem
    ) => {
      setReceiptItems((current) =>
        current ? current.map((row) => (row.id === id ? updater(row) : row)) : null
      );
    };

    const removeReceiptItem = (id: string) => {
      setReceiptItems((current) => {
        if (!current) return null;
        const next = current.filter((row) => row.id !== id);
        return next.length > 0 ? next : null;
      });
    };

    const save = async () => {
      if (parseDate(date) === null) {
        Alert.alert('Check the date', 'Use a valid date in YYYY-MM-DD format.');
        return;
      }
      if (!paidBy) {
        Alert.alert('Add a family member', 'Add a family member before recording an expense.');
        return;
      }

      const expenses = receiptItems
        ? receiptItems.map((item) => ({
          title: item.title.trim(),
          amount: Number(item.amount.replace(/,/g, '')),
          quantity: Number(item.quantityText),
          unit: item.unit.trim(),
          category: item.category,
          subcategory: item.subcategory,
        }))
        : [
          {
            title: title.trim(),
            amount: Number(amount.replace(/,/g, '')),
            quantity: Number(quantity),
            unit: unit.trim(),
            category,
            subcategory,
          },
        ];

      if (expenses.some((expense) => !expense.title)) {
        Alert.alert('Add a description', 'Enter a description for each bill item.');
        return;
      }
      if (
        expenses.some(
          (expense) =>
            !Number.isFinite(expense.amount) ||
            expense.amount <= 0 ||
            expense.amount > 100_000_000
        )
      ) {
        Alert.alert('Check the amounts', 'Each bill item needs an amount greater than zero.');
        return;
      }
      if (
        expenses.some(
          (expense) =>
            !Number.isFinite(expense.quantity) ||
            expense.quantity <= 0 ||
            expense.quantity > 1_000_000 ||
            !expense.unit ||
            expense.unit.length > 24
        )
      ) {
        Alert.alert(
          'Check quantity and unit',
          'Enter a positive quantity and select a unit for each expense.'
        );
        return;
      }

      setSaving(true);
      try {
        if (editingExpense) {
          const updated = expenses[0];
          await onUpdate({
            ...editingExpense,
            ...updated,
            date,
            paidBy,
            shop: shop.trim() || undefined,
            notes: notes.trim(),
          });
        } else {
          await onSave(
            expenses.map((expense) => ({
              ...expense,
              date,
              paidBy,
              shop: shop.trim() || undefined,
              notes: notes.trim(),
              createdAt: new Date().toISOString(),
            }))
          );
        }
      } catch (error) {
        Alert.alert(
          'Could not save expense',
          error instanceof Error ? error.message : 'Please try again.'
        );
      } finally {
        setSaving(false);
      }
    };

    return(
    <KeyboardAvoidingView
      style = { styles.flex }
      behavior = { Platform.OS === 'ios' ? 'padding' : undefined }
      keyboardVerticalOffset = { Platform.OS === 'ios' ? 12 : 0 }
        >
      <ScrollView contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
        <View style={styles.formHeader}>
          <Pressable
            onPress={onCancel}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <AppIcon name="back" color={colors.ink} size={18} />
          </Pressable>
          <View style={styles.flex}>
            <Text style={styles.eyebrow}>FAMILY WALLET</Text>
            <Text style={styles.pageTitle}>{isEditing ? 'Edit expense' : 'Add expense'}</Text>
          </View>
        </View>

        {!isEditing ? (
          <View style={styles.scanCard}>
            <View style={styles.scanCopy}>
              <Text style={styles.scanTitle}>Add from a receipt</Text>
              <Text style={styles.scanText}>
                {Platform.OS === 'web'
                  ? 'PDFs with selectable text can create separate editable expenses for each detected bill item.'
                  : 'Photos and PDFs with item tables can create separate expenses for each item, or suggest a single total.'}
              </Text>
            </View>
            {scanning ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <View style={styles.scanButtons}>
                {Platform.OS !== 'web' ? (
                  <>
                    <Pressable style={styles.scanButton} onPress={() => void applyScan('camera')}>
                      <Text style={styles.scanButtonText}>Camera</Text>
                    </Pressable>
                    <Pressable style={styles.scanButton} onPress={() => void applyScan('library')}>
                      <Text style={styles.scanButtonText}>Photo</Text>
                    </Pressable>
                  </>
                ) : null}
                <Pressable style={styles.scanButton} onPress={() => void applyScan('pdf')}>
                  <Text style={styles.scanButtonText}>PDF</Text>
                </Pressable>
              </View>
            )}
            {scanning ? <Text style={styles.scanFeedback}>Reading receipt…</Text> : null}
            {scanFeedback ? (
              <Text
                style={[styles.scanFeedback, scanFeedback.isError && styles.scanError]}
                accessibilityRole={scanFeedback.isError ? 'alert' : undefined}
              >
                {scanFeedback.message}
              </Text>
            ) : null}
          </View>
        ) : null}

        {receiptItems ? (
          <View style={styles.receiptItems}>
            <View style={styles.receiptItemsHeader}>
              <View style={styles.flex}>
                <Text style={styles.inputLabel}>Items from bill ({receiptItems.length})</Text>
                <Text style={styles.receiptItemsHint}>
                  Each item will be saved as a separate expense with its own category.
                </Text>
              </View>
              <Pressable
                style={styles.clearItemsButton}
                onPress={() => {
                  setReceiptItems(null);
                  setScanFeedback(null);
                }}
                accessibilityRole="button"
              >
                <Text style={styles.clearItemsText}>Manual entry</Text>
              </Pressable>
            </View>

              {
                receiptItems.map((item, index) => {
                  const itemMatches =
                    activeReceiptItemId === item.id
                      ? filterProductSuggestions(productSuggestions, item.title)
                      : [];
                  return (
                    <View key={item.id} style={styles.receiptItemCard}>
                      <View style={styles.receiptItemTop}>
                        <TextInput
                          style={[styles.input, styles.receiptItemTitle]}
                          value={item.title}
                    onFocus={() => {
                            cancelPendingBlur();
                            setActiveReceiptItemId(item.id);
                          }}
                          onBlur={() =>
                            scheduleCloseSuggestions(() =>
                              setActiveReceiptItemId((current) => (current === item.id ? null : current))
                            )
                          }
                          onChangeText={(value) => {
                            cancelPendingBlur();
                            setActiveReceiptItemId(item.id);
                            updateReceiptItem(item.id, (row) => ({ ...row, title: value }));
                          }}
                          placeholder="Item description"
                          placeholderTextColor={colors.placeholder}
                          maxLength={160}
                          accessibilityLabel={`Bill item ${index + 1} description`}
                        />
                        <Pressable
                          style={styles.removeItemButton}
                          onPress={() => removeReceiptItem(item.id)}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove bill item ${index + 1}`}
                        >
                          <AppIcon name="trash" color={colors.danger} size={15} />
                        </Pressable>
                      </View>

                      <ProductSuggestionsList
                        suggestions={itemMatches}
                        onSelect={(suggestion) => applyReceiptProductSuggestion(item.id, suggestion)}
                        categoryColors={categoryColors}
                        colors={colors}
                        styles={styles}
                      />

                      <View style={styles.receiptItemRow}>
                        <TextInput
                          style={[styles.input, styles.receiptItemQuantity]}
                          value={item.quantityText}
                          onChangeText={(value) =>
                            updateReceiptItem(item.id, (row) => ({
                              ...row,
                              quantityText: sanitizeQuantityInput(value),
                            }))
                          }
                          placeholder="Qty"
                          placeholderTextColor={colors.placeholder}
                          keyboardType="decimal-pad"
                          inputMode="decimal"
                          accessibilityLabel={`Bill item ${index + 1} quantity`}
                        />
                        <View style={styles.receiptItemUnit}>
                          <Dropdown
                            label=""
                            inline
                            modalTitle={`Bill item ${index + 1} unit`}
                            value={item.unit}
                            options={buildUnitOptions(item.unit)}
                            onChange={(value) =>
                              updateReceiptItem(item.id, (row) => ({ ...row, unit: value }))
                            }
                            placeholder="Unit"
                          />
                        </View>
                        <TextInput
                          style={[styles.input, styles.receiptItemAmount]}
                          value={item.amount}
                          onChangeText={(value) =>
                            updateReceiptItem(item.id, (row) => ({
                              ...row,
                              amount: sanitizeDecimalInput(value),
                            }))
                          }
                          placeholder="0.00"
                          placeholderTextColor={colors.placeholder}
                          keyboardType="decimal-pad"
                          inputMode="decimal"
                          accessibilityLabel={`Bill item ${index + 1} amount`}
                        />
                      </View>

                      <View style={styles.receiptItemCategoryRow}>
                        <View style={styles.flex}>
                          <Dropdown
                            label=""
                            compact
                            modalTitle="Category"
                            value={item.category}
                            options={categoryDropdownOptions}
                            onChange={(nextCategory) => {
                              if (nextCategory === ADD_CUSTOM) {
                                setCustomInput('');
                                setCustomModal({ kind: 'category', receiptItemId: item.id });
                                return;
                              }
                              updateReceiptItem(item.id, (row) => ({
                                ...row,
                                category: nextCategory,
                                subcategory: getDefaultSubcategory(nextCategory),
                              }));
                            }}
                          />
                        </View>
                        <View style={styles.flex}>
                          <Dropdown
                            label=""
                            compact
                            modalTitle="Subcategory"
                            value={item.subcategory}
                            options={getSubcategoryOptions(item.category, item.subcategory)}
                            onChange={(nextSubcategory) => {
                              if (nextSubcategory === ADD_CUSTOM) {
                                setCustomInput('');
                                setCustomModal({
                                  kind: 'subcategory',
                                  category: item.category,
                                  receiptItemId: item.id,
                                });
                                return;
                              }
                              updateReceiptItem(item.id, (row) => ({
                                ...row,
                                subcategory: nextSubcategory,
                              }));
                            }}
                          />
                        </View>
                      </View>
                    </View>
            );
            })}
          </View>
        ) : (
          <>
            <Text style={styles.inputLabel}>Product / description</Text>
            <TextInput
              style={styles.input}
              value={title}
              onFocus={() => {
                cancelPendingBlur();
                setManualSuggestionsOpen(true);
              }}
              onBlur={() => scheduleCloseSuggestions(() => setManualSuggestionsOpen(false))}
              onChangeText={(value) => {
                cancelPendingBlur();
                setTitle(value);
                setManualSuggestionsOpen(true);
              }}
              placeholder="e.g. Weekly groceries or milk"
              placeholderTextColor={colors.placeholder}
              maxLength={160}
              returnKeyType="next"
            />
            <ProductSuggestionsList
              suggestions={manualMatches}
              onSelect={applyManualProductSuggestion}
              categoryColors={categoryColors}
              colors={colors}
              styles={styles}
            />

            <Text style={styles.inputLabel}>Amount ({preferences.currency})</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={(value) => setAmount(sanitizeDecimalInput(value))}
              placeholder="0.00"
              placeholderTextColor={colors.placeholder}
              keyboardType="decimal-pad"
              inputMode="decimal"
              accessibilityLabel="Expense amount"
            />

            <Text style={styles.inputLabel}>Quantity and unit</Text>
            <View style={styles.manualQuantityRow}>
              <TextInput
                style={[styles.input, styles.manualQuantityInput]}
                value={quantity}
                onChangeText={(value) => setQuantity(sanitizeQuantityInput(value))}
                placeholder="Quantity"
                placeholderTextColor={colors.placeholder}
                keyboardType="decimal-pad"
                inputMode="decimal"
                accessibilityLabel="Expense quantity"
              />
              <View style={styles.flex}>
                <Dropdown
                  label=""
                  inline
                  modalTitle="Unit"
                  value={unit}
                  options={buildUnitOptions(unit)}
                  onChange={setUnit}
                  placeholder="Unit"
                />
              </View>
            </View>

            <Dropdown
              label="Category"
              value={category}
              options={categoryDropdownOptions}
              onChange={selectCategory}
            />
            <Dropdown
              label="Subcategory"
              value={subcategory}
              options={subcategoryOptions}
              onChange={selectSubcategory}
            />
          </>
        )}

        <DatePickerField label="Expense date" value={date} onChange={setDate} />

        <Text style={styles.inputLabel}>Paid by</Text>
        <View style={styles.chipWrap}>
          {members.map((member) => (
            <ChoiceChip
              key={member.id}
              label={member.name}
              selected={paidBy === member.id}
              onPress={() => setPaidBy(member.id)}
            />
          ))}
        </View>

        <Text style={styles.inputLabel}>Shop / store (optional)</Text>
        <TextInput
          style={styles.input}
          value={shop}
          onChangeText={(value) => {
            setShop(value);
            setShopSuggestionsOpen(true);
          }}
          onFocus={() => {
            cancelPendingBlur();
            setShopSuggestionsOpen(true);
          }}
          onBlur={() => scheduleCloseSuggestions(() => setShopSuggestionsOpen(false))}
          placeholder="e.g. Reliance Fresh, Amazon, Pharmacy"
          placeholderTextColor={colors.placeholder}
          maxLength={80}
        />
        <ShopSuggestionsList
          suggestions={shopMatches}
          onSelect={applyShopSuggestion}
          styles={styles}
        />

        <Text style={styles.inputLabel}>Notes (optional)</Text>
        <TextInput
          style={[styles.input, styles.notesInput]}
          value={notes}
          onChangeText={setNotes}
          placeholder="Anything else to remember?"
          placeholderTextColor={colors.placeholder}
          maxLength={500}
          multiline
          textAlignVertical="top"
        />
      </ScrollView>

      <View style={styles.floatingFooter}>
        <Pressable
          style={styles.cancelAction}
          onPress={onCancel}
          disabled={saving}
          accessibilityRole="button"
        >
          <Text style={styles.cancelActionText}>Cancel</Text>
        </Pressable>
        <Pressable
          style={[styles.primaryButton, saving && styles.disabledButton]}
          onPress={() => void save()}
          disabled={saving}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>
            {saving
              ? 'Saving…'
              : isEditing
                ? 'Save changes'
                : receiptItems
                  ? `Save ${receiptItems.length} ${receiptItems.length === 1 ? 'expense' : 'expenses'}`
                  : 'Save expense'}
          </Text>
        </Pressable>
      </View>
      <Modal
        transparent
        visible={customModal !== null}
        animationType="fade"
        onRequestClose={() => setCustomModal(null)}
      >
        <View style={styles.customModalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCustomModal(null)} />
          <View style={styles.customModalCard}>
            <Text style={styles.customModalTitle}>
              {customModal?.kind === 'category'
                ? 'New custom category'
                : `New subcategory in ${customModal?.category ?? ''}`}
            </Text>
            <TextInput
              style={styles.input}
              value={customInput}
              onChangeText={setCustomInput}
              placeholder={
                customModal?.kind === 'category'
                  ? 'e.g. Pets, Travel, Hobbies'
                  : 'e.g. Pet food, Vet visit'
              }
              placeholderTextColor={colors.placeholder}
              autoFocus
              maxLength={40}
              onSubmitEditing={confirmCustomValue}
              returnKeyType="done"
            />
            <View style={styles.customModalActions}>
              <Pressable
                style={styles.cancelAction}
                onPress={() => setCustomModal(null)}
                accessibilityRole="button"
              >
                <Text style={styles.cancelActionText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.primaryButton}
                onPress={confirmCustomValue}
                accessibilityRole="button"
              >
                <Text style={styles.primaryButtonText}>Add</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView >
  );
}

function ProductSuggestionsList({
  suggestions,
  onSelect,
  categoryColors,
  colors,
  styles,
}: {
  suggestions: ProductSuggestion[];
  onSelect: (suggestion: ProductSuggestion) => void;
  categoryColors: Record<string, { bg: string; fg: string }>;
  colors: ThemeColors;
  styles: ReturnType<typeof createStyles>;
}) {
  if (suggestions.length === 0) return null;
  return (
    <View style={styles.suggestionsList}>
      {suggestions.map((suggestion, index) => (
        <Pressable
          key={suggestion.title}
          style={[
            styles.suggestionRow,
            index === suggestions.length - 1 && styles.suggestionRowLast,
          ]}
          onPress={() => onSelect(suggestion)}
          accessibilityRole="button"
        >
          <View
            style={[
              styles.suggestionIconBadge,
              {
                backgroundColor:
                  categoryColors[suggestion.category]?.bg ?? colors.primaryLight,
              },
            ]}
          >
            <AppIcon
              name={getCategoryIcon(suggestion.category)}
              color={categoryColors[suggestion.category]?.fg ?? colors.primary}
              size={14}
            />
          </View>
          <View style={styles.flex}>
            <Text style={styles.suggestionTitle} numberOfLines={1}>
              {suggestion.title}
            </Text>
            <Text style={styles.suggestionMeta} numberOfLines={1}>
              {suggestion.category} · {suggestion.subcategory} · {suggestion.unit}
            </Text>
          </View>
          <Text style={styles.suggestionCount}>{suggestion.count}×</Text>
        </Pressable>
      ))}
    </View>
  );
}

function ShopSuggestionsList({
  suggestions,
  onSelect,
  styles,
}: {
  suggestions: ShopSuggestion[];
  onSelect: (suggestion: ShopSuggestion) => void;
  styles: ReturnType<typeof createStyles>;
}) {
  if (suggestions.length === 0) return null;
  return (
    <View style={styles.suggestionsList}>
      {suggestions.map((suggestion, index) => (
        <Pressable
          key={suggestion.shop}
          style={[
            styles.suggestionRow,
            index === suggestions.length - 1 && styles.suggestionRowLast,
          ]}
          onPress={() => onSelect(suggestion)}
          accessibilityRole="button"
          accessibilityLabel={`Use previous shop ${suggestion.shop}`}
        >
          <View style={styles.flex}>
            <Text style={styles.suggestionTitle} numberOfLines={1}>
              {suggestion.shop}
            </Text>
          </View>
          {suggestion.count > 1 ? (
            <Text style={styles.suggestionCount}>{suggestion.count}x</Text>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    flex: { flex: 1 },
    pageContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 108 },
    formHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
    backButton: {
      width: 42,
      height: 42,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginBottom: 6 },
    pageTitle: { color: colors.ink, fontSize: 26, fontWeight: '800', marginBottom: 4 },
    scanCard: { backgroundColor: colors.primaryLight, borderRadius: 18, padding: 16, marginBottom: 18, borderWidth: 1, borderColor: colors.primaryBorder },
    scanCopy: { marginBottom: 12 },
    scanTitle: { color: colors.ink, fontSize: 14, fontWeight: '800', marginBottom: 4 },
    scanText: { color: colors.muted, fontSize: 12, lineHeight: 17 },
    scanButtons: { flexDirection: 'row', gap: 8 },
    scanButton: { borderRadius: 11, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primaryBorder },
    scanButtonText: { color: colors.primary, fontWeight: '700', fontSize: 12 },
    scanFeedback: { color: colors.primary, fontSize: 12, lineHeight: 17, marginTop: 10 },
    scanError: { color: colors.danger },
    receiptItems: { marginBottom: 8 },
    receiptItemsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 },
    receiptItemsHint: { color: colors.muted, fontSize: 12 },
    clearItemsButton: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    clearItemsText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
    receiptItemCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 15,
      padding: 10,
      marginBottom: 10,
      gap: 8,
    },
    receiptItemTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    receiptItemRow: { flexDirection: 'row', gap: 8 },
    receiptItemCategoryRow: { flexDirection: 'row', gap: 8 },
    receiptItemTitle: { flex: 1 },
    receiptItemQuantity: { width: 72, paddingHorizontal: 10 },
    receiptItemUnit: { width: 104 },
    receiptItemAmount: { flex: 1 },
    removeItemButton: {
      width: 42,
      height: 46,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
      backgroundColor: colors.dangerLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    manualQuantityRow: { flexDirection: 'row', gap: 8 },
    manualQuantityInput: { flex: 1 },
    inputLabel: { color: colors.ink, fontWeight: '700', fontSize: 12, marginBottom: 7, marginTop: 12 },
    input: {
      minHeight: 48,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 13,
      paddingHorizontal: 13,
      color: colors.ink,
      fontSize: 14,
    },
    notesInput: { minHeight: 82, paddingTop: 12 },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
    floatingFooter: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.14,
      shadowRadius: 12,
      elevation: 10,
    },
    primaryButton: {
      flex: 1,
      backgroundColor: colors.primary,
      minHeight: 48,
      borderRadius: 13,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 16,
    },
    primaryButtonText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15 },
    disabledButton: { opacity: 0.6 },
    cancelAction: {
      minHeight: 48,
      paddingHorizontal: 18,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      justifyContent: 'center',
      alignItems: 'center',
    },
    cancelActionText: { color: colors.muted, fontWeight: '700', fontSize: 13 },
    suggestionsList: {
      marginTop: 6,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      borderRadius: 14,
      overflow: 'hidden',
    },
    suggestionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    suggestionRowLast: {
      borderBottomWidth: 0,
    },
    suggestionIconBadge: {
      width: 28,
      height: 28,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    suggestionTitle: {
      color: colors.ink,
      fontSize: 13,
      fontWeight: '700',
    },
    suggestionMeta: {
      color: colors.muted,
      fontSize: 11,
      marginTop: 1,
    },
    suggestionCount: {
      color: colors.primary,
      fontSize: 11,
      fontWeight: '800',
      backgroundColor: colors.primaryLight,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 8,
    },
    customModalBackdrop: {
      flex: 1,
      backgroundColor: colors.backdrop,
      justifyContent: 'center',
      padding: 24,
    },
    customModalCard: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
    },
    customModalTitle: {
      color: colors.ink,
      fontSize: 16,
      fontWeight: '800',
      marginBottom: 4,
    },
    customModalActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 14,
    },
  });
