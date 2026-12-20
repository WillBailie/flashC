import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../../constants/theme';
import { useTranslation } from '../../i18n/TranslationContext';

type IoniconName = keyof typeof Ionicons.glyphMap;

interface HomeLegacyDailyWordsProps {
  apiKey: string;
  dailyLanguage: string;
  wordsReadyCount: number;
  dailyGenerating: boolean;
  dailyError: boolean;
  onOpenSettings: () => void;
  onGenerate: () => void;
  onOpenWords: () => void;
}

interface LegacyRowState {
  icon: IoniconName;
  color: string;
  backgroundColor: string;
  title: string;
  subtitle: string;
  onPress?: () => void;
  rightIcon?: IoniconName;
}

export function HomeLegacyDailyWords({
  apiKey,
  dailyLanguage,
  wordsReadyCount,
  dailyGenerating,
  dailyError,
  onOpenSettings,
  onGenerate,
  onOpenWords,
}: HomeLegacyDailyWordsProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const styles = useMemo(() => StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm + 2,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + spacing.xs,
    },
    icon: {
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
    title: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      lineHeight: typography.fontSize.sm * 1.25,
      color: colors.text,
    },
    subtitle: {
      marginTop: 2,
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
      color: colors.textMuted,
    },
  }), [colors]);

  let row: LegacyRowState;
  if (!apiKey) {
    row = {
      icon: 'sparkles-outline',
      color: colors.textSecondary,
      backgroundColor: withAlpha(colors.textSecondary, 0.12),
      title: t('dailyWords.title'),
      subtitle: t('dailyWords.noApiKey'),
      onPress: onOpenSettings,
      rightIcon: 'chevron-forward',
    };
  } else if (!dailyLanguage) {
    row = {
      icon: 'language-outline',
      color: colors.secondaryStrong,
      backgroundColor: withAlpha(colors.secondary, 0.1),
      title: t('dailyWords.title'),
      subtitle: t('dailyWords.setLanguage'),
      onPress: onOpenSettings,
      rightIcon: 'chevron-forward',
    };
  } else if (wordsReadyCount > 0) {
    row = {
      icon: 'sparkles',
      color: colors.primaryStrong,
      backgroundColor: withAlpha(colors.primary, 0.1),
      title: t('dailyWords.ready', { count: String(wordsReadyCount) }),
      subtitle: t('dailyWords.reviewWords'),
      onPress: onOpenWords,
      rightIcon: 'chevron-forward',
    };
  } else if (dailyError) {
    row = {
      icon: 'alert-circle-outline',
      color: colors.danger,
      backgroundColor: withAlpha(colors.danger, 0.1),
      title: t('dailyWords.title'),
      subtitle: t('dailyWords.failed'),
      onPress: onGenerate,
      rightIcon: 'refresh-outline',
    };
  } else if (dailyGenerating) {
    row = {
      icon: 'hourglass-outline',
      color: colors.primaryStrong,
      backgroundColor: withAlpha(colors.primary, 0.1),
      title: t('dailyWords.title'),
      subtitle: t('dailyWords.generating'),
    };
  } else {
    row = {
      icon: 'sparkles-outline',
      color: colors.primaryStrong,
      backgroundColor: withAlpha(colors.primary, 0.1),
      title: t('dailyWords.title'),
      subtitle: t('dailyWords.tapToGenerate'),
      onPress: onGenerate,
      rightIcon: 'chevron-forward',
    };
  }

  const content = (
    <>
      <View style={[styles.icon, { backgroundColor: row.backgroundColor }]}>
        <Ionicons name={row.icon} size={18} color={row.color} />
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{row.title}</Text>
        <Text style={styles.subtitle}>{row.subtitle}</Text>
      </View>
      {row.rightIcon ? (
        <Ionicons name={row.rightIcon} size={15} color={colors.textFaint} />
      ) : null}
    </>
  );

  if (!row.onPress) {
    return <View style={styles.row}>{content}</View>;
  }

  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
      onPress={row.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${row.title}. ${row.subtitle}`}
    >
      {content}
    </Pressable>
  );
}
