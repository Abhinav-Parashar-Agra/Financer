/** Injectable clock so date boundaries are deterministic in tests. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export function fixedClock(instant: Date | string): Clock {
  const fixed = typeof instant === 'string' ? new Date(instant) : new Date(instant.getTime());
  if (Number.isNaN(fixed.getTime())) {
    throw new RangeError(`Invalid fixed clock instant: "${String(instant)}"`);
  }
  return { now: () => new Date(fixed.getTime()) };
}
