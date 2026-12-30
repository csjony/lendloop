/**
 * AsyncLocalStorage for the browser. convex-test keeps "who is calling" and "which transaction"
 * in Node's AsyncLocalStorage, which browsers don't have. The build lowers async/await to
 * promises (see build.mjs), so carrying the context through .then and timers is enough:
 * a callback runs with the context that was current when it was registered.
 */
type Context = ReadonlyMap<object, unknown>;
let current: Context = new Map();

function bind<F extends ((...args: never[]) => unknown) | null | undefined>(fn: F): F {
  if (typeof fn !== "function") return fn;
  const captured = current;
  return function (this: unknown, ...args: never[]) {
    const before = current;
    current = captured;
    try {
      return fn.apply(this, args);
    } finally {
      current = before;
    }
  } as F;
}

const nativeThen = Promise.prototype.then;
Promise.prototype.then = function (this: Promise<unknown>, onOk, onError) {
  return nativeThen.call(this, bind(onOk as never), bind(onError as never));
} as typeof nativeThen;

for (const name of ["setTimeout", "queueMicrotask"] as const) {
  const native = globalThis[name].bind(globalThis) as (cb: () => void, ...rest: unknown[]) => unknown;
  (globalThis as Record<string, unknown>)[name] = (cb: () => void, ...rest: unknown[]) => native(bind(cb), ...rest);
}

export class AsyncLocalStorage<T> {
  getStore(): T | undefined {
    return current.get(this) as T | undefined;
  }
  run<R>(store: T, fn: () => R): R {
    return this.#with(new Map(current).set(this, store), fn);
  }
  exit<R>(fn: () => R): R {
    const next = new Map(current);
    next.delete(this);
    return this.#with(next, fn);
  }
  #with<R>(next: Context, fn: () => R): R {
    const before = current;
    current = next;
    try {
      return fn();
    } finally {
      current = before;
    }
  }
}
