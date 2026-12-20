import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { useTranslation } from '../i18n/TranslationContext';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  CapabilityPath,
  MasteryLevel,
  getCapabilityPath,
} from '../services/capabilityEngine';
import { WeeklyCoachReport, getWeeklyCoachReport } from '../services/weeklyCoach';
import { getMandarinScenarioForGoal } from '../content/mandarin';

type Props = NativeStackScreenProps<RootStackParamList, 'CanDoPath'>;

const LEVEL_COLOR_KEY: Record<
  MasteryLevel,
  'textSecondary' | 'primary' | 'warning' | 'success' | 'secondary'
> = {
  not_started: 'textSecondary',
  seen: 'textSecondary',
  recognised: 'primary',
  with_support: 'warning',
  independent: 'success',
  maintained: 'secondary',
};

export default function CanDoPathScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const insets = useSafeAreaInsets();
  const [path, setPath] = useState<CapabilityPath | null>(null);
  const [report, setReport] = useState<WeeklyCoachReport | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [nextPath, nextReport] = await Promise.all([
      getCapabilityPath(),
      getWeeklyCoachReport(),
    ]);
    setPath(nextPath);
    setReport(nextReport);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.md,
          paddingTop: insets.top + spacing.sm,
          paddingBottom: spacing.sm,
        },
        backButton: {
          width: 44,
          height: 44,
          borderRadius: borderRadius.full,
          backgroundColor: colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
        },
        headerSpacer: { width: 44 },
        headerPill: { flex: 1, alignItems: 'center' },
        headerPillInner: {
          backgroundColor: withAlpha(colors.primary, 0.12),
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.sm + 2,
          borderRadius: borderRadius.full,
        },
        headerPillText: {
          fontSize: typography.fontSize.lg,
          fontWeight: typography.fontWeight.bold,
          color: colors.primary,
        },
        scroll: { flex: 1 },
        content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
        loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
        title: {
          fontFamily: colors.headingFontFamily,
          fontSize: typography.fontSize.xxxl,
          lineHeight: typography.fontSize.xxxl * typography.lineHeight.tight,
          fontWeight: typography.fontWeight.medium,
          color: colors.text,
          marginBottom: spacing.sm,
        },
        subtitle: {
          fontSize: typography.fontSize.md,
          lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
          color: colors.textSecondary,
          marginBottom: spacing.lg,
        },
        summaryRow: {
          flexDirection: 'row',
          gap: spacing.sm,
          marginBottom: spacing.lg,
        },
        summaryItem: {
          flex: 1,
          padding: spacing.md,
          borderRadius: borderRadius.lg,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
        },
        summaryValue: {
          fontSize: typography.fontSize.xl,
          fontWeight: typography.fontWeight.bold,
          color: colors.text,
        },
        summaryLabel: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
          lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
          marginTop: 3,
        },
        coachCard: {
          borderRadius: borderRadius.xl,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          padding: spacing.lg,
          marginBottom: spacing.xl,
          gap: spacing.sm,
        },
        coachEyebrow: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          letterSpacing: 0.9,
          textTransform: 'uppercase',
          color: colors.primary,
        },
        coachSummary: {
          fontSize: typography.fontSize.sm,
          color: colors.text,
          fontWeight: typography.fontWeight.semibold,
        },
        coachLabel: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          textTransform: 'uppercase',
          letterSpacing: 0.7,
          color: colors.textSecondary,
          marginTop: spacing.sm,
        },
        coachText: {
          fontSize: typography.fontSize.sm,
          lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
          color: colors.text,
        },
        coachReason: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
          lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
        },
        goalTitle: {
          fontSize: typography.fontSize.lg,
          fontWeight: typography.fontWeight.bold,
          color: colors.text,
          marginBottom: spacing.sm,
          marginTop: spacing.lg,
        },
        canDoCard: {
          borderRadius: borderRadius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          padding: spacing.md,
          marginBottom: spacing.sm,
        },
        canDoTitle: {
          fontSize: typography.fontSize.md,
          fontWeight: typography.fontWeight.bold,
          color: colors.text,
        },
        canDoStatement: {
          fontSize: typography.fontSize.sm,
          lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
          color: colors.textSecondary,
          marginTop: 2,
          marginBottom: spacing.sm,
        },
        modalityRow: {
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: spacing.sm,
          marginTop: spacing.xs,
        },
        modalityHeader: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        },
        modalityName: {
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text,
        },
        levelBadge: {
          paddingHorizontal: spacing.sm,
          paddingVertical: 2,
          borderRadius: borderRadius.full,
        },
        levelText: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
        },
        receipt: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
          marginTop: 4,
          lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
        },
        scenarioLink: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          marginBottom: spacing.sm,
          padding: spacing.sm + 2,
          borderRadius: borderRadius.md,
          borderWidth: 1,
          borderColor: withAlpha(colors.secondary, 0.3),
          backgroundColor: withAlpha(colors.secondary, 0.06),
        },
        scenarioCopy: { flex: 1 },
        scenarioLinkTitle: {
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.bold,
          color: colors.text,
        },
        scenarioLinkSub: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
          marginTop: 2,
        },
      }),
    [colors, insets.top]
  );

  if (!path || !report) {
    return (
      <View style={styles.container}>
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      </View>
    );
  }

  const formatDate = (value: string | null) =>
    value
      ? new Date(value).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', {
          month: 'short',
          day: 'numeric',
        })
      : '';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel={t('a11y.goBack')}
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerPill}>
          <View style={styles.headerPillInner}>
            <Text style={styles.headerPillText}>{t('progress.header')}</Text>
          </View>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <Text style={styles.title}>{t('progress.title')}</Text>
        <Text style={styles.subtitle}>{t('progress.subtitle')}</Text>

        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>
              {path.totals.evidencedModalities}/{path.totals.totalModalities}
            </Text>
            <Text style={styles.summaryLabel}>{t('progress.summaryEvidence')}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{path.totals.independentModalities}</Text>
            <Text style={styles.summaryLabel}>{t('progress.summaryIndependent')}</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{path.totals.maintainedModalities}</Text>
            <Text style={styles.summaryLabel}>{t('progress.summaryMaintained')}</Text>
          </View>
        </View>

        <View style={styles.coachCard}>
          <Text style={styles.coachEyebrow}>{t('coach.eyebrow')}</Text>
          <Text style={styles.coachSummary}>
            {t('coach.activity', {
              sessions: String(report.completedSessions),
              attempts: String(report.lessonAttempts),
            })}
          </Text>

          <Text style={styles.coachLabel}>{t('coach.changed')}</Text>
          <Text style={styles.coachText}>
            {report.newIndependentCanDos.length > 0
              ? report.newIndependentCanDos.join(' · ')
              : t('coach.noNewIndependent')}
          </Text>

          <Text style={styles.coachLabel}>{t('coach.needsAttention')}</Text>
          {report.dueReviewCount > 0 && (
            <Text style={styles.coachText}>
              {t('coach.due', { count: String(report.dueReviewCount) })}
            </Text>
          )}
          {report.needsAttention.length > 0 ? (
            report.needsAttention.map((item) => (
              <Text key={`${item.canDoId}-${item.modality}`} style={styles.coachText}>
                {item.title} · {t(`progress.modality.${item.modality}`)} ·{' '}
                {t(`progress.level.${item.level}`)}
              </Text>
            ))
          ) : report.dueReviewCount === 0 ? (
            <Text style={styles.coachText}>{t('coach.noAttention')}</Text>
          ) : null}

          <Text style={styles.coachLabel}>{t('coach.next')}</Text>
          <Text style={styles.coachText}>{report.nextAction.title}</Text>
          <Text style={styles.coachReason}>{report.nextAction.reason}</Text>
        </View>

        {path.goals.map((goal) => {
          const scenario = getMandarinScenarioForGoal(goal.goalId);
          return (
            <View key={goal.goalId}>
              <Text style={styles.goalTitle}>{goal.goalTitle}</Text>
              {scenario && (
                <Pressable
                  style={styles.scenarioLink}
                  onPress={() =>
                    navigation.navigate('Scenario', { scenarioId: scenario.id })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={t('progress.scenarioCta')}
                >
                  <Ionicons
                    name="chatbubbles-outline"
                    size={18}
                    color={colors.secondary}
                  />
                  <View style={styles.scenarioCopy}>
                    <Text style={styles.scenarioLinkTitle}>
                      {t('progress.scenarioCta')}
                    </Text>
                    <Text style={styles.scenarioLinkSub}>{scenario.title}</Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={colors.secondary}
                  />
                </Pressable>
              )}
              {goal.canDos.map((canDo) => (
              <View key={canDo.canDoId} style={styles.canDoCard}>
                <Text style={styles.canDoTitle}>{canDo.title}</Text>
                <Text style={styles.canDoStatement}>{canDo.statement}</Text>
                {canDo.modalities.map((modality) => {
                  const levelColor = colors[LEVEL_COLOR_KEY[modality.level]];
                  return (
                    <View key={modality.modality} style={styles.modalityRow}>
                      <View style={styles.modalityHeader}>
                        <Text style={styles.modalityName}>
                          {t(`progress.modality.${modality.modality}`)}
                        </Text>
                        <View
                          style={[
                            styles.levelBadge,
                            { backgroundColor: withAlpha(levelColor, 0.12) },
                          ]}
                        >
                          <Text style={[styles.levelText, { color: levelColor }]}>
                            {t(`progress.level.${modality.level}`)}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.receipt}>{modality.receipt}</Text>
                      {modality.lastAttemptAt && (
                        <Text style={styles.receipt}>
                          {formatDate(modality.lastAttemptAt)}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </View>
              ))}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
