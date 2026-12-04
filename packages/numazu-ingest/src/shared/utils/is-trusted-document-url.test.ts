import { describe, expect, it } from "vitest";
import { isTrustedDocumentUrl } from "./is-trusted-document-url";

describe("isTrustedDocumentUrl", () => {
  it("沼津市の公式サイトの https URL を許可する", () => {
    expect(
      isTrustedDocumentUrl(
        "https://www.city.numazu.shizuoka.jp/shisei/g-shigiki/gi-1.pdf"
      )
    ).toBe(true);
    expect(isTrustedDocumentUrl("https://city.numazu.shizuoka.jp/a.pdf")).toBe(
      true
    );
  });

  it("http や他のホスト、紛らわしいホストを拒否する", () => {
    expect(
      isTrustedDocumentUrl("http://www.city.numazu.shizuoka.jp/a.pdf")
    ).toBe(false);
    expect(isTrustedDocumentUrl("https://example.com/a.pdf")).toBe(false);
    expect(
      isTrustedDocumentUrl(
        "https://www.city.numazu.shizuoka.jp.evil.test/a.pdf"
      )
    ).toBe(false);
    expect(isTrustedDocumentUrl("http://169.254.169.254/latest")).toBe(false);
  });

  it("URLとして読めない値を拒否する", () => {
    expect(isTrustedDocumentUrl("gi-1.pdf")).toBe(false);
  });
});
