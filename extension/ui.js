export function byId(id, tag) {
    const el = document.getElementById(id);
    if (!el || (tag && el.localName !== tag))
        throw new Error(`Missing panel control: ${id}`);
    return el;
}
export const input = (id) => byId(id, 'input');
export const button = (id) => byId(id, 'button');
export function element(tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    return el;
}
export function status(message, error = false) {
    const out = byId('status');
    out.classList.toggle('error', error);
    out.textContent = message;
    if (error)
        out.scrollIntoView({ block: 'nearest' });
}
export const message = (error) => error instanceof Error ? error.message : 'Something went wrong. Reconnect and try again.';
export function download(file, body, type) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([body], { type: `${type};charset=utf-8` }));
    link.download = file;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
