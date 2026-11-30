import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { CurrencyCode, Expense, FamilyMember } from '../models';
import { CURRENCY_SYMBOLS, displayDate, formatMoney } from '../models';
import { buildProductPriceHistories } from '../priceUtils';
import type { ProductPriceHistory } from '../priceUtils';
import { useTheme, useThemedStyles } from '../theme';
import type { ThemeColors } from '../theme';
import { AppIcon } from '../components/AppIcon';
import { TrendLineChart } from '../components/Charts';
import type { LineChartPoint } from '../components/Charts';
import { ChoiceChip } from '../components/ChoiceChip';
import { SectionHeading } from '../components/SectionHeading';
import { getCategoryIcon } from '../components/categoryIcons';

type PriceFilter = 'all' | 'up' | 'down' | 'multi';
const PAGE_SIZE = 30;

type PriceTrendsScreenProps = {
  expenses: Expense[];
  members: FamilyMember[];
  currency: CurrencyCode;
  initialProductTitle?: string | null;
  onSelectExpense: (expense: Expense) => void;
};

export function PriceTrendsScreen({
  expenses,
  members,
  currency,
  initialProductTitle,
  onSelectExpense,
}: PriceTrendsScreenProps) {
  const { colors, categoryColors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const detailScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PriceFilter>('all');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [inspectedIndex, setInspectedIndex] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const histories = useMemo(() => buildProductPriceHistories(expenses), [expenses]);
  const expenseMap = useMemo(
    () => new Map(expenses.map((expense) => [expense.id, expense])),
    [expenses]
  );
  const memberNames = useMemo(
    () => new Map(members.map((member) => [member.id, member.name])),
    [members]
  );

  useEffect(() => {
    if (initialProductTitle) {
      const targetKey = initialProductTitle.trim().toLowerCase();
      if (histories.some((item) => item.key === targetKey)) {
        setSelectedKey(targetKey);
        setInspectedIndex(null);
      }
    }
  }, [histories, initialProductTitle]);

  useEffect(() => {
    if (selectedKey && !histories.some((item) => item.key === selectedKey)) {
      setSelectedKey(null);
      setInspectedIndex(null);
    }
  }, [histories, selectedKey]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter, query]);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return histories.filter((item) => {
      if (filter === 'up' && item.changePercent <= 0) return false;
      if (filter === 'down' && item.changePercent >= 0) return false;
      if (filter === 'multi' && item.points.length < 2) return false;
      if (!search) return true;
      return `${item.title} ${item.category} ${item.subcategory}`.toLowerCase().includes(search);
    });
  }, [filter, histories, query]);

  const visibleProducts = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );
  const hasMore = visibleProducts.length < filtered.length;
  const loadMore = () => {
    if (hasMore) {
      setVisibleCount((prev) => Math.min(filtered.length, prev + PAGE_SIZE));
    }
  };

  const activeProduct: ProductPriceHistory | null = useMemo(
    () => (selectedKey ? histories.find((item) => item.key === selectedKey) ?? null : null),
    [histories, selectedKey]
  );

  const currencySymbol = CURRENCY_SYMBOLS[currency];
  const formatCompactPrice = (value: number): string => {
    if (value >= 1_000_000) return `${currencySymbol}${(value / 1_000_000).toFixed(1)}M`;
    if (value >= 1_000) return `${currencySymbol}${(value / 1_000).toFixed(1)}k`;
    return `${currencySymbol}${value.toFixed(value < 10 ? 2 : 0)}`;
  };

  const openProduct = (key: string) => {
    setSelectedKey(key);
    setInspectedIndex(null);
    detailScrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const renderChangePill = (percent: number, pointsCount: number) => {
    if (pointsCount < 2) {
      return (
        <View style={[styles.changeBadge, styles.changeBadgeNeutral]}>
          <Text style={[styles.changeBadgeText, styles.changeTextNeutral]}>1 buy</Text>
        </View>
      );
    }
    if (percent > 0) {
      return (
        <View style={[styles.changeBadge, styles.changeBadgeUp]}>
          <Text style={[styles.changeBadgeText, styles.changeTextUp]}>↑ {percent}%</Text>
        </View>
      );
    }
    if (percent < 0) {
      return (
        <View style={[styles.changeBadge, styles.changeBadgeDown]}>
          <Text style={[styles.changeBadgeText, styles.changeTextDown]}>
            ↓ {Math.abs(percent)}%
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.changeBadge, styles.changeBadgeNeutral]}>
        <Text style={[styles.changeBadgeText, styles.changeTextNeutral]}>0% steady</Text>
      </View>
    );
  };

  if (activeProduct) {
    const chartPoints: LineChartPoint[] = activeProduct.points.map((point, index) => ({
      key: point.id,
      label: displayDate(point.date).slice(0, 6),
      value: point.unitPrice,
      highlight: index === activeProduct.points.length - 1,
    }));
    const inspectedPoint =
      inspectedIndex !== null ? activeProduct.points[inspectedIndex] ?? null : null;
    const maxShopAvg = Math.max(
      1,
      ...activeProduct.shopBreakdown.map((shopItem) => shopItem.avgPrice)
    );

    return (
      <ScrollView
        ref={detailScrollRef}
        contentContainerStyle={styles.pageContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          style={styles.backButton}
          onPress={() => {
            setSelectedKey(null);
            setInspectedIndex(null);
          }}
          accessibilityRole="button"
          accessibilityLabel="Back to all products"
        >
          <AppIcon name="back" color={colors.primary} size={16} />
          <Text style={styles.backButtonText}>All products</Text>
        </Pressable>

        {/* Card 1: Price Summary & Trend Chart */}
        <View style={styles.card}>
          <View style={styles.detailHeader}>
            <View
              style={[
                styles.categoryIconBox,
                {
                  backgroundColor:
                    categoryColors[activeProduct.category]?.bg ?? colors.primaryLight,
                },
              ]}
            >
              <AppIcon
                name={getCategoryIcon(activeProduct.category)}
                color={categoryColors[activeProduct.category]?.fg ?? colors.primary}
                size={18}
              />
            </View>
            <View style={styles.flex}>
              <Text style={styles.productTitle} numberOfLines={1}>
                {activeProduct.title}
              </Text>
              <Text style={styles.productSubtitle}>
                {activeProduct.category} · {activeProduct.subcategory} · per {activeProduct.unit}
              </Text>
            </View>
            {renderChangePill(activeProduct.changePercent, activeProduct.points.length)}
          </View>

          <View style={styles.priceHeadlineRow}>
            <View>
              <Text style={styles.headlinePrice}>
                {formatMoney(activeProduct.latestPrice, currency)}
                <Text style={styles.headlineUnit}> / {activeProduct.unit}</Text>
              </Text>
              <Text style={styles.headlineCaption}>
                {activeProduct.points.length >= 2
                  ? `From ${formatMoney(activeProduct.firstPrice, currency)} on ${displayDate(activeProduct.firstDate)}`
                  : `Recorded on ${displayDate(activeProduct.latestDate)}`}
              </Text>
            </View>
            <Text style={styles.purchaseCountPill}>
              {activeProduct.points.length}{' '}
              {activeProduct.points.length === 1 ? 'buy' : 'buys'}
            </Text>
          </View>

          <View style={styles.rangeStatsRow}>
            <View style={styles.rangeStatBox}>
              <Text style={styles.rangeStatLabel}>Lowest</Text>
              <Text style={styles.rangeStatValue}>
                {formatMoney(activeProduct.minPrice, currency)}
              </Text>
            </View>
            <View style={styles.rangeStatDivider} />
            <View style={styles.rangeStatBox}>
              <Text style={styles.rangeStatLabel}>Average</Text>
              <Text style={styles.rangeStatValue}>
                {formatMoney(activeProduct.avgPrice, currency)}
              </Text>
            </View>
            <View style={styles.rangeStatDivider} />
            <View style={styles.rangeStatBox}>
              <Text style={styles.rangeStatLabel}>Highest</Text>
              <Text style={styles.rangeStatValue}>
                {formatMoney(activeProduct.maxPrice, currency)}
              </Text>
            </View>
          </View>

          {inspectedPoint ? (
            <View style={styles.inspectedBanner}>
              <Text style={styles.inspectedText}>
                {displayDate(inspectedPoint.date)}
                {inspectedPoint.shop ? ` (${inspectedPoint.shop})` : ''}:{' '}
                {formatMoney(inspectedPoint.unitPrice, currency)}/{inspectedPoint.normalizedUnit} (
                {inspectedPoint.quantity} {inspectedPoint.unit} for{' '}
                {formatMoney(inspectedPoint.totalAmount, currency)})
              </Text>
            </View>
          ) : null}

          {activeProduct.points.length >= 2 ? (
            <TrendLineChart
              points={chartPoints}
              lineColor={
                activeProduct.changePercent > 0
                  ? colors.danger
                  : activeProduct.changePercent < 0
                    ? colors.success
                    : colors.primary
              }
              referenceValue={activeProduct.avgPrice}
              referenceLabel={`Avg ${formatCompactPrice(activeProduct.avgPrice)}`}
              selectedIndex={inspectedIndex}
              onSelectPoint={(idx) =>
                setInspectedIndex((current) => (current === idx ? null : idx))
              }
              formatShortValue={formatCompactPrice}
              showAllLabels={activeProduct.points.length <= 6}
            />
          ) : (
            <View style={styles.singleEntryNotice}>
              <Text style={styles.singleEntryText}>
                Add one more “{activeProduct.title}” entry later to see a price trend chart.
              </Text>
            </View>
          )}
        </View>

        {/* Card 2: Shopwise Comparison */}
        {activeProduct.shopBreakdown.length > 0 ? (
          <>
            <SectionHeading title="Price by shop" />
            <View style={styles.card}>
              {activeProduct.shopBreakdown.map((shopItem, idx) => (
                <View
                  key={shopItem.shop}
                  style={[
                    styles.shopRow,
                    idx === activeProduct.shopBreakdown.length - 1 && styles.shopRowLast,
                  ]}
                >
                  <View style={styles.shopRowHeader}>
                    <View style={styles.shopNameWrap}>
                      <Text style={styles.shopName} numberOfLines={1}>
                        {shopItem.shop}
                      </Text>
                      {shopItem.isBestAvg ? (
                        <View style={styles.bestShopPill}>
                          <Text style={styles.bestShopText}>Best avg</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.shopAvgPrice}>
                      {formatMoney(shopItem.avgPrice, currency)}/{activeProduct.unit} avg
                    </Text>
                  </View>
                  <View style={styles.shopBarTrack}>
                    <View
                      style={[
                        styles.shopBarFill,
                        {
                          width: `${Math.max(8, (shopItem.avgPrice / maxShopAvg) * 100)}%`,
                          backgroundColor: shopItem.isBestAvg ? colors.success : colors.primaryMid,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.shopMeta}>
                    {shopItem.entryCount} {shopItem.entryCount === 1 ? 'buy' : 'buys'} · Latest{' '}
                    {formatMoney(shopItem.latestPrice, currency)}/{activeProduct.unit} · Total{' '}
                    {formatMoney(shopItem.totalSpent, currency)}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {/* Card 3: Purchase Timeline */}
        <SectionHeading title={`Purchase history (${activeProduct.points.length})`} />
        <View style={styles.card}>
          {[...activeProduct.points].reverse().map((point, index, arr) => {
            const matchedExpense = expenseMap.get(point.id);
            return (
              <Pressable
                key={point.id}
                style={[styles.timelineRow, index === arr.length - 1 && styles.timelineRowLast]}
                onPress={() => {
                  if (matchedExpense) onSelectExpense(matchedExpense);
                }}
                disabled={!matchedExpense}
                accessibilityRole={matchedExpense ? 'button' : undefined}
              >
                <View style={styles.flex}>
                  <Text style={styles.timelineDate}>
                    {displayDate(point.date)}
                    {point.shop ? ` · ${point.shop}` : ''} · {memberNames.get(point.paidBy) || 'Family'}
                  </Text>
                  <Text style={styles.timelineDetail}>
                    {point.quantity} {point.unit} · Paid {formatMoney(point.totalAmount, currency)}
                  </Text>
                </View>
                <View style={styles.timelineRight}>
                  <Text style={styles.timelineUnitPrice}>
                    {formatMoney(point.unitPrice, currency)}/{point.normalizedUnit}
                  </Text>
                  {point.deltaPercentFromPrev !== null ? (
                    <Text
                      style={[
                        styles.timelineDelta,
                        point.deltaPercentFromPrev > 0
                          ? styles.deltaUp
                          : point.deltaPercentFromPrev < 0
                            ? styles.deltaDown
                            : styles.deltaFlat,
                      ]}
                    >
                      {point.deltaPercentFromPrev > 0
                        ? `↑ ${point.deltaPercentFromPrev}% vs prev`
                        : point.deltaPercentFromPrev < 0
                          ? `↓ ${Math.abs(point.deltaPercentFromPrev)}% vs prev`
                          : 'Same as prev'}
                    </Text>
                  ) : (
                    <Text style={styles.timelineDelta}>Baseline</Text>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    );
  }

  const listHeader = (
    <View>
      <Text style={styles.eyebrow}>UNIT PRICE TRACKER</Text>
      <Text style={styles.pageTitle}>Product price trends</Text>
      <Text style={styles.pageSubtitle}>
        Pick a product to view its price chart, compare shops, and see purchase history.
      </Text>

      {histories.length > 0 ? (
        <>
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search products or categories"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Search products"
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChips}
          >
            {(
              [
                ['all', `All (${histories.length})`],
                ['multi', 'Tracked 2+'],
                ['up', 'Price up ↑'],
                ['down', 'Price down ↓'],
              ] as [PriceFilter, string][]
            ).map(([key, label]) => (
              <ChoiceChip
                key={key}
                label={label}
                selected={filter === key}
                onPress={() => setFilter(key)}
              />
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={visibleProducts}
      keyExtractor={(item) => item.key}
      contentContainerStyle={styles.pageContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      initialNumToRender={15}
      maxToRenderPerBatch={15}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
      onEndReached={loadMore}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={listHeader}
      ListFooterComponent={
        hasMore ? (
          <Pressable style={styles.loadMoreBtn} onPress={loadMore} accessibilityRole="button">
            <Text style={styles.loadMoreText}>
              Showing {visibleProducts.length} of {filtered.length} · Load more
            </Text>
          </Pressable>
        ) : undefined
      }
      ListEmptyComponent={
        histories.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No product history yet</Text>
            <Text style={styles.emptyText}>
              Add expenses with product names, quantities, and units to track how prices change over time.
            </Text>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No matching products</Text>
            <Text style={styles.emptyText}>Try clearing the filter or search query.</Text>
          </View>
        )
      }
      renderItem={({ item, index }) => (
        <View
          style={[
            styles.rowShell,
            index === 0 && styles.rowFirst,
            index === visibleProducts.length - 1 && styles.rowLast,
          ]}
        >
          <Pressable
            style={[
              styles.productRow,
              index === visibleProducts.length - 1 && styles.productRowLast,
            ]}
            onPress={() => openProduct(item.key)}
            accessibilityRole="button"
            accessibilityLabel={`View price trend for ${item.title}`}
          >
            <View
              style={[
                styles.rowIconBox,
                {
                  backgroundColor: categoryColors[item.category]?.bg ?? colors.primaryLight,
                },
              ]}
            >
              <AppIcon
                name={getCategoryIcon(item.category)}
                color={categoryColors[item.category]?.fg ?? colors.primary}
                size={16}
              />
            </View>
            <View style={styles.flex}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.rowMeta} numberOfLines={1}>
                {formatMoney(item.latestPrice, currency)}/{item.unit} · {item.points.length}{' '}
                {item.points.length === 1 ? 'buy' : 'buys'}
                {item.shopBreakdown.length > 0
                  ? ` · ${item.shopBreakdown.length} ${item.shopBreakdown.length === 1 ? 'shop' : 'shops'}`
                  : ''}
              </Text>
            </View>
            {renderChangePill(item.changePercent, item.points.length)}
          </Pressable>
        </View>
      )}
    />
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    flex: { flex: 1 },
    pageContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 },
    eyebrow: {
      color: colors.muted,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 1.5,
      marginBottom: 6,
    },
    pageTitle: { color: colors.ink, fontSize: 26, fontWeight: '800', marginBottom: 4 },
    pageSubtitle: { color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 14 },
    backButton: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 11,
      backgroundColor: colors.primaryLight,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      marginBottom: 14,
    },
    backButtonText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      marginBottom: 4,
    },
    detailHeader: { flexDirection: 'row', alignItems: 'center', gap: 11 },
    categoryIconBox: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    productTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
    productSubtitle: { color: colors.muted, fontSize: 11, marginTop: 2 },
    priceHeadlineRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      marginTop: 14,
      gap: 10,
    },
    headlinePrice: { color: colors.ink, fontSize: 24, fontWeight: '900' },
    headlineUnit: { color: colors.muted, fontSize: 13, fontWeight: '700' },
    headlineCaption: { color: colors.muted, fontSize: 11, marginTop: 2 },
    purchaseCountPill: {
      backgroundColor: colors.surfaceTint,
      color: colors.primary,
      fontSize: 11,
      fontWeight: '800',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 10,
    },
    rangeStatsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 14,
      paddingVertical: 10,
      paddingHorizontal: 8,
      borderRadius: 14,
      backgroundColor: colors.surfaceTint,
    },
    rangeStatBox: { flex: 1, alignItems: 'center' },
    rangeStatDivider: { width: 1, height: 24, backgroundColor: colors.border },
    rangeStatLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
    rangeStatValue: { color: colors.ink, fontSize: 13, fontWeight: '800', marginTop: 2 },
    inspectedBanner: {
      marginTop: 12,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 11,
      backgroundColor: colors.primaryLight,
    },
    inspectedText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
    singleEntryNotice: {
      marginTop: 14,
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.surfaceTint,
    },
    singleEntryText: { color: colors.muted, fontSize: 12, lineHeight: 17 },
    timelineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    timelineRowLast: { borderBottomWidth: 0, paddingBottom: 0 },
    timelineDate: { color: colors.ink, fontSize: 12, fontWeight: '700' },
    timelineDetail: { color: colors.muted, fontSize: 11, marginTop: 2 },
    timelineRight: { alignItems: 'flex-end' },
    timelineUnitPrice: { color: colors.ink, fontSize: 12, fontWeight: '800' },
    timelineDelta: { color: colors.muted, fontSize: 10, fontWeight: '700', marginTop: 2 },
    deltaUp: { color: colors.danger },
    deltaDown: { color: colors.success },
    deltaFlat: { color: colors.muted },

    searchInput: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      minHeight: 46,
      paddingHorizontal: 14,
      color: colors.ink,
      marginBottom: 10,
    },
    filterChips: { flexDirection: 'row', gap: 8, paddingBottom: 12 },
    rowShell: {
      backgroundColor: colors.surface,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: colors.border,
    },
    rowFirst: {
      borderTopWidth: 1,
      borderTopLeftRadius: 18,
      borderTopRightRadius: 18,
    },
    rowLast: {
      borderBottomWidth: 1,
      borderBottomLeftRadius: 18,
      borderBottomRightRadius: 18,
    },
    productRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    productRowLast: { borderBottomWidth: 0 },
    rowIconBox: {
      width: 36,
      height: 36,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
    rowMeta: { color: colors.muted, fontSize: 11, marginTop: 2 },
    changeBadge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 },
    changeBadgeUp: { backgroundColor: colors.dangerLight },
    changeBadgeDown: { backgroundColor: colors.successLight },
    changeBadgeNeutral: { backgroundColor: colors.surfaceTint },
    changeBadgeText: { fontSize: 11, fontWeight: '800' },
    changeTextUp: { color: colors.danger },
    changeTextDown: { color: colors.success },
    changeTextNeutral: { color: colors.muted },
    loadMoreBtn: {
      marginTop: 12,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    loadMoreText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
    emptyCard: {
      padding: 20,
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyTitle: { color: colors.ink, fontWeight: '800', fontSize: 15, marginBottom: 6 },
    emptyText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
    shopRow: {
      gap: 5,
      paddingBottom: 12,
      marginBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    shopRowLast: {
      paddingBottom: 0,
      marginBottom: 0,
      borderBottomWidth: 0,
    },
    shopRowHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    shopNameWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
    shopName: { color: colors.ink, fontSize: 13, fontWeight: '800', flexShrink: 1 },
    bestShopPill: {
      backgroundColor: colors.successLight,
      borderRadius: 7,
      paddingHorizontal: 6,
      paddingVertical: 2,
    },
    bestShopText: { color: colors.success, fontSize: 9, fontWeight: '800' },
    shopAvgPrice: { color: colors.ink, fontSize: 12, fontWeight: '800' },
    shopBarTrack: {
      height: 7,
      borderRadius: 4,
      backgroundColor: colors.track,
      overflow: 'hidden',
    },
    shopBarFill: { height: '100%', borderRadius: 4 },
    shopMeta: { color: colors.muted, fontSize: 11 },
  });
