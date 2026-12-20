import { LessonDefinition } from '../lessonTypes';
import { MANDARIN_CAFE_LESSON } from './cafeLesson';
import { MANDARIN_INTRO_LESSON } from './introLesson';
import { MANDARIN_TRANSIT_LESSON } from './transitLesson';

export type MandarinGoalId =
  | 'first-trip-cafe'
  | 'introductions'
  | 'getting-around';

export interface MandarinGoal {
  id: MandarinGoalId;
  title: string;
  description: string;
  lessonId: string;
  /** Unscored dialogue lines that make a good optional daily stretch. */
  stretchPhraseKeys: string[];
}

export const MANDARIN_LESSONS: LessonDefinition[] = [
  MANDARIN_CAFE_LESSON,
  MANDARIN_INTRO_LESSON,
  MANDARIN_TRANSIT_LESSON,
];

export const DEFAULT_MANDARIN_GOAL_ID: MandarinGoalId = 'first-trip-cafe';

export const MANDARIN_GOALS: MandarinGoal[] = [
  {
    id: 'first-trip-cafe',
    title: 'Order at a café',
    description: 'Order a drink, ask the price, and handle the café follow-up.',
    lessonId: 'zh-cafe-01',
    stretchPhraseKeys: [
      'dialogue_what_would_you_like',
      'dialogue_here_or_to_go',
      'dialogue_to_go_price',
    ],
  },
  {
    id: 'introductions',
    title: 'Meet someone new',
    description: 'Share your name, ask where someone is from, and keep the conversation going.',
    lessonId: 'zh-intro-01',
    stretchPhraseKeys: [
      'dialogue_intro_ask_name',
      'dialogue_intro_where_from',
      'dialogue_intro_from_practice',
    ],
  },
  {
    id: 'getting-around',
    title: 'Find your way',
    description: 'Ask where the subway is and follow simple directions.',
    lessonId: 'zh-transit-01',
    stretchPhraseKeys: [
      'dialogue_transit_straight_left',
      'dialogue_transit_five_min',
    ],
  },
];

export const MANDARIN_PACK = {
  id: 'mandarin-first-trip',
  language: 'zh-CN',
  displayName: 'Mandarin Chinese',
  deckName: 'Mandarin Starter',
  deckDescription: 'First-trip Mandarin phrases from Linguivity.',
  lessons: MANDARIN_LESSONS,
} as const;

export function getMandarinLesson(lessonId: string): LessonDefinition | null {
  return MANDARIN_LESSONS.find((lesson) => lesson.id === lessonId) ?? null;
}

export function getMandarinGoal(goalId: string): MandarinGoal {
  return (
    MANDARIN_GOALS.find((goal) => goal.id === goalId) ??
    MANDARIN_GOALS.find((goal) => goal.id === DEFAULT_MANDARIN_GOAL_ID)!
  );
}

/** The chosen goal's lesson goes first; the rest of the starter path follows. */
export function getOrderedMandarinLessons(goalId: string): LessonDefinition[] {
  const goal = getMandarinGoal(goalId);
  const focus = MANDARIN_LESSONS.find((lesson) => lesson.id === goal.lessonId);
  if (!focus) return MANDARIN_LESSONS;
  return [focus, ...MANDARIN_LESSONS.filter((lesson) => lesson.id !== focus.id)];
}
