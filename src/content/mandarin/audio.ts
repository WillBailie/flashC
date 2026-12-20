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
};

export function getMandarinAudio(audioKey: string): number {
  const source = MANDARIN_AUDIO[audioKey];
  if (source === undefined) {
    throw new Error(`Unknown Mandarin audio key: ${audioKey}`);
  }
  return source;
}
