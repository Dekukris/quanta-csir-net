import { useCallback, useState } from 'react';

interface State<T> {
  past: T[];
  now: T;
  future: T[];
  /** What the last change was. Another of the same kind, such as the next step of a slider, joins it. */
  tag: string | null;
  /** Goes up with every change. */
  version: number;
}
const LIMIT = 200;

/** A value with undo and redo. */
export function useHistory<T>(initial: T) {
  const [state, setState] = useState<State<T>>({ past: [], now: initial, future: [], tag: null, version: 0 });
  const commit = useCallback((change: (now: T) => T, tag: string | null = null) => setState((s) => {
    const now = change(s.now);
    if (now === s.now) return s;
    const joins = tag !== null && tag === s.tag;
    return { past: joins ? s.past : [...s.past, s.now].slice(-LIMIT), now, future: [], tag, version: s.version + 1 };
  }), []);
  /** Make the next change its own step, whatever its tag. */
  const seal = useCallback(() => setState((s) => (s.tag === null ? s : { ...s, tag: null })), []);
  const undo = useCallback(() => setState((s) => (s.past.length === 0 ? s : {
    past: s.past.slice(0, -1), now: s.past.at(-1)!, future: [s.now, ...s.future], tag: null, version: s.version + 1,
  })), []);
  const redo = useCallback(() => setState((s) => (s.future.length === 0 ? s : {
    past: [...s.past, s.now], now: s.future[0]!, future: s.future.slice(1), tag: null, version: s.version + 1,
  })), []);
  return { now: state.now, version: state.version, canUndo: state.past.length > 0, canRedo: state.future.length > 0, commit, seal, undo, redo };
}
