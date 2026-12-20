import React, { useMemo, useRef, useState } from 'react';
import {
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
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { useTranslation } from '../i18n/TranslationContext';
import { AudioButton } from '../components/AudioButton';
import { Button } from '../components/Button';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  ScenarioMission,
  getMandarinAudio,
  getMandarinScenario,
} from '../content/mandarin';
import {
  ScenarioEvidenceChange,
  createScenarioSessionId,
  gradeScenarioTypedReply,
  isScenarioChoiceReplyCorrect,
  recordScenarioTurnAttempt,
  summarizeScenarioEvidence,
} from '../services/scenarioEngine';
import {
  CapabilityPath,
  getCapabilityPath,
} from '../services/capabilityEngine';
import { BuildErrorTag } from '../utils/productionFeedback';
import {
  SCENARIO_AI_MODEL,
  applyScenarioVariation,
  getScenarioVariation,
} from '../services/scenarioAi';

type Props = NativeStackScreenProps<RootStackParamList, 'Scenario'>;

export default function ScenarioScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const baseScenario = getMandarinScenario(route.params.scenarioId);
  const [variedScenario, setVariedScenario] = useState<ScenarioMission | null>(null);
  const scenario = variedScenario ?? baseScenario;
  const sessionIdRef = useRef(createScenarioSessionId(route.params.scenarioId));

  const [opened, setOpened] = useState(false);
  const [opening, setOpening] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [beforePath, setBeforePath] = useState<CapabilityPath | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [choiceWrongIndexes, setChoiceWrongIndexes] = useState<number[]>([]);
  const [wrongOnce, setWrongOnce] = useState(false);
  const [solved, setSolved] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [errorTag, setErrorTag] = useState<BuildErrorTag | null>(null);
  const [saving, setSaving] = useState(false);
  const [outcomes, setOutcomes] = useState<
    { turnId: string; usedSupport: boolean }[]
  >([]);
  const [completion, setCompletion] = useState<{
    afterPath: CapabilityPath;
    changes: ScenarioEvidenceChange[];
  } | null>(null);
  const [generatingVariation, setGeneratingVariation] = useState(false);
  const [aiNotice, setAiNotice] = useState<{ ok: boolean; message: string } | null>(
    null
  );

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
        headerPill: { flex: 1, alignItems: 'center' },
        headerPillInner: {
          backgroundColor: withAlpha(colors.secondary, 0.12),
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.sm,
          borderRadius: borderRadius.full,
        },
        headerPillText: {
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.bold,
          color: colors.secondary,
        },
        headerSpacer: { width: 44 },
        scroll: { flex: 1 },
        content: {
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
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
        subtitle: {
          fontSize: typography.fontSize.md,
          lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
          color: colors.textSecondary,
          marginBottom: spacing.lg,
        },
        sceneCard: {
          padding: spacing.md,
          borderRadius: borderRadius.lg,
          backgroundColor: colors.surfaceVariant,
          marginBottom: spacing.md,
        },
        sceneLabel: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          letterSpacing: 0.7,
          textTransform: 'uppercase',
          color: colors.textSecondary,
          marginBottom: spacing.xs,
        },
        sceneText: {
          fontSize: typography.fontSize.md,
          lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
          color: colors.text,
        },
        partnerMeta: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.semibold,
          color: colors.secondary,
          marginBottom: spacing.xs,
        },
        metaRow: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          marginBottom: spacing.md,
        },
        metaText: {
          fontSize: typography.fontSize.sm,
          color: colors.textSecondary,
        },
        provenance: {
          fontSize: typography.fontSize.xs,
          fontStyle: 'italic',
          color: colors.textSecondary,
          marginBottom: spacing.sm,
        },
        aiNotice: {
          padding: spacing.sm,
          borderRadius: borderRadius.md,
          marginBottom: spacing.md,
        },
        aiNoticeText: {
          fontSize: typography.fontSize.xs,
          lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
          color: colors.textSecondary,
        },
        aiBoundary: {
          fontSize: typography.fontSize.xs,
          lineHeight: typography.fontSize.xs * typography.lineHeight.normal,
          color: colors.textSecondary,
          marginTop: spacing.xs,
          marginBottom: spacing.md,
        },
        body: {
          fontSize: typography.fontSize.sm,
          lineHeight: typography.fontSize.sm * typography.lineHeight.relaxed,
          color: colors.textSecondary,
          marginBottom: spacing.lg,
        },
        footer: {
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.background,
        },
        progressRow: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: spacing.md,
        },
        progressText: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          letterSpacing: 0.6,
          textTransform: 'uppercase',
          color: colors.textSecondary,
        },
        surpriseBadge: {
          paddingHorizontal: spacing.sm,
          paddingVertical: 3,
          borderRadius: borderRadius.full,
          backgroundColor: withAlpha(colors.warning, 0.16),
        },
        surpriseText: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          color: colors.warning,
        },
        partnerBubble: {
          padding: spacing.md,
          borderRadius: borderRadius.lg,
          borderTopLeftRadius: spacing.xs,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          marginBottom: spacing.lg,
        },
        partnerName: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          color: colors.secondary,
          marginBottom: spacing.xs,
        },
        partnerHanzi: {
          fontSize: typography.fontSize.xl,
          fontWeight: typography.fontWeight.bold,
          color: colors.text,
        },
        partnerPinyin: {
          fontSize: typography.fontSize.md,
          color: colors.primary,
          fontWeight: typography.fontWeight.semibold,
          marginTop: 3,
        },
        partnerEnglish: {
          fontSize: typography.fontSize.sm,
          color: colors.textSecondary,
          marginTop: 3,
        },
        prompt: {
          fontSize: typography.fontSize.lg,
          lineHeight: typography.fontSize.lg * typography.lineHeight.normal,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text,
          marginBottom: spacing.xs,
        },
        hint: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
          marginBottom: spacing.md,
        },
        typedInput: {
          minHeight: 64,
          padding: spacing.md,
          borderRadius: borderRadius.lg,
          borderWidth: 1.5,
          borderColor: colors.primary,
          backgroundColor: colors.surface,
          fontSize: typography.fontSize.xl,
          color: colors.text,
          marginBottom: spacing.sm,
        },
        option: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
          borderRadius: borderRadius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          marginBottom: spacing.sm,
        },
        optionCorrect: {
          borderColor: colors.success,
          backgroundColor: withAlpha(colors.success, 0.08),
        },
        optionWrong: {
          borderColor: colors.again,
          backgroundColor: withAlpha(colors.again, 0.08),
        },
        optionText: { flex: 1, fontSize: typography.fontSize.md, color: colors.text },
        optionIcon: { width: 20 },
        feedback: {
          padding: spacing.md,
          borderRadius: borderRadius.lg,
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
        modelAnswer: {
          fontSize: typography.fontSize.lg,
          fontWeight: typography.fontWeight.bold,
          color: colors.text,
          marginTop: spacing.sm,
          marginBottom: spacing.sm,
        },
        helperButton: {
          alignSelf: 'flex-start',
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.sm,
          marginBottom: spacing.md,
        },
        helperButtonText: {
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.semibold,
          color: colors.primary,
        },
        summaryCard: {
          padding: spacing.md,
          borderRadius: borderRadius.lg,
          backgroundColor: colors.surfaceVariant,
          marginBottom: spacing.lg,
        },
        summaryLabel: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          letterSpacing: 0.7,
          textTransform: 'uppercase',
          color: colors.textSecondary,
          marginBottom: spacing.xs,
        },
        summaryText: {
          fontSize: typography.fontSize.md,
          lineHeight: typography.fontSize.md * typography.lineHeight.relaxed,
          color: colors.text,
        },
        sectionTitle: {
          fontSize: typography.fontSize.lg,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text,
          marginBottom: spacing.sm,
        },
        changeCard: {
          padding: spacing.md,
          borderRadius: borderRadius.lg,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          marginBottom: spacing.sm,
        },
        changeTitle: {
          fontSize: typography.fontSize.md,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text,
          marginBottom: spacing.xs,
        },
        changeMeta: {
          fontSize: typography.fontSize.xs,
          fontWeight: typography.fontWeight.bold,
          letterSpacing: 0.6,
          textTransform: 'uppercase',
          color: colors.textSecondary,
          marginBottom: spacing.xs,
        },
        changeLevels: {
          fontSize: typography.fontSize.sm,
          color: colors.textSecondary,
        },
      }),
    [colors, insets.top]
  );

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
          <Text style={styles.headerPillText}>{t('scenario.header')}</Text>
        </View>
      </View>
      <View style={styles.headerSpacer} />
    </View>
  );

  if (!scenario) {
    return (
      <View style={styles.container}>
        {header}
        <View style={styles.content}>
          <Text style={styles.title}>{t('scenario.unavailable')}</Text>
          <Button title={t('returnCheck.backToToday')} onPress={goBack} fullWidth />
        </View>
      </View>
    );
  }

  const turn = scenario.turns[turnIndex] ?? null;
  const isLastTurn = turnIndex === scenario.turns.length - 1;

  const resetTurn = () => {
    setTypedAnswer('');
    setChoiceWrongIndexes([]);
    setWrongOnce(false);
    setSolved(false);
    setRevealed(false);
    setErrorTag(null);
  };

  const begin = async () => {
    setOpening(true);
    try {
      setBeforePath(await getCapabilityPath());
      setOpened(true);
    } catch {
      setOpened(true);
    } finally {
      setOpening(false);
    }
  };

  const requestVariation = async () => {
    if (!baseScenario || generatingVariation) return;
    setGeneratingVariation(true);
    try {
      const result = await getScenarioVariation(baseScenario);
      if (result.variation) {
        const nextScenario = applyScenarioVariation(baseScenario, result);
        setVariedScenario(nextScenario);
        setAiNotice({
          ok: true,
          message: t('scenario.aiApplied', {
            model: nextScenario.provenance?.model ?? SCENARIO_AI_MODEL,
          }),
        });
      } else {
        const reasonKey =
          result.reason === 'disabled'
            ? 'scenario.aiDisabled'
            : result.reason === 'missing_key'
              ? 'scenario.aiMissingKey'
              : result.reason === 'invalid_response'
                ? 'scenario.aiInvalid'
                : 'scenario.aiUnavailable';
        setAiNotice({ ok: false, message: t(reasonKey) });
      }
    } finally {
      setGeneratingVariation(false);
    }
  };

  const handleTypedCheck = () => {
    if (!turn || turn.kind !== 'typed' || solved) return;
    const grade = gradeScenarioTypedReply(turn, typedAnswer);
    if (grade.correct) {
      setSolved(true);
      setErrorTag(null);
    } else {
      setWrongOnce(true);
      setErrorTag(grade.errorTag);
    }
  };

  const handleChoice = (index: number) => {
    if (!turn || turn.kind !== 'choice' || solved) return;
    if (isScenarioChoiceReplyCorrect(turn, index)) {
      setSolved(true);
    } else {
      setWrongOnce(true);
      setChoiceWrongIndexes((previous) =>
        previous.includes(index) ? previous : [...previous, index]
      );
    }
  };

  const showModel = () => {
    setRevealed(true);
    setWrongOnce(true);
    setSolved(true);
    setErrorTag(null);
  };

  const recordAndAdvance = async () => {
    if (!turn || !solved || saving) return;
    setSaving(true);
    try {
      const response =
        turn.kind === 'choice'
          ? turn.options[turn.correctIndex]
          : revealed
            ? turn.modelAnswer
            : typedAnswer.trim();
      await recordScenarioTurnAttempt(scenario, turn, {
        sessionId: sessionIdRef.current,
        correct: true,
        usedSupport: wrongOnce,
        response,
      });
      setOutcomes((previous) => [
        ...previous,
        { turnId: turn.id, usedSupport: wrongOnce },
      ]);
      if (isLastTurn) {
        const afterPath = await getCapabilityPath();
        setCompletion({
          afterPath,
          changes: summarizeScenarioEvidence(beforePath, afterPath, scenario),
        });
      } else {
        setTurnIndex((index) => index + 1);
        resetTurn();
      }
    } catch {
      Alert.alert(t('lesson.saveErrorTitle'), t('lesson.saveErrorBody'));
    } finally {
      setSaving(false);
    }
  };

  if (!opened) {
    return (
      <View style={styles.container}>
        {header}
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <Text style={styles.eyebrow}>{t('scenario.eyebrow')}</Text>
          <Text style={styles.title}>{scenario.title}</Text>
          <Text style={styles.subtitle}>{scenario.subtitle}</Text>
          <Text style={styles.provenance}>
            {scenario.provenance?.source === 'ai'
              ? t('scenario.aiProvenance', {
                  model: scenario.provenance.model ?? SCENARIO_AI_MODEL,
                })
              : t('scenario.curatedProvenance')}
          </Text>
          <View style={styles.sceneCard}>
            <Text style={styles.sceneLabel}>{t('scenario.setting')}</Text>
            <Text style={styles.sceneText}>{scenario.setting}</Text>
            <Text style={[styles.partnerMeta, { marginTop: spacing.sm }]}>
              {scenario.partnerName} · {scenario.partnerRole}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="chatbubbles-outline" size={16} color={colors.textSecondary} />
            <Text style={styles.metaText}>
              {t('scenario.meta', {
                turns: String(scenario.turns.length),
                minutes: String(scenario.minutes),
              })}
            </Text>
          </View>
          <Text style={styles.body}>{t('scenario.introBody')}</Text>
          <Button
            title={t('scenario.aiTry')}
            variant="secondary"
            onPress={() => void requestVariation()}
            loading={generatingVariation}
            fullWidth
          />
          <Text style={styles.aiBoundary}>{t('scenario.aiBoundary')}</Text>
          {variedScenario && (
            <Pressable
              style={styles.helperButton}
              onPress={() => {
                setVariedScenario(null);
                setAiNotice(null);
              }}
              accessibilityRole="button"
            >
              <Text style={styles.helperButtonText}>{t('scenario.aiReset')}</Text>
            </Pressable>
          )}
          {aiNotice && (
            <View
              style={[
                styles.aiNotice,
                {
                  backgroundColor: withAlpha(
                    aiNotice.ok ? colors.success : colors.warning,
                    0.1
                  ),
                },
              ]}
            >
              <Text style={styles.aiNoticeText}>{aiNotice.message}</Text>
            </View>
          )}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Button
            title={t('scenario.enter')}
            onPress={() => void begin()}
            loading={opening}
            fullWidth
          />
        </View>
      </View>
    );
  }

  if (completion) {
    const ownCount = outcomes.filter((item) => !item.usedSupport).length;
    const supportCount = outcomes.filter((item) => item.usedSupport).length;
    return (
      <View style={styles.container}>
        {header}
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <Text style={styles.eyebrow}>{t('scenario.completeEyebrow')}</Text>
          <Text style={styles.title}>{scenario.title}</Text>
          <Text style={styles.subtitle}>{scenario.takeaway}</Text>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>{t('scenario.recorded')}</Text>
            <Text style={styles.summaryText}>
              {t('scenario.outcomeSummary', {
                turns: String(outcomes.length),
                own: String(ownCount),
                support: String(supportCount),
              })}
            </Text>
          </View>
          <Text style={styles.sectionTitle}>{t('scenario.whatChanged')}</Text>
          {completion.changes.map((change) => (
            <View
              key={`${change.canDoId}-${change.modality}`}
              style={styles.changeCard}
            >
              <Text style={styles.changeTitle}>{change.title}</Text>
              <Text style={styles.changeMeta}>
                {t(`progress.modality.${change.modality}`)}
              </Text>
              <Text style={styles.changeLevels}>
                {t(`progress.level.${change.before}`)} →{' '}
                {t(`progress.level.${change.after}`)}
              </Text>
            </View>
          ))}
          <Text style={styles.body}>{t('scenario.completionNote')}</Text>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Button title={t('returnCheck.backToToday')} onPress={goBack} fullWidth />
        </View>
      </View>
    );
  }

  if (!turn) return null;

  const isTyped = turn.kind === 'typed';
  const hasFailedTry = wrongOnce && !solved;
  const partnerAudio = turn.partner.audioKey
    ? getMandarinAudio(turn.partner.audioKey)
    : null;

  return (
    <View style={styles.container}>
      {header}
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.progressRow}>
          <Text style={styles.progressText}>
            {t('scenario.turnProgress', {
              current: String(turnIndex + 1),
              total: String(scenario.turns.length),
            })}
          </Text>
          {turn.isSurprise && (
            <View style={styles.surpriseBadge}>
              <Text style={styles.surpriseText}>{t('scenario.surprise')}</Text>
            </View>
          )}
        </View>
        {scenario.provenance?.source === 'ai' && (
          <Text style={styles.provenance}>
            {t('scenario.aiProvenance', {
              model: scenario.provenance.model ?? SCENARIO_AI_MODEL,
            })}
          </Text>
        )}

        <View style={styles.partnerBubble}>
          <Text style={styles.partnerName}>
            {scenario.partnerName} · {scenario.partnerRole}
          </Text>
          <Text style={styles.partnerHanzi}>{turn.partner.hanzi}</Text>
          <Text style={styles.partnerPinyin}>{turn.partner.pinyin}</Text>
          <Text style={styles.partnerEnglish}>{turn.partner.english}</Text>
          {partnerAudio && (
            <View style={{ marginTop: spacing.sm }}>
              <AudioButton source={partnerAudio} label={t('scenario.hearPartner')} />
            </View>
          )}
        </View>

        <Text style={styles.title}>{turn.title}</Text>
        <Text style={styles.prompt}>{turn.prompt}</Text>
        {turn.hint && !solved && <Text style={styles.hint}>{turn.hint}</Text>}

        {isTyped ? (
          <TextInput
            style={styles.typedInput}
            value={typedAnswer}
            onChangeText={(value) => {
              setTypedAnswer(value);
              setErrorTag(null);
            }}
            placeholder={t('scenario.typePlaceholder')}
            placeholderTextColor={colors.textTertiary}
            editable={!solved && !saving}
            autoCorrect={false}
            autoCapitalize="none"
            multiline
          />
        ) : (
          <View>
            {turn.kind === 'choice' &&
              turn.options.map((option, index) => {
                const wrong = choiceWrongIndexes.includes(index);
                const correct =
                  (solved || revealed) && index === turn.correctIndex;
                return (
                  <Pressable
                    key={option}
                    style={[
                      styles.option,
                      correct && styles.optionCorrect,
                      wrong && !correct && styles.optionWrong,
                    ]}
                    disabled={solved || saving}
                    onPress={() => handleChoice(index)}
                    accessibilityRole="button"
                    accessibilityLabel={option}
                  >
                    <View style={styles.optionIcon}>
                      {correct && (
                        <Ionicons
                          name="checkmark-circle"
                          size={20}
                          color={colors.success}
                        />
                      )}
                      {wrong && !correct && (
                        <Ionicons name="close-circle" size={20} color={colors.again} />
                      )}
                    </View>
                    <Text style={styles.optionText}>{option}</Text>
                  </Pressable>
                );
              })}
          </View>
        )}

        {hasFailedTry && (
          <View style={[styles.feedback, styles.feedbackWarn]}>
            <Text style={styles.feedbackTitle}>
              {isTyped ? t('lesson.buildWrongTitle') : t('lesson.tryAgainTitle')}
            </Text>
            {isTyped ? (
              <>
                <Text style={styles.feedbackBody}>{t('lesson.buildWrongBody')}</Text>
                {errorTag && (
                  <Text style={[styles.feedbackBody, { marginTop: spacing.xs }]}>
                    {t(`lesson.buildHint.${errorTag}`)}
                  </Text>
                )}
              </>
            ) : (
              <Text style={styles.feedbackBody}>{t('lesson.chooseAgainBody')}</Text>
            )}
          </View>
        )}

        {solved && (
          <View style={[styles.feedback, styles.feedbackSuccess]}>
            <Text style={styles.feedbackTitle}>
              {revealed ? t('scenario.revealedTitle') : t('scenario.correctTitle')}
            </Text>
            {revealed && (
              <Text style={styles.modelAnswer}>{turn.modelAnswer}</Text>
            )}
            <Text style={styles.feedbackBody}>{turn.feedback}</Text>
            {revealed && (
              <Text style={[styles.feedbackBody, { marginTop: spacing.xs }]}>
                {t('scenario.revealedNote')}
              </Text>
            )}
          </View>
        )}

        {!solved && (
          <Pressable
            style={styles.helperButton}
            onPress={showModel}
            accessibilityRole="button"
          >
            <Text style={styles.helperButtonText}>{t('scenario.showModel')}</Text>
          </Pressable>
        )}
      </ScrollView>

      {(solved || isTyped) && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
          {solved ? (
            <Button
              title={t(isLastTurn ? 'scenario.finish' : 'lesson.continue')}
              onPress={() => void recordAndAdvance()}
              loading={saving}
              fullWidth
            />
          ) : (
            <Button
              title={t('lesson.check')}
              onPress={handleTypedCheck}
              disabled={typedAnswer.trim().length === 0}
              fullWidth
            />
          )}
        </View>
      )}
    </View>
  );
}
