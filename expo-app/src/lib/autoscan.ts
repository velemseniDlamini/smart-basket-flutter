/** How much gravity and movement the phone feels on each side, in g. */
export type Motion = { x: number; y: number; z: number };
export type Steady = {
  /** A slowly following average of the readings. */
  average: Motion;
  /** Since when the phone has been held still. */
  stillSince: number;
  /** The phone has moved since the last photo, so it may be on another label. */
  moved: boolean;
};

/** Hands are never quite still, so this is above their natural shake. */
const STILL = 0.035;
const MOVED = 0.07;
const STILL_MS = 600;
/** The server answers ten reads a minute, so one is kept spare. */
const MAX_A_MINUTE = 9;
const MINUTE = 60_000;

export function feel(before: Steady | null, now: Motion, time: number): Steady {
  if (!before) return { average: now, stillSince: time, moved: true };
  const { average } = before;
  const change = Math.hypot(now.x - average.x, now.y - average.y, now.z - average.z);
  const follow = (from: number, to: number) => from + (to - from) * 0.3;
  return {
    average: {
      x: follow(average.x, now.x),
      y: follow(average.y, now.y),
      z: follow(average.z, now.z),
    },
    stillSince: change > STILL ? time : before.stillSince,
    moved: before.moved || change > MOVED,
  };
}

/** The phone was brought to a label and is now held still. */
export const isSettled = (steady: Steady, time: number) =>
  steady.moved && time - steady.stillSince >= STILL_MS;

/** How long to wait before another photo may be sent. `sent` holds when the earlier ones were. */
export function waitFor(sent: number[], time: number) {
  const recent = sent.filter((at) => time - at < MINUTE);
  return recent.length < MAX_A_MINUTE ? 0 : recent[recent.length - MAX_A_MINUTE] + MINUTE - time;
}

export type Seen = { name: string; price: number };

const words = (name: string) => new Set(name.toLowerCase().match(/[\p{L}\d]{2,}/gu));

/** The same label read twice. The reader may spell a word differently the second time. */
export function sameLabel(a: Seen, b: Seen) {
  if (Math.abs(a.price - b.price) >= 0.005) return false;
  const [first, second] = [words(a.name), words(b.name)];
  const shared = [...first].filter((word) => second.has(word)).length;
  return shared >= Math.max(first.size, second.size) * 0.6;
}
