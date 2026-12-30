export const maxEffects = 256;
export const maxPending = 64;

type Effect = () => void;

// One budget per accepted command, shared by all its phase drains.
export class EffectQueue {
  #remaining = maxEffects;
  #queue: { effect: Effect; label: string }[] = [];
  #draining = false;

  get pending() {
    return this.#queue.length;
  }

  enqueue(effect: Effect, label = "") {
    if (this.pending >= maxPending) throw new Error("effect loop: pending limit");
    this.#queue.push({ effect, label });
  }

  get labels() { return this.#queue.map(item => item.label); }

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
        this.#queue.shift()!.effect();
      }
    } finally {
      this.#draining = false;
    }
  }
}
