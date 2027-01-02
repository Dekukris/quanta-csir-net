// Everything the site remembers, kept in this browser only.
export const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(`quanta.${key}`)) ?? fallback; } catch { return fallback; } };
export const save = (key, value) => { try { localStorage.setItem(`quanta.${key}`, JSON.stringify(value)); return true; } catch { return false; } };
