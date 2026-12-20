import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { useTranslation } from '../i18n/TranslationContext';
import { Button } from './Button';
import { AudioButton } from './AudioButton';
import { MandarinPlanAlternative, MandarinTodayPlan } from '../services/mandarinPlan';
import { CapabilityModality } from '../services/capabilityEngine';
import { addLocalDays, toLocalDateKey } from '../utils/dates';
import { getMandarinAudio, getMandarinScenarioForGoal } from '../content/mandarin';

interface MandarinTodayCardProps {
  plan: MandarinTodayPlan;
  onStartLesson: (lessonId: string) => void;
  onStartReview: (deckId: number, deckName: string) => void;
  onStartReturnCheck: (
    lessonId: string,
    stepId: string,
    canDoId: string,
    modality: 'writing' | 'speaking'
  ) => void;
  onStartFallback: (lessonId: string) => void;
  onSetup: () => void;
  onEditPlan: () => void;
  onOpenProgress: () => void;
  onOpenScenario?: (scenarioId: string) => void;
}

const LESSON_CHIPS = [
  'today.chipListen',
  'today.chipBuild',
  'today.chipSpeak',
];

export function MandarinTodayCard({
  plan,
  onStartLesson,
  onStartReview,
  onStartReturnCheck,
  onStartFallback,
  onSetup,
  onEditPlan,
  onOpenProgress,
  onOpenScenario,
}: MandarinTodayCardProps) {
  const { colors } = useTheme();
  const { t, language } = useTranslation();

  const styles = useMemo(() => StyleSheet.create({
    card: {
      marginHorizontal: spacing.md,
      marginTop: spacing.md,
      marginBottom: spacing.sm,
      padding: spacing.lg,
      borderRadius: borderRadius.xl,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.1,
      shadowRadius: 14,
      elevation: 4,
    },
    accentLine: {
      position: 'absolute',
      top: 0,
      left: spacing.lg,
      right: spacing.lg,
      height: 3,
      borderBottomLeftRadius: borderRadius.full,
      borderBottomRightRadius: borderRadius.full,
    },
    eyebrowRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    eyebrowDot: {
      width: 7,
      height: 7,
      borderRadius: borderRadius.full,
      backgroundColor: colors.primary,
    },
    eyebrow: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.9,
      color: colors.primary,
    },
    title: {
      fontFamily: colors.headingFontFamily,
      fontSize: typography.fontSize.xxl,
      lineHeight: typography.fontSize.xxl * typography.lineHeight.tight,
      fontWeight: typography.fontWeight.medium,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    subtitle: {
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textSecondary,
      marginBottom: spacing.md,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      marginBottom: spacing.md,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs + 1,
      borderRadius: borderRadius.full,
      backgroundColor: colors.surfaceVariant,
    },
    chipText: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      color: colors.textSecondary,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.md,
    },
    progressText: {
      flex: 1,
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      fontWeight: typography.fontWeight.medium,
    },
    actionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    editLink: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    editLinkText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      color: colors.textSecondary,
    },
    proofList: {
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    proofRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    proofText: {
      flex: 1,
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.text,
      fontWeight: typography.fontWeight.medium,
    },
    smallNote: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
      marginBottom: spacing.md,
    },
    reasonRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.xs,
      marginTop: spacing.sm,
      marginBottom: spacing.sm,
    },
    reasonText: {
      flex: 1,
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
      color: colors.textSecondary,
    },
    fallbackLink: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: spacing.xs,
      marginTop: spacing.sm,
      paddingVertical: spacing.xs,
    },
    fallbackText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      color: colors.primary,
    },
    stretchBlock: {
      marginTop: spacing.lg,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    stretchHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    stretchEyebrow: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: colors.secondary,
    },
    stretchGoal: {
      flex: 1,
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      textAlign: 'right',
    },
    stretchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    stretchCopy: { flex: 1 },
    stretchHanzi: {
      fontSize: typography.fontSize.lg,
      fontWeight: typography.fontWeight.semibold,
      color: colors.text,
    },
    stretchPinyin: {
      fontSize: typography.fontSize.sm,
      color: colors.primary,
      marginTop: 2,
    },
    stretchEnglish: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
      marginTop: 2,
    },
    stretchNote: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      marginTop: spacing.sm,
    },
    progressLink: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: spacing.xs,
      marginTop: spacing.md,
      paddingVertical: spacing.xs,
    },
    progressLinkText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      color: colors.primary,
    },
    alternativesBlock: {
      marginTop: spacing.md,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: spacing.xs,
    },
    alternativesLabel: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: colors.textSecondary,
      marginBottom: spacing.xs,
    },
    alternativeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    alternativeIcon: {
      width: 30,
      height: 30,
      borderRadius: borderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceVariant,
    },
    alternativeCopy: { flex: 1 },
    alternativeTitle: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
    },
    alternativeReason: {
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
      color: colors.textSecondary,
      marginTop: 2,
    },
    scenarioLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
      padding: spacing.sm + 2,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: withAlpha(colors.secondary, 0.3),
      backgroundColor: withAlpha(colors.secondary, 0.06),
    },
    scenarioLinkCopy: { flex: 1 },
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
  }), [colors]);

  if (plan.kind === 'setup') {
    return (
      <View style={styles.card}>
        <View style={[styles.accentLine, { backgroundColor: colors.primary }]} />
        <View style={styles.eyebrowRow}>
          <View style={styles.eyebrowDot} />
          <Text style={styles.eyebrow}>{t('today.eyebrowSetup')}</Text>
        </View>
        <Text style={styles.title}>{t('today.setupTitle')}</Text>
        <Text style={styles.subtitle}>{t('today.setupBody')}</Text>
        <Text style={styles.smallNote}>{t('today.setupHint')}</Text>
        <Button title={t('today.setupCta')} onPress={onSetup} fullWidth />
      </View>
    );
  }

  const progressLink = (
    <Pressable
      style={styles.progressLink}
      onPress={onOpenProgress}
      accessibilityRole="button"
      accessibilityLabel={t('today.viewProgress')}
    >
      <Ionicons name="ribbon-outline" size={15} color={colors.primary} />
      <Text style={styles.progressLinkText}>{t('today.viewProgress')}</Text>
      <Ionicons name="chevron-forward" size={14} color={colors.primary} />
    </Pressable>
  );
  const activeScenario =
    onOpenScenario && plan.stretch
      ? getMandarinScenarioForGoal(plan.stretch.goalId)
      : null;
  const scenarioLink =
    activeScenario && onOpenScenario ? (
      <Pressable
        style={styles.scenarioLink}
        onPress={() => onOpenScenario(activeScenario.id)}
        accessibilityRole="button"
        accessibilityLabel={t('today.tryScenario')}
      >
        <Ionicons name="chatbubbles-outline" size={18} color={colors.secondary} />
        <View style={styles.scenarioLinkCopy}>
          <Text style={styles.scenarioLinkTitle}>{t('today.tryScenario')}</Text>
          <Text style={styles.scenarioLinkSub}>{activeScenario.title}</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.secondary} />
      </Pressable>
    ) : null;

  const startReturnCheck = (
    lessonId: string | undefined,
    stepId: string | undefined,
    canDoId: string | undefined,
    modality: CapabilityModality | undefined
  ) => {
    if (
      lessonId &&
      stepId &&
      canDoId &&
      (modality === 'writing' || modality === 'speaking')
    ) {
      onStartReturnCheck(lessonId, stepId, canDoId, modality);
    }
  };

  const openAlternative = (alternative: MandarinPlanAlternative) => {
    if (alternative.kind === 'review') {
      if (alternative.deckId !== undefined) {
        onStartReview(alternative.deckId, alternative.deckName ?? 'Mandarin Starter');
      }
      return;
    }
    if (alternative.kind === 'return') {
      startReturnCheck(
        alternative.lessonId,
        alternative.stepId,
        alternative.canDoId,
        alternative.modality
      );
      return;
    }
    if (alternative.lessonId) onStartLesson(alternative.lessonId);
  };

  const alternateOptions = plan.alternatives ?? [];
  const alternativesBlock =
    alternateOptions.length > 0 ? (
      <View style={styles.alternativesBlock}>
        <Text style={styles.alternativesLabel}>{t('today.otherOptions')}</Text>
        {alternateOptions.map((alternative) => (
          <Pressable
            key={`${alternative.kind}-${alternative.lessonId ?? alternative.deckId ?? alternative.title}`}
            style={styles.alternativeRow}
            onPress={() => openAlternative(alternative)}
            accessibilityRole="button"
            accessibilityLabel={alternative.title}
          >
            <View style={styles.alternativeIcon}>
              <Ionicons
                name={
                  alternative.kind === 'review'
                    ? 'repeat-outline'
                    : alternative.kind === 'return'
                      ? 'refresh-circle-outline'
                      : 'book-outline'
                }
                size={16}
                color={colors.textSecondary}
              />
            </View>
            <View style={styles.alternativeCopy}>
              <Text style={styles.alternativeTitle}>{alternative.title}</Text>
              <Text style={styles.alternativeReason}>{alternative.reason}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.border} />
          </Pressable>
        ))}
      </View>
    ) : null;

  const stretchBlock = (
    <>
      {alternativesBlock}
      {plan.stretch ? (
        <View style={styles.stretchBlock}>
          <View style={styles.stretchHeader}>
            <Ionicons name="sparkles-outline" size={14} color={colors.secondary} />
            <Text style={styles.stretchEyebrow}>{t('today.stretchTitle')}</Text>
            <Text style={styles.stretchGoal}>{plan.stretch.goalTitle}</Text>
          </View>
          <View style={styles.stretchRow}>
            <View style={styles.stretchCopy}>
              <Text style={styles.stretchHanzi}>{plan.stretch.hanzi}</Text>
              <Text style={styles.stretchPinyin}>{plan.stretch.pinyin}</Text>
              <Text style={styles.stretchEnglish}>{plan.stretch.english}</Text>
            </View>
            <AudioButton
              source={getMandarinAudio(plan.stretch.audioKey)}
              compact
              label={plan.stretch.hanzi}
            />
          </View>
          <Text style={styles.stretchNote}>{t('today.stretchNote')}</Text>
        </View>
      ) : null}
      {scenarioLink}
      {progressLink}
    </>
  );

  const reasonBlock = (
    <View style={styles.reasonRow}>
      <Ionicons name="compass-outline" size={14} color={colors.textSecondary} />
      <Text style={styles.reasonText}>{plan.reason}</Text>
    </View>
  );

  if (plan.kind === 'lesson') {
    return (
      <View style={styles.card}>
        <View style={[styles.accentLine, { backgroundColor: colors.primary }]} />
        <View style={styles.eyebrowRow}>
          <View style={styles.eyebrowDot} />
          <Text style={styles.eyebrow}>
            {t('today.eyebrowLesson', { minutes: String(plan.minutes) })}
          </Text>
        </View>
        <Text style={styles.title}>{plan.title}</Text>
        <Text style={styles.subtitle}>{plan.subtitle}</Text>
        {reasonBlock}
        <View style={styles.chipRow}>
          {LESSON_CHIPS.map((key) => (
            <View key={key} style={styles.chip}>
              <Text style={styles.chipText}>{t(key)}</Text>
            </View>
          ))}
        </View>
        <View style={styles.progressRow}>
          <Ionicons name="flag-outline" size={14} color={colors.primary} />
          <Text style={styles.progressText}>
            {plan.goalTitle} ·{' '}
            {t('today.lessonProgress', {
              completed: String(plan.completedLessons),
              total: String(plan.totalLessons),
            })}
          </Text>
        </View>
        <View style={styles.actionRow}>
          <View style={{ flex: 1 }}>
            <Button
              title={t('today.startLesson')}
              onPress={() => onStartLesson(plan.lessonId)}
              fullWidth
            />
          </View>
          <Pressable
            style={styles.editLink}
            onPress={onEditPlan}
            accessibilityRole="button"
            accessibilityLabel={t('today.editPlan')}
          >
            <Text style={styles.editLinkText}>{t('today.editPlan')}</Text>
          </Pressable>
        </View>
        {plan.fallbackMinutes !== null && (
          <Pressable
            style={styles.fallbackLink}
            onPress={() => onStartFallback(plan.lessonId)}
            accessibilityRole="button"
            accessibilityLabel={t('today.shortOnTime', {
              minutes: String(plan.fallbackMinutes),
            })}
          >
            <Ionicons name="flash-outline" size={14} color={colors.primary} />
            <Text style={styles.fallbackText}>
              {t('today.shortOnTime', { minutes: String(plan.fallbackMinutes) })}
            </Text>
          </Pressable>
        )}
        {stretchBlock}
      </View>
    );
  }

  if (plan.kind === 'return') {
    return (
      <View style={styles.card}>
        <View style={[styles.accentLine, { backgroundColor: colors.secondary }]} />
        <View style={styles.eyebrowRow}>
          <View style={[styles.eyebrowDot, { backgroundColor: colors.secondary }]} />
          <Text style={[styles.eyebrow, { color: colors.secondary }]}>
            {t('today.eyebrowReturn')}
          </Text>
        </View>
        <Text style={styles.title}>{plan.title}</Text>
        <Text style={styles.subtitle}>{plan.subtitle}</Text>
        {reasonBlock}
        <View style={styles.actionRow}>
          <View style={{ flex: 1 }}>
            <Button
              title={t('today.startReturn')}
              onPress={() =>
                onStartReturnCheck(
                  plan.lessonId,
                  plan.stepId,
                  plan.canDoId,
                  plan.modality === 'speaking' ? 'speaking' : 'writing'
                )
              }
              fullWidth
            />
          </View>
          <Pressable
            style={styles.editLink}
            onPress={onEditPlan}
            accessibilityRole="button"
            accessibilityLabel={t('today.editPlan')}
          >
            <Text style={styles.editLinkText}>{t('today.editPlan')}</Text>
          </Pressable>
        </View>
        {stretchBlock}
      </View>
    );
  }

  if (plan.kind === 'review') {
    return (
      <View style={styles.card}>
        <View style={[styles.accentLine, { backgroundColor: colors.secondary }]} />
        <View style={styles.eyebrowRow}>
          <View style={[styles.eyebrowDot, { backgroundColor: colors.secondary }]} />
          <Text style={[styles.eyebrow, { color: colors.secondary }]}>
            {t('today.eyebrowReview', { minutes: String(plan.minutes) })}
          </Text>
        </View>
        <Text style={styles.title}>{t('today.reviewTitle')}</Text>
        <Text style={styles.subtitle}>
          {t('today.reviewBody', { count: String(plan.dueCount) })}
        </Text>
        {reasonBlock}
        <View style={styles.chipRow}>
          <View style={styles.chip}>
            <Ionicons name="repeat-outline" size={12} color={colors.textSecondary} />
            <Text style={styles.chipText}>{t('today.chipSpaced')}</Text>
          </View>
          <View style={styles.chip}>
            <Ionicons name="time-outline" size={12} color={colors.textSecondary} />
            <Text style={styles.chipText}>
              {t('onboarding.minutesValue', { count: String(plan.minutes) })}
            </Text>
          </View>
        </View>
        <View style={styles.actionRow}>
          <View style={{ flex: 1 }}>
            <Button
              title={t('today.startReview')}
              onPress={() => onStartReview(plan.deckId, plan.deckName)}
              fullWidth
            />
          </View>
          <Pressable
            style={styles.editLink}
            onPress={onEditPlan}
            accessibilityRole="button"
            accessibilityLabel={t('today.editPlan')}
          >
            <Text style={styles.editLinkText}>{t('today.editPlan')}</Text>
          </Pressable>
        </View>
        {stretchBlock}
      </View>
    );
  }

  const nextReviewKey = plan.nextReviewDate ? toLocalDateKey(plan.nextReviewDate) : null;
  const nextReviewWhen = nextReviewKey
    ? nextReviewKey === toLocalDateKey(addLocalDays(new Date(), 1))
      ? t('today.whenTomorrow')
      : new Date(plan.nextReviewDate as string).toLocaleDateString(
          language === 'zh' ? 'zh-CN' : 'en-US',
          { month: 'short', day: 'numeric' }
        )
    : null;

  return (
    <View style={styles.card}>
      <View style={[styles.accentLine, { backgroundColor: colors.success }]} />
      <View style={styles.eyebrowRow}>
        <View style={[styles.eyebrowDot, { backgroundColor: colors.success }]} />
        <Text style={[styles.eyebrow, { color: colors.success }]}>
          {t('today.eyebrowDone')}
        </Text>
      </View>
      <Text style={styles.title}>{t('today.doneTitle')}</Text>
      <Text style={styles.subtitle}>
        {plan.nextReviewDate && nextReviewWhen && plan.nextReviewCount > 0
          ? t('today.doneNextReview', {
              when: nextReviewWhen,
              count: String(plan.nextReviewCount),
            })
          : t('today.doneNoScheduled')}
      </Text>
      {reasonBlock}
      <View style={styles.proofList}>
        {plan.independentCanDos.map((title) => (
          <View key={title} style={styles.proofRow}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Text style={styles.proofText}>{title}</Text>
          </View>
        ))}
        {plan.supportedCanDos.map((title) => (
          <View key={title} style={styles.proofRow}>
            <Ionicons name="ellipse-outline" size={18} color={colors.warning} />
            <Text style={styles.proofText}>{title}</Text>
          </View>
        ))}
        {plan.needsPracticeCanDos.map((title) => (
          <View key={title} style={styles.proofRow}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.warning} />
            <Text style={styles.proofText}>{title}</Text>
          </View>
        ))}
      </View>
      <Pressable
        style={styles.editLink}
        onPress={onEditPlan}
        accessibilityRole="button"
        accessibilityLabel={t('today.editPlan')}
      >
        <Text style={styles.editLinkText}>{t('today.editPlan')}</Text>
      </Pressable>
      {stretchBlock}
    </View>
  );
}
