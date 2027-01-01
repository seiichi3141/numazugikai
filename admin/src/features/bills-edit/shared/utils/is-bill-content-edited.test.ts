import { describe, expect, it } from "vitest";
import { isBillContentEdited } from "./is-bill-content-edited";

const CONTENT = {
  title: "休業中の職員を定数外に",
  summary: "職員定数条例を改正します。",
  content: "## どんな議案か",
};

describe("isBillContentEdited", () => {
  it("既存の解説と同じなら編集なしとする", () => {
    expect(isBillContentEdited(CONTENT, { ...CONTENT })).toBe(false);
  });

  it("タイトル・要約・本文のどれかが変われば編集ありとする", () => {
    expect(isBillContentEdited(CONTENT, { ...CONTENT, title: "変更" })).toBe(
      true
    );
    expect(isBillContentEdited(CONTENT, { ...CONTENT, summary: "変更" })).toBe(
      true
    );
    expect(isBillContentEdited(CONTENT, { ...CONTENT, content: "変更" })).toBe(
      true
    );
  });

  it("既存の解説が無ければ編集ありとする", () => {
    expect(isBillContentEdited(null, CONTENT)).toBe(true);
  });
});
