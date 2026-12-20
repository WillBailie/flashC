import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../../constants/theme';
import { useTranslation } from '../../i18n/TranslationContext';
import { AudioButton } from '../AudioButton';
import { MandarinStretch } from '../../services/mandarinPlan';
import { getMandarinAudio } from '../../content/mandarin';
import { HomeSectionHeader } from './HomeSectionHeader';

interface HomeExtraScenario {
  id: string;
  title: string;
}

interface HomeExtraPracticeProps {
  stretch: MandarinStretch | null;
  scenario: HomeExtraScenario | null;
  onOpenScenario?: (scenarioId: string) => void;
}

export function HomeExtraPractice({
  stretch,
  scenario,
  onOpenScenario,
}: HomeExtraPracticeProps) {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();

  const styles = useMemo(() => StyleSheet.create({
    stretchCard: {
      paddingHorizontal: spacing.md,
      paddingLeft: spacing.md + spacing.xs,
      paddingVertical: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.xl,
      backgroundColor: colors.surface,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: isDark ? 0 : 0.06,
      shadowRadius: 16,
      elevation: isDark ? 0 : 2,
    },
    stretchHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    stretchEyebrowRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs + 1,
      flexShrink: 0,
    },
    stretchEyebrow: {
      fontFamily: colors.numFontFamily,
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.7,
      textTransform: 'uppercase',
      color: colors.primaryStrong,
    },
    stretchGoal: {
      flexShrink: 1,
      textAlign: 'right',
      fontSize: typography.fontSize.xs,
      color: colors.textFaint,
    },
    stretchBody: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    stretchCopy: {
      flex: 1,
      minWidth: 0,
    },
    hanzi: {
      fontSize: typography.fontSize.xl,
      lineHeight: typography.fontSize.xl * 1.3,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
    },
    pinyin: {
      marginTop: 2,
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      fontWeight: typography.fontWeight.medium,
      color: colors.primaryStrong,
    },
    english: {
      marginTop: 2,
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textMuted,
    },
    scenarioRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.sm + spacing.xs,
      paddingVertical: spacing.sm + spacing.xs,
      borderWidth: 1,
      borderColor: withAlpha(colors.secondary, 0.25),
      borderRadius: borderRadius.lg,
      backgroundColor: withAlpha(colors.secondary, 0.1),
    },
    scenarioIcon: {
      width: 35,
      height: 35,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: withAlpha(colors.secondary, 0.25),
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scenarioCopy: {
      flex: 1,
      minWidth: 0,
    },
    scenarioTitle: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      lineHeight: typography.fontSize.sm * 1.3,
      color: colors.text,
    },
    scenarioMeta: {
      marginTop: 2,
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
      color: colors.textMuted,
    },
  }), [colors, isDark]);

  const showStretch = stretch !== null;
  const showScenario = scenario !== null && onOpenScenario !== undefined;

  if (!showStretch && !showScenario) return null;

  return (
    <View>
      <HomeSectionHeader title={t('home.aLittleExtra')} hint={t('home.optional')} />

      {stretch ? (
        <View style={styles.stretchCard}>
          <View style={styles.stretchHead}>
            <View style={styles.stretchEyebrowRow}>
              <Ionicons name="sparkles-outline" size={13} color={colors.primaryStrong} />
              <Text style={styles.stretchEyebrow}>{t('today.stretchTitle')}</Text>
            </View>
            <Text style={styles.stretchGoal}>{stretch.goalTitle}</Text>
          </View>
          <View style={styles.stretchBody}>
            <View style={styles.stretchCopy}>
              <Text style={styles.hanzi}>{stretch.hanzi}</Text>
              <Text style={styles.pinyin}>{stretch.pinyin}</Text>
              <Text style={styles.english}>{stretch.english}</Text>
            </View>
            <AudioButton
              source={getMandarinAudio(stretch.audioKey)}
              compact
              label={stretch.hanzi}
            />
          </View>
        </View>
      ) : null}

      {showScenario && scenario && onOpenScenario ? (
        <Pressable
          style={({ pressed }) => [styles.scenarioRow, pressed && { opacity: 0.78 }]}
          onPress={() => onOpenScenario(scenario.id)}
          accessibilityRole="button"
          accessibilityLabel={`${scenario.title}. ${t('today.tryScenario')}`}
        >
          <View style={styles.scenarioIcon}>
            <Ionicons name="chatbubbles-outline" size={18} color={colors.secondaryStrong} />
          </View>
          <View style={styles.scenarioCopy}>
            <Text style={styles.scenarioTitle}>{scenario.title}</Text>
            <Text style={styles.scenarioMeta}>{t('today.tryScenario')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.secondaryStrong} />
        </Pressable>
      ) : null}
    </View>
  );
}
