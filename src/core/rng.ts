export const rngVersion = "mulberry32-v1";

function stream(state: number) {
  return { state: state >>> 0, draws: 0 };
}

export function seedStreams(seed: number) {
  if (seed !== (seed >>> 0)) throw new RangeError("Expected uint32 seed");
  return {
    map: stream(seed ^ 0x243f6a88),
    combat: stream(seed ^ 0x85a308d3),
    reward: stream(seed ^ 0x13198a2e),
    shuffle: stream(seed ^ 0x03707344),
  };
}

export type Streams = ReturnType<typeof seedStreams>;
type Stream = Streams[keyof Streams];

export function next(stream: Stream): number {
  stream.draws++;
  stream.state = (stream.state + 0x6d2b79f5) >>> 0;
  let x = stream.state;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 0x100000000;
}

export function shuffle(cards: string[], streams: Streams) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(next(streams.shuffle) * (i + 1));
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
}
