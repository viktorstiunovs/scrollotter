import { validDecision } from './providers.js';
import { actions } from './rules.js';
import type { Connection, ReviewItem } from './types.js';

export const lifetime = 30 * 60 * 1000;
type Binding = Pick<Connection, 'tabId' | 'owner'>;
const key = ({ tabId, owner }: Binding) => `review:${tabId}:${owner}`;
// An earlier in-flight edit must never overwrite a later edit or discard.
let pending = Promise.resolve();
function write(change: () => Promise<void>) {
  pending = pending.then(change, change);
  return pending;
}

function validItem(value: unknown): value is ReviewItem {
  if (!value || typeof value !== 'object') return false;
  const { post, decision, suggestions, checked, draft } = value as Partial<ReviewItem>;
  return !!post && typeof post.id === 'string' && /^[\w-]+$/.test(post.id) &&
    typeof post.author === 'string' && /^[\w.]{1,30}$/.test(post.author) &&
    typeof post.caption === 'string' && typeof post.description === 'string' && typeof post.published === 'string' &&
    actions.every(action => typeof post[action] === 'boolean') &&
    validDecision(decision) && decision.like && typeof draft === 'string' && draft.length <= 180 &&
    Array.isArray(suggestions) && suggestions.length > 0 && suggestions.length <= actions.length &&
    new Set(suggestions).size === suggestions.length && suggestions.every(action => actions.includes(action) && post[action]) &&
    Array.isArray(checked) && new Set(checked).size === checked.length && checked.every(action => suggestions.includes(action));
}

// Drafts are session-only. Restore only the reviewed text and choices, never consent to dispatch.
export async function restoreReview(account: Binding) {
  await pending.catch(() => {});
  const stored = await chrome.storage.session.get(null);
  const expired = Object.entries(stored).filter(([name, value]) => name.startsWith('review:') &&
    (!value || typeof value !== 'object' || !('expires' in value) || typeof value.expires !== 'number' ||
      !Number.isFinite(value.expires) || value.expires <= Date.now() || value.expires > Date.now() + lifetime));
  if (expired.length) await chrome.storage.session.remove(expired.map(([name]) => name));
  const review = stored[key(account)];
  if (!review || typeof review !== 'object' || !('expires' in review) || typeof review.expires !== 'number' ||
      !(review.expires > Date.now() && review.expires <= Date.now() + lifetime) ||
      !('items' in review) || !Array.isArray(review.items) || !review.items.length || review.items.length > 30 ||
      !review.items.every(validItem) || new Set(review.items.map(item => item.post.id)).size !== review.items.length) return null;
  return { expires: review.expires, items: review.items };
}

export function saveReview(account: Binding, expires: number, items: ReviewItem[]) {
  return write(() => chrome.storage.session.set({ [key(account)]: { expires, items } }));
}

export function discardReview(account: Binding) {
  return write(() => chrome.storage.session.remove(key(account)));
}
