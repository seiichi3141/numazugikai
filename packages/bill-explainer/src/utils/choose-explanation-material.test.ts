import { describe, expect, it } from "vitest";
import { DIFFICULTY_LEVELS } from "../shared/constants";
import { planExplanation } from "./choose-explanation-material";

const MINUTES = "本議案は、休業中の職員を定数外とするものです。";
const DOCUMENT_URL = "https://www.city.numazu.shizuoka.jp/gian0811/gi-11.pdf";
const DOCUMENT = {
  text: "「提案理由」休業中の職員を定数外として定めるものである。",
  sourceUrl: DOCUMENT_URL,
};

const base = {
  explanationSource: null,
  documentUrl: DOCUMENT_URL,
  documentText: DOCUMENT,
  contents: [],
  difficulties: DIFFICULTY_LEVELS,
};

describe("planExplanation: 材料", () => {
  it("会議録の当局説明があれば、それを材料にする", () => {
    expect(planExplanation({ ...base, explanationSource: MINUTES })).toEqual({
      material: { kind: "minutes", text: MINUTES },
      difficulties: ["normal", "hard"],
    });
  });

  it("当局説明が無ければ議案本文を材料にする", () => {
    expect(planExplanation(base)?.material).toEqual({
      kind: "bill_document",
      text: DOCUMENT.text,
    });
  });

  it("本文PDFのURLが変わっていれば、古い本文テキストは使わない", () => {
    expect(
      planExplanation({
        ...base,
        documentUrl: "https://www.city.numazu.shizuoka.jp/gian0811/gi-11-2.pdf",
      })
    ).toBeNull();
  });

  it("材料が無い、または空白だけの議案は生成しない", () => {
    expect(
      planExplanation({
        ...base,
        explanationSource: "  ",
        documentText: null,
        force: true,
      })
    ).toBeNull();
  });
});

describe("planExplanation: 作り直し", () => {
  it("議案本文から作った解説は、当局説明が出たら作り直す", () => {
    expect(
      planExplanation({
        ...base,
        explanationSource: MINUTES,
        contents: [
          { difficulty: "normal", generatedFrom: "bill_document" },
          { difficulty: "hard", generatedFrom: "bill_document" },
        ],
      })?.difficulties
    ).toEqual(["normal", "hard"]);
  });

  it("難易度ごとに判定し、人が編集した解説は作り直さない", () => {
    expect(
      planExplanation({
        ...base,
        explanationSource: MINUTES,
        contents: [
          { difficulty: "normal", generatedFrom: null },
          { difficulty: "hard", generatedFrom: "bill_document" },
        ],
      })?.difficulties
    ).toEqual(["hard"]);
  });

  it("片方の難易度だけ保存済みなら、残りを生成する", () => {
    expect(
      planExplanation({
        ...base,
        contents: [{ difficulty: "normal", generatedFrom: "bill_document" }],
      })?.difficulties
    ).toEqual(["hard"]);
  });

  it("当局説明から作った解説や人が編集した解説しか無ければ生成しない", () => {
    expect(
      planExplanation({
        ...base,
        explanationSource: MINUTES,
        contents: [
          { difficulty: "normal", generatedFrom: "minutes" },
          { difficulty: "hard", generatedFrom: null },
        ],
      })
    ).toBeNull();
  });

  it("指定した難易度だけを対象にする", () => {
    expect(
      planExplanation({ ...base, difficulties: ["hard"] })?.difficulties
    ).toEqual(["hard"]);
  });

  it("force なら既存の解説があっても作り直す", () => {
    expect(
      planExplanation({
        ...base,
        contents: [
          { difficulty: "normal", generatedFrom: null },
          { difficulty: "hard", generatedFrom: null },
        ],
        force: true,
      })?.difficulties
    ).toEqual(["normal", "hard"]);
  });
});
