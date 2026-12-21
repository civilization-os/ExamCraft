const THEME_STORAGE_KEY = 'examcraft_theme_preference';
const THEME_EVENT = 'examcraft-theme-changed';

export function getThemePreference() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {}
  return 'light';
}

export function resolveEffectiveTheme(preference = getThemePreference()) {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function applyTheme(preference = getThemePreference()) {
  if (typeof document === 'undefined') return 'light';
  const effective = resolveEffectiveTheme(preference);
  const root = document.documentElement;
  root.classList.toggle('dark', effective === 'dark');
  root.style.colorScheme = effective;
  const themeMeta = document.getElementById('ec-theme-color');
  if (themeMeta) {
    themeMeta.setAttribute('content', effective === 'dark' ? '#0b0f1a' : '#f6f2ea');
  }
  return effective;
}

export function setThemePreference(preference) {
  const next = preference === 'dark' || preference === 'system' ? preference : 'light';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {}
  const effective = applyTheme(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: { preference: next, effective } }));
  }
  return effective;
}

export function subscribeThemeChange(listener) {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (event) => listener(event.detail);
  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  const onMedia = () => {
    if (getThemePreference() === 'system') {
      const effective = applyTheme('system');
      listener({ preference: 'system', effective });
    }
  };
  window.addEventListener(THEME_EVENT, onCustom);
  media?.addEventListener?.('change', onMedia);
  return () => {
    window.removeEventListener(THEME_EVENT, onCustom);
    media?.removeEventListener?.('change', onMedia);
  };
}
