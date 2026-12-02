// Workaround for an upstream expo/fetch bug on Android (expo ~57):
// ExpoFetchModule exposes NativeRequest.cancel as an AsyncFunction (returning a Promise),
// while expo/fetch's AbortSignal listener invokes `request.cancel()` fire-and-forget. When
// an AbortController fires after the native SharedObject was already released (e.g. a fetch
// timeout racing with an offline failure, resume from sleep, or a shared AbortController),
// the rejected Promise becomes an unhandled rejection:
//   "Call to function 'NativeRequest.cancel' has been rejected -> Cannot use shared object that was already released"
//
// A released NativeRequest has nothing left to cancel, so swallowing "already released"
// rejections from cancel() is safe while preserving every other error.

export type NativeRequestInstance = {
  cancel(): unknown;
};

export type NativeRequestCtor = new (...args: unknown[]) => NativeRequestInstance;

export type ExpoFetchNativeModule = {
  NativeRequest?: NativeRequestCtor;
};

const PATCHED = Symbol('tahak.safeExpoFetchCancel');

function isAlreadyReleasedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('already released');
}

function wrapCancel(original: (this: unknown) => unknown): (this: unknown) => unknown {
  return function safeCancel(this: unknown): unknown {
    try {
      const result = original.call(this);
      if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
        return (result as Promise<unknown>).catch((error: unknown) => {
          if (isAlreadyReleasedError(error)) return undefined;
          throw error;
        });
      }
      return result;
    } catch (error: unknown) {
      if (isAlreadyReleasedError(error)) return undefined;
      throw error;
    }
  };
}

/**
 * Patches `ExpoFetchModule.NativeRequest` so calling `cancel()` on an already-released native
 * SharedObject never produces an unhandled Promise rejection. Returns `true` when patched.
 */
export function patchExpoFetchCancel(mod: ExpoFetchNativeModule | null | undefined): boolean {
  const Original = mod?.NativeRequest;
  if (!mod || !Original) return false;
  if ((Original as unknown as Record<symbol, unknown>)[PATCHED]) return true;

  const proto = Original.prototype as Partial<NativeRequestInstance> & Record<symbol, unknown>;
  const originalCancel = proto?.cancel;
  if (typeof originalCancel !== 'function') return false;
  if (proto[PATCHED]) return true;

  const safeCancel = wrapCancel(originalCancel);

  // Prefer patching the prototype in place when writable/configurable (covers existing
  // instances too). Fall back to subclassing NativeRequest when Expo's JSI decorator defines
  // prototype methods with writable: false, configurable: false.
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'cancel');
  if (!descriptor || descriptor.writable || descriptor.configurable) {
    Object.defineProperty(proto, 'cancel', {
      value: safeCancel,
      writable: true,
      configurable: true,
      enumerable: descriptor?.enumerable ?? false,
    });
    proto[PATCHED] = true;
    return true;
  }

  class SafeNativeRequest extends Original {
    override cancel(): unknown {
      return safeCancel.call(this);
    }
  }
  (SafeNativeRequest as unknown as Record<symbol, unknown>)[PATCHED] = true;
  mod.NativeRequest = SafeNativeRequest;
  return true;
}
