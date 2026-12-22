const P = {
  "spark": "<path d=\"M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z\"/><path d=\"M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z\"/>",
  "game": "<path d=\"M6 8h12a4 4 0 0 1 4 4v1.5a3 3 0 0 1-5.4 1.8L15 14H9l-1.6 1.3A3 3 0 0 1 2 13.5V12a4 4 0 0 1 4-4z\"/><path d=\"M7.5 10v4M5.5 12h4M16 11h.01M18 13h.01\"/>",
  "chat": "<path d=\"M4 5h16v11H9.5L4 20z\"/>",
  "user": "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21a8 8 0 0 1 16 0\"/>",
  "shield": "<path d=\"M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z\"/><path d=\"M9 12l2 2 4-4\"/>",
  "flag": "<path d=\"M5 21V4M5 4h11l-2 4 2 4H5\"/>",
  "heart": "<path d=\"M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z\"/>",
  "send": "<path d=\"M4 12l16-8-6 16-2.5-6.5z\"/>",
  "smile": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01\"/>",
  "lock": "<rect x=\"5\" y=\"11\" width=\"14\" height=\"10\" rx=\"3\"/><path d=\"M8 11V8a4 4 0 0 1 8 0v3\"/>",
  "check": "<path d=\"M5 12.5l4.5 4.5L19 7\"/>",
  "x": "<path d=\"M6 6l12 12M18 6L6 18\"/>",
  "globe": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18\"/>",
  "moon": "<path d=\"M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z\"/>",
  "back": "<path d=\"M15 5l-7 7 7 7\"/>",
  "next": "<path d=\"M9 5l7 7-7 7\"/>",
  "dice": "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"4\"/><path d=\"M9 9h.01M15 15h.01M15 9h.01M9 15h.01M12 12h.01\"/>",
  "pin": "<path d=\"M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z\"/><circle cx=\"12\" cy=\"10\" r=\"2\"/>",
  "alert": "<path d=\"M12 3.5l9.5 16.5h-19z\"/><path d=\"M12 10v4M12 17h.01\"/>",
  "eye": "<path d=\"M3 3l18 18M10.6 6.1A9 9 0 0 1 21 12a13 13 0 0 1-2.4 3.2M6.6 6.6A13 13 0 0 0 3 12c2 4 5.5 6 9 6a8.6 8.6 0 0 0 4-1\"/>",
  "pause": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M10 9v6M14 9v6\"/>",
  "trash": "<path d=\"M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3\"/>",
  "edit": "<path d=\"M4 20h4L19 9l-4-4L4 16z\"/>",
  "users": "<circle cx=\"9\" cy=\"8\" r=\"3.5\"/><path d=\"M2.5 20a6.5 6.5 0 0 1 13 0\"/><path d=\"M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5\"/>",
  "star": "<path d=\"M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z\"/>",
  "more": "<path d=\"M5 12h.01M12 12h.01M19 12h.01\"/>",
  "down": "<path d=\"M12 5v14M6 13l6 6 6-6\"/>",
  "plus": "<path d=\"M12 5v14M5 12h14\"/>",
  "mail": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2.5\"/><path d=\"M3.5 6.5l8.5 6.5 8.5-6.5\"/>",
  "reply": "<path d=\"M9 7L4 12l5 5\"/><path d=\"M4 12h10a6 6 0 0 1 6 6v1\"/>",
  "undo": "<path d=\"M9 14L4 9l5-5\"/><path d=\"M4 9h10.5a5.5 5.5 0 0 1 0 11H11\"/>",
  "cap": "<path d=\"M2 9l10-5 10 5-10 5z\"/><path d=\"M6 11v5c3.5 2.5 8.5 2.5 12 0v-5\"/>",
  "out": "<path d=\"M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9\"/>"
} as const;

export type IconName = keyof typeof P;

export function Icon({ n, s = 22, w = 2 }: { n: IconName; s?: number; w?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" dangerouslySetInnerHTML={{ __html: P[n] }} />;
}
