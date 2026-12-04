import { describe, expect, it } from "vitest";
import {
  compactBillDocumentText,
  MAX_BILL_DOCUMENT_TEXT_CHARS,
} from "./compact-bill-document-text";

describe("compactBillDocumentText", () => {
  it("列揃えの空白を2文字に詰め、行頭と行末の空白を除く", () => {
    expect(
      compactBillDocumentText("   1 議会費        　　  12,345   \n")
    ).toBe("1 議会費  12,345");
  });

  it("ページ番号行を除く", () => {
    const text = ["提案理由", "－議第 103号－", "―1―", "- 2 -", "本文"].join(
      "\n"
    );
    expect(compactBillDocumentText(text)).toBe("提案理由\n本文");
  });

  it("連続する空行と改ページを1つの空行にまとめ、先頭と末尾の空行を除く", () => {
    expect(compactBillDocumentText("\n\n第1条\f\n\n\n第2条\n\n")).toBe(
      "第1条\n\n第2条"
    );
  });

  it("上限の文字数で切る", () => {
    const text = "あ".repeat(MAX_BILL_DOCUMENT_TEXT_CHARS + 100);
    expect(compactBillDocumentText(text)).toHaveLength(
      MAX_BILL_DOCUMENT_TEXT_CHARS
    );
  });
});
