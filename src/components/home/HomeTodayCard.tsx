import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, spacing, borderRadius, typography } from '../../constants/theme';
import { useTranslation } from '../../i18n/TranslationContext';
import { Button } from '../Button';
import { MandarinTodayPlan } from '../../services/mandarinPlan';
import { addLocalDays, toLocalDateKey } from '../../utils/dates';

type IoniconName = keyof typeof Ionicons.glyphMap;

interface HomeTodayCardProps {
  plan: MandarinTodayPlan;
  onSetup: () => void;
  onStartLesson: (lessonId: string) => void;
  onStartReview: (deckId: number, deckName: string) => void;
  onStartReturnCheck: (
    lessonId: string,
    stepId: string,
    canDoId: string,
    modality: 'writing' | 'speaking'
  ) => void;
  onOpenProgress: () => void;
  onOpenPlan: () => void;
}

interface ChipData {
  key: string;
  icon: IoniconName;
  label: string;
}

interface ProofData {
  key: string;
  icon: IoniconName;
  color: string;
  title: string;
  note: string;
}

export function HomeTodayCard({
  plan,
  onSetup,
  onStartLesson,
  onStartReview,
  onStartReturnCheck,
  onOpenProgress,
  onOpenPlan,
}: HomeTodayCardProps) {
  const { colors, isDark } = useTheme();
  const { t, language } = useTranslation();

  const styles = useMemo(() => StyleSheet.create({
    card: {
      position: 'relative',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      paddingBottom: spacing.sm,
      borderRadius: borderRadius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0 : 0.09,
      shadowRadius: 20,
      elevation: isDark ? 0 : 2,
    },
    accentBar: {
      position: 'absolute',
      top: 0,
      left: spacing.lg,
      width: 40,
      height: 4,
      borderBottomLeftRadius: 3,
      borderBottomRightRadius: 3,
    },
    eyebrowRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: spacing.sm + spacing.xs,
    },
    eyebrowDot: {
      width: 6,
      height: 6,
      borderRadius: borderRadius.full,
    },
    eyebrow: {
      flexShrink: 1,
      fontFamily: colors.numFontFamily,
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 1,
      textTransform: 'uppercase',
    },
    title: {
      fontFamily: colors.headingFontFamily,
      fontSize: typography.fontSize.xxxl,
      lineHeight: typography.fontSize.xxxl * 1.08,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: -0.7,
      color: colors.text,
    },
    subtitle: {
      marginTop: spacing.sm,
      fontSize: typography.fontSize.md,
      lineHeight: typography.fontSize.md * typography.lineHeight.normal,
      color: colors.textMuted,
    },
    hint: {
      marginTop: spacing.sm,
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textMuted,
    },
    why: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginTop: spacing.md,
      paddingHorizontal: spacing.sm + spacing.xs,
      paddingVertical: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.md,
      backgroundColor: colors.surfaceVariant,
    },
    whyIcon: {
      marginTop: 1,
    },
    whyText: {
      flex: 1,
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textMuted,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs + 2,
      marginTop: spacing.sm + spacing.xs,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm + 1,
      paddingVertical: spacing.xs + 1,
      borderRadius: borderRadius.full,
      backgroundColor: colors.surfaceVariant,
    },
    chipText: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      color: colors.textMuted,
    },
    goal: {
      marginTop: spacing.md,
    },
    goalTop: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      columnGap: spacing.sm,
      rowGap: 2,
      marginBottom: spacing.xs + 2,
    },
    goalNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 1,
      flexShrink: 1,
    },
    goalName: {
      flexShrink: 1,
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      color: colors.text,
    },
    goalStatus: {
      flexShrink: 1,
      fontSize: typography.fontSize.xs,
      color: colors.textFaint,
    },
    goalSteps: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    goalStep: {
      flex: 1,
      height: 4,
      borderRadius: 3,
      backgroundColor: colors.surfaceVariant,
    },
    proofList: {
      gap: spacing.sm,
      marginTop: spacing.md,
    },
    proofRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    proofLabel: {
      flex: 1,
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      fontWeight: typography.fontWeight.medium,
      color: colors.text,
    },
    proofNote: {
      flexShrink: 0,
      paddingTop: 1,
      fontSize: typography.fontSize.xs,
      color: colors.textFaint,
    },
    nextReturn: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.xs + 2,
      marginTop: spacing.md,
    },
    nextReturnIcon: {
      marginTop: 1,
    },
    nextReturnText: {
      flex: 1,
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * typography.lineHeight.relaxed,
      color: colors.textMuted,
    },
    cta: {
      marginTop: spacing.md + spacing.xs,
    },
    adjustLink: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 1,
      marginTop: spacing.xs,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    adjustText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.medium,
      color: colors.textMuted,
    },
  }), [colors, isDark]);

  const isPrimaryState = plan.kind === 'lesson' || plan.kind === 'setup';
  const accent = isPrimaryState ? colors.primary : colors.secondary;
  const accentStrong = isPrimaryState ? colors.primaryStrong : colors.secondaryStrong;

  let eyebrow: string;
  let title: string;
  let subtitle: string | null = null;
  let hint: string | null = null;
  let reason: string | null = null;
  let primaryTitle: string;
  let primaryIcon: IoniconName = 'arrow-forward';
  let primaryOnPress: () => void;

  const chips: ChipData[] = [];
  const proofs: ProofData[] = [];
  let nextReviewText: string | null = null;
  let lessonGoal: { title: string; completed: number; total: number } | null = null;

  switch (plan.kind) {
    case 'setup':
      eyebrow = t('today.eyebrowSetup');
      title = t('today.setupTitle');
      subtitle = t('today.setupBody');
      hint = t('today.setupHint');
      primaryTitle = t('today.setupCta');
      primaryOnPress = onSetup;
      break;
    case 'lesson':
      eyebrow = t('today.eyebrowLesson', { minutes: String(plan.minutes) });
      title = plan.title;
      subtitle = plan.subtitle;
      reason = plan.reason;
      primaryTitle = t('today.startLesson');
      primaryOnPress = () => onStartLesson(plan.lessonId);
      chips.push(
        { key: 'listen', icon: 'headset-outline', label: t('today.chipListen') },
        { key: 'build', icon: 'grid-outline', label: t('today.chipBuild') },
        { key: 'speak', icon: 'mic-outline', label: t('today.chipSpeak') }
      );
      if (plan.totalLessons > 0) {
        lessonGoal = {
          title: plan.goalTitle,
          completed: Math.max(0, Math.min(plan.completedLessons, plan.totalLessons)),
          total: plan.totalLessons,
        };
      }
      break;
    case 'return':
      eyebrow = t('today.eyebrowReturn');
      title = plan.title;
      subtitle = plan.subtitle;
      reason = plan.reason;
      primaryTitle = t('today.startReturn');
      primaryOnPress = () => onStartReturnCheck(
        plan.lessonId,
        plan.stepId,
        plan.canDoId,
        plan.modality === 'speaking' ? 'speaking' : 'writing'
      );
      chips.push(
        { key: 'new-situation', icon: 'repeat-outline', label: t('home.newSituation') },
        {
          key: 'modality',
          icon: plan.modality === 'speaking' ? 'mic-outline' : 'create-outline',
          label: plan.modality === 'speaking'
            ? t('progress.modality.speaking')
            : t('progress.modality.writing'),
        }
      );
      break;
    case 'review':
      eyebrow = t('today.eyebrowReview', { minutes: String(plan.minutes) });
      title = t('today.reviewTitle');
      subtitle = t('today.reviewBody', { count: String(plan.dueCount) });
      reason = plan.reason;
      primaryTitle = t('today.startReview');
      primaryOnPress = () => onStartReview(plan.deckId, plan.deckName);
      chips.push(
        { key: 'spaced', icon: 'repeat-outline', label: t('today.chipSpaced') },
        {
          key: 'minutes',
          icon: 'time-outline',
          label: t('onboarding.minutesValue', { count: String(plan.minutes) }),
        }
      );
      break;
    case 'done': {
      eyebrow = t('today.eyebrowDone');
      title = t('today.doneTitle');
      reason = plan.reason;
      primaryTitle = t('today.viewProgress');
      primaryIcon = 'ribbon-outline';
      primaryOnPress = onOpenProgress;

      plan.independentCanDos.forEach((canDo, index) => {
        proofs.push({
          key: `independent-${index}`,
          icon: 'checkmark-circle',
          color: colors.success,
          title: canDo,
          note: t('progress.level.independent'),
        });
      });
      plan.supportedCanDos.forEach((canDo, index) => {
        proofs.push({
          key: `supported-${index}`,
          icon: 'ellipse-outline',
          color: colors.warningStrong,
          title: canDo,
          note: t('progress.level.with_support'),
        });
      });
      plan.needsPracticeCanDos.forEach((canDo, index) => {
        proofs.push({
          key: `needs-practice-${index}`,
          icon: 'alert-circle-outline',
          color: colors.warningStrong,
          title: canDo,
          note: t('home.proofNeedsPractice'),
        });
      });

      nextReviewText = t('today.doneNoScheduled');
      if (plan.nextReviewDate && plan.nextReviewCount > 0) {
        const nextDate = new Date(plan.nextReviewDate);
        if (!Number.isNaN(nextDate.getTime())) {
          const isTomorrow =
            toLocalDateKey(nextDate) === toLocalDateKey(addLocalDays(new Date(), 1));
          const when = isTomorrow
            ? t('today.whenTomorrow')
            : nextDate.toLocaleDateString(
                language === 'zh' ? 'zh-CN' : 'en-US',
                { month: 'short', day: 'numeric' }
              );
          nextReviewText = t('today.doneNextReview', {
            when,
            count: String(plan.nextReviewCount),
          });
        }
      }
      break;
    }
  }

  const showAdjust = plan.kind !== 'setup';

  return (
    <View style={styles.card}>
      <View style={[styles.accentBar, { backgroundColor: accent }]} />

      <View style={styles.eyebrowRow}>
        <View style={[styles.eyebrowDot, { backgroundColor: accent }]} />
        <Text style={[styles.eyebrow, { color: accentStrong }]}>{eyebrow}</Text>
      </View>

      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}

      {reason ? (
        <View style={styles.why}>
          <Ionicons
            name="compass-outline"
            size={15}
            color={accentStrong}
            style={styles.whyIcon}
          />
          <Text style={styles.whyText}>{reason}</Text>
        </View>
      ) : null}

      {chips.length > 0 ? (
        <View style={styles.chipRow}>
          {chips.map((chip) => (
            <View key={chip.key} style={styles.chip}>
              <Ionicons name={chip.icon} size={13} color={colors.textMuted} />
              <Text style={styles.chipText}>{chip.label}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {lessonGoal ? (
        <View style={styles.goal}>
          <View style={styles.goalTop}>
            <View style={styles.goalNameRow}>
              <Ionicons name="flag-outline" size={14} color={accentStrong} />
              <Text style={styles.goalName}>{lessonGoal.title}</Text>
            </View>
            <Text style={styles.goalStatus}>
              {t('today.lessonProgress', {
                completed: String(lessonGoal.completed),
                total: String(lessonGoal.total),
              })}
            </Text>
          </View>
          <View
            style={styles.goalSteps}
            testID="today-goal-progress"
            accessibilityRole="progressbar"
            accessibilityValue={{
              min: 0,
              max: lessonGoal.total,
              now: lessonGoal.completed,
            }}
          >
            {Array.from({ length: lessonGoal.total }, (_, index) => (
              <View
                key={index}
                style={[
                  styles.goalStep,
                  index < lessonGoal.completed && { backgroundColor: accent },
                ]}
              />
            ))}
          </View>
        </View>
      ) : null}

      {proofs.length > 0 ? (
        <View style={styles.proofList}>
          {proofs.map((proof) => (
            <View key={proof.key} style={styles.proofRow}>
              <Ionicons name={proof.icon} size={18} color={proof.color} />
              <Text style={styles.proofLabel}>{proof.title}</Text>
              <Text style={styles.proofNote}>{proof.note}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {nextReviewText ? (
        <View style={styles.nextReturn}>
          <Ionicons
            name="calendar-outline"
            size={14}
            color={colors.secondaryStrong}
            style={styles.nextReturnIcon}
          />
          <Text style={styles.nextReturnText}>{nextReviewText}</Text>
        </View>
      ) : null}

      <Button
        title={primaryTitle}
        onPress={primaryOnPress}
        size="lg"
        tone="strong"
        icon={primaryIcon}
        fullWidth
        style={styles.cta}
      />

      {showAdjust ? (
        <Pressable
          style={styles.adjustLink}
          onPress={onOpenPlan}
          accessibilityRole="button"
          accessibilityLabel={t('home.adjustPlan')}
        >
          <Ionicons name="options-outline" size={15} color={colors.textMuted} />
          <Text style={styles.adjustText}>{t('home.adjustPlan')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
