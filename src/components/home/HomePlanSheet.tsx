import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal as RNModal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../../constants/theme';
import { useTranslation } from '../../i18n/TranslationContext';
import { useReduceMotion } from '../../utils/animation';
import { MandarinPlanAlternative, MandarinTodayPlan } from '../../services/mandarinPlan';

type IoniconName = keyof typeof Ionicons.glyphMap;

interface HomePlanSheetProps {
  visible: boolean;
  plan: MandarinTodayPlan;
  onClose: () => void;
  onEditPlan: () => void;
  onStartLesson: (lessonId: string) => void;
  onStartReview: (deckId: number, deckName: string) => void;
  onStartReturnCheck: (
    lessonId: string,
    stepId: string,
    canDoId: string,
    modality: 'writing' | 'speaking'
  ) => void;
  onStartFallback: (lessonId: string) => void;
}

const SHEET_OFFSET = 480;

function alternativeIcon(kind: MandarinPlanAlternative['kind']): IoniconName {
  if (kind === 'review') return 'repeat-outline';
  if (kind === 'return') return 'refresh-circle-outline';
  return 'book-outline';
}

export function HomePlanSheet({
  visible,
  plan,
  onClose,
  onEditPlan,
  onStartLesson,
  onStartReview,
  onStartReturnCheck,
  onStartFallback,
}: HomePlanSheetProps) {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(false);
  const wasVisible = useRef(false);

  const overlayOpacity = useSharedValue(0);
  const translateY = useSharedValue(SHEET_OFFSET);

  useEffect(() => {
    if (visible) {
      wasVisible.current = true;
      setMounted(true);
      if (reduceMotion) {
        overlayOpacity.value = 1;
        translateY.value = 0;
      } else {
        overlayOpacity.value = 0;
        translateY.value = SHEET_OFFSET;
        overlayOpacity.value = withTiming(1, {
          duration: 200,
          easing: Easing.out(Easing.cubic),
        });
        translateY.value = withTiming(0, {
          duration: 300,
          easing: Easing.out(Easing.cubic),
        });
      }
      return;
    }

    if (!wasVisible.current) return;
    wasVisible.current = false;

    if (reduceMotion) {
      overlayOpacity.value = 0;
      translateY.value = SHEET_OFFSET;
      setMounted(false);
      return;
    }

    overlayOpacity.value = withTiming(0, {
      duration: 200,
      easing: Easing.in(Easing.cubic),
    });
    translateY.value = withTiming(
      SHEET_OFFSET,
      { duration: 250, easing: Easing.in(Easing.cubic) },
      (finished) => {
        if (finished) runOnJS(setMounted)(false);
      }
    );
  }, [visible, reduceMotion, overlayOpacity, translateY]);

  const animatedOverlay = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const animatedSheet = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const styles = useMemo(() => StyleSheet.create({
    root: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdropFill: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    sheet: {
      maxHeight: '86%',
      paddingTop: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingBottom: insets.bottom + spacing.lg,
      borderTopLeftRadius: borderRadius.xxl,
      borderTopRightRadius: borderRadius.xxl,
      backgroundColor: colors.surface,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: -10 },
      shadowOpacity: isDark ? 0 : 0.18,
      shadowRadius: 22,
      elevation: isDark ? 0 : 16,
    },
    grabber: {
      alignSelf: 'center',
      width: 38,
      height: 4,
      borderRadius: borderRadius.full,
      backgroundColor: colors.border,
      marginBottom: spacing.md,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    headCopy: {
      flex: 1,
      minWidth: 0,
    },
    kicker: {
      marginBottom: spacing.xs,
      fontFamily: colors.numFontFamily,
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: colors.primaryStrong,
    },
    title: {
      fontFamily: colors.headingFontFamily,
      fontSize: typography.fontSize.xxl,
      lineHeight: typography.fontSize.xxl * 1.08,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: -0.5,
      color: colors.text,
    },
    closeButton: {
      width: 32,
      height: 32,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceVariant,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionsLabel: {
      marginBottom: spacing.sm,
      fontFamily: colors.numFontFamily,
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: colors.textFaint,
    },
    altList: {
      gap: spacing.sm,
    },
    altRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.sm + spacing.xs,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.lg,
      backgroundColor: colors.background,
    },
    altIcon: {
      width: 32,
      height: 32,
      borderRadius: borderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: withAlpha(colors.secondary, 0.1),
    },
    altCopy: {
      flex: 1,
      minWidth: 0,
    },
    altTitle: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      lineHeight: typography.fontSize.sm * 1.3,
      color: colors.text,
    },
    altReason: {
      marginTop: 2,
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
      color: colors.textMuted,
    },
    altMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingTop: 2,
    },
    altMetaText: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      color: colors.textFaint,
    },
    emptyNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: borderRadius.md,
      backgroundColor: withAlpha(colors.secondary, 0.1),
    },
    emptyText: {
      flex: 1,
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textMuted,
    },
    rule: {
      height: 1,
      marginTop: spacing.md,
      marginBottom: spacing.xs,
      backgroundColor: colors.border,
    },
    editRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
    },
    editIcon: {
      width: 32,
      height: 32,
      borderRadius: borderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceVariant,
    },
    editCopy: {
      flex: 1,
      minWidth: 0,
    },
    editTitle: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      lineHeight: typography.fontSize.sm * 1.3,
      color: colors.text,
    },
    editSub: {
      marginTop: 2,
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * 1.3,
      color: colors.textMuted,
    },
  }), [colors, isDark, insets.bottom]);

  if (!mounted) return null;

  const alternatives: MandarinPlanAlternative[] =
    plan.kind === 'setup' ? [] : plan.alternatives ?? [];
  const fallbackMinutes = plan.kind === 'lesson' ? plan.fallbackMinutes : null;
  const hasOptions = alternatives.length > 0 || fallbackMinutes !== null;
  const showEmptyNote = plan.kind === 'done' && alternatives.length === 0;

  const selectAlternative = (alternative: MandarinPlanAlternative) => {
    onClose();
    if (alternative.kind === 'review') {
      if (alternative.deckId !== undefined) {
        onStartReview(alternative.deckId, alternative.deckName ?? 'Mandarin Starter');
      }
      return;
    }
    if (alternative.kind === 'return') {
      if (
        alternative.lessonId &&
        alternative.stepId &&
        alternative.canDoId &&
        (alternative.modality === 'writing' || alternative.modality === 'speaking')
      ) {
        onStartReturnCheck(
          alternative.lessonId,
          alternative.stepId,
          alternative.canDoId,
          alternative.modality
        );
      }
      return;
    }
    if (alternative.lessonId) onStartLesson(alternative.lessonId);
  };

  const selectFallback = () => {
    if (plan.kind !== 'lesson' || plan.fallbackMinutes === null) return;
    onClose();
    onStartFallback(plan.lessonId);
  };

  const selectEdit = () => {
    onClose();
    onEditPlan();
  };

  return (
    <RNModal
      visible
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.root}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.backdropFill,
            { backgroundColor: colors.overlay },
            animatedOverlay,
          ]}
        />
        <Pressable
          style={styles.backdropFill}
          onPress={onClose}
          accessible={false}
          testID="home-plan-sheet-backdrop"
        />

        <Animated.View
          style={[styles.sheet, animatedSheet]}
          accessibilityViewIsModal
          importantForAccessibility="yes"
          testID="home-plan-sheet"
        >
          <View style={styles.grabber} />
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.head}>
              <View style={styles.headCopy}>
                <Text style={styles.kicker}>{t('home.yourPlan')}</Text>
                <Text style={styles.title} accessibilityRole="header">
                  {t('home.adjustPlan')}
                </Text>
              </View>
              <Pressable
                style={styles.closeButton}
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('home.closePlan')}
              >
                <Ionicons name="close" size={16} color={colors.textMuted} />
              </Pressable>
            </View>

            {hasOptions ? (
              <>
                <Text style={styles.optionsLabel}>{t('today.otherOptions')}</Text>
                <View style={styles.altList}>
                  {alternatives.map((alternative) => {
                    const minutes = t('home.minutesShort', {
                      count: String(alternative.minutes),
                    });
                    return (
                      <Pressable
                        key={`${alternative.kind}-${alternative.lessonId ?? alternative.deckId ?? alternative.title}`}
                        style={({ pressed }) => [styles.altRow, pressed && { opacity: 0.75 }]}
                        onPress={() => selectAlternative(alternative)}
                        accessibilityRole="button"
                        accessibilityLabel={`${alternative.title}. ${alternative.reason}. ${minutes}`}
                      >
                        <View style={styles.altIcon}>
                          <Ionicons
                            name={alternativeIcon(alternative.kind)}
                            size={17}
                            color={colors.secondaryStrong}
                          />
                        </View>
                        <View style={styles.altCopy}>
                          <Text style={styles.altTitle}>{alternative.title}</Text>
                          <Text style={styles.altReason}>{alternative.reason}</Text>
                        </View>
                        <View style={styles.altMeta}>
                          <Text style={styles.altMetaText}>{minutes}</Text>
                          <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
                        </View>
                      </Pressable>
                    );
                  })}
                  {fallbackMinutes !== null ? (
                    <Pressable
                      style={({ pressed }) => [styles.altRow, pressed && { opacity: 0.75 }]}
                      onPress={selectFallback}
                      accessibilityRole="button"
                      accessibilityLabel={t('today.shortOnTime', {
                        minutes: String(fallbackMinutes),
                      })}
                    >
                      <View style={styles.altIcon}>
                        <Ionicons name="flash-outline" size={17} color={colors.secondaryStrong} />
                      </View>
                      <View style={styles.altCopy}>
                        <Text style={styles.altTitle}>
                          {t('today.shortOnTime', { minutes: String(fallbackMinutes) })}
                        </Text>
                      </View>
                      <View style={styles.altMeta}>
                        <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
                      </View>
                    </Pressable>
                  ) : null}
                </View>
              </>
            ) : null}

            {!hasOptions && showEmptyNote ? (
              <View style={styles.emptyNote}>
                <Ionicons name="checkmark-circle" size={16} color={colors.secondaryStrong} />
                <Text style={styles.emptyText}>{t('home.noOtherOptions')}</Text>
              </View>
            ) : null}

            <View style={styles.rule} />
            <Pressable
              style={({ pressed }) => [styles.editRow, pressed && { opacity: 0.7 }]}
              onPress={selectEdit}
              accessibilityRole="button"
              accessibilityLabel={`${t('home.editGoalTime')}. ${t('home.editGoalTimeSub')}`}
            >
              <View style={styles.editIcon}>
                <Ionicons name="options-outline" size={17} color={colors.textMuted} />
              </View>
              <View style={styles.editCopy}>
                <Text style={styles.editTitle}>{t('home.editGoalTime')}</Text>
                <Text style={styles.editSub}>{t('home.editGoalTimeSub')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
            </Pressable>
          </ScrollView>
        </Animated.View>
      </View>
    </RNModal>
  );
}
