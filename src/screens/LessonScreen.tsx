import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { useTranslation } from '../i18n/TranslationContext';
import { Button } from '../components/Button';
import { AudioButton } from '../components/AudioButton';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  BuildStep,
  ChoiceStep,
  DialogueStep,
  LessonDefinition,
  LessonPhrase,
  LessonStep,
  LessonStepResult,
  MissionStep,
  NoticeStep,
  SpeakStep,
  getLessonSteps,
} from '../content/lessonTypes';
import {
  MANDARIN_CAFE_LESSON,
  getMandarinAudio,
  getMandarinLesson,
} from '../content/mandarin';
import { LearnerProfile } from '../models/learning';
import {
  getLearnerProfile,
  recordLessonAttempt,
  startLessonSession,
} from '../storage/database';
import { completeMandarinLesson } from '../services/mandarinPack';
import {
  BuildErrorTag,
  diagnoseBuildAnswer,
  diagnoseTypedAnswer,
} from '../utils/productionFeedback';

type Props = NativeStackScreenProps<RootStackParamList, 'Lesson'>;

export type SpeakRating = 'independent' | 'support' | 'not_yet';

function createSessionId(): string {
  return `lesson-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function PhraseRow({ phrase }: { phrase: LessonPhrase }) {
  const { colors } = useTheme();
  const styles = useMemo(() => StyleSheet.create({
    row: {
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      marginBottom: spacing.sm,
    },
    top: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginBottom: spacing.xs,
    },
    hanzi: {
      flex: 1,
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      lineHeight: typography.fontSize.xl * typography.lineHeight.normal,
    },
    pinyin: {
      fontSize: typography.fontSize.sm,
      color: colors.primary,
      fontWeight: typography.fontWeight.semibold,
      marginBottom: 3,
    },
    english: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    note: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      lineHeight: typography.fontSize.xs * typography.lineHeight.relaxed,
      marginTop: spacing.sm,
    },
  }), [colors]);

  return (
    <View style={styles.row}>
      <View style={styles.top}>
        <Text style={styles.hanzi}>{phrase.hanzi}</Text>
        <AudioButton
          source={getMandarinAudio(phrase.audioKey)}
          compact
          label={phrase.hanzi}
        />
      </View>
      <Text style={styles.pinyin}>{phrase.pinyin}</Text>
      <Text style={styles.english}>{phrase.english}</Text>
      {phrase.note && <Text style={styles.note}>{phrase.note}</Text>}
    </View>
  );
}

function MissionView({ step }: { step: MissionStep }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useMemo(() => StyleSheet.create({
    body: {
      fontSize: typography.fontSize.lg,
      lineHeight: typography.fontSize.lg * typography.lineHeight.relaxed,
      color: colors.text,
      marginBottom: spacing.lg,
    },
    bullet: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    bulletText: {
      flex: 1,
      fontSize: typography.fontSize.md,
      color: colors.textSecondary,
      lineHeight: typography.fontSize.md * typography.lineHeight.normal,
    },
  }), [colors]);

  return (
    <View>
      <Text style={styles.body}>{step.body}</Text>
      {step.bullets.map((bullet) => (
        <View key={bullet} style={styles.bullet}>
          <Ionicons name="checkmark-circle-outline" size={20} color={colors.primary} />
          <Text style={styles.bulletText}>{bullet}</Text>
        </View>
      ))}
      <Text style={{ color: colors.textSecondary, fontSize: typography.fontSize.xs, marginTop: spacing.lg }}>
        {t('lesson.missionHint')}
      </Text>
    </View>
  );
}

function DialogueView({
  step,
  lesson,
  initiallyShowText,
}: {
  step: DialogueStep;
  lesson: LessonDefinition;
  initiallyShowText: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [showText, setShowText] = useState(initiallyShowText);

  const styles = useMemo(() => StyleSheet.create({
    scene: {
      fontSize: typography.fontSize.md,
      lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
      color: colors.text,
      marginBottom: spacing.sm,
    },
    instruction: {
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
    turn: {
      marginBottom: spacing.md,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    turnYou: {
      backgroundColor: withAlpha(colors.primary, 0.07),
      borderColor: withAlpha(colors.primary, 0.3),
    },
    speakerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    speaker: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: colors.textSecondary,
    },
    speakerYou: { color: colors.primary },
    hanzi: {
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      lineHeight: typography.fontSize.xl * typography.lineHeight.normal,
    },
    pinyin: {
      fontSize: typography.fontSize.sm,
      color: colors.primary,
      fontWeight: typography.fontWeight.semibold,
      marginTop: 3,
    },
    english: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
      marginTop: 3,
    },
    toggle: {
      alignSelf: 'flex-start',
      marginTop: spacing.xs,
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.sm,
      borderRadius: borderRadius.full,
      backgroundColor: colors.surfaceVariant,
    },
    toggleText: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      color: colors.textSecondary,
    },
  }), [colors]);

  return (
    <View>
      <Text style={styles.scene}>{step.scene}</Text>
      {step.instruction && <Text style={styles.instruction}>{step.instruction}</Text>}
      {step.lines.map((line, index) => {
        const phrase = lesson.phrases[line.phraseKey];
        if (!phrase) return null;
        const isYou = line.role === 'you';
        return (
          <View key={`${step.id}-${index}`} style={[styles.turn, isYou && styles.turnYou]}>
            <View style={styles.speakerRow}>
              <Text style={[styles.speaker, isYou && styles.speakerYou]}>
                {isYou
                  ? t('lesson.you')
                  : t(lesson.roles?.themKey ?? 'lesson.cafeWorker')}
              </Text>
              <AudioButton
                source={getMandarinAudio(phrase.audioKey)}
                compact
                label={phrase.hanzi}
              />
            </View>
            <Text style={styles.hanzi}>{phrase.hanzi}</Text>
            {showText && (
              <>
                <Text style={styles.pinyin}>{phrase.pinyin}</Text>
                <Text style={styles.english}>{phrase.english}</Text>
              </>
            )}
          </View>
        );
      })}
      <Pressable
        style={styles.toggle}
        onPress={() => setShowText((visible) => !visible)}
        accessibilityRole="button"
      >
        <Text style={styles.toggleText}>
          {showText ? t('lesson.hideText') : t('lesson.showText')}
        </Text>
      </Pressable>
    </View>
  );
}

function NoticeView({ step, lesson }: { step: NoticeStep; lesson: LessonDefinition }) {
  const { colors } = useTheme();
  const styles = useMemo(() => StyleSheet.create({
    intro: {
      fontSize: typography.fontSize.md,
      lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
      color: colors.text,
      marginBottom: spacing.lg,
    },
    pattern: {
      padding: spacing.lg,
      borderRadius: borderRadius.xl,
      backgroundColor: withAlpha(colors.primary, 0.09),
      borderWidth: 1,
      borderColor: withAlpha(colors.primary, 0.25),
      marginBottom: spacing.lg,
    },
    formula: {
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    meaning: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
      marginBottom: spacing.sm,
    },
    example: {
      fontSize: typography.fontSize.lg,
      fontWeight: typography.fontWeight.semibold,
      color: colors.primary,
      marginTop: spacing.xs,
    },
    note: {
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.relaxed,
      color: colors.textSecondary,
      marginBottom: spacing.lg,
    },
  }), [colors]);

  return (
    <View>
      <Text style={styles.intro}>{step.intro}</Text>
      {step.pattern && (
        <View style={styles.pattern}>
          <Text style={styles.formula}>{step.pattern.formula}</Text>
          <Text style={styles.meaning}>{step.pattern.meaning}</Text>
          {step.pattern.examples.map((example) => (
            <Text key={example} style={styles.example}>{example}</Text>
          ))}
        </View>
      )}
      {step.phraseKeys.map((key) => {
        const phrase = lesson.phrases[key];
        return phrase ? <PhraseRow key={key} phrase={phrase} /> : null;
      })}
      {step.note && <Text style={styles.note}>{step.note}</Text>}
    </View>
  );
}

export function SpeakPractice({
  step,
  lesson,
  modelRevealed,
  onRevealModel,
  rating,
  onRatingChange,
  onRetry,
}: {
  step: SpeakStep;
  lesson: LessonDefinition;
  modelRevealed: boolean;
  onRevealModel: () => void;
  rating: SpeakRating | null;
  onRatingChange: (rating: SpeakRating) => void;
  onRetry?: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);
  const [feedbackSkipped, setFeedbackSkipped] = useState(false);
  const recordingRef = useRef(false);
  const target = lesson.phrases[step.targetPhraseKey];

  useEffect(() => {
    setFeedbackSkipped(false);
  }, [rating, step.id]);

  useEffect(() => {
    recordingRef.current = isRecording;
  }, [isRecording]);

  useEffect(
    () => () => {
      if (recordingRef.current) {
        void recorder
          .stop()
          .then(() =>
            setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true })
          )
          .catch(() => {});
      }
    },
    [recorder]
  );

  const styles = useMemo(() => StyleSheet.create({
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
      marginBottom: spacing.md,
    },
    modelCard: {
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      backgroundColor: withAlpha(colors.primary, 0.08),
      borderWidth: 1,
      borderColor: withAlpha(colors.primary, 0.3),
      marginBottom: spacing.md,
    },
    modelHanzi: {
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
    },
    modelPinyin: {
      fontSize: typography.fontSize.md,
      color: colors.primary,
      fontWeight: typography.fontWeight.semibold,
      marginTop: 3,
    },
    modelEnglish: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
      marginTop: 3,
    },
    recordRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.sm,
      flexWrap: 'wrap',
    },
    recordButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.full,
      backgroundColor: isRecording ? colors.again : colors.primary,
    },
    recordButtonText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.bold,
      color: colors.textInverse,
    },
    recordHint: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      marginBottom: spacing.md,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
    },
    error: {
      fontSize: typography.fontSize.xs,
      color: colors.danger,
      marginBottom: spacing.sm,
    },
    selfCheckLabel: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.7,
      textTransform: 'uppercase',
      color: colors.textSecondary,
      marginBottom: spacing.xs,
    },
    ratingOption: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.sm,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      marginBottom: spacing.xs,
    },
    ratingOptionSelected: {
      borderColor: colors.primary,
      backgroundColor: withAlpha(colors.primary, 0.08),
    },
    ratingOptionDisabled: { opacity: 0.5 },
    ratingDot: {
      width: 17,
      height: 17,
      borderRadius: borderRadius.full,
      borderWidth: 1.5,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ratingDotSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    ratingText: {
      flex: 1,
      fontSize: typography.fontSize.sm,
      color: colors.text,
      fontWeight: typography.fontWeight.medium,
    },
    speechFeedback: {
      marginTop: spacing.md,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: withAlpha(colors.secondary, 0.25),
      backgroundColor: withAlpha(colors.secondary, 0.08),
    },
    speechBeta: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.6,
      color: colors.secondary,
      marginBottom: spacing.xs,
    },
    speechTitle: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    speechBody: {
      fontSize: typography.fontSize.xs,
      lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
      color: colors.textSecondary,
      marginBottom: spacing.xs,
    },
    speechActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
      marginTop: spacing.sm,
    },
    speechAction: { paddingVertical: spacing.xs },
    speechActionText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      color: colors.primary,
    },
  }), [colors, isRecording]);

  if (!target) return null;

  const toggleRecording = async () => {
    if (isRecording) {
      try {
        await recorder.stop();
        setRecordingUri(recorder.uri);
        setIsRecording(false);
        setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      } catch {
        setRecordingError(t('lesson.recordingError'));
        setIsRecording(false);
      }
      return;
    }

    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setRecordingError(t('lesson.micPermission'));
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordingUri(null);
      setRecordingError(null);
      setIsRecording(true);
    } catch {
      setRecordingError(t('lesson.recordingError'));
      setIsRecording(false);
    }
  };

  const selfCheckDisabled = !modelRevealed ? false : rating === 'independent';
  const speechFeedbackKey =
    rating === 'support' ? 'support' : rating === 'not_yet' ? 'notYet' : 'independent';

  return (
    <View>
      <View style={styles.scenario}>
        <Text style={styles.scenarioLabel}>{t('lesson.situation')}</Text>
        <Text style={styles.scenarioText}>{step.scenario}</Text>
      </View>
      <Text style={styles.prompt}>{step.prompt}</Text>
      {step.tip && <Text style={styles.recordHint}>{step.tip}</Text>}

      {!modelRevealed ? (
        <View style={{ marginBottom: spacing.md }}>
          <Button
            title={t('lesson.hearModel')}
            variant="secondary"
            onPress={onRevealModel}
            fullWidth
          />
        </View>
      ) : (
        <View style={styles.modelCard}>
          <Text style={styles.modelHanzi}>{target.hanzi}</Text>
          <Text style={styles.modelPinyin}>{target.pinyin}</Text>
          <Text style={styles.modelEnglish}>{target.english}</Text>
          <View style={{ marginTop: spacing.sm }}>
            <AudioButton source={getMandarinAudio(target.audioKey)} label={t('lesson.playModel')} />
          </View>
        </View>
      )}

      <View style={styles.recordRow}>
        <Pressable
          style={styles.recordButton}
          onPress={toggleRecording}
          accessibilityRole="button"
          accessibilityLabel={isRecording ? t('lesson.stopRecording') : t('lesson.record')}
        >
          <Ionicons name={isRecording ? 'stop' : 'mic'} size={16} color={colors.textInverse} />
          <Text style={styles.recordButtonText}>
            {isRecording ? t('lesson.stopRecording') : t('lesson.record')}
          </Text>
        </Pressable>
        {recordingUri && (
          <>
            <AudioButton source={{ uri: recordingUri }} compact label={t('lesson.playRecording')} />
            <Text style={styles.recordHint}>{t('lesson.playRecording')}</Text>
          </>
        )}
      </View>
      <Text style={styles.recordHint}>{t('lesson.recordHint')}</Text>
      {recordingError && <Text style={styles.error}>{recordingError}</Text>}

      <Text style={styles.selfCheckLabel}>{t('lesson.selfCheckLabel')}</Text>
      {([
        ['independent', 'lesson.selfCheckIndependent'],
        ['support', 'lesson.selfCheckSupport'],
        ['not_yet', 'lesson.selfCheckNotYet'],
      ] as const).map(([value, labelKey]) => {
        const selected = rating === value;
        const disabled = value === 'independent' && modelRevealed;
        return (
          <Pressable
            key={value}
            style={[
              styles.ratingOption,
              selected && styles.ratingOptionSelected,
              disabled && styles.ratingOptionDisabled,
            ]}
            disabled={disabled}
            onPress={() => onRatingChange(value)}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
          >
            <View style={[styles.ratingDot, selected && styles.ratingDotSelected]}>
              {selected && <Ionicons name="checkmark" size={11} color={colors.textInverse} />}
            </View>
            <Text style={styles.ratingText}>{t(labelKey)}</Text>
          </Pressable>
        );
      })}
      {modelRevealed && (
        <Text style={{ fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: spacing.xs }}>
          {t('lesson.modelUsedNote')}
        </Text>
      )}
      {rating && !feedbackSkipped && (
        <View style={styles.speechFeedback}>
          <Text style={styles.speechBeta}>{t('speechFeedback.beta')}</Text>
          <Text style={styles.speechTitle}>
            {t(`speechFeedback.${speechFeedbackKey}Title`)}
          </Text>
          <Text style={styles.speechBody}>
            {t(`speechFeedback.${speechFeedbackKey}Body`)}
          </Text>
          <Text style={styles.speechBody}>
            {t('speechFeedback.focus', {
              tip: step.speechTip ?? target.pinyin,
            })}
          </Text>
          <Text style={styles.speechBody}>{t('speechFeedback.disclaimer')}</Text>
          <View style={styles.speechActions}>
            {onRetry && (
              <Pressable
                style={styles.speechAction}
                onPress={() => {
                  setRecordingUri(null);
                  onRetry();
                }}
                accessibilityRole="button"
              >
                <Text style={styles.speechActionText}>{t('speechFeedback.retry')}</Text>
              </Pressable>
            )}
            <Pressable
              style={styles.speechAction}
              onPress={() => setFeedbackSkipped(true)}
              accessibilityRole="button"
            >
              <Text style={styles.speechActionText}>{t('speechFeedback.skip')}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

export default function LessonScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<LearnerProfile | null>(null);
  const [lesson, setLesson] = useState<LessonDefinition | null>(null);
  const [steps, setSteps] = useState<LessonStep[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [sessionId, setSessionId] = useState('');
  const [sessionMinutes, setSessionMinutes] = useState(10);
  const [completion, setCompletion] = useState<{
    outcomes: Awaited<ReturnType<typeof completeMandarinLesson>>['outcomes'];
    outcome: 'independent' | 'with_support' | 'not_yet';
    scheduledCount: number;
  } | null>(null);

  const [choiceWrongIndexes, setChoiceWrongIndexes] = useState<number[]>([]);
  const [choiceSolved, setChoiceSolved] = useState(false);
  const [choiceRevealed, setChoiceRevealed] = useState(false);
  const [buildSelected, setBuildSelected] = useState<number[]>([]);
  const [buildWrong, setBuildWrong] = useState(false);
  const [buildRevealed, setBuildRevealed] = useState(false);
  const [buildChecked, setBuildChecked] = useState(false);
  const [buildErrorTag, setBuildErrorTag] = useState<BuildErrorTag | null>(null);
  const [productionMode, setProductionMode] = useState<'tiles' | 'typed' | 'cloze'>('tiles');
  const [typedAnswer, setTypedAnswer] = useState('');
  const [speakRating, setSpeakRating] = useState<SpeakRating | null>(null);
  const [modelRevealed, setModelRevealed] = useState(false);

  const startedAtRef = useRef(Date.now());
  const startedRef = useRef(false);
  const recordedStepIdsRef = useRef<Set<string>>(new Set());
  const resultsRef = useRef<Record<string, LessonStepResult>>({});
  const stepStartedAtRef = useRef(Date.now());

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const resetInteraction = useCallback(() => {
    setChoiceWrongIndexes([]);
    setChoiceSolved(false);
    setChoiceRevealed(false);
    setBuildSelected([]);
    setBuildWrong(false);
    setBuildRevealed(false);
    setBuildChecked(false);
    setBuildErrorTag(null);
    setProductionMode('tiles');
    setTypedAnswer('');
    setSpeakRating(null);
    setModelRevealed(false);
    stepStartedAtRef.current = Date.now();
  }, []);

  const loadLesson = useCallback(async () => {
    const lessonId = route.params?.lessonId ?? MANDARIN_CAFE_LESSON.id;
    const found = getMandarinLesson(lessonId);
    if (!found) {
      setPhase('error');
      return;
    }
    setPhase('loading');
    try {
      const learner = await getLearnerProfile();
      const requestedMinutes = route.params?.quick
        ? Math.min(learner?.dailyMinutes ?? 10, 5)
        : learner?.dailyMinutes ?? 10;
      const includedSteps = getLessonSteps(found, requestedMinutes);
      const id = createSessionId();
      const startedAt = new Date().toISOString();
      await startLessonSession({
        id,
        lessonId: found.id,
        stepsTotal: includedSteps.length,
        startedAt,
      });
      startedAtRef.current = Date.now();
      stepStartedAtRef.current = Date.now();
      recordedStepIdsRef.current = new Set();
      resultsRef.current = {};
      setProfile(learner);
      setLesson(found);
      setSteps(includedSteps);
      setStepIndex(0);
      setSessionId(id);
      setSessionMinutes(requestedMinutes);
      setCompletion(null);
      resetInteraction();
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }, [resetInteraction, route.params]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void loadLesson();
  }, [loadLesson]);

  const currentStep = steps[stepIndex];

  const stepResult = useMemo<LessonStepResult | null>(() => {
    if (!currentStep || !lesson) return null;
    if (currentStep.kind === 'choice') {
      if (!(choiceSolved || choiceRevealed)) return null;
      const firstTry = choiceWrongIndexes.length === 0 && !choiceRevealed;
      return {
        correct: true,
        usedSupport: !firstTry,
        evidence: firstTry
          ? 'Caught the meaning on the first listen.'
          : choiceRevealed
            ? 'Worked out the meaning with the answer shown.'
            : 'Worked out the meaning after a retry.',
        response: currentStep.options[currentStep.correctIndex],
        feedback: currentStep.explanation,
      };
    }
    if (currentStep.kind === 'build') {
      const expected =
        productionMode === 'cloze' && currentStep.cloze
          ? currentStep.cloze.answer
          : currentStep.answer;
      const submitted = buildRevealed
        ? expected
        : productionMode === 'tiles'
          ? buildSelected.map((tokenIndex) => currentStep.tokens[tokenIndex]).join('')
          : typedAnswer;
      const isCorrect =
        productionMode === 'tiles'
          ? submitted === expected
          : diagnoseTypedAnswer(submitted, expected) === null;
      if (!(buildRevealed || (buildChecked && isCorrect))) return null;
      const firstTry = buildChecked && isCorrect && !buildWrong && !buildRevealed;
      const action =
        productionMode === 'typed'
          ? `Typed ${currentStep.answer}`
          : productionMode === 'cloze'
            ? `Filled in ${currentStep.answer}`
            : `Built ${currentStep.answer}`;
      return {
        correct: true,
        usedSupport: !firstTry,
        evidence: buildRevealed
          ? `${action} with the answer shown.`
          : firstTry
            ? `${action} on the first try.`
            : `${action} after a retry.`,
        response: submitted,
        feedback: buildErrorTag
          ? `${currentStep.explanation}\n[error:${buildErrorTag}]`
          : currentStep.explanation,
      };
    }
    if (currentStep.kind === 'speak') {
      const target = lesson.phrases[currentStep.targetPhraseKey];
      if (!speakRating || !target) return null;
      if (speakRating === 'independent') {
        return {
          correct: true,
          usedSupport: false,
          evidence: `Said ${target.hanzi} on my own.`,
          response: 'self:independent',
          feedback: 'Self-check: on my own',
        };
      }
      if (speakRating === 'support') {
        return {
          correct: true,
          usedSupport: true,
          evidence: `Used the model for ${target.hanzi}.`,
          response: 'self:support',
          feedback: 'Self-check: used the model',
        };
      }
      return {
        correct: false,
        usedSupport: true,
        evidence: `Not yet: ${target.hanzi} needs another try.`,
        response: 'self:not_yet',
        feedback: 'Self-check: not yet',
      };
    }
    return null;
  }, [
    buildChecked,
    buildErrorTag,
    buildRevealed,
    buildSelected,
    buildWrong,
    productionMode,
    choiceRevealed,
    choiceSolved,
    choiceWrongIndexes,
    currentStep,
    lesson,
    speakRating,
    typedAnswer,
  ]);

  const isScoredStep =
    currentStep?.kind === 'choice' ||
    currentStep?.kind === 'build' ||
    currentStep?.kind === 'speak';
  const canContinue = !saving && (!isScoredStep || stepResult !== null);

  const advance = useCallback(() => {
    resetInteraction();
    setStepIndex((index) => index + 1);
  }, [resetInteraction]);

  const finishLesson = useCallback(async () => {
    if (!lesson) return;
    setSaving(true);
    try {
      const result = await completeMandarinLesson({
        sessionId,
        lessonId: lesson.id,
        startedAtMs: startedAtRef.current,
        results: resultsRef.current,
        dailyMinutes: sessionMinutes,
      });
      setCompletion(result);
    } catch {
      Alert.alert(t('lesson.saveErrorTitle'), t('lesson.saveErrorBody'));
    } finally {
      setSaving(false);
    }
  }, [lesson, sessionId, sessionMinutes, t]);

  const handleContinue = useCallback(async () => {
    if (!currentStep || saving) return;
    if (!canContinue) return;

    if (isScoredStep && stepResult) {
      resultsRef.current[currentStep.id] = stepResult;
      if (!recordedStepIdsRef.current.has(currentStep.id)) {
        setSaving(true);
        try {
          await recordLessonAttempt({
            sessionId,
            lessonId: lesson!.id,
            stepId: currentStep.id,
            itemKey:
              currentStep.kind === 'build' || currentStep.kind === 'speak'
                ? currentStep.itemKey
                : null,
            capability: currentStep.capability,
            format:
              currentStep.kind === 'build'
                ? productionMode === 'typed'
                  ? 'typed'
                  : productionMode === 'cloze'
                    ? 'cloze'
                    : 'build'
                : currentStep.kind,
            correct: stepResult.correct,
            usedSupport: stepResult.usedSupport,
            response: stepResult.response ?? null,
            feedback: stepResult.feedback ?? null,
            durationMs: Date.now() - stepStartedAtRef.current,
          });
          recordedStepIdsRef.current.add(currentStep.id);
        } catch {
          setSaving(false);
          Alert.alert(t('lesson.saveErrorTitle'), t('lesson.saveErrorBody'));
          return;
        }
        setSaving(false);
      }
    }

    if (stepIndex >= steps.length - 1) {
      await finishLesson();
    } else {
      advance();
    }
  }, [
    advance,
    canContinue,
    currentStep,
    finishLesson,
    isScoredStep,
    lesson,
    productionMode,
    saving,
    sessionId,
    stepIndex,
    stepResult,
    steps.length,
    t,
  ]);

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
    headerPill: { flex: 1, alignItems: 'center', paddingHorizontal: spacing.sm },
    headerPillInner: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.full,
      backgroundColor: withAlpha(colors.primary, 0.12),
      maxWidth: '100%',
    },
    headerPillText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.bold,
      color: colors.primary,
    },
    headerSpacer: { width: 44 },
    progressWrap: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
    progressTrack: {
      height: 6,
      borderRadius: borderRadius.full,
      backgroundColor: colors.border,
      overflow: 'hidden',
      marginBottom: spacing.xs,
    },
    progressFill: {
      height: '100%',
      borderRadius: borderRadius.full,
      backgroundColor: colors.primary,
    },
    progressText: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      color: colors.textSecondary,
      textAlign: 'right',
    },
    stepScroll: { flex: 1 },
    stepContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xxl,
    },
    eyebrow: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 1,
      textTransform: 'uppercase',
      color: colors.primary,
      marginBottom: spacing.sm,
    },
    title: {
      fontFamily: colors.headingFontFamily,
      fontSize: typography.fontSize.xxl,
      lineHeight: typography.fontSize.xxl * typography.lineHeight.tight,
      fontWeight: typography.fontWeight.medium,
      color: colors.text,
      marginBottom: spacing.md,
    },
    prompt: {
      fontSize: typography.fontSize.lg,
      lineHeight: typography.fontSize.lg * typography.lineHeight.normal,
      color: colors.text,
      marginBottom: spacing.lg,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      marginBottom: spacing.sm,
    },
    optionCorrect: {
      borderColor: colors.success,
      backgroundColor: withAlpha(colors.success, 0.1),
    },
    optionWrong: {
      borderColor: colors.again,
      backgroundColor: withAlpha(colors.again, 0.08),
    },
    optionMuted: { opacity: 0.55 },
    optionText: {
      flex: 1,
      fontSize: typography.fontSize.md,
      fontWeight: typography.fontWeight.medium,
      color: colors.text,
      lineHeight: typography.fontSize.md * typography.lineHeight.normal,
    },
    optionIconWrap: {
      width: 22,
      height: 22,
      alignItems: 'center',
      justifyContent: 'center',
    },
    feedback: {
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      marginTop: spacing.sm,
      marginBottom: spacing.md,
    },
    feedbackSuccess: { backgroundColor: withAlpha(colors.success, 0.1) },
    feedbackWarn: { backgroundColor: withAlpha(colors.warning, 0.13) },
    feedbackError: { backgroundColor: withAlpha(colors.again, 0.1) },
    feedbackTitle: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      marginBottom: 3,
    },
    feedbackBody: {
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textSecondary,
    },
    buildAnswer: {
      minHeight: 64,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1.5,
      borderColor: colors.primary,
      backgroundColor: colors.surface,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.md,
    },
    buildPlaceholder: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    productionModes: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      marginBottom: spacing.md,
    },
    productionMode: {
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.xs,
      borderRadius: borderRadius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    productionModeActive: {
      borderColor: colors.primary,
      backgroundColor: withAlpha(colors.primary, 0.1),
    },
    productionModeText: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      color: colors.textSecondary,
    },
    productionModeTextActive: { color: colors.primary },
    clozeSentence: {
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.bold,
      lineHeight: typography.fontSize.xl * typography.lineHeight.normal,
      color: colors.text,
      marginBottom: spacing.md,
    },
    clozeBlank: { color: colors.primary },
    typedInput: {
      minHeight: 64,
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1.5,
      borderColor: colors.primary,
      backgroundColor: colors.surface,
      fontSize: typography.fontSize.xl,
      color: colors.text,
      marginBottom: spacing.md,
    },
    tokenBank: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      marginBottom: spacing.lg,
    },
    token: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    tokenSelected: { opacity: 0.25 },
    tokenText: {
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
    },
    chosenToken: {
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.sm,
      backgroundColor: withAlpha(colors.primary, 0.13),
    },
    chosenTokenText: {
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.bold,
      color: colors.primary,
    },
    helperButtonRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    helperButton: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
    },
    helperButtonText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      color: colors.primary,
    },
    helperMutedText: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semibold,
      color: colors.textTertiary,
    },
    footer: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.background,
    },
    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    errorText: {
      fontSize: typography.fontSize.md,
      color: colors.textSecondary,
      textAlign: 'center',
      marginHorizontal: spacing.xl,
    },
    proofIconWrap: {
      width: 76,
      height: 76,
      borderRadius: borderRadius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: withAlpha(colors.success, 0.12),
      alignSelf: 'center',
      marginBottom: spacing.lg,
      marginTop: spacing.md,
    },
    proofTitle: {
      fontFamily: colors.headingFontFamily,
      fontSize: typography.fontSize.xxxl,
      lineHeight: typography.fontSize.xxxl * typography.lineHeight.tight,
      fontWeight: typography.fontWeight.medium,
      color: colors.text,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    proofSubtitle: {
      fontSize: typography.fontSize.md,
      lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: spacing.xl,
    },
    outcomeCard: {
      padding: spacing.md,
      borderRadius: borderRadius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      marginBottom: spacing.sm,
    },
    outcomeHead: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginBottom: spacing.xs,
    },
    outcomeTitle: {
      flex: 1,
      fontSize: typography.fontSize.md,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      lineHeight: typography.fontSize.md * typography.lineHeight.normal,
    },
    outcomeTag: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      color: colors.success,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    outcomeTagSupport: { color: colors.warning },
    outcomeEvidence: {
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textSecondary,
      marginLeft: 26,
    },
    nextCard: {
      marginTop: spacing.lg,
      padding: spacing.lg,
      borderRadius: borderRadius.xl,
      backgroundColor: withAlpha(colors.secondary, 0.11),
      borderWidth: 1,
      borderColor: withAlpha(colors.secondary, 0.3),
      marginBottom: spacing.xl,
    },
    nextLabel: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: colors.secondary,
      marginBottom: spacing.xs,
    },
    nextTitle: {
      fontSize: typography.fontSize.lg,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      marginBottom: spacing.xs,
    },
    nextBody: {
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textSecondary,
    },
  }), [colors]);

  if (phase === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (phase === 'error' || !lesson) {
    return (
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.goBack')}
          >
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerPill} />
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.loading}>
          <Text style={styles.errorText}>{t('lesson.loadError')}</Text>
        </View>
      </View>
    );
  }

  if (completion) {
    const allIndependent =
      completion.outcomes.length > 0 &&
      completion.outcomes.every((outcome) => outcome.status === 'independent');
    return (
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.headerSpacer} />
          <View style={styles.headerPill}>
            <View style={styles.headerPillInner}>
              <Text style={styles.headerPillText}>{t('lesson.proofHeader')}</Text>
            </View>
          </View>
          <View style={styles.headerSpacer} />
        </View>
        <ScrollView style={styles.stepScroll} contentContainerStyle={styles.stepContent}>
          <View style={styles.proofIconWrap}>
            <Ionicons name="checkmark" size={42} color={colors.success} />
          </View>
          <Text style={styles.proofTitle}>
            {t(allIndependent ? 'lesson.proofTitleIndependent' : 'lesson.proofTitleSupport')}
          </Text>
          <Text style={styles.proofSubtitle}>
            {t('lesson.proofSubtitle', { title: lesson.title })}
          </Text>

          {completion.outcomes.map((outcome) => {
            const independent = outcome.status === 'independent';
            const supported = outcome.status === 'with_support';
            return (
              <View key={outcome.canDoId} style={styles.outcomeCard}>
                <View style={styles.outcomeHead}>
                  <Ionicons
                    name={
                      independent
                        ? 'checkmark-circle'
                        : supported
                          ? 'ellipse-outline'
                          : 'alert-circle-outline'
                    }
                    size={20}
                    color={independent ? colors.success : colors.warning}
                  />
                  <Text style={styles.outcomeTitle}>{outcome.title}</Text>
                  <Text style={[styles.outcomeTag, !independent && styles.outcomeTagSupport]}>
                    {t(
                      independent
                        ? 'lesson.onYourOwn'
                        : supported
                          ? 'lesson.withSupport'
                          : 'lesson.needsAnotherTry'
                    )}
                  </Text>
                </View>
                <Text style={styles.outcomeEvidence}>{outcome.evidence}</Text>
              </View>
            );
          })}

          <View style={styles.nextCard}>
            <Text style={styles.nextLabel}>{t('lesson.nextLabel')}</Text>
            <Text style={styles.nextTitle}>
              {t('lesson.nextTitle', { count: String(completion.scheduledCount) })}
            </Text>
            <Text style={styles.nextBody}>{t('lesson.nextBody')}</Text>
          </View>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Button
            title={t('lesson.backToToday')}
            onPress={() => navigation.goBack()}
            fullWidth
          />
        </View>
      </View>
    );
  }

  if (!currentStep) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const expectedBuildAnswer =
    currentStep.kind === 'build'
      ? productionMode === 'cloze' && currentStep.cloze
        ? currentStep.cloze.answer
        : currentStep.answer
      : '';
  const builtSentence =
    currentStep.kind !== 'build'
      ? ''
      : buildRevealed
        ? expectedBuildAnswer
        : productionMode === 'tiles'
          ? buildSelected.map((tokenIndex) => currentStep.tokens[tokenIndex]).join('')
          : typedAnswer;
  const builtIsCorrect =
    currentStep.kind === 'build' &&
    (productionMode === 'tiles'
      ? builtSentence === expectedBuildAnswer
      : diagnoseTypedAnswer(builtSentence, expectedBuildAnswer) === null);

  const changeProductionMode = (mode: 'tiles' | 'typed' | 'cloze') => {
    setProductionMode(mode);
    setBuildSelected([]);
    setTypedAnswer('');
    setBuildChecked(false);
    setBuildWrong(false);
    setBuildRevealed(false);
    setBuildErrorTag(null);
  };

  const stepEyebrowKey =
    currentStep.kind === 'mission'
      ? 'lesson.eyebrowMission'
      : currentStep.kind === 'dialogue'
        ? currentStep.shadow ? 'lesson.eyebrowShadow' : 'lesson.eyebrowDialogue'
        : currentStep.kind === 'notice'
          ? 'lesson.eyebrowNotice'
          : currentStep.kind === 'choice'
            ? 'lesson.eyebrowListen'
            : currentStep.kind === 'build'
              ? 'lesson.eyebrowBuild'
              : 'lesson.eyebrowSpeak';

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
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
            <Text style={styles.headerPillText} numberOfLines={1}>
              {t('lesson.header', { title: lesson.title })}
            </Text>
          </View>
        </View>
        <View style={styles.headerSpacer} />
      </View>
      <View style={styles.progressWrap}>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${((stepIndex + 1) / steps.length) * 100}%` },
            ]}
          />
        </View>
        <Text style={styles.progressText}>
          {t('lesson.stepProgress', {
            current: String(stepIndex + 1),
            total: String(steps.length),
          })}
        </Text>
      </View>

      <ScrollView style={styles.stepScroll} contentContainerStyle={styles.stepContent}>
        <Text style={styles.eyebrow}>{t(stepEyebrowKey)}</Text>
        <Text style={styles.title}>{currentStep.title}</Text>

        {currentStep.kind === 'mission' && <MissionView step={currentStep} />}

        {currentStep.kind === 'dialogue' && (
          <DialogueView
            key={currentStep.id}
            step={currentStep}
            lesson={lesson}
            initiallyShowText={profile?.comfortLevel === 'new'}
          />
        )}

        {currentStep.kind === 'notice' && (
          <NoticeView step={currentStep} lesson={lesson} />
        )}

        {currentStep.kind === 'choice' && (
          <View>
            <AudioButton
              source={getMandarinAudio(currentStep.audioKey)}
              label={t('lesson.playFollowup')}
            />
            <Text style={[styles.prompt, { marginTop: spacing.md }]}>
              {currentStep.prompt}
            </Text>
            {currentStep.options.map((option, index) => {
              const isCorrectOption = index === currentStep.correctIndex;
              const showCorrect = (choiceSolved || choiceRevealed) && isCorrectOption;
              const showWrong = choiceWrongIndexes.includes(index) && !showCorrect;
              const muted =
                (choiceSolved || choiceRevealed) && !isCorrectOption && !showWrong;
              return (
                <Pressable
                  key={option}
                  style={[
                    styles.option,
                    showCorrect && styles.optionCorrect,
                    showWrong && styles.optionWrong,
                    muted && styles.optionMuted,
                  ]}
                  disabled={choiceSolved || choiceRevealed}
                  onPress={() => {
                    if (isCorrectOption) setChoiceSolved(true);
                    else {
                      setChoiceWrongIndexes((previous) =>
                        previous.includes(index) ? previous : [...previous, index]
                      );
                    }
                  }}
                  accessibilityRole="button"
                >
                  <View style={styles.optionIconWrap}>
                    {showCorrect && <Ionicons name="checkmark-circle" size={20} color={colors.success} />}
                    {showWrong && <Ionicons name="close-circle" size={20} color={colors.again} />}
                  </View>
                  <Text style={styles.optionText}>{option}</Text>
                </Pressable>
              );
            })}
            {choiceWrongIndexes.length > 0 && !choiceSolved && !choiceRevealed && (
              <>
                <View style={[styles.feedback, styles.feedbackWarn]}>
                  <Text style={styles.feedbackTitle}>{t('lesson.tryAgainTitle')}</Text>
                  <Text style={styles.feedbackBody}>{t('lesson.chooseAgainBody')}</Text>
                </View>
                <Pressable
                  style={styles.helperButton}
                  onPress={() => {
                    setChoiceRevealed(true);
                    setChoiceSolved(true);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.helperButtonText}>{t('lesson.showAnswer')}</Text>
                </Pressable>
              </>
            )}
            {(choiceSolved || choiceRevealed) && (
              <View style={[styles.feedback, styles.feedbackSuccess]}>
                <Text style={styles.feedbackTitle}>{t('lesson.niceCatch')}</Text>
                <Text style={styles.feedbackBody}>{currentStep.explanation}</Text>
                {currentStep.transcriptKey && lesson.phrases[currentStep.transcriptKey] && (
                  <Text style={[styles.feedbackBody, { marginTop: spacing.xs }]}>
                    {lesson.phrases[currentStep.transcriptKey].hanzi} —{' '}
                    {lesson.phrases[currentStep.transcriptKey].pinyin}
                  </Text>
                )}
              </View>
            )}
          </View>
        )}

        {currentStep.kind === 'build' && (
          <View>
            <Text style={styles.prompt}>{currentStep.prompt}</Text>
            {!buildChecked && !buildRevealed && (
              <View style={styles.productionModes}>
                {(['tiles', 'typed', 'cloze'] as const)
                  .filter((mode) => mode !== 'cloze' || Boolean(currentStep.cloze))
                  .map((mode) => {
                    const selected = productionMode === mode;
                    return (
                      <Pressable
                        key={mode}
                        style={[
                          styles.productionMode,
                          selected && styles.productionModeActive,
                        ]}
                        onPress={() => changeProductionMode(mode)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <Text
                          style={[
                            styles.productionModeText,
                            selected && styles.productionModeTextActive,
                          ]}
                        >
                          {t(`lesson.format.${mode}`)}
                        </Text>
                      </Pressable>
                    );
                  })}
              </View>
            )}
            {productionMode === 'tiles' ? (
              <>
                <View style={styles.buildAnswer}>
                  {buildRevealed ? (
                    <Text style={styles.chosenTokenText}>{currentStep.answer}</Text>
                  ) : buildSelected.length === 0 ? (
                    <Text style={styles.buildPlaceholder}>{t('lesson.buildPlaceholder')}</Text>
                  ) : (
                    buildSelected.map((tokenIndex, position) => (
                      <Pressable
                        key={`${tokenIndex}-${position}`}
                        style={styles.chosenToken}
                        onPress={() => {
                          setBuildSelected((previous) =>
                            previous.filter((selected) => selected !== tokenIndex)
                          );
                          setBuildChecked(false);
                        }}
                      >
                        <Text style={styles.chosenTokenText}>
                          {currentStep.tokens[tokenIndex]}
                        </Text>
                      </Pressable>
                    ))
                  )}
                </View>
                <View style={styles.tokenBank}>
                  {currentStep.tokens.map((token, index) => {
                    const selected = buildSelected.includes(index);
                    return (
                      <Pressable
                        key={`${token}-${index}`}
                        style={[styles.token, selected && styles.tokenSelected]}
                        disabled={selected || buildRevealed}
                        onPress={() => {
                          setBuildSelected((previous) => [...previous, index]);
                          setBuildChecked(false);
                        }}
                        accessibilityRole="button"
                      >
                        <Text style={styles.tokenText}>{token}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : (
              <>
                {productionMode === 'cloze' && currentStep.cloze && (
                  <Text style={styles.clozeSentence}>
                    {currentStep.cloze.before}
                    <Text style={styles.clozeBlank}>
                      {buildRevealed
                        ? currentStep.cloze.answer
                        : typedAnswer || '＿＿＿'}
                    </Text>
                    {currentStep.cloze.after}
                  </Text>
                )}
                {buildRevealed ? (
                  <View style={styles.buildAnswer}>
                    <Text style={styles.chosenTokenText}>{currentStep.answer}</Text>
                  </View>
                ) : (
                  <TextInput
                    style={styles.typedInput}
                    value={typedAnswer}
                    onChangeText={(value) => {
                      setTypedAnswer(value);
                      setBuildChecked(false);
                    }}
                    placeholder={t(
                      productionMode === 'cloze'
                        ? 'lesson.clozePlaceholder'
                        : 'lesson.typedPlaceholder'
                    )}
                    placeholderTextColor={colors.textTertiary}
                    editable={!buildChecked}
                    autoCorrect={false}
                    autoCapitalize="none"
                  />
                )}
              </>
            )}

            {!buildRevealed && !buildChecked && (
              <Button
                title={t('lesson.check')}
                variant="secondary"
                onPress={() => {
                  const wrong = !builtIsCorrect;
                  if (wrong) {
                    setBuildWrong(true);
                    setBuildErrorTag(
                      productionMode === 'tiles'
                        ? diagnoseBuildAnswer(builtSentence, currentStep.answer)
                        : diagnoseTypedAnswer(builtSentence, expectedBuildAnswer)
                    );
                  }
                  setBuildChecked(true);
                }}
                disabled={
                  productionMode === 'tiles'
                    ? buildSelected.length === 0
                    : typedAnswer.trim().length === 0
                }
                fullWidth
              />
            )}

            {buildChecked && !buildRevealed && builtIsCorrect && (
              <View style={[styles.feedback, styles.feedbackSuccess]}>
                <Text style={styles.feedbackTitle}>{t('lesson.buildCorrectTitle')}</Text>
                <Text style={styles.feedbackBody}>{currentStep.explanation}</Text>
              </View>
            )}
            {buildChecked && !buildRevealed && !builtIsCorrect && (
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
                <Text style={styles.feedbackBody}>{currentStep.explanation}</Text>
              </View>
            )}
            {(buildChecked && !builtIsCorrect && !buildRevealed && buildWrong) && (
              <Pressable
                style={styles.helperButton}
                onPress={() => setBuildChecked(false)}
                accessibilityRole="button"
              >
                <Text style={styles.helperButtonText}>{t('lesson.keepBuilding')}</Text>
              </Pressable>
            )}
            {currentStep.audioKey && (buildRevealed || (buildChecked && builtIsCorrect)) && (
              <View style={{ marginTop: spacing.sm }}>
                <AudioButton
                  source={getMandarinAudio(currentStep.audioKey)}
                  label={t('lesson.hearSentence')}
                />
              </View>
            )}
          </View>
        )}

        {currentStep.kind === 'speak' && (
          <SpeakPractice
            key={currentStep.id}
            step={currentStep}
            lesson={lesson}
            modelRevealed={modelRevealed}
            onRevealModel={() => {
              setModelRevealed(true);
              setSpeakRating((current) => (current === 'independent' ? null : current));
            }}
            rating={speakRating}
            onRatingChange={setSpeakRating}
            onRetry={() => {
              setSpeakRating(null);
              setModelRevealed(false);
            }}
          />
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button
          title={t(stepIndex >= steps.length - 1 ? 'lesson.finish' : 'lesson.continue')}
          onPress={() => {
            void handleContinue();
          }}
          disabled={!canContinue}
          loading={saving}
          fullWidth
        />
      </View>
    </View>
  );
}
