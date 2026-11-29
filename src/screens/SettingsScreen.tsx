import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { CurrencyCode, Preferences, ThemePreference } from '../models';
import { buildCategoryList, CURRENCIES, CURRENCY_NAMES, CURRENCY_SYMBOLS, sanitizeQuantityInput } from '../models';
import { Dropdown } from '../controls';
import { useTheme, useThemedStyles } from '../theme';
import type { ThemeColors } from '../theme';
import { ChoiceChip } from '../components/ChoiceChip';
import { SectionHeading } from '../components/SectionHeading';

type SettingsScreenProps = {
  preferences: Preferences;
  onSave: (preferences: Preferences) => Promise<void>;
  onSelectTheme: (theme: ThemePreference) => void;
  onExport: () => Promise<void>;
  onExportCsv: () => Promise<void>;
  onImport: () => Promise<void>;
  onOpenSync: () => void;
  onAddCustomCategory: (name: string) => Promise<string>;
  onRenameCustomCategory: (oldName: string, newName: string) => Promise<void>;
  onDeleteCustomCategory: (name: string) => Promise<void>;
  onAddCustomSubcategory: (category: string, name: string) => Promise<string>;
  onRenameCustomSubcategory: (category: string, oldName: string, newName: string) => Promise<void>;
  onDeleteCustomSubcategory: (category: string, name: string) => Promise<void>;
};

export function SettingsScreen({
  preferences,
  onSave,
  onSelectTheme,
  onExport,
  onExportCsv,
  onImport,
  onOpenSync,
  onAddCustomCategory,
  onRenameCustomCategory,
  onDeleteCustomCategory,
  onAddCustomSubcategory,
  onRenameCustomSubcategory,
  onDeleteCustomSubcategory,
}: SettingsScreenProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const themePreference: ThemePreference = preferences.theme ?? 'auto';
  const [displayName, setDisplayName] = useState(preferences.displayName);
  const [currency, setCurrency] = useState<CurrencyCode>(preferences.currency);
  const [budgetText, setBudgetText] = useState(
    preferences.monthlyBudget ? String(preferences.monthlyBudget) : ''
  );
  const [saving, setSaving] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [subCategoryParent, setSubCategoryParent] = useState<string>('Groceries');
  const [catEditor, setCatEditor] = useState<
    | { mode: 'add-cat' }
    | { mode: 'rename-cat'; oldName: string }
    | { mode: 'add-sub'; category: string }
    | { mode: 'rename-sub'; category: string; oldName: string }
    | null
  >(null);
  const [catInput, setCatInput] = useState('');

  const customCategories = preferences.customCategories ?? [];
  const customSubcategoriesMap = preferences.customSubcategories ?? {};
  const allCategories = buildCategoryList([], subCategoryParent, customCategories);
  const customSubsForParent = customSubcategoriesMap[subCategoryParent] ?? [];

  const submitCategoryEditor = async () => {
    const trimmed = catInput.trim();
    if (!trimmed) {
      Alert.alert('Enter a name', 'Name cannot be empty.');
      return;
    }
    if (!catEditor) return;
    try {
      if (catEditor.mode === 'add-cat') {
        const added = await onAddCustomCategory(trimmed);
        setSubCategoryParent(added);
      } else if (catEditor.mode === 'rename-cat') {
        await onRenameCustomCategory(catEditor.oldName, trimmed);
        if (subCategoryParent === catEditor.oldName) {
          setSubCategoryParent(trimmed);
        }
      } else if (catEditor.mode === 'add-sub') {
        await onAddCustomSubcategory(catEditor.category, trimmed);
      } else {
        await onRenameCustomSubcategory(catEditor.category, catEditor.oldName, trimmed);
      }
      setCatEditor(null);
      setCatInput('');
    } catch (error) {
      Alert.alert('Could not update', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const confirmDeleteCategory = (name: string) => {
    Alert.alert(
      'Delete custom category?',
      `Remove "${name}"? Any existing expenses in "${name}" will be moved to "Other".`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void onDeleteCustomCategory(name).then(() => {
              if (subCategoryParent === name) setSubCategoryParent('Groceries');
            });
          },
        },
      ]
    );
  };

  const confirmDeleteSubcategory = (category: string, name: string) => {
    Alert.alert(
      'Delete custom subcategory?',
      `Remove "${name}" from ${category}? Any matching expenses will use the default subcategory.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void onDeleteCustomSubcategory(category, name),
        },
      ]
    );
  };

  useEffect(() => {
    setDisplayName(preferences.displayName);
    setCurrency(preferences.currency);
    setBudgetText(preferences.monthlyBudget ? String(preferences.monthlyBudget) : '');
  }, [preferences.displayName, preferences.currency, preferences.monthlyBudget]);

  const save = async () => {
    if (!displayName.trim()) {
      Alert.alert('Enter a name', 'Your profile name cannot be empty.');
      return;
    }
    const trimmedBudget = budgetText.trim();
    const parsedBudget = trimmedBudget ? Number(trimmedBudget) : undefined;
    if (
      trimmedBudget &&
      (!Number.isFinite(parsedBudget) || (parsedBudget ?? 0) <= 0 || (parsedBudget ?? 0) > 100_000_000)
    ) {
      Alert.alert('Check monthly budget', 'Enter a positive budget amount, or leave it blank.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        ...preferences,
        displayName: displayName.trim(),
        currency,
        monthlyBudget: parsedBudget,
        theme: themePreference,
      });
      Alert.alert('Settings saved', 'Your preferences are stored on this device.');
    } catch (error) {
      Alert.alert('Could not save settings', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const transfer = async (action: 'export' | 'csv' | 'import') => {
    setTransferring(true);
    try {
      if (action === 'export') await onExport();
      else if (action === 'csv') await onExportCsv();
      else await onImport();
    } catch (error) {
      Alert.alert(
        action === 'import' ? 'Import failed' : 'Export failed',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setTransferring(false);
    }
  };

  return (
    <View style={styles.flex}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.pageContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.eyebrow}>PREFERENCES</Text>
      <Text style={styles.pageTitle}>Settings</Text>
      <Text style={styles.pageSubtitle}>Personalize your offline family tracker.</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your profile</Text>
        <Text style={styles.inputLabel}>Your name</Text>
        <TextInput
          style={styles.input}
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Name"
          placeholderTextColor={colors.placeholder}
          maxLength={100}
        />
        <Text style={styles.inputLabel}>Appearance</Text>
        <View style={styles.chipWrap}>
          <ChoiceChip
            label="Auto (6 AM–6 PM)"
            selected={themePreference === 'auto'}
            onPress={() => onSelectTheme('auto')}
          />
          <ChoiceChip
            label="Light"
            selected={themePreference === 'light'}
            onPress={() => onSelectTheme('light')}
          />
          <ChoiceChip
            label="Dark"
            selected={themePreference === 'dark'}
            onPress={() => onSelectTheme('dark')}
          />
        </View>
        <Dropdown
          label="Currency"
          value={currency}
          options={CURRENCIES.map((code) => ({
            label: `${code} — ${CURRENCY_NAMES[code]} (${CURRENCY_SYMBOLS[code].trim()})`,
            value: code,
          }))}
          onChange={setCurrency}
        />
        <Text style={styles.inputLabel}>
          Monthly budget ({CURRENCY_SYMBOLS[currency]}, optional)
        </Text>
        <TextInput
          style={styles.input}
          value={budgetText}
          onChangeText={(value) => setBudgetText(sanitizeQuantityInput(value))}
          placeholder="e.g. 25000 (leave blank for none)"
          placeholderTextColor={colors.placeholder}
          keyboardType="decimal-pad"
          inputMode="decimal"
          accessibilityLabel="Monthly budget"
        />
      </View>

      <SectionHeading title="Custom categories & subcategories" />
      <View style={styles.card}>
        <View style={styles.customHeaderRow}>
          <Text style={styles.cardTitle}>Custom categories</Text>
          <Pressable
            style={styles.smallAddButton}
            onPress={() => {
              setCatInput('');
              setCatEditor({ mode: 'add-cat' });
            }}
          >
            <Text style={styles.smallAddButtonText}>+ Add</Text>
          </Pressable>
        </View>
        {customCategories.length === 0 ? (
          <Text style={styles.emptyCustomText}>
            No custom categories yet. Add your own like Pets, Travel, or Hobbies.
          </Text>
        ) : (
          <View style={styles.customList}>
            {customCategories.map((cat) => (
              <View key={cat} style={styles.customRow}>
                <Text style={styles.customRowName} numberOfLines={1}>{cat}</Text>
                <View style={styles.customRowActions}>
                  <Pressable
                    style={styles.customActionBtn}
                    onPress={() => {
                      setCatInput(cat);
                      setCatEditor({ mode: 'rename-cat', oldName: cat });
                    }}
                  >
                    <Text style={styles.customActionEdit}>Edit</Text>
                  </Pressable>
                  <Pressable
                    style={styles.customActionBtn}
                    onPress={() => confirmDeleteCategory(cat)}
                  >
                    <Text style={styles.customActionDelete}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.customDivider} />

        <View style={styles.customHeaderRow}>
          <Text style={styles.cardTitle}>Custom subcategories</Text>
          <Pressable
            style={styles.smallAddButton}
            onPress={() => {
              setCatInput('');
              setCatEditor({ mode: 'add-sub', category: subCategoryParent });
            }}
          >
            <Text style={styles.smallAddButtonText}>+ Add</Text>
          </Pressable>
        </View>
        <Dropdown
          label="For category"
          value={subCategoryParent}
          options={allCategories.map((cat) => ({ label: cat, value: cat }))}
          onChange={setSubCategoryParent}
        />
        {customSubsForParent.length === 0 ? (
          <Text style={styles.emptyCustomText}>
            No custom subcategories under {subCategoryParent} yet.
          </Text>
        ) : (
          <View style={styles.customList}>
            {customSubsForParent.map((sub) => (
              <View key={sub} style={styles.customRow}>
                <Text style={styles.customRowName} numberOfLines={1}>{sub}</Text>
                <View style={styles.customRowActions}>
                  <Pressable
                    style={styles.customActionBtn}
                    onPress={() => {
                      setCatInput(sub);
                      setCatEditor({
                        mode: 'rename-sub',
                        category: subCategoryParent,
                        oldName: sub,
                      });
                    }}
                  >
                    <Text style={styles.customActionEdit}>Edit</Text>
                  </Pressable>
                  <Pressable
                    style={styles.customActionBtn}
                    onPress={() => confirmDeleteSubcategory(subCategoryParent, sub)}
                  >
                    <Text style={styles.customActionDelete}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      <SectionHeading title="Backup & export" />
      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>Google Drive sync & manual backup</Text>
        <Text style={styles.infoText}>
          Link a shared Google Drive file for 1-tap two-way sync between family phones, or export/import JSON backups and CSV spreadsheets manually.
        </Text>
        {transferring ? (
          <ActivityIndicator color={colors.primary} style={styles.transferSpinner} />
        ) : (
          <View style={styles.transferStack}>
            <Pressable style={styles.secondaryButton} onPress={onOpenSync}>
              <Text style={styles.secondaryButtonText}>Open Google Drive sync</Text>
            </Pressable>
            <View style={styles.transferButtons}>
              <Pressable style={styles.secondaryButton} onPress={() => void transfer('export')}>
                <Text style={styles.secondaryButtonText}>Export JSON</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => void transfer('import')}>
                <Text style={styles.secondaryButtonText}>Import JSON</Text>
              </Pressable>
            </View>
            <Pressable style={styles.secondaryButton} onPress={() => void transfer('csv')}>
              <Text style={styles.secondaryButtonText}>Export CSV spreadsheet</Text>
            </Pressable>
          </View>
        )}
      </View>

      <View style={styles.privacyPanel}>
        <Text style={styles.privacyPanelTitle}>Privacy first</Text>
        <Text style={styles.privacyPanelText}>
          Expense details and scanned receipt text stay on this device. Receipt images are not attached to entries or uploaded. No ads, analytics, or SMS/banking access.
        </Text>
        <Pressable style={styles.privacyLinkButton} onPress={() => setPrivacyOpen(true)}>
          <Text style={styles.privacyLinkText}>View Privacy Policy</Text>
        </Pressable>
      </View>
      </ScrollView>

      <Modal
        transparent
        visible={catEditor !== null}
        animationType="fade"
        onRequestClose={() => setCatEditor(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCatEditor(null)} />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {catEditor?.mode === 'add-cat'
                ? 'New custom category'
                : catEditor?.mode === 'rename-cat'
                  ? `Rename "${catEditor.oldName}"`
                  : catEditor?.mode === 'add-sub'
                    ? `New subcategory in ${catEditor.category}`
                    : catEditor?.mode === 'rename-sub'
                      ? `Rename "${catEditor.oldName}"`
                      : ''}
            </Text>
            <TextInput
              style={styles.input}
              value={catInput}
              onChangeText={setCatInput}
              placeholder="Enter name"
              placeholderTextColor={colors.placeholder}
              autoFocus
              maxLength={40}
              onSubmitEditing={() => void submitCategoryEditor()}
              returnKeyType="done"
            />
            <View style={styles.transferButtons}>
              <Pressable style={styles.secondaryButton} onPress={() => setCatEditor(null)}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.primaryButton} onPress={() => void submitCategoryEditor()}>
                <Text style={styles.primaryButtonText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        transparent
        visible={privacyOpen}
        animationType="fade"
        onRequestClose={() => setPrivacyOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setPrivacyOpen(false)} />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Privacy Policy — Family Expense Tracker</Text>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.modalBody}>
                • Local Storage Only: Your expenses, family names, budgets, and settings are stored only on your device in a private SQLite database.{'\n\n'}
                • Receipt Scanning: Camera and photo access is used only when you choose to scan a receipt. OCR runs completely on-device via Google ML Kit; images are never uploaded or saved inside entries.{'\n\n'}
                • Google Drive Sync: Only accesses the specific sync file you select using Android's system file picker inside your own Google Drive.{'\n\n'}
                • No SMS / No Banking / No Ads: The app never reads text messages, never connects to bank accounts, and collects zero personal data.
              </Text>
            </ScrollView>
            <Pressable style={styles.primaryButton} onPress={() => setPrivacyOpen(false)}>
              <Text style={styles.primaryButtonText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <View style={styles.floatingFooter}>
        <Pressable
          style={[styles.primaryButton, saving && styles.disabledButton]}
          onPress={() => void save()}
          disabled={saving}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>{saving ? 'Saving…' : 'Save preferences'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    flex: { flex: 1 },
    pageContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 104 },
    eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, marginBottom: 6 },
    pageTitle: { color: colors.ink, fontSize: 26, fontWeight: '800', marginBottom: 4 },
    pageSubtitle: { color: colors.muted, fontSize: 13, marginBottom: 18 },
    card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border },
    cardTitle: { color: colors.ink, fontWeight: '800', fontSize: 15, marginBottom: 4 },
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
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
    floatingFooter: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 14,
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
    primaryButton: { backgroundColor: colors.primary, minHeight: 48, borderRadius: 13, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
    primaryButtonText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15 },
    disabledButton: { opacity: 0.6 },
    infoCard: { padding: 16, borderRadius: 18, backgroundColor: colors.surfaceTint },
    infoTitle: { color: colors.ink, fontWeight: '800', fontSize: 14, marginBottom: 7 },
    infoText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
    transferStack: { gap: 9, marginTop: 14 },
    transferButtons: { flexDirection: 'row', gap: 9 },
    secondaryButton: { flex: 1, minHeight: 44, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
    secondaryButtonText: { color: colors.primary, fontWeight: '800', fontSize: 12 },
    transferSpinner: { marginTop: 16 },
    privacyPanel: { padding: 16, borderRadius: 18, backgroundColor: colors.primaryLight, marginTop: 16, borderWidth: 1, borderColor: colors.primaryBorder },
    privacyPanelTitle: { color: colors.primary, fontWeight: '800', fontSize: 14, marginBottom: 6 },
    privacyPanelText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
    privacyLinkButton: { marginTop: 12, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primaryBorder },
    privacyLinkText: { color: colors.primary, fontWeight: '800', fontSize: 12 },
    modalBackdrop: { flex: 1, backgroundColor: colors.backdrop, justifyContent: 'center', padding: 20 },
    modalCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: colors.border, maxHeight: '80%', gap: 12 },
    modalTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' },
    modalScroll: { maxHeight: 300 },
    modalBody: { color: colors.muted, fontSize: 13, lineHeight: 20 },
    customHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    smallAddButton: {
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: 9,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
    },
    smallAddButtonText: { color: colors.primary, fontSize: 11, fontWeight: '800' },
    emptyCustomText: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 4 },
    customList: { marginTop: 8, gap: 6 },
    customRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.background,
      borderRadius: 11,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderWidth: 1,
      borderColor: colors.border,
    },
    customRowName: { flex: 1, color: colors.ink, fontSize: 13, fontWeight: '700' },
    customRowActions: { flexDirection: 'row', gap: 10 },
    customActionBtn: { paddingHorizontal: 4, paddingVertical: 2 },
    customActionEdit: { color: colors.primary, fontSize: 12, fontWeight: '800' },
    customActionDelete: { color: colors.danger, fontSize: 12, fontWeight: '800' },
    customDivider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: 14,
    },
  });
