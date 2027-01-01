/** 議案本文PDFを取得してよいホスト（沼津市の公式サイト） */
const TRUSTED_HOSTS = new Set([
  "www.city.numazu.shizuoka.jp",
  "city.numazu.shizuoka.jp",
]);

/**
 * 議案本文PDFとして取得してよいURLかを判定する。
 *
 * 本文PDFのURLは管理画面で編集できる。誤ったURLや内部向けのURLを
 * worker から取得したり、公式資料として解説の材料にしたりしないよう、
 * 沼津市の公式サイトの https URL に限る。
 */
export function isTrustedDocumentUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && TRUSTED_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}
