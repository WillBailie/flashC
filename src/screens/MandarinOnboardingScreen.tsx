import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { useTranslation } from '../i18n/TranslationContext';
import { Button } from '../components/Button';
import { RootStackParamList } from '../navigation/AppNavigator';
import { ComfortLevel } from '../models/learning';
import { getLearnerProfile, saveLearnerProfile } from '../storage/database';
import {
  DEFAULT_MANDARIN_GOAL_ID,
  MANDARIN_GOALS,
  MANDARIN_PACK,
  getMandarinGoal,
} from '../content/mandarin';

type Props = NativeStackScreenProps<RootStackParamList, 'MandarinOnboarding'>;

type OnboardingStep = 'welcome' | 'goal' | 'comfort' | 'time' | 'ready';

const STEPS: OnboardingStep[] = ['welcome', 'goal', 'comfort', 'time', 'ready'];

const COMFORT_OPTIONS: {
  value: ComfortLevel;
  titleKey: string;
  descriptionKey: string;
}[] = [
  {
    value: 'new',
    titleKey: 'onboarding.comfortNewTitle',
    descriptionKey: 'onboarding.comfortNewDescription',
  },
  {
    value: 'some',
    titleKey: 'onboarding.comfortSomeTitle',
    descriptionKey: 'onboarding.comfortSomeDescription',
  },
  {
    value: 'confident',
    titleKey: 'onboarding.comfortConfidentTitle',
    descriptionKey: 'onboarding.comfortConfidentDescription',
  },
];

const TIME_OPTIONS: { value: number; titleKey: string; descriptionKey: string }[] = [
  {
    value: 5,
    titleKey: 'onboarding.time5Title',
    descriptionKey: 'onboarding.time5Description',
  },
  {
    value: 10,
    titleKey: 'onboarding.time10Title',
    descriptionKey: 'onboarding.time10Description',
  },
  {
    value: 15,
    titleKey: 'onboarding.time15Title',
    descriptionKey: 'onboarding.time15Description',
  },
];

export default function MandarinOnboardingScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<OnboardingStep>('welcome');
  const [goalId, setGoalId] = useState<string>(DEFAULT_MANDARIN_GOAL_ID);
  const [comfortLevel, setComfortLevel] = useState<ComfortLevel>('new');
  const [dailyMinutes, setDailyMinutes] = useState(10);
  const [profileExists, setProfileExists] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  useEffect(() => {
    getLearnerProfile()
      .then((profile) => {
        if (profile) {
          setProfileExists(true);
          setGoalId(getMandarinGoal(profile.goalId).id);
          setComfortLevel(profile.comfortLevel);
          setDailyMinutes(profile.dailyMinutes);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const stepIndex = STEPS.indexOf(step);

  const styles = useMemo(() => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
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
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.full,
      backgroundColor: withAlpha(colors.primary, 0.12),
    },
    headerPillText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.bold,
      color: colors.primary,
    },
    progressRow: {
      flexDirection: 'row',
      gap: spacing.xs,
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.sm,
    },
    progressSegment: {
      flex: 1,
      height: 4,
      borderRadius: borderRadius.full,
      backgroundColor: colors.border,
    },
    progressSegmentActive: { backgroundColor: colors.primary },
    content: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xl,
      paddingBottom: spacing.xxl,
    },
    scroll: { flex: 1 },
    eyebrow: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 1.1,
      textTransform: 'uppercase',
      color: colors.primary,
      marginBottom: spacing.md,
    },
    title: {
      fontFamily: colors.headingFontFamily,
      fontSize: typography.fontSize.xxxl,
      lineHeight: typography.fontSize.xxxl * typography.lineHeight.tight,
      fontWeight: typography.fontWeight.medium,
      color: colors.text,
      marginBottom: spacing.md,
    },
    body: {
      fontSize: typography.fontSize.md,
      lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
      color: colors.textSecondary,
      marginBottom: spacing.xl,
    },
    previewCard: {
      backgroundColor: colors.surface,
      borderRadius: borderRadius.xl,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.lg,
      gap: spacing.md,
    },
    previewRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    previewIcon: {
      width: 38,
      height: 38,
      borderRadius: borderRadius.md,
      backgroundColor: withAlpha(colors.primary, 0.1),
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewText: {
      flex: 1,
      fontSize: typography.fontSize.sm,
      color: colors.text,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      fontWeight: typography.fontWeight.medium,
    },
    note: {
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.relaxed,
      color: colors.textSecondary,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      marginBottom: spacing.sm,
      borderRadius: borderRadius.lg,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    optionSelected: {
      borderColor: colors.primary,
      backgroundColor: withAlpha(colors.primary, 0.07),
    },
    optionIcon: {
      width: 28,
      height: 28,
      borderRadius: borderRadius.full,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    optionIconSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    optionCopy: { flex: 1 },
    optionTitle: {
      fontSize: typography.fontSize.md,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      marginBottom: 3,
    },
    optionDescription: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
    },
    summaryCard: {
      backgroundColor: colors.surface,
      borderRadius: borderRadius.xl,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      gap: spacing.md,
      marginBottom: spacing.lg,
    },
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      gap: spacing.md,
    },
    summaryLabel: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.7,
      marginBottom: 3,
    },
    summaryValue: {
      flex: 1,
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      color: colors.text,
      textAlign: 'right',
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
    },
    footer: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
    },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  }), [colors]);

  const goBack = useCallback(() => {
    if (stepIndex > 0) {
      setStep(STEPS[stepIndex - 1]);
    } else {
      navigation.goBack();
    }
  }, [navigation, stepIndex]);

  const finish = useCallback(async () => {
    setSaving(true);
    try {
      await saveLearnerProfile({
        language: MANDARIN_PACK.language,
        goalId,
        comfortLevel,
        dailyMinutes,
      });
      if (navigation.canGoBack()) navigation.goBack();
      else navigation.replace('MainTabs');
    } catch {
      Alert.alert(t('onboarding.saveErrorTitle'), t('onboarding.saveErrorBody'));
    } finally {
      setSaving(false);
    }
  }, [comfortLevel, dailyMinutes, goalId, navigation, t]);

  const continueForward = useCallback(() => {
    if (step === 'welcome') setStep('goal');
    else if (step === 'goal') setStep('comfort');
    else if (step === 'comfort') setStep('time');
    else if (step === 'time') setStep('ready');
    else void finish();
  }, [finish, step]);

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const comfortLabel = COMFORT_OPTIONS.find((option) => option.value === comfortLevel);
  const selectedGoal = getMandarinGoal(goalId);
  const primaryTitle = step === 'welcome'
    ? t('onboarding.welcomeCta')
    : step === 'ready'
      ? t(profileExists ? 'onboarding.updateCta' : 'onboarding.startCta')
      : t('onboarding.continue');

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel={t('a11y.goBack')}
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.headerPill}>
          <View style={styles.headerPillInner}>
            <Text style={styles.headerPillText}>
              {t(profileExists ? 'onboarding.editHeader' : 'onboarding.header')}
            </Text>
          </View>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.progressRow}>
        {STEPS.map((item, index) => (
          <View
            key={item}
            style={[styles.progressSegment, index <= stepIndex && styles.progressSegmentActive]}
          />
        ))}
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {step === 'welcome' && (
          <View>
            <Text style={styles.eyebrow}>{t('onboarding.welcomeEyebrow')}</Text>
            <Text style={styles.title}>{t('onboarding.welcomeTitle')}</Text>
            <Text style={styles.body}>{t('onboarding.welcomeBody')}</Text>
            <View style={styles.previewCard}>
              <View style={styles.previewRow}>
                <View style={styles.previewIcon}>
                  <Ionicons name="headset-outline" size={20} color={colors.primary} />
                </View>
                <Text style={styles.previewText}>{t('onboarding.welcomeBulletListen')}</Text>
              </View>
              <View style={styles.previewRow}>
                <View style={styles.previewIcon}>
                  <Ionicons name="grid-outline" size={20} color={colors.primary} />
                </View>
                <Text style={styles.previewText}>{t('onboarding.welcomeBulletBuild')}</Text>
              </View>
              <View style={styles.previewRow}>
                <View style={styles.previewIcon}>
                  <Ionicons name="mic-outline" size={20} color={colors.primary} />
                </View>
                <Text style={styles.previewText}>{t('onboarding.welcomeBulletSpeak')}</Text>
              </View>
            </View>
            <Text style={styles.note}>{t('onboarding.welcomeNote')}</Text>
          </View>
        )}

        {step === 'goal' && (
          <View>
            <Text style={styles.eyebrow}>{t('onboarding.goalEyebrow')}</Text>
            <Text style={styles.title}>{t('onboarding.goalTitle')}</Text>
            <Text style={styles.body}>{t('onboarding.goalBody')}</Text>
            {MANDARIN_GOALS.map((goal) => {
              const selected = goal.id === goalId;
              return (
                <TouchableOpacity
                  key={goal.id}
                  style={[styles.option, selected && styles.optionSelected]}
                  onPress={() => setGoalId(goal.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <View style={[styles.optionIcon, selected && styles.optionIconSelected]}>
                    {selected && <Ionicons name="checkmark" size={16} color={colors.textInverse} />}
                  </View>
                  <View style={styles.optionCopy}>
                    <Text style={styles.optionTitle}>{goal.title}</Text>
                    <Text style={styles.optionDescription}>{goal.description}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            <Text style={[styles.note, { marginTop: spacing.md }]}>
              {t('onboarding.goalNote')}
            </Text>
          </View>
        )}

        {step === 'comfort' && (
          <View>
            <Text style={styles.eyebrow}>{t('onboarding.comfortEyebrow')}</Text>
            <Text style={styles.title}>{t('onboarding.comfortTitle')}</Text>
            <Text style={styles.body}>{t('onboarding.comfortBody')}</Text>
            {COMFORT_OPTIONS.map((option) => {
              const selected = option.value === comfortLevel;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.option, selected && styles.optionSelected]}
                  onPress={() => setComfortLevel(option.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <View style={[styles.optionIcon, selected && styles.optionIconSelected]}>
                    {selected && <Ionicons name="checkmark" size={16} color={colors.textInverse} />}
                  </View>
                  <View style={styles.optionCopy}>
                    <Text style={styles.optionTitle}>{t(option.titleKey)}</Text>
                    <Text style={styles.optionDescription}>{t(option.descriptionKey)}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {step === 'time' && (
          <View>
            <Text style={styles.eyebrow}>{t('onboarding.timeEyebrow')}</Text>
            <Text style={styles.title}>{t('onboarding.timeTitle')}</Text>
            <Text style={styles.body}>{t('onboarding.timeBody')}</Text>
            {TIME_OPTIONS.map((option) => {
              const selected = option.value === dailyMinutes;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.option, selected && styles.optionSelected]}
                  onPress={() => setDailyMinutes(option.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <View style={[styles.optionIcon, selected && styles.optionIconSelected]}>
                    {selected && <Ionicons name="checkmark" size={16} color={colors.textInverse} />}
                  </View>
                  <View style={styles.optionCopy}>
                    <Text style={styles.optionTitle}>{t(option.titleKey)}</Text>
                    <Text style={styles.optionDescription}>{t(option.descriptionKey)}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {step === 'ready' && (
          <View>
            <Text style={styles.eyebrow}>{t('onboarding.readyEyebrow')}</Text>
            <Text style={styles.title}>{t('onboarding.readyTitle')}</Text>
            <Text style={styles.body}>{t('onboarding.readyBody')}</Text>
            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>{t('onboarding.readyLanguageLabel')}</Text>
                <Text style={styles.summaryValue}>{MANDARIN_PACK.displayName}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>{t('onboarding.readyGoalLabel')}</Text>
                <Text style={styles.summaryValue}>{selectedGoal.title}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>{t('onboarding.readyTimeLabel')}</Text>
                <Text style={styles.summaryValue}>
                  {t('onboarding.minutesValue', { count: String(dailyMinutes) })}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>{t('onboarding.readyLevelLabel')}</Text>
                <Text style={styles.summaryValue}>
                  {t(comfortLabel?.titleKey ?? 'onboarding.comfortNewTitle')}
                </Text>
              </View>
            </View>
            <Text style={styles.note}>{t('onboarding.readyNote')}</Text>
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button
          title={primaryTitle}
          onPress={continueForward}
          loading={saving}
          fullWidth
        />
      </View>
    </View>
  );
}
