/**
 * 保存する議案本文テキストの上限。100ページを超える補正予算の議案書でも、
 * 詰めた後は4万字台に収まる。bill-explainer はこの本文を切らずにモデルへ渡す。
 */
export const MAX_BILL_DOCUMENT_TEXT_CHARS = 50_000;

/** 途中を省いた箇所の目印。bill-explainer のプロンプトが「（中略」の扱いを指示する */
export const OMISSION_MARKER = "（中略：本文が長いため省略）";

/** 「－議第 103号－」「－議第 113号の31－」「―1―」のようなページ下部の番号行 */
const PAGE_MARKER =
  /^[－―\-ー]\s*(?:[議報]第\s*\d+\s*号(?:の\s*\d+)?|\d+)\s*[－―\-ー]$/;

/**
 * 1桁ずつ空けて印字された金額（例: 改正文の「 ６ ９ ０円」）。
 * 表で隣り合う別の数字をつなげないよう、かぎ括弧の直後だけを対象にする。
 */
const SPACED_DIGITS_YEN = /(?<=「 ?)[\d０-９](?: [\d０-９])+(?=円)/g;

/** 桁区切りのカンマの前に空白が入った数字（例: 「 7 ,700円」） */
const SPACE_BEFORE_COMMA = /(?<=[\d０-９]) (?=[,，][\d０-９]{3}(?![\d０-９]))/g;

/** 議案の末尾に置かれる「提案理由」の見出し */
const REASON_HEADING = "「提案理由」";

/**
 * `pdftotext -layout` で得た議案本文を、解説の材料として渡せる形に詰める。
 *
 * layout 出力は表の列を揃えるために空白を大量に含み、そのままでは
 * モデルに渡せる文字数の大半を空白が占める。列の区切りが分かる程度に
 * 空白を残して詰め、ページ番号行と連続する空行を除く。途中に空白の入った
 * 金額は、別々の数字と読まれないようにつなげる。
 */
export function compactBillDocumentText(text: string): string {
  const lines: string[] = [];
  for (const rawLine of text.replace(/\f/g, "\n").split(/\r?\n/)) {
    const line = rawLine
      .trim()
      .replace(/[ 　]{2,}/g, "  ")
      .replace(SPACE_BEFORE_COMMA, "")
      .replace(SPACED_DIGITS_YEN, (digits) => digits.replaceAll(" ", ""));
    if (PAGE_MARKER.test(line)) continue;
    if (line === "" && (lines.length === 0 || lines.at(-1) === "")) continue;
    lines.push(line);
  }
  while (lines.at(-1) === "") lines.pop();
  return truncateKeepingReason(lines.join("\n"));
}

/**
 * 上限を超える本文を切り詰める。提案理由は議案の目的を読み取る要なのに末尾に
 * あるため、後ろを切り捨てずに途中を省いて残す。
 */
function truncateKeepingReason(text: string): string {
  if (text.length <= MAX_BILL_DOCUMENT_TEXT_CHARS) return text;

  const start = text.lastIndexOf(REASON_HEADING);
  // 見出しより後ろが長すぎるときは、本文の先頭を優先する
  const keepsReason =
    start !== -1 && text.length - start <= MAX_BILL_DOCUMENT_TEXT_CHARS / 2;
  const tail = `\n${OMISSION_MARKER}${keepsReason ? `\n${text.slice(start)}` : ""}`;
  return text.slice(0, MAX_BILL_DOCUMENT_TEXT_CHARS - tail.length) + tail;
}
