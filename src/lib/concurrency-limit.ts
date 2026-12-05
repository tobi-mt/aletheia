export type ConcurrencyLimiter = <T>(task: () => Promise<T>) => Promise<T>;

export function createConcurrencyLimiter(maxConcurrent: number): ConcurrencyLimiter {
  const limit = Math.max(1, Math.floor(Number.isFinite(maxConcurrent) ? maxConcurrent : 1));
  let active = 0;
  const waiting: Array<() => void> = [];

  const release = () => {
    const next = waiting.shift();
    if (next) {
      // Hand the slot straight to the next waiter so `active` never over-admits.
      next();
    } else {
      active -= 1;
    }
  };

  return async <T>(task: () => Promise<T>) => {
    if (active < limit) {
      active += 1;
    } else {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }

    try {
      return await task();
    } finally {
      release();
    }
  };
}

/** Shares one in-flight promise between identical concurrent calls; nothing is cached after it settles. */
export function coalesceInFlight<A extends unknown[], T>(keyOf: (...args: A) => string, task: (...args: A) => Promise<T>) {
  const inFlight = new Map<string, Promise<T>>();

  return (...args: A): Promise<T> => {
    const key = keyOf(...args);
    const existing = inFlight.get(key);
    if (existing) {
      return existing;
    }

    const promise = task(...args).finally(() => {
      inFlight.delete(key);
    });
    inFlight.set(key, promise);
    return promise;
  };
}
