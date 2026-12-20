import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withDelay,
  Easing,
  runOnJS,
  FadeInUp,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../i18n/TranslationContext';
import { useTheme, spacing, borderRadius, typography, withAlpha } from '../constants/theme';
import { useReduceMotion, SPRING_CONFIG } from '../utils/animation';
import { EmptyState } from '../components/EmptyState';
import { Button } from '../components/Button';
import { Badge } from '../components/Badge';
import { FlipCard } from '../components/FlipCard';
import { Confetti } from '../components/Confetti';
import {
  getCardsDueForReview,
  getRandomCardsForReview,
  recordDailyReview,
  recordFreeflowAttempt,
  getTemplateFields,
  getDeckById,
  CardWithReview,
} from '../storage/database';
import { previewAllRatings, previewRating, RATING_QUALITY } from '../utils/ratings';
import { SM2Result } from '../utils/spacedRepetition';
import { applyReverseSwap, applyReverseTextSwap } from '../utils/reverseSwap';
import { generateExample } from '../utils/ai';
import { getAiEnabled, getApiKey, getDailyNewCardLimit, getDailyWordsData } from '../utils/settings';
import { ReviewRating, TemplateField } from '../models/types';
import { RootStackParamList } from '../navigation/AppNavigator';
import {
  advanceOnFlip,
  advanceOnSwipeLeft,
  advanceOnSwipeRight,
  advanceOnRate,
  applySchedulingResult,
  splitDueRelearningCards,
} from '../utils/practiceSession';
import { toLocalDateKey } from '../utils/dates';

type Props = NativeStackScreenProps<RootStackParamList, 'Practice'>;

function createSessionId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatCountdown(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function formatScheduledInterval(
  t: (key: string, params?: Record<string, string>) => string,
  result: SM2Result | null | undefined
): string {
  if (!result) return '';
  if (result.learningStep > 0 && result.interval === 0) {
    const dueAt = new Date(result.nextReviewDate).getTime();
    const minutes = Math.max(1, Math.round((dueAt - Date.now()) / 60000));
    return t('practice.intervalMinutes', { count: String(minutes) });
  }
  return t('practice.intervalDays', { count: String(result.interval) });
}

export default function PracticeScreen({ navigation, route }: Props) {
  const { deckId, deckName, mode = 'daily', cardCount, reverse } = route.params;
  const [cards, setCards] = useState<CardWithReview[]>([]);
  const [relearningCards, setRelearningCards] = useState<CardWithReview[]>([]);
  const [relearningClock, setRelearningClock] = useState(Date.now());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [sessionComplete, setSessionComplete] = useState(false);
  const [stats, setStats] = useState({ reviewed: 0 });
  const [ratingInFlight, setRatingInFlight] = useState(false);
  const [cardResetNonce, setCardResetNonce] = useState(0);
  const [currentFields, setCurrentFields] = useState<TemplateField[]>([]);
  const [currentValues, setCurrentValues] = useState<Record<string, string>>({});
  const ratingLockRef = useRef(false);
  const sessionIdRef = useRef(createSessionId());
  const cardShownAtRef = useRef(Date.now());
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const completeScale = useSharedValue(0);
  const completeOpacity = useSharedValue(0);
  const statsOpacity = useSharedValue(0);
  const buttonsOpacity = useSharedValue(0);
  const [showConfetti, setShowConfetti] = useState(false);

  const [aiEnabled, setAiEnabled] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [deckLanguage, setDeckLanguage] = useState('');
  const [pendingDailyWords, setPendingDailyWords] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [exampleSentence, setExampleSentence] = useState('');
  const [exampleTranslation, setExampleTranslation] = useState('');
  const [examplePinyin, setExamplePinyin] = useState('');

  const againScale = useSharedValue(1);
  const hardScale = useSharedValue(1);
  const goodScale = useSharedValue(1);
  const easyScale = useSharedValue(1);

  const againAnimatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: againScale.value }] }));
  const hardAnimatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: hardScale.value }] }));
  const goodAnimatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: goodScale.value }] }));
  const easyAnimatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: easyScale.value }] }));

  const reduceMotion = useReduceMotion();
  const progressWidth = useSharedValue(0);

  const progressAnimatedStyle = useAnimatedStyle(() => ({
    width: `${progressWidth.value * 100}%`,
  }));

  React.useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const title = useMemo(() => {
    const label = mode === 'freeflow' ? t('practice.freeflow') : t('practice.dailyReview');
    const deckLabel = deckName ? `: ${deckName}` : `: ${t('practice.allDecks')}`;
    const reverseLabel = reverse ? ` (${t('practice.reverse')})` : '';
    return `${label}${deckLabel}${reverseLabel}`;
  }, [deckName, mode, reverse, t]);

  const displayFields = useMemo(
    () => applyReverseSwap(currentFields, !!reverse),
    [reverse, currentFields]
  );

  const loadCards = useCallback(async () => {
    const [enabled, key, newCardLimit] = await Promise.all([
      getAiEnabled(),
      getApiKey(),
      getDailyNewCardLimit().catch(() => 10),
    ]);
    setAiEnabled(enabled);
    setApiKey(key);
    let practiceCards: CardWithReview[];
    if (mode === 'freeflow') {
      practiceCards = await getRandomCardsForReview(deckId, cardCount ?? 10);
    } else {
      practiceCards = await getCardsDueForReview(deckId, { newCardLimit });
    }
    sessionIdRef.current = createSessionId();
    cardShownAtRef.current = Date.now();
    setCards(practiceCards);
    setRelearningCards([]);
    setRelearningClock(Date.now());
    setCurrentIndex(0);
    setIsFlipped(false);
    setSessionComplete(false);
    setStats({ reviewed: 0 });
    setCurrentFields([]);
    setCurrentValues({});

    if (mode === 'daily') {
      getDailyWordsData().then((data) => {
        const today = toLocalDateKey(new Date());
        if (data.date === today && data.words.length > 0) {
          setPendingDailyWords(true);
        }
      });
    }
  }, [deckId, mode, cardCount]);

  const nextRelearningAt = useMemo(
    () =>
      relearningCards.length > 0
        ? Math.min(
            ...relearningCards.map((card) => new Date(card.next_review_date).getTime())
          )
        : null,
    [relearningCards]
  );

  useEffect(() => {
    // Keep active cards stable while the learner is answering them. Once the
    // active queue is empty, release any relearning cards whose time is due.
    if (nextRelearningAt === null || cards.length > 0) return;
    const wait = Math.max(0, nextRelearningAt - Date.now()) + 50;
    const timer = setTimeout(() => {
      const now = Date.now();
      const { due } = splitDueRelearningCards(relearningCards, now);
      if (due.length === 0) {
        // Clock moved backwards or the timer fired a moment early; reschedule.
        setRelearningCards((current) => [...current]);
        return;
      }
      const dueIds = new Set(due.map((card) => card.id));
      setCards(due);
      setRelearningCards((current) => current.filter((card) => !dueIds.has(card.id)));
    }, wait);
    return () => clearTimeout(timer);
  }, [nextRelearningAt, relearningCards, cards.length]);

  useEffect(() => {
    if (relearningCards.length === 0 || cards.length > 0) return;
    const timer = setInterval(() => setRelearningClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [relearningCards.length, cards.length]);

  const loadCurrentCardTemplate = useCallback(async (card: CardWithReview) => {
    if (card.template_id) {
      const fields = await getTemplateFields(card.template_id);
      setCurrentFields(fields);
      if (card.field_values) {
        try { setCurrentValues(JSON.parse(card.field_values)); } catch { setCurrentValues({}); }
      } else {
        setCurrentValues({});
      }
    } else {
      setCurrentFields([]);
      setCurrentValues({});
    }
  }, []);

  useEffect(() => { loadCards(); }, [loadCards]);

  useEffect(() => {
    getAiEnabled().then(setAiEnabled).catch(() => {});
    getApiKey().then(setApiKey).catch(() => {});
  }, []);

  useEffect(() => {
    const card = cards[currentIndex];
    if (card) {
      getDeckById(card.deck_id).then((deck) => {
        if (deck) setDeckLanguage(deck.language);
      }).catch(() => {});
    } else {
      setDeckLanguage('');
    }
  }, [cards, currentIndex]);
  useEffect(() => {
    if (cards.length > 0 && currentIndex < cards.length) {
      loadCurrentCardTemplate(cards[currentIndex]);
    }
  }, [cards, currentIndex, loadCurrentCardTemplate]);

  React.useEffect(() => {
    const ratio = cards.length > 0 ? (currentIndex + 1) / cards.length : 0;
    if (reduceMotion) {
      progressWidth.value = ratio;
    } else {
      progressWidth.value = withTiming(ratio, {
        duration: 400,
        easing: Easing.out(Easing.cubic),
      });
    }
  }, [currentIndex, cards.length, reduceMotion]);

  useEffect(() => {
    cardShownAtRef.current = Date.now();
  }, [cards, currentIndex]);

  const ratingPreviews = useMemo(() => {
    const card = cards[currentIndex];
    return card
      ? previewAllRatings(card, { reviewedAt: new Date(), fuzzSeed: card.id })
      : null;
  }, [cards, currentIndex]);

  const logFreeflowAttempt = useCallback((card: CardWithReview) => {
    const durationMs = Math.max(0, Date.now() - cardShownAtRef.current);
    recordFreeflowAttempt(card, {
      sessionId: sessionIdRef.current,
      durationMs,
    }).catch((error: unknown) => {
      console.warn(
        'recordFreeflowAttempt failed:',
        error instanceof Error ? error.message : String(error)
      );
    });
  }, []);

  const finishSession = useCallback(() => {
    setSessionComplete(true);
    setShowConfetti(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  const handleFlip = () => {
    if (ratingLockRef.current) return;
    const card = cards[currentIndex];
    if (mode === 'freeflow' && isFlipped && card) {
      logFreeflowAttempt(card);
    }
    const result = advanceOnFlip({ cards, currentIndex, isFlipped, stats }, mode);
    const advanced = result.currentIndex !== currentIndex || result.isComplete;
    setCards(result.cards);
    setCurrentIndex(result.currentIndex);
    setIsFlipped(result.isFlipped);
    setStats(result.stats);
    if (advanced) {
      setExampleSentence('');
      setExampleTranslation('');
      setExamplePinyin('');
    }
    if (result.isComplete) {
      finishSession();
    }
  };

  const rateCurrentCard = useCallback(async (rating: ReviewRating) => {
    if (ratingLockRef.current) return;
    const card = cards[currentIndex];
    if (!card) return;

    ratingLockRef.current = true;
    setRatingInFlight(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const quality = RATING_QUALITY[rating];
    const reviewedAt = new Date().toISOString();
    const next = previewRating(card, rating, {
      reviewedAt,
      fuzzSeed: card.id,
    });
    const durationMs = Math.max(0, Date.now() - cardShownAtRef.current);

    try {
      await recordDailyReview(card, rating, next, {
        reviewedAt,
        sessionId: sessionIdRef.current,
        durationMs,
      });
    } catch (error: unknown) {
      ratingLockRef.current = false;
      setRatingInFlight(false);
      console.error(
        'recordDailyReview failed:',
        error instanceof Error ? error.message : String(error)
      );
      // A swipe already animated the card away inside FlipCard. Remount it on
      // the front so a failed write can never leave the learner on a blank card.
      setIsFlipped(false);
      setCardResetNonce((nonce) => nonce + 1);
      Alert.alert(t('practice.saveErrorTitle'), t('practice.saveErrorBody'));
      return;
    }

    // Replace the current card before re-queueing it. Without this, an Again
    // followed by Good later in the same session would calculate from the
    // pre-lapse schedule and overwrite the lapse.
    const updatedCard = applySchedulingResult(card, next, reviewedAt);
    const updatedCards = cards.map((item) =>
      item.id === card.id ? updatedCard : item
    );
    const result = advanceOnRate(
      { cards: updatedCards, currentIndex, isFlipped: true, stats },
      quality
    );
    if (quality === 0) {
      setRelearningClock(Date.now());
      setRelearningCards((current) =>
        current.some((item) => item.id === updatedCard.id)
          ? current.map((item) => (item.id === updatedCard.id ? updatedCard : item))
          : [...current, updatedCard]
      );
    }
    const hasPendingRelearning =
      quality === 0 || relearningCards.length > 0;
    let nextIndex = result.currentIndex;
    if (result.isComplete && hasPendingRelearning) {
      // Do not celebrate a finished session while a failed card is still
      // waiting for its timed relearning slot.
      setCards([]);
      nextIndex = 0;
    } else {
      setCards(result.cards);
    }
    setCurrentIndex(nextIndex);
    setIsFlipped(result.isFlipped);
    setStats(result.stats);
    setExampleSentence('');
    setExampleTranslation('');
    setExamplePinyin('');
    ratingLockRef.current = false;
    setRatingInFlight(false);

    if (result.isComplete && !hasPendingRelearning) {
      finishSession();
    }
  }, [cards, currentIndex, stats, t, finishSession, relearningCards.length]);

  const handleSwipeLeft = () => {
    if (!isFlipped || ratingLockRef.current) return;
    if (mode === 'daily') {
      // Swiping left on a back face means Again. Use the same path as the
      // button so it re-queues the card and records the lapse consistently.
      void rateCurrentCard('again');
      return;
    }
    const card = cards[currentIndex];
    if (card) logFreeflowAttempt(card);
    const result = advanceOnSwipeLeft({ cards, currentIndex, isFlipped, stats }, mode);
    setCards(result.cards);
    setCurrentIndex(result.currentIndex);
    setIsFlipped(result.isFlipped);
    setStats(result.stats);
    setExampleSentence('');
    setExampleTranslation('');
    setExamplePinyin('');
    if (result.isComplete) {
      finishSession();
    }
  };

  const handleSwipeRight = () => {
    if (!isFlipped || ratingLockRef.current) return;
    const result = advanceOnSwipeRight({ cards, currentIndex, isFlipped, stats });
    setCards(result.cards);
    setCurrentIndex(result.currentIndex);
    setIsFlipped(result.isFlipped);
  };

  const handleGenerateExample = async () => {
    const card = cards[currentIndex];
    if (!card) return;
    const word = card.front_text.trim();
    if (!word || !deckLanguage || !apiKey) return;
    setGenerating(true);
    const result = await generateExample(word, deckLanguage, apiKey);
    setGenerating(false);
    if (result) {
      setExampleSentence(result.sentence);
      setExampleTranslation(result.translation);
      setExamplePinyin(result.pinyin);
    }
  };

  const styles = useMemo(() => StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    progressContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.lg,
      gap: spacing.sm,
    },
    progressBar: {
      flex: 1,
      height: 6,
      backgroundColor: colors.border,
      borderRadius: 3,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      backgroundColor: colors.primary,
      borderRadius: 3,
    },
    progressText: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.bold,
      color: colors.textSecondary,
      minWidth: 32,
      textAlign: 'right',
    },
    cardWrapper: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    ratingContainer: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      paddingHorizontal: spacing.sm,
      paddingBottom: spacing.lg,
      paddingTop: spacing.sm,
      backgroundColor: colors.background,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    ratingLabel: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    ratingButtons: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    rateButton: {
      flex: 1,
      paddingVertical: 16,
      borderRadius: borderRadius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rateButtonText: {
      color: colors.textInverse,
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.bold,
    },
    rateInterval: {
      color: withAlpha(colors.textInverse, 0.7),
      fontSize: typography.fontSize.xs,
      marginTop: 2,
    },
    completeContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: spacing.xl,
    },
    completeIconWrap: {
      width: 100,
      height: 100,
      borderRadius: borderRadius.full,
      backgroundColor: withAlpha(colors.warning, 0.12),
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: spacing.lg,
    },
    completeTitle: {
      fontSize: typography.fontSize.xxl,
      fontWeight: typography.fontWeight.heavy,
      color: colors.text,
      marginBottom: spacing.sm,
    },
    completeStat: {
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.bold,
      color: colors.text,
    },
    completeSubtitle: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
      marginTop: spacing.xs,
    },
    completeButtons: {
      marginTop: spacing.xl,
      width: '100%',
      maxWidth: 280,
    },
    floatingHeader: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 10,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingTop: insets.top + spacing.sm,
      paddingBottom: spacing.sm,
    },
    floatingBackButton: {
      width: 44,
      height: 44,
      borderRadius: borderRadius.full,
      backgroundColor: colors.surface,
      justifyContent: 'center',
      alignItems: 'center',
    },
    floatingSpacer: {
      width: 44,
    },
    floatingPill: {
      flex: 1,
      alignItems: 'center',
    },
    floatingPillInner: {
      backgroundColor: withAlpha(colors.primary, 0.12),
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.sm + 2,
      borderRadius: borderRadius.full,
    },
    floatingPillText: {
      fontSize: typography.fontSize.lg,
      fontWeight: typography.fontWeight.bold,
      color: colors.primary,
    },
    generateButton: {
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.full,
      backgroundColor: withAlpha(colors.primary, 0.1),
      marginBottom: spacing.sm,
    },
    generateButtonText: {
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      color: colors.primary,
    },
    exampleSentence: {
      fontSize: typography.fontSize.xl,
      fontWeight: typography.fontWeight.semibold,
      color: colors.text,
      textAlign: 'center',
    },
    exampleTranslation: {
      fontSize: typography.fontSize.md,
      color: colors.textSecondary,
      textAlign: 'center',
      marginTop: spacing.md,
    },
    exampleDivider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: spacing.md,
    },
    leechNotice: {
      marginHorizontal: spacing.lg,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: withAlpha(colors.warning, 0.14),
      color: colors.warning,
      fontSize: typography.fontSize.xs,
      fontWeight: typography.fontWeight.semibold,
      textAlign: 'center',
    },
  }), [colors, insets]);

  if (sessionComplete) {
    return (
      <View style={styles.container}>
        <View style={styles.floatingHeader}>
          <TouchableOpacity
            style={styles.floatingBackButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.goBack')}
          >
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.floatingPill}>
            <View style={styles.floatingPillInner}>
              <Text style={styles.floatingPillText} numberOfLines={2}>{title}</Text>
            </View>
          </View>
          <View style={styles.floatingSpacer} />
        </View>
        <Confetti trigger={showConfetti} />
        <View style={styles.completeContainer}>
          <View style={styles.completeIconWrap}>
            <Ionicons name="trophy" size={56} color={colors.warning} />
          </View>
          <Text style={styles.completeTitle}>
            {t('practice.sessionComplete')}
          </Text>
          <View style={{ alignItems: 'center' }}>
            <Text style={styles.completeStat}>
              {stats.reviewed} {stats.reviewed === 1 ? t('practice.cardReviewed') : t('practice.cardsReviewed')}
            </Text>
            {mode === 'daily' && (
              <Text style={styles.completeSubtitle}>
                {t('practice.repetitionsSaved')}
              </Text>
            )}
          </View>
          {pendingDailyWords && (
            <TouchableOpacity
              style={{
                backgroundColor: withAlpha(colors.primary, 0.08),
                borderRadius: borderRadius.lg,
                padding: spacing.md,
                marginTop: spacing.lg,
                width: '100%',
                alignItems: 'center',
                gap: spacing.xs,
              }}
              onPress={() => {
                navigation.navigate('MainTabs');
              }}
              accessibilityRole="button"
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Ionicons name="sparkles" size={18} color={colors.primary} />
                <Text style={{
                  fontSize: typography.fontSize.sm,
                  fontWeight: typography.fontWeight.semibold,
                  color: colors.primary,
                }}>{t('dailyWords.waiting')}</Text>
              </View>
              <Text style={{
                fontSize: typography.fontSize.xs,
                color: colors.textSecondary,
                textAlign: 'center',
              }}>{t('dailyWords.reviewNow')}</Text>
            </TouchableOpacity>
          )}
          <View style={styles.completeButtons}>
            <Button
              title={t('common.done')}
              onPress={() => {
                navigation.goBack();
              }}
            />
            <Button
              title={t('practice.reviewAgain')}
              variant="secondary"
              onPress={() => {
                setShowConfetti(false);
                loadCards();
              }}
              style={{ marginTop: spacing.sm }}
            />
          </View>
        </View>
      </View>
    );
  }

  if (cards.length === 0 && nextRelearningAt !== null) {
    const remaining = Math.max(0, nextRelearningAt - relearningClock);
    return (
      <View style={styles.container}>
        <View style={styles.floatingHeader}>
          <TouchableOpacity
            style={styles.floatingBackButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.goBack')}
          >
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.floatingPill}>
            <View style={styles.floatingPillInner}>
              <Text style={styles.floatingPillText} numberOfLines={2}>{title}</Text>
            </View>
          </View>
          <View style={styles.floatingSpacer} />
        </View>
        <View style={styles.completeContainer}>
          <View style={styles.completeIconWrap}>
            <Ionicons name="time-outline" size={52} color={colors.warning} />
          </View>
          <Text style={styles.completeTitle}>{t('practice.relearningTitle')}</Text>
          <Text style={styles.completeStat}>
            {t('practice.relearningIn', { time: formatCountdown(remaining) })}
          </Text>
          <Text style={styles.completeSubtitle}>
            {t('practice.relearningSubtitle')}
          </Text>
        </View>
      </View>
    );
  }

  if (cards.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.floatingHeader}>
          <TouchableOpacity
            style={styles.floatingBackButton}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.goBack')}
          >
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.floatingPill}>
            <View style={styles.floatingPillInner}>
              <Text style={styles.floatingPillText} numberOfLines={2}>{title}</Text>
            </View>
          </View>
          <View style={styles.floatingSpacer} />
        </View>
        <EmptyState
          title={t('practice.noCardsTitle')}
          subtitle={t('practice.noCardsSubtitle')}
        />
      </View>
    );
  }

  const currentCard = cards[currentIndex];

  return (
    <View style={styles.container}>
      <View style={styles.floatingHeader}>
        <TouchableOpacity
          style={styles.floatingBackButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.floatingPill}>
          <View style={styles.floatingPillInner}>
            <Text style={styles.floatingPillText} numberOfLines={2}>{title}</Text>
          </View>
        </View>
        <View style={styles.floatingSpacer} />
      </View>
      <Animated.View style={styles.cardWrapper}>
        <Animated.View
          key={`${currentCard?.id ?? currentIndex}-${cardResetNonce}`}
          entering={reduceMotion ? undefined : FadeInUp.duration(250)}
          style={{ flex: 1, justifyContent: 'center', alignItems: 'center', width: '100%' }}
        >
          <FlipCard
            frontText={applyReverseTextSwap(currentCard.front_text, currentCard.back_text, !!reverse).frontText}
            backText={applyReverseTextSwap(currentCard.front_text, currentCard.back_text, !!reverse).backText}
            isFlipped={isFlipped}
            onFlip={handleFlip}
            onSwipeLeft={handleSwipeLeft}
            onSwipeRight={handleSwipeRight}
            templateFields={displayFields.length > 0 ? displayFields : undefined}
            fieldValues={Object.keys(currentValues).length > 0 ? currentValues : undefined}
            exampleSentence={exampleSentence || undefined}
            exampleTranslation={exampleTranslation || undefined}
            examplePinyin={examplePinyin || undefined}
          />
        </Animated.View>
      </Animated.View>

      {currentCard?.leeched && (
        <Text style={styles.leechNotice}>{t('practice.leechNotice')}</Text>
      )}

      {aiEnabled && deckLanguage !== '' && apiKey !== '' && (
        <TouchableOpacity
          style={styles.generateButton}
          onPress={handleGenerateExample}
          disabled={generating}
          accessibilityRole="button"
          accessibilityLabel={t('a11y.generateExample')}
        >
          <Ionicons
            name={generating ? 'hourglass-outline' : 'sparkles-outline'}
            size={16}
            color={colors.primary}
          />
          <Text style={styles.generateButtonText}>
            {generating ? t('practice.generating') : t('practice.example')}
          </Text>
        </TouchableOpacity>
      )}

      <View style={styles.progressContainer}>
        <View style={styles.progressBar}>
          <Animated.View style={[styles.progressFill, progressAnimatedStyle]} />
        </View>
        <Text style={styles.progressText}>
          {currentIndex + 1}/{cards.length}
        </Text>
      </View>

      {isFlipped && mode === 'daily' && (
        <View style={styles.ratingContainer}>
          <Text style={styles.ratingLabel}>{t('practice.ratingLabel')}</Text>
          <View style={styles.ratingButtons}>
            <Animated.View style={[againAnimatedStyle, { flex: 1 }]}>
              <Pressable
                style={[styles.rateButton, { backgroundColor: colors.again }]}
                onPress={() => rateCurrentCard('again')}
                disabled={ratingInFlight}
                onPressIn={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                  if (!reduceMotion) againScale.value = withSpring(0.95, SPRING_CONFIG);
                }}
                onPressOut={() => {
                  if (!reduceMotion) againScale.value = withSpring(1, SPRING_CONFIG);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('a11y.rateAgain')}
              >
                <Text style={styles.rateButtonText}>{t('practice.again')}</Text>
                <Text style={styles.rateInterval}>
                  {formatScheduledInterval(t, ratingPreviews?.again)}
                </Text>
              </Pressable>
            </Animated.View>
            <Animated.View style={[hardAnimatedStyle, { flex: 1 }]}>
              <Pressable
                style={[styles.rateButton, { backgroundColor: colors.hard }]}
                onPress={() => rateCurrentCard('hard')}
                disabled={ratingInFlight}
                onPressIn={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  if (!reduceMotion) hardScale.value = withSpring(0.95, SPRING_CONFIG);
                }}
                onPressOut={() => {
                  if (!reduceMotion) hardScale.value = withSpring(1, SPRING_CONFIG);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('a11y.rateHard')}
              >
                <Text style={styles.rateButtonText}>{t('practice.hard')}</Text>
                <Text style={styles.rateInterval}>
                  {formatScheduledInterval(t, ratingPreviews?.hard)}
                </Text>
              </Pressable>
            </Animated.View>
            <Animated.View style={[goodAnimatedStyle, { flex: 1 }]}>
              <Pressable
                style={[styles.rateButton, { backgroundColor: colors.good }]}
                onPress={() => rateCurrentCard('good')}
                disabled={ratingInFlight}
                onPressIn={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  if (!reduceMotion) goodScale.value = withSpring(0.95, SPRING_CONFIG);
                }}
                onPressOut={() => {
                  if (!reduceMotion) goodScale.value = withSpring(1, SPRING_CONFIG);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('a11y.rateGood')}
              >
                <Text style={styles.rateButtonText}>{t('practice.good')}</Text>
                <Text style={styles.rateInterval}>
                  {formatScheduledInterval(t, ratingPreviews?.good)}
                </Text>
              </Pressable>
            </Animated.View>
            <Animated.View style={[easyAnimatedStyle, { flex: 1 }]}>
              <Pressable
                style={[styles.rateButton, { backgroundColor: colors.easy }]}
                onPress={() => rateCurrentCard('easy')}
                disabled={ratingInFlight}
                onPressIn={() => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  if (!reduceMotion) easyScale.value = withSpring(0.95, SPRING_CONFIG);
                }}
                onPressOut={() => {
                  if (!reduceMotion) easyScale.value = withSpring(1, SPRING_CONFIG);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('a11y.rateEasy')}
              >
                <Text style={styles.rateButtonText}>{t('practice.easy')}</Text>
                <Text style={styles.rateInterval}>
                  {formatScheduledInterval(t, ratingPreviews?.easy)}
                </Text>
              </Pressable>
            </Animated.View>
          </View>
        </View>
      )}
    </View>
  );
}
