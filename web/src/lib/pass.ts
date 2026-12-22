import { useSyncExternalStore } from 'react';

/** "Để sau" ẩn một người 14 ngày, nên chờ vài giây mới gửi lên máy chủ để kịp hoàn tác. */
export const UNDO_MS = 5000;
/** Những người đã "Để sau" từ lúc mở trang, kể cả khi máy chủ chưa ghi. */
let passed: ReadonlySet<string> = new Set();
const none: ReadonlySet<string> = new Set();
const timers = new Map<string, ReturnType<typeof setTimeout>>(), subs = new Set<() => void>();
const update = (next: ReadonlySet<string>) => { passed = next; subs.forEach((f) => f()); };

export function passLater(id: string, send: () => Promise<unknown>) {
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(() => { timers.delete(id); void send().catch(() => {}); }, UNDO_MS));
  update(new Set([...passed, id]));
}
export function undoPass(id: string) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  if (passed.has(id)) update(new Set([...passed].filter((x) => x !== id)));
}
export function clearPassed() {
  timers.forEach((x) => clearTimeout(x));
  timers.clear();
  update(none);
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const usePassed = () => useSyncExternalStore(subscribe, () => passed, () => none);
