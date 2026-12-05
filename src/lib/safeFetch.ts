export interface ParsedApiResult<T> {
  ok: boolean;
  status: number;
  data: T;
}

export function parseApiPayload<T>(
  rawText: string,
  status: number,
  contentType = ''
): T {
  const trimmed = rawText.trim();
  const isHtml =
    contentType.toLowerCase().includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html');

  if (isHtml) {
    throw new Error(
      `Sunucu JSON yerine HTML yanıtı döndürdü (HTTP ${status}). Sayfa yeniden başlatılıyor olabilir veya canlı geliştirme URL'si (ais-dev) yerine statik paylaşım adresi açık olabilir; sayfayı yenileyip tekrar deneyin.`
    );
  }

  if (!trimmed) {
    return {} as T;
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(
      `Sunucudan geçersiz JSON yanıtı alındı (HTTP ${status}): ${trimmed.slice(0, 120)}`
    );
  }
}

function looksLikeHtmlResponse(rawText: string, contentType: string): boolean {
  const trimmed = rawText.trim();
  return (
    contentType.toLowerCase().includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html')
  );
}

export async function fetchApiJson<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<ParsedApiResult<T>> {
  let res = await fetch(input, init);
  let contentType = res.headers.get('content-type') || '';
  let rawText = await res.text();

  // Retry once after a short delay if proxy returned a transient HTML wake-up/502 page
  if (looksLikeHtmlResponse(rawText, contentType)) {
    await new Promise((resolve) => setTimeout(resolve, 650));
    res = await fetch(input, init);
    contentType = res.headers.get('content-type') || '';
    rawText = await res.text();
  }

  const data = parseApiPayload<T>(rawText, res.status, contentType);
  return {
    ok: res.ok,
    status: res.status,
    data,
  };
}
