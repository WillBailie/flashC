export const MANDARIN_AUDIO: Record<string, number> = {
  hello: require('../../../assets/audio/mandarin/hello.wav'),
  order_coffee: require('../../../assets/audio/mandarin/order_coffee.wav'),
  order_tea: require('../../../assets/audio/mandarin/order_tea.wav'),
  how_much: require('../../../assets/audio/mandarin/how_much.wav'),
  for_here: require('../../../assets/audio/mandarin/for_here.wav'),
  to_go: require('../../../assets/audio/mandarin/to_go.wav'),
  dialogue_what_would_you_like: require('../../../assets/audio/mandarin/dialogue_what_would_you_like.wav'),
  dialogue_order_coffee: require('../../../assets/audio/mandarin/dialogue_order_coffee.wav'),
  dialogue_here_or_to_go: require('../../../assets/audio/mandarin/dialogue_here_or_to_go.wav'),
  dialogue_to_go_price: require('../../../assets/audio/mandarin/dialogue_to_go_price.wav'),
  whats_your_name: require('../../../assets/audio/mandarin/whats_your_name.wav'),
  my_name: require('../../../assets/audio/mandarin/my_name.wav'),
  nice_to_meet: require('../../../assets/audio/mandarin/nice_to_meet.wav'),
  where_from: require('../../../assets/audio/mandarin/where_from.wav'),
  im_british: require('../../../assets/audio/mandarin/im_british.wav'),
  practice_chinese: require('../../../assets/audio/mandarin/practice_chinese.wav'),
  dialogue_intro_ask_name: require('../../../assets/audio/mandarin/dialogue_intro_ask_name.wav'),
  dialogue_intro_answer: require('../../../assets/audio/mandarin/dialogue_intro_answer.wav'),
  dialogue_intro_where_from: require('../../../assets/audio/mandarin/dialogue_intro_where_from.wav'),
  dialogue_intro_from_practice: require('../../../assets/audio/mandarin/dialogue_intro_from_practice.wav'),
  dialogue_intro_reply: require('../../../assets/audio/mandarin/dialogue_intro_reply.wav'),
  excuse_where_subway: require('../../../assets/audio/mandarin/excuse_where_subway.wav'),
  go_straight: require('../../../assets/audio/mandarin/go_straight.wav'),
  turn_left: require('../../../assets/audio/mandarin/turn_left.wav'),
  how_far: require('../../../assets/audio/mandarin/how_far.wav'),
  five_min_walk: require('../../../assets/audio/mandarin/five_min_walk.wav'),
  got_it_thanks: require('../../../assets/audio/mandarin/got_it_thanks.wav'),
  dialogue_transit_straight_left: require('../../../assets/audio/mandarin/dialogue_transit_straight_left.wav'),
  dialogue_transit_five_min: require('../../../assets/audio/mandarin/dialogue_transit_five_min.wav'),
};

export function getMandarinAudio(audioKey: string): number {
  const source = MANDARIN_AUDIO[audioKey];
  if (source === undefined) {
    throw new Error(`Unknown Mandarin audio key: ${audioKey}`);
  }
  return source;
}
