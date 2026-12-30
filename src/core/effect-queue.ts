export const maxEffects = 256;
export const maxPending = 64;

type Effect = () => void;

// One budget per accepted command, shared by all its phase drains.
export class EffectQueue {
  #remaining = maxEffects;
  #queue: Effect[] = [];
  #draining = false;

  get pending() {
    return this.#queue.length;
  }

  enqueue(effect: Effect) {
    if (this.pending >= maxPending) throw new Error("effect loop: pending limit");
    this.#queue.push(effect);
  }

  discard() {
    this.#queue.length = 0;
  }

  drain() {
    if (this.#draining) throw new Error("effect loop: recursive drain");
    this.#draining = true;
    try {
      while (this.pending) {
        if (this.#remaining === 0) throw new Error("effect loop: step budget");
        this.#remaining--;
        this.#queue.shift()!();
      }
    } finally {
      this.#draining = false;
    }
  }
}
