import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { useTranslation } from '../i18n/TranslationContext';
import { Button } from '../components/Button';
import { AudioButton } from '../components/AudioButton';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  getMandarinAudio,
  getMandarinLesson,
  getMandarinReturnChallenge,
} from '../content/mandarin';
import { SpeakStep } from '../content/lessonTypes';
import { recordLessonAttempt } from '../storage/database';
import {
  MasteryLevel,
  getCapabilityPath,
} from '../services/capabilityEngine';
import { diagnoseBuildAnswer, BuildErrorTag } from '../utils/productionFeedback';
import { SpeakPractice, SpeakRating } from './LessonScreen';

type Props = NativeStackScreenProps<RootStackParamList, 'ReturnCheck'>;

export default function ReturnCheckScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { lessonId, stepId, canDoId, modality } = route.params;
  const lesson = getMandarinLesson(lessonId);
  const challenge = getMandarinReturnChallenge(canDoId);
  const step = lesson?.steps.find((item) => item.id === stepId) ?? null;
  const buildStep = step?.kind === 'build' ? step : null;
  const speakStep = step?.kind === 'speak' ? step : null;
  const targetPhrase =
    lesson && challenge ? lesson.phrases[challenge.targetPhraseKey] ?? null : null;

  const [selected, setSelected] = useState<number[]>([]);
  const [buildChecked, setBuildChecked] = useState(false);
  const [buildWrong, setBuildWrong] = useState(false);
  const [buildRevealed, setBuildRevealed] = useState(false);
  const [buildErrorTag, setBuildErrorTag] = useState<BuildErrorTag | null>(null);
  const [rating, setRating] = useState<SpeakRating | null>(null);
  const [modelRevealed, setModelRevealed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resultLevel, setResultLevel] = useState<MasteryLevel | null>(null);
  const startedAtRef = useRef(Date.now());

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
          backgroundColor: withAlpha(colors.secondary, 0.12),
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm,
          borderRadius: borderRadius.full,
        },
        headerPillText: {
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.bold,
          color: colors.secondary,
        },
        scroll: { flex: 1 },
        content: {
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.lg,
          paddingBottom: spacing.xxl,
        },
        eyebrow: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          letterSpacing: 0.8,
          textTransform: 'uppercase',
          color: colors.secondary,
          marginBottom: spacing.xs,
        },
        title: {
          fontFamily: colors.headingFontFamily,
          fontSize: typography.fontSize.xxl,
          lineHeight: typography.fontSize.xxl * typography.lineHeight.tight,
          fontWeight: typography.fontWeight.medium,
          color: colors.text,
          marginBottom: spacing.sm,
        },
        scenario: {
          padding: spacing.md,
          borderRadius: borderRadius.lg,
          backgroundColor: colors.surfaceVariant,
          marginBottom: spacing.md,
        },
        scenarioLabel: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          letterSpacing: 0.7,
          textTransform: 'uppercase',
          color: colors.textSecondary,
          marginBottom: spacing.xs,
        },
        scenarioText: {
          fontSize: typography.fontSize.md,
          lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
          color: colors.text,
        },
        prompt: {
          fontSize: typography.fontSize.lg,
          lineHeight: typography.fontSize.lg * typography.lineHeight.normal,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text,
          marginBottom: spacing.xs,
        },
        tip: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
          marginBottom: spacing.lg,
        },
        answerArea: {
          minHeight: 64,
          borderRadius: borderRadius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          padding: spacing.sm,
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.xs,
          marginBottom: spacing.md,
        },
        placeholder: {
          fontSize: typography.fontSize.sm,
          color: colors.textSecondary,
          padding: spacing.xs,
        },
        chip: {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
          borderRadius: borderRadius.md,
          backgroundColor: colors.surfaceVariant,
        },
        chipSelected: {
          backgroundColor: withAlpha(colors.primary, 0.12),
        },
        chipText: {
          fontSize: typography.fontSize.md,
          color: colors.text,
          fontWeight: typography.fontWeight.semibold,
        },
        chipDisabled: { opacity: 0.35 },
        bank: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.xs,
          marginBottom: spacing.md,
        },
        feedback: {
          borderRadius: borderRadius.lg,
          padding: spacing.md,
          marginBottom: spacing.md,
        },
        feedbackSuccess: { backgroundColor: withAlpha(colors.success, 0.1) },
        feedbackWarn: { backgroundColor: withAlpha(colors.warning, 0.12) },
        feedbackTitle: {
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.bold,
          color: colors.text,
          marginBottom: spacing.xs,
        },
        feedbackBody: {
          fontSize: typography.fontSize.sm,
          lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
          color: colors.textSecondary,
        },
        helperButton: {
          alignSelf: 'flex-start',
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.md,
          borderRadius: borderRadius.full,
          backgroundColor: colors.surfaceVariant,
          marginBottom: spacing.sm,
        },
        helperButtonText: {
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.semibold,
          color: colors.textSecondary,
        },
        footer: {
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.background,
        },
        resultLabel: {
          alignSelf: 'flex-start',
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
          borderRadius: borderRadius.full,
          backgroundColor: withAlpha(colors.secondary, 0.12),
          marginBottom: spacing.md,
        },
        resultLabelText: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          color: colors.secondary,
        },
      }),
    [colors, insets.top]
  );

  const built = buildStep
    ? selected.map((index) => buildStep.tokens[index]).join('')
    : '';
  const buildCorrect = Boolean(buildStep && built === buildStep.answer);
  const buildReady = Boolean(buildStep && (buildRevealed || (buildChecked && buildCorrect)));
  const canSubmit =
    modality === 'writing'
      ? buildReady
      : modality === 'speaking'
        ? rating !== null
        : false;

  const submit = useCallback(async () => {
    if (!lesson || !challenge || !step || !targetPhrase || !canSubmit) return;
    let correct = false;
    let usedSupport = false;
    let response: string | null = null;
    let feedback: string | null = null;
    let capability = '';
    let format = '';

    if (modality === 'writing' && buildStep) {
      correct = true;
      usedSupport = buildWrong || buildRevealed;
      response = built;
      capability = buildStep.capability;
      format = 'build';
      feedback = buildRevealed
        ? `${buildStep.explanation}\n[return:revealed]`
        : buildWrong
          ? `${buildStep.explanation}\n[return:retry]`
          : buildStep.explanation;
    } else if (modality === 'speaking' && speakStep && rating) {
      correct = rating !== 'not_yet';
      usedSupport = rating !== 'independent';
      response = `self:${rating}`;
      feedback = `Return check self-check: ${rating}`;
      capability = speakStep.capability;
      format = 'speak';
    } else {
      return;
    }

    setSaving(true);
    try {
      await recordLessonAttempt({
        sessionId: `return-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        lessonId: lesson.id,
        stepId: step.id,
        itemKey: targetPhrase.key,
        capability,
        format,
        correct,
        usedSupport,
        response,
        feedback,
        durationMs: Date.now() - startedAtRef.current,
      });
      const path = await getCapabilityPath();
      const nextCanDo = path.goals
        .flatMap((goal) => goal.canDos)
        .find((canDo) => canDo.canDoId === canDoId);
      const nextModality = nextCanDo?.modalities.find(
        (item) => item.modality === modality
      );
      setResultLevel(
        nextModality?.level ?? (correct && !usedSupport ? 'independent' : correct ? 'with_support' : 'seen')
      );
    } catch {
      Alert.alert(t('lesson.saveErrorTitle'), t('lesson.saveErrorBody'));
    } finally {
      setSaving(false);
    }
  }, [
    buildRevealed,
    buildStep,
    buildWrong,
    built,
    canDoId,
    canSubmit,
    challenge,
    lesson,
    modality,
    rating,
    speakStep,
    step,
    t,
    targetPhrase,
  ]);

  const goBack = () => navigation.goBack();

  const header = (
    <View style={styles.header}>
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
          <Text style={styles.headerPillText}>{t('returnCheck.header')}</Text>
        </View>
      </View>
      <View style={styles.headerSpacer} />
    </View>
  );

  if (!lesson || !challenge || !step || !targetPhrase) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.content}>
          <Text style={styles.title}>{t('returnCheck.unavailable')}</Text>
          <Button title={t('returnCheck.backToToday')} onPress={goBack} fullWidth />
        </View>
      </View>
    );
  }

  if (resultLevel) {
    const body =
      resultLevel === 'maintained'
        ? t('returnCheck.maintainedBody')
        : resultLevel === 'with_support'
          ? t('returnCheck.withSupportBody')
          : resultLevel === 'independent'
            ? t('returnCheck.independentBody')
            : t('returnCheck.needsPracticeBody');
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.content}>
          <Text style={styles.eyebrow}>{t('returnCheck.doneEyebrow')}</Text>
          <Text style={styles.title}>{t('returnCheck.doneTitle')}</Text>
          <View style={styles.resultLabel}>
            <Text style={styles.resultLabelText}>
              {t(`progress.level.${resultLevel}`)}
            </Text>
          </View>
          <Text style={styles.scenarioText}>{body}</Text>
        </View>
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Button title={t('returnCheck.backToToday')} onPress={goBack} fullWidth />
        </View>
      </View>
    );
  }

  const speakReturnStep: SpeakStep | null =
    speakStep && challenge
      ? {
          ...speakStep,
          scenario: challenge.scenario,
          prompt: challenge.prompt,
          tip: challenge.tip,
          targetPhraseKey: challenge.targetPhraseKey,
          itemKey: challenge.targetPhraseKey,
        }
      : null;

  return (
    <View style={styles.container}>
      {header}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>{t('returnCheck.eyebrow')}</Text>
        <Text style={styles.title}>
          {lesson.canDos.find((item) => item.id === canDoId)?.title ?? lesson.title}
        </Text>

        {modality === 'writing' && buildStep ? (
          <>
            <View style={styles.scenario}>
              <Text style={styles.scenarioLabel}>{t('lesson.situation')}</Text>
              <Text style={styles.scenarioText}>{challenge.scenario}</Text>
            </View>
            <Text style={styles.prompt}>{challenge.prompt}</Text>
            <Text style={styles.tip}>{challenge.tip}</Text>

            <View style={styles.answerArea}>
              {selected.length === 0 ? (
                <Text style={styles.placeholder}>{t('lesson.buildPlaceholder')}</Text>
              ) : (
                selected.map((tokenIndex, position) => (
                  <Pressable
                    key={`${tokenIndex}-${position}`}
                    style={[styles.chip, styles.chipSelected]}
                    disabled={buildChecked || buildRevealed}
                    onPress={() => {
                      setSelected((previous) => previous.filter((_, index) => index !== position));
                      setBuildChecked(false);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.chipText}>{buildStep.tokens[tokenIndex]}</Text>
                  </Pressable>
                ))
              )}
            </View>
            <View style={styles.bank}>
              {buildStep.tokens.map((token, index) => {
                const used = selected.includes(index);
                return (
                  <Pressable
                    key={`${token}-${index}`}
                    style={[styles.chip, used && styles.chipDisabled]}
                    disabled={used || buildChecked || buildRevealed}
                    onPress={() => {
                      setSelected((previous) => [...previous, index]);
                      setBuildChecked(false);
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.chipText}>{token}</Text>
                  </Pressable>
                );
              })}
            </View>
            {!buildChecked && !buildRevealed && (
              <Button
                title={t('lesson.check')}
                variant="secondary"
                disabled={selected.length === 0}
                onPress={() => {
                  const wrong = built !== buildStep.answer;
                  setBuildChecked(true);
                  if (wrong) {
                    setBuildWrong(true);
                    setBuildErrorTag(diagnoseBuildAnswer(built, buildStep.answer));
                  }
                }}
                fullWidth
              />
            )}
            {buildChecked && !buildRevealed && buildCorrect && (
              <View style={[styles.feedback, styles.feedbackSuccess]}>
                <Text style={styles.feedbackTitle}>{t('lesson.buildCorrectTitle')}</Text>
                <Text style={styles.feedbackBody}>{buildStep.explanation}</Text>
              </View>
            )}
            {buildChecked && !buildRevealed && !buildCorrect && (
              <>
                <View style={[styles.feedback, styles.feedbackWarn]}>
                  <Text style={styles.feedbackTitle}>{t('lesson.buildWrongTitle')}</Text>
                  <Text style={styles.feedbackBody}>{t('lesson.buildWrongBody')}</Text>
                  {buildErrorTag && (
                    <Text style={[styles.feedbackBody, { marginTop: spacing.xs }]}>
                      {t(`lesson.buildHint.${buildErrorTag}`)}
                    </Text>
                  )}
                </View>
                <Pressable
                  style={styles.helperButton}
                  onPress={() => {
                    setBuildRevealed(true);
                    setBuildWrong(true);
                    setBuildChecked(true);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.helperButtonText}>{t('lesson.showAnswer')}</Text>
                </Pressable>
              </>
            )}
            {buildRevealed && (
              <View style={[styles.feedback, styles.feedbackWarn]}>
                <Text style={styles.feedbackTitle}>{t('lesson.answerShownTitle')}</Text>
                <Text style={styles.feedbackBody}>{buildStep.explanation}</Text>
              </View>
            )}
            {buildChecked && !buildCorrect && !buildRevealed && (
              <Pressable
                style={styles.helperButton}
                onPress={() => setBuildChecked(false)}
                accessibilityRole="button"
              >
                <Text style={styles.helperButtonText}>{t('lesson.keepBuilding')}</Text>
              </Pressable>
            )}
            {buildStep.audioKey && buildReady && (
              <View style={{ marginTop: spacing.sm }}>
                <AudioButton
                  source={getMandarinAudio(buildStep.audioKey)}
                  label={t('lesson.hearSentence')}
                />
              </View>
            )}
          </>
        ) : null}

        {modality === 'speaking' && speakReturnStep ? (
          <SpeakPractice
            step={speakReturnStep}
            lesson={lesson}
            modelRevealed={modelRevealed}
            onRevealModel={() => setModelRevealed(true)}
            rating={rating}
            onRatingChange={setRating}
            onRetry={() => {
              setRating(null);
              setModelRevealed(false);
            }}
          />
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button
          title={t('returnCheck.complete')}
          onPress={() => void submit()}
          disabled={!canSubmit}
          loading={saving}
          fullWidth
        />
      </View>
    </View>
  );
}
