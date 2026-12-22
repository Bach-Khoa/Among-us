export type Lang = 'vi' | 'en' | 'zh' | 'ja' | 'ko';
export type Gender = 'f' | 'm' | 'x';
export const TAGS = ['film', 'book', 'badminton', 'indie', 'game', 'basketball', 'pho', 'lang', 'paint', 'run', 'cook', 'chess', 'karaoke', 'tea', 'pets', 'movie', 'podcast', 'kdrama'] as const;
export const SCHOOLS = ['HUST', 'NEU', 'FTU', 'VNU', 'other'] as const;
export const PURPOSES = ['friend', 'love', 'lang', 'serious'] as const;
export const STYLES = ['cheer', 'deep', 'warm', 'calm', 'open'] as const;
export const THEMES = ['leaf', 'romance', 'vintage', 'mystic', 'autumn', 'ocean', 'retro'] as const;
export const REASONS = ['harass', 'scam', 'nude', 'fake', 'hate', 'other'] as const;
export const CATEGORIES = ['bug', 'idea', 'love', 'other'] as const;
export const REACTIONS = ['❤️', '😂', '😮', '🥺', '👍'] as const;

export type Card = {
  id: string; name: string; age: number; zodiac: number; gender: Gender; role: 'stu' | 'work'; school: string; work: string; home: string;
  purpose: (typeof PURPOSES)[number]; q1: number; a1: string; q2: number; a2: string; tags: (typeof TAGS)[number][]; style: '' | (typeof STYLES)[number];
  langs: Lang[]; photos: string[];
};
export type Profile = Card & {
  birth: string; seek: Gender[]; age_min: number; age_max: number; xh: 'auto' | 'minh'; hide_school: boolean; paused: boolean; hidden: boolean;
};
export type Me = { id: string; admin: boolean; banned: boolean; replies: number; review: number; photo_status: Record<string, 'pending' | 'rejected'>; profile: Profile | null };
export type Msg = {
  id: number; kind: 'text' | 'sticker' | 'sys'; body: string | null; sticker: number | null; mine: boolean | null; flag: '' | 'money' | 'harass' | 'off';
  reaction: string | null; recalled: boolean; at: string; reply: string | null;
};
export type MatchRow = {
  id: string; other: Card; ended: boolean; unread: number;
  last: { kind: Msg['kind']; body: string | null; sticker: number | null; mine: boolean | null; recalled: boolean; at: string };
};
export type Chat = { id: string; other: Card; theme: (typeof THEMES)[number]; ended: boolean; seen: number; messages: Msg[] };
export type Game = { mine: string | null; theirs: string | null; waiting: boolean };
export type BupState = { on: boolean; consent: boolean; left: number };
export type BupAnswer = { advice: string; lines: string[] } | { safety: 'money' | 'off' };
export type Daily = { q: number; mine: string | null; count: number; others: { name: string; body: string }[] };
export type FeedbackStatus = 'new' | 'doing' | 'done' | 'closed';
export type Feedback = {
  id: number; category: (typeof CATEGORIES)[number]; rating: number | null; body: string; status: FeedbackStatus; reply: string; at: string;
};
export type AdminFeedback = Feedback & { screen: string; lang: Lang; can_reply: boolean };
export type AdminPhoto = {
  path: string; version: string; name: string; at: string; rejected: number;
  scores: Record<'drawing' | 'hentai' | 'neutral' | 'porn' | 'sexy', number> | null;
};
export type AdminReport = {
  id: number; reported: string; name: string; reason: (typeof REASONS)[number]; note: string; status: 'new' | 'dismissed' | 'banned'; at: string; total: number;
  card: Card | null; evidence: { at: string; from: 'reporter' | 'reported'; body: string; recalled: boolean }[];
};
