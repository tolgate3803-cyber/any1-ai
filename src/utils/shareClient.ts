export function getPublicShareBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const host = (window.location.hostname || '').toLowerCase();
    if (
      host &&
      host !== 'localhost' &&
      host !== '127.0.0.1' &&
      !host.startsWith('ais-dev-') &&
      !host.startsWith('ais-pre-')
    ) {
      return window.location.origin;
    }
  }
  return 'https://ojust.kr';
}

export function buildFeatureShareUrl(featureId?: string): string {
  const base = getPublicShareBaseUrl().replace(/\/+$/, '');
  if (!featureId || featureId === 'dashboard') {
    return `${base}/`;
  }
  return `${base}/?feature=${encodeURIComponent(featureId)}`;
}

export async function shareContentToKakaoOrClipboard(opts: {
  title: string;
  text: string;
  url: string;
}): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const fullText = opts.text.includes(opts.url)
    ? opts.text
    : `${opts.text}\n\n👉 바로 확인하기: ${opts.url}`;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({
        title: opts.title,
        text: fullText,
        url: opts.url
      });
      return 'shared';
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return 'cancelled';
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(fullText);
      return 'copied';
    }
  } catch {
    // ignore clipboard failures
  }

  return 'failed';
}
