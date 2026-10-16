import { ChaChaStream } from "./chachaStream";
import { fisherYates } from "./fisherYates";
import { randomBelow, randomFloat } from "./uniform";

/*
 * Cryptographically secure randomness: everything is drawn from a ChaCha20 keystream.
 *
 * The key is random, unless a `seed` is given, in which case the sequence is
 * reproducible. The sequence for a given seed is part of the API: changing it changes
 * every seeded test and replay.
 *
 * Without a seed, there is nothing to do. With one:
 * - In tests, any string works.
 * - In a real match, anyone who knows the seed can predict everything: generate it with
 *   `randomBytes(32).toString("hex")` from `node:crypto`, and never send it to the
 *   players. Don't use a match id or a timestamp.
 * - Never use the same seed twice, it gives the same sequence. To create one instance
 *   per move, derive the seeds: `${matchSeed}:${moveIndex}`.
 */
export class Random {
  #stream: ChaChaStream;

  constructor({ seed }: { seed?: string } = {}) {
    // Most likely an empty environment variable, and it would silently give a
    // predictable stream.
    if (seed === "") {
      throw new Error("empty seed: omit it for a random key");
    }
    this.#stream =
      seed === undefined
        ? ChaChaStream.withRandomKey()
        : ChaChaStream.fromSeed(seed);
  }

  #uint32 = () => this.#stream.uint32();

  #below = (n: number) => randomBelow(this.#uint32, n);

  shuffled<T>(array: readonly T[]): T[] {
    const result = [...array];
    fisherYates(result, this.#below);
    return result;
  }

  sample<T>(array: readonly T[]): T;
  sample<T>(array: readonly T[], { size }: { size: number }): T[];
  sample<T>(array: readonly T[], { size }: { size?: number } = {}): T[] | T {
    if (array.length === 0) {
      throw new Error("can not sample from empty array");
    }
    if (size === undefined) {
      return array[this.#below(array.length)]!;
    }
    const n = Math.max(0, Math.min(size, array.length));
    const pool = [...array];
    fisherYates(pool, this.#below, n);
    return pool.slice(0, n);
  }

  dice(n: number): number;
  dice(n: number, arg1: { size: number }): number[];
  dice(n: number, { size }: { size?: number } = {}): number | number[] {
    if (!Number.isSafeInteger(n) || n < 1) {
      throw new RangeError(`dice: expected a positive integer, got ${n}`);
    }
    if (size === undefined) {
      return this.randomInt(1, n + 1);
    }
    return this.randomInt(1, n + 1, { size });
  }

  d6(): number;
  d6(arg0: { size: number }): number[];
  d6({ size }: { size?: number } = {}): number | number[] {
    if (size === undefined) {
      return this.dice(6);
    }
    return this.dice(6, { size });
  }

  // `max` is excluded.
  randomInt(max: number): number;
  randomInt(min: number, max: number): number;
  randomInt(min: number, max: number, { size }: { size: number }): number[];
  randomInt(max: number, { size }: { size: number }): number[];
  randomInt(
    arg0: number,
    arg1?: number | { size: number },
    arg2?: { size: number },
  ): number | number[] {
    let min: number;
    let max: number;

    if (typeof arg1 !== "number") {
      min = 0;
      max = arg0;
    } else {
      min = arg0;
      max = arg1;
    }

    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
      throw new RangeError(
        `randomInt: expected integers, got min=${min} and max=${max}`,
      );
    }
    if (min >= max) {
      throw new RangeError(
        `randomInt: empty range, got min=${min} and max=${max} (excluded)`,
      );
    }

    let size = 1;
    let many = false;
    if (typeof arg1 === "object" && typeof arg1.size === "number") {
      size = arg1.size;
      many = true;
    } else if (typeof arg2 === "object" && typeof arg2.size === "number") {
      size = arg2.size;
      many = true;
    }

    const values = Array(size)
      .fill(undefined)
      .map(() => min + this.#below(max - min));

    if (!many) {
      const first = values[0];
      if (first === undefined) {
        throw new Error("randomInt returned undefined");
      }
      return first;
    }

    return values;
  }

  uniform(): number;
  uniform(arg0: { size: number }): number[];
  uniform({ size }: { size?: number } = {}): number | number[] {
    if (size === undefined) {
      return randomFloat(this.#uint32);
    }
    return Array(size)
      .fill(undefined)
      .map(() => randomFloat(this.#uint32));
  }

  bernoulli(p?: number): boolean;
  bernoulli(p: number, arg1: { size: number }): boolean[];
  bernoulli(
    p: number = 0.5,
    { size }: { size?: number } = {},
  ): boolean | boolean[] {
    if (size === undefined) {
      return this.uniform() < p;
    }
    return Array(size)
      .fill(undefined)
      .map(() => this.uniform() < p);
  }
}

/*
 * Testing utils
 */

export class RandomMock extends Random {
  nextValues: any[];
  nextIndex: number;

  constructor(options?: { seed?: string }) {
    super(options);

    this.nextValues = [];
    this.nextIndex = 0;

    for (const key of Object.getOwnPropertyNames(Random.prototype)) {
      const proto = Object.getPrototypeOf(this);
      // Ignore properties potentially overriden by subclasses.
      if (Object.prototype.hasOwnProperty.call(proto, key)) {
        continue;
      }
      const original = (this as any)[key];
      if (typeof original === "function" && key !== "constructor") {
        (this as any)[key] = (...args: any[]) => {
          if (this.nextValues.length) {
            return this.nextValues.shift();
          }

          // eslint-disable-next-line @typescript-eslint/no-unsafe-call
          return original.apply(this, args);
        };
      }
    }
  }

  // Backward compatibility
  next(value: any): void {
    this.setNextValues([value]);
  }

  setNextValues(values: readonly any[]) {
    this.nextValues = [...this.nextValues, ...values];
  }
}
