import { handles } from './rules.js';
export const defaults = {
    provider: 'rules', interests: '', limit: 20, aiLimit: 5,
    like: true, save: false, follow: false, comment: false,
    likeCap: 20, saveCap: 10, followCap: 5, commentCap: 5, unfollowCap: 5, totalCap: 20,
    gap: 10, extra: 0, from: '00:00', until: '00:00', weekdays: [0, 1, 2, 3, 4, 5, 6],
    skipLikes: 0, commentDays: 0, days: 0, unique: false,
    includeAuthors: '', excludeAuthors: '', includeWords: '', excludeWords: '', wholeWords: false, matchAll: false,
};
export const settingNames = Object.keys(defaults);
export const fileLimit = 65536;
const time = /^([01]\d|2[0-3]):[0-5]\d$/;
const ranges = {
    aiLimit: [0, 30], gap: [2, 3600], extra: [0, 3600], skipLikes: [0, 1_000_000_000], commentDays: [0, 365],
    likeCap: [0, 100], saveCap: [0, 100], followCap: [0, 100], commentCap: [0, 100], unfollowCap: [0, 100], totalCap: [0, 100],
};
function valid(name, value) {
    if (typeof value !== typeof defaults[name])
        return false;
    switch (name) {
        case 'weekdays':
            return Array.isArray(value) && value.length > 0 && value.length <= 7 && new Set(value).size === value.length &&
                value.every(day => Number.isInteger(day) && day >= 0 && day <= 6);
        case 'provider': return ['rules', 'browser', 'apple', 'codex', 'claude'].includes(String(value));
        case 'interests': return String(value).length <= 500;
        case 'includeWords':
        case 'excludeWords': return String(value).length <= 1000;
        case 'includeAuthors':
        case 'excludeAuthors': return String(value).length <= 4000 &&
            handles(String(value)).every(name => /^[\w.]{1,30}$/.test(name) && !name.includes('..') && !/^\.|\.$/.test(name));
        case 'from':
        case 'until': return time.test(String(value));
        case 'limit': return [1, 3, 5, 10, 20, 30].includes(Number(value));
        case 'days': return [0, 1, 7, 30].includes(Number(value));
        default: {
            if (typeof value === 'boolean')
                return true;
            const [min, max] = ranges[name];
            return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
        }
    }
}
// Local v1 records may be partial. A transfer file, in contrast, must be complete.
export function readSettings(value = {}) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid settings.');
    const entries = settingNames.map(name => {
        const field = Object.hasOwn(value, name) ? Reflect.get(value, name) : defaults[name];
        if (!valid(name, field)) {
            if (name === 'weekdays')
                throw new Error('Choose at least one working day.');
            if (name.endsWith('Authors'))
                throw new Error('Enter Instagram handles without links, separated by commas or spaces.');
            throw new Error(`Invalid setting: ${name}.`);
        }
        return [name, typeof field === 'string' ? field.trim() : field];
    });
    return Object.fromEntries(entries);
}
export function exportSettings(input) {
    const { provider: _provider, ...settings } = readSettings(input);
    return JSON.stringify({ format: 'scrollotter', version: 2, settings }, null, 2);
}
export function importSettings(text) {
    if (new TextEncoder().encode(text).length > fileLimit)
        throw new Error('Settings files must be 64 KB or smaller.');
    let file;
    try {
        file = JSON.parse(text);
    }
    catch {
        throw new Error('Select a valid settings JSON file.');
    }
    if (!file || typeof file !== 'object' || !('format' in file) || file.format !== 'scrollotter' ||
        !('version' in file) || (file.version !== 1 && file.version !== 2) || !('settings' in file) || Object.keys(file).length !== 3 ||
        !file.settings || typeof file.settings !== 'object' || Array.isArray(file.settings)) {
        throw new Error('Select a supported ScrollOtter settings file.');
    }
    const settings = file.settings;
    const required = settingNames.filter(name => name !== 'provider' && (file.version !== 1 || name !== 'totalCap'));
    if (Object.keys(settings).length !== required.length || !required.every(name => Object.hasOwn(settings, name))) {
        throw new Error('The file has missing or unrecognized settings.');
    }
    return readSettings(settings);
}
