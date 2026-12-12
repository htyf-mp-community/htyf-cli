import english from './locales/en.json' with { type: 'json' };
import traditional from './locales/zh-TW.json' with { type: 'json' };

export const locales = ['en', 'zh-CN', 'zh-TW'];

export function normalizeLocale(value) {
  const tag = String(value || '').trim().replace(/_/g, '-').replace(/[.@].*$/, '').toLowerCase();
  if (/^en(?:-|$)/.test(tag)) return 'en';
  if (/^zh-(?:tw|hk|mo|hant)(?:-|$)/.test(tag)) return 'zh-TW';
  if (/^zh(?:-|$)/.test(tag)) return 'zh-CN';
}

export function detectLocale(env = process.env) {
  for (const value of [env.HTYF_LANG, env.LC_ALL, env.LC_MESSAGES, env.LANG]) {
    if (value) return normalizeLocale(value) || 'en';
  }
  return 'en';
}

let locale = detectLocale();
export const getLocale = () => locale;
export function setLocale(value) {
  const normalized = normalizeLocale(value);
  if (!normalized) throw new Error(t('不支持的语言: {0}；请选择 en、zh-CN 或 zh-TW', value));
  locale = normalized;
  return locale;
}

// Read the explicit language before argument validation so errors use it too.
export function configureLocale(args) {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--') break;
    if (args[i].startsWith('--lang=')) setLocale(args[i].slice(7));
    else if (args[i] === '--lang' && args[i + 1] && !args[i + 1].startsWith('-')) setLocale(args[++i]);
  }
}

/** Translate a message or tagged template; interpolate values without translating user data. */
export function t(message, ...values) {
  const key = Array.isArray(message)
    ? message.reduce((result, part, index) => result + (index ? `{${index - 1}}` : '') + part, '')
    : message;
  const translated = (locale === 'en' ? english[key] : locale === 'zh-TW' ? traditional[key] : key) || key;
  return translated.replace(/\{(\d+)\}/g, (placeholder, index) => index < values.length ? String(values[index]) : placeholder);
}
