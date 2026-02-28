// ============================================
// DRUG WARZ - i18n Module
// ============================================

let _strings: Record<string, string> = {};
let _lang: string = 'en';

// Detect language from <html lang> attribute or URL path
function detectLang(): string {
  // Check URL path first: /de/game/, /es/game/, etc.
  const pathMatch = window.location.pathname.match(/^\/(en|de|es|pt|fr)\//);
  if (pathMatch) return pathMatch[1];

  // Check <html lang>
  const htmlLang = document.documentElement.lang;
  if (htmlLang && ['en', 'de', 'es', 'pt', 'fr'].includes(htmlLang)) return htmlLang;

  return 'en';
}

// Load translations (async)
export async function initI18n() {
  _lang = detectLang();
  if (_lang === 'en') {
    // English is the default — strings are hardcoded, but we load the file for consistency
  }
  try {
    const basePath = window.location.pathname.includes('/game/') ? '/..' : '';
    const resp = await fetch(`/src/_data/i18n/${_lang}.json`);
    if (resp.ok) {
      _strings = await resp.json();
    }
  } catch {
    // Fallback to English (hardcoded strings)
    _strings = {};
  }
}

// Translation function
export function t(key: string): string {
  return _strings[key] || key;
}

export function getLang(): string {
  return _lang;
}
