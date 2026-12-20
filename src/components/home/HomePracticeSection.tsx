import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../../constants/theme';
import { useTranslation } from '../../i18n/TranslationContext';
import { HomeSectionHeader } from './HomeSectionHeader';

export type DailyReviewMode = 'default' | 'library' | 'hidden';

interface HomePracticeSectionProps {
  plannedToday: number;
  totalCards: number;
  reviewsToday: number;
  dailyReviewMode: DailyReviewMode;
  onDailyReview: () => void;
  onFreeflow: () => void;
  onOpenDecks: () => void;
  onOpenProgress: () => void;
  legacyAccessory?: React.ReactNode;
  admissionNotice?: string | null;
}

export function HomePracticeSection({
  plannedToday,
  totalCards,
  reviewsToday,
  dailyReviewMode,
  onDailyReview,
  onFreeflow,
  onOpenDecks,
  onOpenProgress,
  legacyAccessory,
  admissionNotice,
}: HomePracticeSectionProps) {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();

  const styles = useMemo(() => StyleSheet.create({
    libraryShadow: {
      borderRadius: borderRadius.xl,
      backgroundColor: colors.surface,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0 : 0.07,
      shadowRadius: 18,
      elevation: isDark ? 0 : 2,
    },
    libraryCard: {
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.xl,
      backgroundColor: colors.surface,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + spacing.xs,
    },
    iconBox: {
      width: 34,
      height: 34,
      borderRadius: borderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: {
      flex: 1,
      minWidth: 0,
    },
    rowTitle: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      lineHeight: typography.fontSize.sm * 1.25,
      color: colors.text,
    },
    rowSub: {
      marginTop: 2,
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
      color: colors.textMuted,
    },
    rowSide: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      flexShrink: 0,
    },
    rowSideText: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      color: colors.textFaint,
    },
    rowSideDue: {
      color: colors.primaryStrong,
    },
    rowRule: {
      height: 1,
      marginHorizontal: spacing.md,
      backgroundColor: colors.border,
    },
    pathRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + spacing.xs,
      backgroundColor: colors.surfaceVariant,
    },
    pathIcon: {
      width: 32,
      height: 32,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    footnote: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 2,
      marginTop: spacing.md,
    },
    footnoteText: {
      fontSize: typography.fontSize.xs,
      color: colors.textFaint,
    },
    pacingNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.xs,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.md,
    },
    pacingNoteText: {
      flex: 1,
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
      color: colors.textMuted,
    },
  }), [colors, isDark]);

  const showDailyReview = dailyReviewMode !== 'hidden';
  const libraryMode = dailyReviewMode === 'library';
  const dailyTitle = libraryMode ? t('home.moreInLibrary') : t('practice.dailyReview');
  const dailySub = libraryMode
    ? t('home.moreInLibrarySub')
    : plannedToday > 0
      ? t('home.dailyReviewDue', { count: String(plannedToday) })
      : t('home.dailyReviewAllClear');
  const dailySide = plannedToday > 0
    ? t('home.dueCount', { count: String(plannedToday) })
    : t('home.allClear');
  const dailyLabel = libraryMode
    ? `${dailyTitle}. ${dailySub}. ${dailySide}`
    : t('a11y.dailyReview', { count: String(plannedToday) });

  const hasCards = totalCards > 0;
  const freeflowTitle = t('practice.freeflow');
  const freeflowSub = hasCards ? t('home.freeflowSub') : t('home.freeflowNoCards');
  const freeflowSide = hasCards
    ? t('home.cardsAvailable', { count: String(totalCards) })
    : t('home.openDecks');
  const freeflowLabel = hasCards
    ? t('a11y.freeflowAvailable', { count: String(totalCards) })
    : `${freeflowTitle}. ${t('home.freeflowNoCards')}. ${t('home.openDecks')}`;

  return (
    <View>
      <HomeSectionHeader
        title={t('home.yourPractice')}
        hint={t('home.cardsAvailable', { count: String(totalCards) })}
      />

      <View style={styles.libraryShadow}>
        <View style={styles.libraryCard}>
          {showDailyReview ? (
            <>
              <Pressable
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
                onPress={onDailyReview}
                accessibilityRole="button"
                accessibilityLabel={dailyLabel}
              >
                <View style={[styles.iconBox, { backgroundColor: withAlpha(colors.primary, 0.1) }]}>
                  <Ionicons name="calendar-outline" size={18} color={colors.primaryStrong} />
                </View>
                <View style={styles.copy}>
                  <Text style={styles.rowTitle}>{dailyTitle}</Text>
                  <Text style={styles.rowSub}>{dailySub}</Text>
                </View>
                <View style={styles.rowSide}>
                  <Text
                    style={[
                      styles.rowSideText,
                      plannedToday > 0 && styles.rowSideDue,
                    ]}
                  >
                    {dailySide}
                  </Text>
                </View>
              </Pressable>
              <View style={styles.rowRule} />
            </>
          ) : null}

          <Pressable
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            onPress={hasCards ? onFreeflow : onOpenDecks}
            accessibilityRole="button"
            accessibilityLabel={freeflowLabel}
          >
            <View style={[styles.iconBox, { backgroundColor: withAlpha(colors.warning, 0.14) }]}>
              <Ionicons name="shuffle-outline" size={18} color={colors.warningStrong} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.rowTitle}>{freeflowTitle}</Text>
              <Text style={styles.rowSub}>{freeflowSub}</Text>
            </View>
            <View style={styles.rowSide}>
              <Text style={styles.rowSideText}>{freeflowSide}</Text>
              <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
            </View>
          </Pressable>

          <View style={styles.rowRule} />

          <Pressable
            style={({ pressed }) => [styles.pathRow, pressed && { opacity: 0.75 }]}
            onPress={onOpenProgress}
            accessibilityRole="button"
            accessibilityLabel={`${t('home.canDoPathTitle')}. ${t('today.viewProgress')}`}
          >
            <View style={styles.pathIcon}>
              <Ionicons name="ribbon-outline" size={16} color={colors.secondaryStrong} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.rowTitle}>{t('home.canDoPathTitle')}</Text>
              <Text style={styles.rowSub}>{t('today.viewProgress')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
          </Pressable>

          {legacyAccessory ? (
            <>
              <View style={styles.rowRule} />
              {legacyAccessory}
            </>
          ) : null}
        </View>
      </View>

      {admissionNotice ? (
        <View style={styles.pacingNote}>
          <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
          <Text style={styles.pacingNoteText}>{admissionNotice}</Text>
        </View>
      ) : null}

      {reviewsToday > 0 ? (
        <View style={styles.footnote}>
          <Ionicons name="checkmark-circle" size={14} color={colors.success} />
          <Text style={styles.footnoteText}>
            {t('home.cardsReviewedTodayCount', { count: String(reviewsToday) })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
