import { useEffect, useState } from 'react';

const ICON_VERSION_KEY = 'any1_app_icon_version';
const ICON_UPDATED_EVENT = 'any1:app-icon-updated';
export const DEFAULT_ICON_VERSION = '7';

export function getStoredIconVersion(): string {
  if (typeof window === 'undefined') return DEFAULT_ICON_VERSION;
  try {
    const val = (localStorage.getItem(ICON_VERSION_KEY) || '').trim();
    return /^[A-Za-z0-9_-]{1,32}$/.test(val) ? val : DEFAULT_ICON_VERSION;
  } catch {
    return DEFAULT_ICON_VERSION;
  }
}

export function syncHeadIcons(version: string) {
  if (typeof document === 'undefined') return;
  const safeVersion = encodeURIComponent(version);
  const selectors: Array<{ selector: string; path: string }> = [
    { selector: 'link[rel="icon"]', path: `/icon.png?v=${safeVersion}` },
    { selector: 'link[rel="shortcut icon"]', path: `/icon.png?v=${safeVersion}` },
    { selector: 'link[rel="apple-touch-icon"]', path: `/apple-touch-icon.png?v=${safeVersion}` },
    { selector: 'link[rel="manifest"]', path: `/manifest.json?v=${safeVersion}` }
  ];

  for (const { selector, path } of selectors) {
    document.querySelectorAll<HTMLLinkElement>(selector).forEach((el) => {
      el.setAttribute('href', path);
    });
  }
}

export function bumpAppIconVersion(nextVersion: string) {
  const clean = /^[A-Za-z0-9_-]{1,32}$/.test(nextVersion)
    ? nextVersion
    : String(Date.now());
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ICON_VERSION_KEY, clean);
    } catch {
      // ignore storage restrictions
    }
    syncHeadIcons(clean);
    window.dispatchEvent(new CustomEvent(ICON_UPDATED_EVENT, { detail: { version: clean } }));
  }
}

export function useAppIconVersion(): string {
  const [version, setVersion] = useState<string>(() => getStoredIconVersion());

  useEffect(() => {
    let active = true;
    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ version?: string }>;
      const next = custom?.detail?.version || getStoredIconVersion();
      if (active) setVersion(next);
    };

    window.addEventListener(ICON_UPDATED_EVENT, handleUpdate as EventListener);

    fetch('/api/app-icon/meta', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.version) return;
        const v = String(data.version).trim();
        if (/^[A-Za-z0-9_-]{1,32}$/.test(v)) {
          setVersion(v);
          try {
            localStorage.setItem(ICON_VERSION_KEY, v);
          } catch {
            // ignore
          }
          syncHeadIcons(v);
        }
      })
      .catch(() => {
        // ignore network errors
      });

    return () => {
      active = false;
      window.removeEventListener(ICON_UPDATED_EVENT, handleUpdate as EventListener);
    };
  }, []);

  return version;
}
