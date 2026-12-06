/**
 * 공유(카카오톡·지인) 링크와 문구를 한 곳에서 만듭니다.
 * - 공유 링크에는 항상 `ref=share` 를 붙여, 지인을 통해 들어온 방문을 구분합니다.
 * - 링크는 앱 라우터가 바로 인식하는 `?feature=<기능ID>` 형식을 씁니다.
 */

export const SHARE_REF = 'share';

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

export function buildFeatureShareUrl(
  featureId?: string,
  options?: { tab?: string; ref?: string | null }
): string {
  const base = getPublicShareBaseUrl().replace(/\/+$/, '');
  const params = new URLSearchParams();
  if (featureId && featureId !== 'dashboard') {
    params.set('feature', featureId);
  }
  if (options?.tab) {
    params.set('tab', options.tab);
  }
  const ref = options?.ref === null ? '' : options?.ref ?? SHARE_REF;
  if (ref) {
    params.set('ref', ref);
  }
  const query = params.toString();
  return query ? `${base}/?${query}` : `${base}/`;
}

/** 공유 문구 마지막 줄에 붙는 '바로 확인하기' 안내 문장 */
export function buildShareCtaLine(url: string, lead = '나도 로그인 없이 무료로 확인하기'): string {
  return `👉 ${lead}: ${url}`;
}

/**
 * 클립보드 복사. 카카오톡 인앱 브라우저처럼 navigator.clipboard 를 막는 환경에서도
 * 예전 방식(document.execCommand)으로 한 번 더 시도합니다.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 권한 거부 등 → 아래 예전 방식으로 재시도
  }

  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    const selection = document.getSelection();
    const previousRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (previousRange && selection) {
      selection.removeAllRanges();
      selection.addRange(previousRange);
    }
    if (copied) return true;
  } catch {
    // 아래에서 최종 실패로 처리
  }

  return false;
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

export async function shareContentToKakaoOrClipboard(opts: {
  title: string;
  text: string;
  url: string;
}): Promise<ShareOutcome> {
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

  return (await copyTextToClipboard(fullText)) ? 'copied' : 'failed';
}
