/** Tin đang soạn dở, giữ trong phiên này để rời cuộc trò chuyện rồi quay lại vẫn còn. */
const P = 'leaf.draft.';
export const getDraft = (id: string) => sessionStorage.getItem(P + id) ?? '';
export const saveDraft = (id: string, s: string) => (s ? sessionStorage.setItem(P + id, s) : sessionStorage.removeItem(P + id));
export const clearDrafts = () => Object.keys(sessionStorage).filter((k) => k.startsWith(P)).forEach((k) => sessionStorage.removeItem(k));
