/** 保存する議案本文テキストの上限。補正予算の議案書は100ページを超える。 */
export const MAX_BILL_DOCUMENT_TEXT_CHARS = 30_000;

/** 「－議第 103号－」「―1―」のようなページ下部の番号行 */
const PAGE_MARKER = /^[－―\-ー]\s*(?:議第\s*\d+\s*号|\d+)\s*[－―\-ー]$/;

/**
 * `pdftotext -layout` で得た議案本文を、解説の材料として渡せる形に詰める。
 *
 * layout 出力は表の列を揃えるために空白を大量に含み、そのままでは
 * モデルに渡せる文字数の大半を空白が占める。列の区切りが分かる程度に
 * 空白を残して詰め、ページ番号行と連続する空行を除く。
 */
export function compactBillDocumentText(text: string): string {
  const lines: string[] = [];
  for (const rawLine of text.replace(/\f/g, "\n").split(/\r?\n/)) {
    const line = rawLine.trim().replace(/[ 　]{2,}/g, "  ");
    if (PAGE_MARKER.test(line)) continue;
    if (line === "" && (lines.length === 0 || lines.at(-1) === "")) continue;
    lines.push(line);
  }
  while (lines.at(-1) === "") lines.pop();
  return lines.join("\n").slice(0, MAX_BILL_DOCUMENT_TEXT_CHARS);
}
