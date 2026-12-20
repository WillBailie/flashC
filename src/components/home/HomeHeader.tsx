import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../../constants/theme';
import { useTranslation } from '../../i18n/TranslationContext';

interface HomeHeaderProps {
  streak: number;
}

export function HomeHeader({ streak }: HomeHeaderProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const styles = useMemo(() => StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingHorizontal: spacing.page,
      paddingVertical: spacing.sm,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    mark: {
      width: 24,
      height: 24,
      position: 'relative',
    },
    markFirst: {
      position: 'absolute',
      top: 2,
      left: 1,
      width: 14,
      height: 19,
      borderRadius: 5,
      backgroundColor: colors.primary,
      transform: [{ rotate: '-10deg' }],
    },
    markSecond: {
      position: 'absolute',
      top: 3,
      left: 8,
      width: 14,
      height: 19,
      borderRadius: 5,
      backgroundColor: colors.secondary,
      transform: [{ rotate: '8deg' }],
    },
    wordmark: {
      fontSize: typography.fontSize.lg,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: -1,
      color: colors.text,
    },
    streakPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: borderRadius.full,
      backgroundColor: withAlpha(colors.warning, 0.15),
    },
    streakText: {
      fontFamily: colors.numFontFamily,
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      color: colors.warningStrong,
    },
  }), [colors]);

  const streakUnit = streak === 1 ? t('home.day') : t('home.days');

  return (
    <View style={styles.header}>
      <View style={styles.brand} accessible={false}>
        <View style={styles.mark} accessibilityElementsHidden importantForAccessibility="no">
          <View style={styles.markFirst} />
          <View style={styles.markSecond} />
        </View>
        <Text style={styles.wordmark} accessibilityRole="header">linguivity</Text>
      </View>
      {streak > 0 ? (
        <View style={styles.streakPill}>
          <Ionicons name="flame" size={13} color={colors.warningStrong} />
          <Text style={styles.streakText}>{streak} {streakUnit}</Text>
        </View>
      ) : null}
    </View>
  );
}
