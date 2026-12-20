import React, { useState, useCallback, useLayoutEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { getGlobalStats, getWorkloadForecast, type GlobalStats, type WorkloadForecast } from '../storage/database';
import { getDailyNewCardLimit } from '../utils/settings';
import { Card } from '../components/Card';
import { Skeleton } from '../components/Skeleton';
import { useTranslation } from '../i18n/TranslationContext';
import { RootStackParamList } from '../navigation/AppNavigator';

function StatCard({ label, value, icon, color }: {
  label: string;
  value: string | number;
  icon: keyof typeof Ionicons.glyphMap;
  color?: string;
}) {
  const { colors } = useTheme();
  const finalColor = color ?? colors.primary;

  const styles = useMemo(() => StyleSheet.create({
    wrapper: {
      flex: 1,
      minWidth: '45%',
      marginHorizontal: spacing.xs,
      marginBottom: spacing.sm,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
    },
    iconWrapper: {
      width: 44,
      height: 44,
      borderRadius: borderRadius.md,
      backgroundColor: withAlpha(finalColor, 0.125),
      justifyContent: 'center',
      alignItems: 'center',
    },
    content: {
      flex: 1,
    },
    value: {
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.heavy,
      color: finalColor,
    },
    label: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      marginTop: 2,
    },
  }), [colors, finalColor]);

  return (
    <View style={styles.wrapper}>
      <Card variant="outlined">
        <View style={styles.card}>
          <View style={styles.iconWrapper}>
            <Ionicons name={icon} size={20} color={finalColor} />
          </View>
          <View style={styles.content}>
            <Text style={styles.value}>{value}</Text>
            <Text style={styles.label}>{label}</Text>
          </View>
        </View>
      </Card>
    </View>
  );
}

export default function StatsScreen() {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'Stats'>>();
  const insets = useSafeAreaInsets();

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const [stats, setStats] = useState<GlobalStats | null>(null);
  const [forecast, setForecast] = useState<WorkloadForecast | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadStats = useCallback(async () => {
    const limit = await getDailyNewCardLimit().catch(() => 10);
    const s = await getGlobalStats(new Date(), limit);
    setStats(s);
    const nextForecast = await getWorkloadForecast(limit).catch(() => null);
    setForecast(nextForecast);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStats();
    }, [loadStats])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  }, [loadStats]);

  const containerStyles = useMemo(() => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1 },
    content: { paddingHorizontal: spacing.lg, paddingTop: insets.top + 44 + spacing.sm + spacing.md + spacing.sm, paddingBottom: spacing.xl },
    row: { flexDirection: 'row', marginHorizontal: -spacing.xs },
    loading: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, padding: spacing.xl, gap: spacing.md },
    loadingText: { color: colors.textSecondary, fontSize: typography.fontSize.md },
    floatingHeader: {
      position: 'absolute',
      top: 0, left: 0, right: 0,
      zIndex: 10,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingTop: insets.top + spacing.sm,
      paddingBottom: spacing.sm,
    },
    floatingBackButton: {
      width: 44, height: 44,
      borderRadius: borderRadius.full,
      backgroundColor: colors.surface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    floatingSpacer: { width: 44 },
    floatingPill: {
      flex: 1,
      alignItems: 'center',
    },
    floatingPillInner: {
      backgroundColor: withAlpha(colors.primary, 0.12),
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.sm + 2,
      borderRadius: borderRadius.full,
    },
    floatingPillText: {
      fontSize: typography.fontSize.lg,
      fontWeight: typography.fontWeight.bold,
      color: colors.primary,
    },
    forecastSection: {
      marginTop: spacing.md,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    forecastTitle: {
      fontSize: typography.fontSize.md,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      marginBottom: 2,
    },
    forecastDescription: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      marginBottom: spacing.md,
    },
    forecastBars: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    forecastColumn: {
      flex: 1,
      alignItems: 'center',
    },
    forecastCount: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      fontWeight: typography.fontWeight.semibold,
      marginBottom: 4,
    },
    forecastTrack: {
      width: '100%',
      height: 48,
      alignItems: 'center',
      justifyContent: 'flex-end',
    },
    forecastBar: {
      width: '64%',
      minHeight: 3,
      borderRadius: 3,
      backgroundColor: colors.primary,
    },
    forecastBarToday: {
      backgroundColor: colors.secondary,
    },
    forecastDayLabel: {
      fontSize: 10,
      color: colors.textSecondary,
      marginTop: 5,
    },
  }), [colors, insets.top]);

  if (!stats) {
    return (
      <View style={containerStyles.container}>
        <View style={containerStyles.floatingHeader}>
          <TouchableOpacity
            style={containerStyles.floatingBackButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <View style={containerStyles.floatingPill}>
            <View style={containerStyles.floatingPillInner}>
              <Text style={containerStyles.floatingPillText} numberOfLines={2}>{t('settings.stats')}</Text>
            </View>
          </View>
          <View style={containerStyles.floatingSpacer} />
        </View>
        <View style={containerStyles.loading}>
          <Skeleton width="100%" height={80} borderRadius={borderRadius.md} />
          <Skeleton width="100%" height={80} borderRadius={borderRadius.md} />
          <Skeleton width="100%" height={80} borderRadius={borderRadius.md} />
          <Skeleton width="100%" height={80} borderRadius={borderRadius.md} />
        </View>
      </View>
    );
  }

  const statRows = [
    [
      { label: t('settings.statsTotalCards'), value: stats.totalCards, icon: 'albums' as const, color: colors.primary },
      { label: t('settings.statsTotalDecks'), value: stats.totalDecks, icon: 'book' as const, color: colors.textSecondary },
    ],
    [
      { label: t('home.dueReviews'), value: stats.dueCards, icon: 'alarm' as const, color: stats.dueCards > 0 ? colors.danger : colors.primary },
      { label: t('settings.statsReviewsToday'), value: stats.reviewsToday, icon: 'checkmark-done' as const, color: colors.success },
    ],
    [
      { label: t('settings.statsNewCards'), value: stats.newCards, icon: 'albums' as const, color: colors.secondary },
      { label: t('home.newToday'), value: stats.newCardsIntroducedToday, icon: 'sparkles' as const, color: colors.warning },
    ],
    [
      { label: t('settings.statsAttemptsToday'), value: stats.attemptsToday, icon: 'refresh-outline' as const, color: colors.primary },
      {
        label: t('settings.statsLongTermRecall'),
        value: stats.longIntervalReviewCount > 0 && stats.longIntervalSuccessRate !== null
          ? `${Math.round(stats.longIntervalSuccessRate * 100)}%`
          : '—',
        icon: 'trending-up' as const,
        color: colors.easy,
      },
    ],
    [
      {
        label: t('settings.statsRecentRecall'),
        value: stats.recentReviewCount > 0 && stats.recentSuccessRate !== null
          ? `${Math.round(stats.recentSuccessRate * 100)}%`
          : '—',
        icon: 'pulse-outline' as const,
        color: colors.primary,
      },
      {
        label: t('settings.statsLeechCards'),
        value: stats.leechedCards,
        icon: 'warning-outline' as const,
        color: stats.leechedCards > 0 ? colors.warning : colors.textSecondary,
      },
    ],
  ] as const;

  const maxForecast = forecast
    ? Math.max(1, ...forecast.days.map((day) => day.total))
    : 1;

  return (
    <View style={containerStyles.container}>
      <View style={containerStyles.floatingHeader}>
        <TouchableOpacity
          style={containerStyles.floatingBackButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={containerStyles.floatingPill}>
          <View style={containerStyles.floatingPillInner}>
            <Text style={containerStyles.floatingPillText} numberOfLines={2}>{t('settings.stats')}</Text>
          </View>
        </View>
        <View style={containerStyles.floatingSpacer} />
      </View>
      <ScrollView
        style={containerStyles.scroll}
        contentContainerStyle={containerStyles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        {statRows.map((row, i) => (
          <View key={i} style={containerStyles.row}>
            {row.map((s) => (
              <StatCard key={s.label} {...s} />
            ))}
          </View>
        ))}
        {forecast && (
          <View style={containerStyles.forecastSection}>
            <Text style={containerStyles.forecastTitle}>{t('settings.workloadForecast')}</Text>
            <Text style={containerStyles.forecastDescription}>
              {t('settings.workloadForecastDescription')}
            </Text>
            <View style={containerStyles.forecastBars}>
              {forecast.days.map((day, index) => {
                const date = new Date(`${day.date}T12:00:00`);
                const label = index === 0
                  ? t('home.today')
                  : date.toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'short' });
                const barHeight = Math.max(3, Math.round((day.total / maxForecast) * 48));
                return (
                  <View key={day.date} style={containerStyles.forecastColumn}>
                    <Text style={containerStyles.forecastCount}>{day.total}</Text>
                    <View style={containerStyles.forecastTrack}>
                      <View
                        style={[
                          containerStyles.forecastBar,
                          index === 0 && containerStyles.forecastBarToday,
                          { height: barHeight },
                        ]}
                      />
                    </View>
                    <Text style={containerStyles.forecastDayLabel}>{label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
