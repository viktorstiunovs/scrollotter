// Only drafts live in session storage. A saved review never carries permission
// to click, and cannot be restored in a different tab or Instagram account.
export const lifetime = 30 * 60 * 1000;
const key = ({ tabId, owner }) => `review:${tabId}:${owner}`;

export async function restoreReview(account) {
  const stored = await chrome.storage.session.get(null);
  const expired = Object.keys(stored).filter((name) =>
    name.startsWith('review:') && stored[name].expires <= Date.now());
  if (expired.length) await chrome.storage.session.remove(expired);
  const review = stored[key(account)];
  return review?.expires > Date.now() ? review : null;
}

export function saveReview(account, expires, items) {
  return chrome.storage.session.set({ [key(account)]: { expires, items } });
}

export function discardReview(account) {
  return chrome.storage.session.remove(key(account));
}
