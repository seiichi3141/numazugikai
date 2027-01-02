import { describe, expect, it } from "vitest";
import {
  compactBillDocumentText,
  MAX_BILL_DOCUMENT_TEXT_CHARS,
  OMISSION_MARKER,
} from "./compact-bill-document-text";

describe("compactBillDocumentText", () => {
  it("列揃えの空白を2文字に詰め、行頭と行末の空白を除く", () => {
    expect(
      compactBillDocumentText("   1 議会費        　　  12,345   \n")
    ).toBe("1 議会費  12,345");
  });

  it("1桁ずつ空けて印字された金額をつなげる", () => {
    expect(
      compactBillDocumentText(
        "項中「 ６ ９ ０円」を「 770円」に、「 6 9 0円」を"
      )
    ).toBe("項中「 ６９０円」を「 770円」に、「 690円」を");
  });

  it("桁区切りのカンマの前に入った空白を詰める", () => {
    expect(
      compactBillDocumentText("「 3,800円」を「 7 ,700\n円」に、1 ,234 ,567")
    ).toBe("「 3,800円」を「 7,700\n円」に、1,234,567");
    expect(compactBillDocumentText("1 , 2 ,34")).toBe("1 , 2 ,34");
  });

  it("表で隣り合う別の数字はつなげない", () => {
    for (const text of ["1 5円", "1  5円", "「1,200 5 0円", "「1 2 3 人"]) {
      expect(compactBillDocumentText(text)).toBe(text);
    }
  });

  it("ページ番号行を除く", () => {
    const text = [
      "提案理由",
      "－議第 103号－",
      "－議第 113号の31－",
      "－報第38号の2－",
      "―1―",
      "- 2 -",
      "本文",
    ].join("\n");
    expect(compactBillDocumentText(text)).toBe("提案理由\n本文");
  });

  it("連続する空行と改ページを1つの空行にまとめ、先頭と末尾の空行を除く", () => {
    expect(compactBillDocumentText("\n\n第1条\f\n\n\n第2条\n\n")).toBe(
      "第1条\n\n第2条"
    );
  });

  it("上限を超える本文は切り、省略したことを示す", () => {
    const text = "あ".repeat(MAX_BILL_DOCUMENT_TEXT_CHARS + 100);
    const result = compactBillDocumentText(text);
    expect(result).toHaveLength(MAX_BILL_DOCUMENT_TEXT_CHARS);
    expect(result.endsWith(OMISSION_MARKER)).toBe(true);
  });

  it("上限を超えても末尾の提案理由を残す", () => {
    const reason = "「提案理由」\n給与を改定するものである。";
    const text = `${"あ".repeat(MAX_BILL_DOCUMENT_TEXT_CHARS)}\n${reason}`;
    const result = compactBillDocumentText(text);
    expect(result).toHaveLength(MAX_BILL_DOCUMENT_TEXT_CHARS);
    expect(result.endsWith(`${OMISSION_MARKER}\n${reason}`)).toBe(true);
  });

  it("提案理由の後ろが長すぎるときは先頭を優先する", () => {
    const text = `先頭「提案理由」${"あ".repeat(MAX_BILL_DOCUMENT_TEXT_CHARS)}`;
    const result = compactBillDocumentText(text);
    expect(result).toHaveLength(MAX_BILL_DOCUMENT_TEXT_CHARS);
    expect(result.startsWith("先頭「提案理由」")).toBe(true);
  });

  it("上限ちょうどの本文は省略しない", () => {
    const text = "あ".repeat(MAX_BILL_DOCUMENT_TEXT_CHARS);
    expect(compactBillDocumentText(text)).toBe(text);
  });
});
