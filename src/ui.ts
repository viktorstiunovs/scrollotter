export function byId(id: string): HTMLElement;
export function byId<K extends keyof HTMLElementTagNameMap>(id: string, tag: K): HTMLElementTagNameMap[K];
export function byId(id: string, tag?: string) {
  const el = document.getElementById(id);
  if (!el || (tag && el.localName !== tag)) throw new Error(`Missing panel control: ${id}`);
  return el;
}

export const input = (id: string) => byId(id, 'input');
export const button = (id: string) => byId(id, 'button');

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, value: string) {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
}

export function status(message: string, error = false) {
  const out = byId('status');
  out.classList.toggle('error', error);
  out.textContent = message;
  if (error) out.scrollIntoView({ block: 'nearest' });
}

export const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Reconnect and try again.';

export function download(file: string, body: string, type: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([body], { type: `${type};charset=utf-8` }));
  link.download = file;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
