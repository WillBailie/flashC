import React, { useCallback, useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useFocusEffect, CompositeScreenProps } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { getGlobalStats, getStreak, importCards, createDeck, getAllDecks, getTemplateFields, getAllTemplates, type GlobalStats } from '../storage/database';
import { getReverseMode, getDailyLanguage, getDailyWordsData, setDailyWordsData as persistDailyWordsData, clearDailyWords, getApiKey, getDailyTemplateId, setDailyTemplateId, getDailyNewCardLimit, getDailyWordHistory, addDailyWordsToHistory } from '../utils/settings';
import { generateDailyWords } from '../utils/dailyWords';
import { DailyWord, Deck, Template, TemplateField } from '../models/types';
import { Modal } from '../components/Modal';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { Skeleton } from '../components/Skeleton';
import { useTranslation } from '../i18n/TranslationContext';
import { RootStackParamList, TabParamList } from '../navigation/AppNavigator';
import { toLocalDateKey } from '../utils/dates';
import { getMandarinTodayPlan, MandarinTodayPlan } from '../services/mandarinPlan';
import { getMandarinScenarioForGoal } from '../content/mandarin';
import { HomeHeader } from '../components/home/HomeHeader';
import { HomeTodayCard } from '../components/home/HomeTodayCard';
import { HomeExtraPractice } from '../components/home/HomeExtraPractice';
import { HomePracticeSection, DailyReviewMode } from '../components/home/HomePracticeSection';
import { HomePlanSheet } from '../components/home/HomePlanSheet';
import { HomeLegacyDailyWords } from '../components/home/HomeLegacyDailyWords';

type Props = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, 'Home'>,
  NativeStackScreenProps<RootStackParamList>
>;

const EMPTY_STATS: GlobalStats = {
  totalCards: 0,
  totalDecks: 0,
  totalTemplates: 0,
  newCards: 0,
  dueCards: 0,
  reviewsToday: 0,
  attemptsToday: 0,
  newCardsIntroducedToday: 0,
  avgEaseFactor: 2.5,
  masteredCards: 0,
  longIntervalReviewCount: 0,
  longIntervalSuccessRate: null,
  plannedNewToday: 0,
  newAdmissionReason: 'no_new_cards',
  duePressure: 0,
  recentReviewCount: 0,
  recentSuccessRate: null,
  leechedCards: 0,
};

export default function HomeScreen({ navigation }: Props) {
  const [stats, setStats] = useState<GlobalStats>(EMPTY_STATS);
  const [freeflowModal, setFreeflowModal] = useState(false);
  const [freeflowCount, setFreeflowCount] = useState('10');
  const [streak, setStreak] = useState(0);
  const [mandarinPlan, setMandarinPlan] = useState<MandarinTodayPlan | null>(null);
  const [reverseMode, setReverseModeState] = useState(false);
  const [dailyLanguage, setDailyLanguage] = useState('');
  const [dailyWordsData, setDailyWordsData] = useState<{ date: string; words: DailyWord[] }>({ date: '', words: [] });
  const [dailyGenerating, setDailyGenerating] = useState(false);
  const [dailyError, setDailyError] = useState(false);
  const [dailyModalVisible, setDailyModalVisible] = useState(false);
  const [deckPickerVisible, setDeckPickerVisible] = useState(false);
  const [languageDecks, setLanguageDecks] = useState<Deck[]>([]);
  const [newDeckName, setNewDeckName] = useState('');
  const [newDeckModalVisible, setNewDeckModalVisible] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [templatePickerVisible, setTemplatePickerVisible] = useState(false);
  const [availableTemplates, setAvailableTemplates] = useState<Template[]>([]);
  const [reviewTemplateFields, setReviewTemplateFields] = useState<TemplateField[]>([]);
  const [planSheetVisible, setPlanSheetVisible] = useState(false);
  const [planLoaded, setPlanLoaded] = useState(false);
  const [statsLoaded, setStatsLoaded] = useState(false);

  const isAnyModalOpen = useMemo(() =>
    freeflowModal || dailyModalVisible || templatePickerVisible || deckPickerVisible || newDeckModalVisible || planSheetVisible,
    [freeflowModal, dailyModalVisible, templatePickerVisible, deckPickerVisible, newDeckModalVisible, planSheetVisible]
  );
  const { t } = useTranslation();
  const { colors } = useTheme();
  const newToday = stats.plannedNewToday ?? 0;
  const plannedToday = (stats.dueCards ?? 0) + newToday;
  const newPacingNotice = useMemo(() => {
    switch (stats.newAdmissionReason) {
      case 'backlog_paused':
        return t('home.newPacingBacklogPaused');
      case 'backlog_throttled':
        return t('home.newPacingBacklogThrottled');
      case 'retention_paused':
      case 'retention_reduced':
        return t('home.newPacingRetention');
      default:
        return null;
    }
  }, [stats.newAdmissionReason, t]);
  // The Mandarin Today plan replaces the legacy AI Daily Words surface for
  // learners on that path. Wait for the first planner read so the legacy
  // surface never flashes underneath an active plan.
  const showLegacyDailyWords =
    planLoaded && (mandarinPlan === null || mandarinPlan.kind === 'setup');

  const loadStats = useCallback(async () => {
    try {
      const limit = await getDailyNewCardLimit().catch(() => 10);
      const s = await getGlobalStats(new Date(), limit);
      setStats(s);
      const streakData = await getStreak();
      setStreak(streakData.streak);
    } catch (error: unknown) {
      // Keep the rest of Home usable if the library stats cannot be read.
      console.warn(
        'loadStats failed:',
        error instanceof Error ? error.message : String(error)
      );
    } finally {
      setStatsLoaded(true);
    }
  }, []);

  const loadMandarinPlan = useCallback(async () => {
    try {
      setMandarinPlan(await getMandarinTodayPlan());
    } catch (error: unknown) {
      // The rest of Home still works if the curated path cannot be read.
      console.warn(
        'loadMandarinPlan failed:',
        error instanceof Error ? error.message : String(error)
      );
    } finally {
      setPlanLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStats();
      loadMandarinPlan();
      getReverseMode().then(setReverseModeState);
      getApiKey().then(setApiKey);
      getDailyLanguage().then((lang) => {
        if (lang !== dailyLanguage) {
          setSelectedTemplateId(null);
        }
        setDailyLanguage(lang);
      });
      getDailyWordsData().then((data) => {
        const today = toLocalDateKey(new Date());
        if (data.date !== today) {
          clearDailyWords();
          setDailyWordsData({ date: '', words: [] });
        } else {
          setDailyWordsData(data);
        }
      });
    }, [loadStats, loadMandarinPlan])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadStats();
    await loadMandarinPlan();
    await getReverseMode().then(setReverseModeState);
    await getDailyLanguage().then(setDailyLanguage);
    await getApiKey().then(setApiKey);
    await getDailyWordsData().then((data) => {
      const today = toLocalDateKey(new Date());
      if (data.date !== today) {
        clearDailyWords();
        setDailyWordsData({ date: '', words: [] });
      } else {
        setDailyWordsData(data);
      }
    });
    setRefreshing(false);
  }, [loadStats, loadMandarinPlan]);

  const styles = useMemo(() => StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: spacing.xxl + spacing.lg,
    },
    content: {
      paddingHorizontal: spacing.page,
      paddingTop: spacing.xs,
    },
    loadingCard: {
      marginTop: spacing.sm,
    },
    freeflowPrompt: {
      fontSize: typography.fontSize.sm,
      lineHeight: typography.fontSize.sm * typography.lineHeight.normal,
      color: colors.textMuted,
      marginBottom: spacing.md,
    },
    countRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.lg,
    },
    countInput: {
      borderWidth: 2,
      borderColor: colors.primary,
      borderRadius: borderRadius.sm,
      paddingHorizontal: 16,
      paddingVertical: 12,
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
      textAlign: 'center',
      minWidth: 80,
      backgroundColor: colors.background,
    },
    countMax: {
      fontSize: typography.fontSize.lg,
      color: colors.textSecondary,
    },
    modalButtons: {
      gap: spacing.sm,
    },
  }), [colors]);

  const doGenerateDailyWords = useCallback(async (templateId: number | null) => {
    setDailyGenerating(true);
    setDailyError(false);
    const today = toLocalDateKey(new Date());

    try {
      const history = await getDailyWordHistory();
      const words = await generateDailyWords(
        dailyLanguage,
        apiKey,
        templateId ?? undefined,
        history
      );
      if (words && words.length > 0) {
        await addDailyWordsToHistory(words.map((word) => word.front));
        await persistDailyWordsData(today, words);
        setDailyWordsData({ date: today, words });
        setDailyModalVisible(true);
      } else {
        setDailyError(true);
      }
    } catch {
      setDailyError(true);
    } finally {
      setDailyGenerating(false);
    }
  }, [dailyLanguage, apiKey]);

  const handleGenerateDaily = useCallback(async () => {
    if (!dailyLanguage || !apiKey) return;

    const persistedId = await getDailyTemplateId();
    if (persistedId) {
      setSelectedTemplateId(persistedId);
      await doGenerateDailyWords(persistedId);
      return;
    }

    const templates = await getAllTemplates();
    if (templates.length <= 1) {
      const id = templates[0]?.id ?? null;
      setSelectedTemplateId(id);
      await doGenerateDailyWords(id);
    } else {
      setAvailableTemplates(templates);
      setTemplatePickerVisible(true);
    }
  }, [dailyLanguage, apiKey, doGenerateDailyWords]);

  const handleTemplateSelect = useCallback(async (template: Template) => {
    setTemplatePickerVisible(false);
    setSelectedTemplateId(template.id);
    await setDailyTemplateId(template.id);
    await doGenerateDailyWords(template.id);
  }, [doGenerateDailyWords]);

  const handleAddToDeck = useCallback(async (deckId: number) => {
    const cards = dailyWordsData.words.map((w) => ({
      front_text: w.front,
      back_text: w.back,
      field_values: w.fields,
    }));
    await importCards(deckId, cards, selectedTemplateId ?? undefined);
    await clearDailyWords();
    setDailyWordsData({ date: '', words: [] });
    setDeckPickerVisible(false);
    setDailyModalVisible(false);
    setReviewTemplateFields([]);
  }, [dailyWordsData.words, selectedTemplateId]);

  const handleCreateAndAdd = useCallback(async () => {
    if (!newDeckName.trim()) return;
    const deck = await createDeck(newDeckName.trim(), '', dailyLanguage);
    const cards = dailyWordsData.words.map((w) => ({
      front_text: w.front,
      back_text: w.back,
      field_values: w.fields,
    }));
    await importCards(deck.id, cards, selectedTemplateId ?? undefined);
    await clearDailyWords();
    setDailyWordsData({ date: '', words: [] });
    setNewDeckModalVisible(false);
    setNewDeckName('');
    setDailyModalVisible(false);
    setReviewTemplateFields([]);
  }, [dailyWordsData.words, dailyLanguage, newDeckName, selectedTemplateId]);

  const handleDiscardDailyWords = useCallback(async () => {
    await clearDailyWords();
    setDailyWordsData({ date: '', words: [] });
    setDailyModalVisible(false);
    setReviewTemplateFields([]);
  }, []);

  useEffect(() => {
    if (dailyModalVisible && selectedTemplateId) {
      getTemplateFields(selectedTemplateId).then(setReviewTemplateFields).catch(() => setReviewTemplateFields([]));
    } else if (!dailyModalVisible) {
      setReviewTemplateFields([]);
    }
  }, [dailyModalVisible, selectedTemplateId]);

  const openDeckPicker = useCallback(async () => {
    const decks = await getAllDecks();
    const filtered = decks.filter((d) => d.language.toLowerCase() === dailyLanguage.toLowerCase());
    setLanguageDecks(filtered);
    setDeckPickerVisible(true);
  }, [dailyLanguage]);

  const activeStretch =
    mandarinPlan && mandarinPlan.kind !== 'setup' ? mandarinPlan.stretch : null;
  const activeScenario = activeStretch
    ? getMandarinScenarioForGoal(activeStretch.goalId)
    : null;
  let dailyReviewMode: DailyReviewMode = 'default';
  if (mandarinPlan?.kind === 'review') {
    const otherDueCards = Math.max(0, stats.dueCards - mandarinPlan.dueCount);
    dailyReviewMode = newToday === 0 && otherDueCards === 0 ? 'hidden' : 'library';
  }

  return (
    <View style={styles.root}>
      <HomeHeader streak={streak} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        scrollEnabled={!isAnyModalOpen}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
        <View style={styles.content}>
          {!planLoaded ? (
            <View style={styles.loadingCard}>
              <Skeleton width="100%" height={300} borderRadius={borderRadius.xl} />
            </View>
          ) : mandarinPlan ? (
            <HomeTodayCard
              plan={mandarinPlan}
              onSetup={() => navigation.navigate('MandarinOnboarding', {})}
              onStartLesson={(lessonId) => navigation.navigate('Lesson', { lessonId })}
              onStartReview={(deckId, deckName) =>
                navigation.navigate('Practice', { deckId, deckName, mode: 'daily' })
              }
              onStartReturnCheck={(lessonId, stepId, canDoId, modality) =>
                navigation.navigate('ReturnCheck', {
                  lessonId,
                  stepId,
                  canDoId,
                  modality,
                })
              }
              onOpenProgress={() => navigation.navigate('CanDoPath')}
              onOpenPlan={() => setPlanSheetVisible(true)}
            />
          ) : null}

          {mandarinPlan && mandarinPlan.kind !== 'setup' ? (
            <HomeExtraPractice
              stretch={mandarinPlan.stretch}
              scenario={activeScenario ? { id: activeScenario.id, title: activeScenario.title } : null}
              onOpenScenario={(scenarioId) =>
                navigation.navigate('Scenario', { scenarioId })
              }
            />
          ) : null}

          {statsLoaded ? (
            <HomePracticeSection
              plannedToday={plannedToday}
              totalCards={stats.totalCards}
              reviewsToday={stats.reviewsToday}
              dailyReviewMode={dailyReviewMode}
              admissionNotice={newPacingNotice}
              onDailyReview={() =>
                navigation.navigate('Practice', { mode: 'daily', reverse: reverseMode })
              }
              onFreeflow={() => setFreeflowModal(true)}
              onOpenDecks={() => navigation.navigate('DeckList')}
              onOpenProgress={() => navigation.navigate('CanDoPath')}
              legacyAccessory={showLegacyDailyWords ? (
                <HomeLegacyDailyWords
                  apiKey={apiKey}
                  dailyLanguage={dailyLanguage}
                  wordsReadyCount={dailyWordsData.words.length}
                  dailyGenerating={dailyGenerating}
                  dailyError={dailyError}
                  onOpenSettings={() => navigation.navigate('Settings')}
                  onGenerate={handleGenerateDaily}
                  onOpenWords={() => setDailyModalVisible(true)}
                />
              ) : undefined}
            />
          ) : null}
        </View>

      {/* ——— Freeflow Modal ——— */}
      <Modal
        visible={freeflowModal}
        onClose={() => setFreeflowModal(false)}
        title={t('home.freeflow')}
        position="top"
      >
        <Text style={styles.freeflowPrompt}>
          {t('home.freeflowPrompt')}
        </Text>
        <View style={styles.countRow}>
          <TextInput
            style={styles.countInput}
            keyboardType="numeric"
            value={freeflowCount}
            onChangeText={setFreeflowCount}
            maxLength={3}
            selectTextOnFocus
            autoFocus
            accessibilityLabel={t('a11y.cardCount')}
          />
          <Text style={styles.countMax}>
            / {Math.min(stats.totalCards, 99)}
          </Text>
        </View>
        <View style={styles.modalButtons}>
          <Button
            title={t('home.startFreeflow')}
            onPress={() => {
              const count = Math.max(1, Math.min(parseInt(freeflowCount) || 10, stats.totalCards, 99));
              setFreeflowModal(false);
              setFreeflowCount('10');
              navigation.navigate('Practice', { mode: 'freeflow', cardCount: count, reverse: reverseMode });
            }}
            fullWidth
            accessibilityHint={t('a11y.startFreeflow')}
          />
          <Button
            title={t('common.cancel')}
            variant="ghost"
            onPress={() => setFreeflowModal(false)}
            fullWidth
          />
        </View>
      </Modal>

      {/* ——— Template Picker Modal ——— */}
      <Modal
        visible={templatePickerVisible}
        onClose={() => {
          setTemplatePickerVisible(false);
          setDailyGenerating(false);
        }}
        title={t('dailyWords.selectTemplate')}
      >
        <ScrollView style={{ maxHeight: 300 }}>
          {availableTemplates.map((template) => (
            <TouchableOpacity
              key={template.id}
              style={{
                paddingVertical: spacing.sm + 2,
                paddingHorizontal: spacing.sm,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}
              onPress={() => handleTemplateSelect(template)}
            >
              <Text style={{ fontSize: typography.fontSize.md, color: colors.text }}>{template.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </Modal>

      {/* ——— Daily Words Review Modal ——— */}
      <Modal
        visible={dailyModalVisible}
        onClose={() => setDailyModalVisible(false)}
        title={t('dailyWords.title')}
      >
        <ScrollView style={{ maxHeight: 400 }}>
          {dailyWordsData.words.map((word, i) => (
            <View
              key={i}
              style={{
                paddingVertical: spacing.sm,
                borderBottomWidth: i < dailyWordsData.words.length - 1 ? 1 : 0,
                borderBottomColor: colors.border,
              }}
            >
              {reviewTemplateFields.length > 0 ? (
                <View>
                  {reviewTemplateFields.map((f) => (
                    <View key={f.id} style={{ marginBottom: 4 }}>
                      <Text style={{ fontSize: typography.fontSize.xs, color: colors.textSecondary, marginBottom: 1 }}>
                        {f.name}
                      </Text>
                      <Text style={{
                        fontSize: typography.fontSize.md,
                        color: colors.text,
                        fontWeight: f.side === 'front' ? typography.fontWeight.bold : typography.fontWeight.regular,
                      }}>
                        {word.fields[f.name] || '—'}
                      </Text>
                    </View>
                  ))}
                  <View style={{
                    backgroundColor: withAlpha(colors.primary, 0.1),
                    paddingHorizontal: spacing.sm,
                    paddingVertical: 2,
                    borderRadius: borderRadius.full,
                    alignSelf: 'flex-start',
                    marginTop: 4,
                  }}>
                    <Text style={{ fontSize: typography.fontSize.xs, color: colors.primary }}>
                      {t('dailyWords.complexity', { level: String(word.complexity) })}
                    </Text>
                  </View>
                </View>
              ) : (
                <View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <Text style={{ fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold, color: colors.text }}>
                      {word.front}
                    </Text>
                    <View style={{
                      backgroundColor: withAlpha(colors.primary, 0.1),
                      paddingHorizontal: spacing.sm,
                      paddingVertical: 2,
                      borderRadius: borderRadius.full,
                    }}>
                      <Text style={{ fontSize: typography.fontSize.xs, color: colors.primary }}>
                        {t('dailyWords.complexity', { level: String(word.complexity) })}
                      </Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: typography.fontSize.sm, color: colors.textSecondary, marginTop: 2 }}>
                    {word.back}
                  </Text>
                </View>
              )}
            </View>
          ))}
        </ScrollView>
        <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
          <Button
            title={t('dailyWords.addToDeck')}
            onPress={openDeckPicker}
            fullWidth
          />
          <Button
            title={t('dailyWords.discard')}
            variant="ghost"
            onPress={handleDiscardDailyWords}
            fullWidth
          />
        </View>
      </Modal>

      {/* ——— Deck Picker Modal ——— */}
      <Modal
        visible={deckPickerVisible}
        onClose={() => setDeckPickerVisible(false)}
        title={t('dailyWords.selectDeck')}
      >
        <ScrollView style={{ maxHeight: 300 }}>
          {languageDecks.map((deck) => (
            <TouchableOpacity
              key={deck.id}
              style={{
                paddingVertical: spacing.sm + 2,
                paddingHorizontal: spacing.sm,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
              }}
              onPress={() => handleAddToDeck(deck.id)}
            >
              <Text style={{ fontSize: typography.fontSize.md, color: colors.text }}>{deck.name}</Text>
              <Text style={{ fontSize: typography.fontSize.xs, color: colors.textSecondary }}>
                {deck.language}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View style={{ marginTop: spacing.md }}>
          <Button
            title={t('dailyWords.createNewDeck')}
            variant="secondary"
            onPress={() => {
              setDeckPickerVisible(false);
              setNewDeckModalVisible(true);
            }}
            fullWidth
          />
        </View>
      </Modal>

      {/* ——— New Deck Modal ——— */}
      <Modal
        visible={newDeckModalVisible}
        onClose={() => setNewDeckModalVisible(false)}
        title={t('dailyWords.createNewDeck')}
      >
        <Input
          label={t('dailyWords.newDeckName')}
          placeholder=""
          value={newDeckName}
          onChangeText={setNewDeckName}
        />
        <View style={{ marginTop: spacing.md }}>
          <Button
            title={t('common.create')}
            onPress={handleCreateAndAdd}
            disabled={!newDeckName.trim()}
            fullWidth
          />
        </View>
      </Modal>
      </ScrollView>

      {mandarinPlan && mandarinPlan.kind !== 'setup' ? (
        <HomePlanSheet
          visible={planSheetVisible}
          plan={mandarinPlan}
          onClose={() => setPlanSheetVisible(false)}
          onEditPlan={() => navigation.navigate('MandarinOnboarding', { edit: true })}
          onStartLesson={(lessonId) => navigation.navigate('Lesson', { lessonId })}
          onStartFallback={(lessonId) =>
            navigation.navigate('Lesson', { lessonId, quick: true })
          }
          onStartReview={(deckId, deckName) =>
            navigation.navigate('Practice', { deckId, deckName, mode: 'daily' })
          }
          onStartReturnCheck={(lessonId, stepId, canDoId, modality) =>
            navigation.navigate('ReturnCheck', {
              lessonId,
              stepId,
              canDoId,
              modality,
            })
          }
        />
      ) : null}
    </View>
  );
}
