import { describe, expect, it, vi } from "vitest";
import type { BillExplanationInput } from "../utils/build-explanation-prompt";
import { generateBillExplanation } from "./generate-bill-explanation";

const BILL: BillExplanationInput = {
  billNumber: "議第58号",
  name: "沼津市印鑑条例の一部改正",
  categoryLabel: "条例",
  submitterLabel: "市長",
  committee: "民生病院教育",
  decisionLabel: "可決",
  sessionName: "令和8年第13回（6月）定例会",
  material: {
    kind: "minutes",
    text:
      "コンビニのマルチコピー機で印鑑登録証明書を取れるカードに、" +
      "特定在留カードと特定特別永住者証明書を追加します。",
  },
};

const EXPLANATION = {
  title: "コンビニで印鑑証明を取れるカードが増えます",
  summary:
    "コンビニのマルチコピー機で印鑑登録証明書を受け取れる本人確認書類に、外国人住民向けのカードが加わります。",
  content: "## どんな議案か\n\n" + "本文".repeat(60),
};

describe("generateBillExplanation", () => {
  it("組み立てたプロンプトを生成関数に渡す", async () => {
    const generate = vi.fn().mockResolvedValue(EXPLANATION);
    const result = await generateBillExplanation({
      bill: BILL,
      difficulty: "normal",
      generate,
    });

    expect(result).toEqual(EXPLANATION);
    expect(generate).toHaveBeenCalledTimes(1);
    const prompt = generate.mock.calls[0][0].prompt as string;
    expect(prompt).toContain("議第58号");
    expect(prompt).toContain("特定在留カード");
  });

  it("難易度によって渡すプロンプトが変わる", async () => {
    const generate = vi.fn().mockResolvedValue(EXPLANATION);
    await generateBillExplanation({ bill: BILL, difficulty: "hard", generate });
    expect(generate.mock.calls[0][0].prompt).toContain("改正の経緯");
  });

  it("議案説明が無ければ生成を呼ばずに落とす", async () => {
    // 材料なしで書かせるとモデルが一般知識で埋め、市政への誤解を招く
    const generate = vi.fn();
    await expect(
      generateBillExplanation({
        bill: { ...BILL, material: { kind: "minutes", text: "" } },
        difficulty: "normal",
        generate,
      })
    ).rejects.toThrow("議案説明が無いため解説を生成できない");
    expect(generate).not.toHaveBeenCalled();
  });

  it("空白だけの議案説明も材料なしとして扱う", async () => {
    const generate = vi.fn();
    await expect(
      generateBillExplanation({
        bill: { ...BILL, material: { kind: "bill_document", text: "   \n  " } },
        difficulty: "normal",
        generate,
      })
    ).rejects.toThrow("議案説明が無いため");
    expect(generate).not.toHaveBeenCalled();
  });

  describe("議案本文を材料にするとき", () => {
    const DOCUMENT_BILL = {
      ...BILL,
      material: {
        kind: "bill_document" as const,
        text: "歳入歳出それぞれ 2,785,698 千円を追加し",
      },
    };
    const withContent = (content: string) => ({ ...EXPLANATION, content });

    it("材料に無い金額を含む解説は作り直す", async () => {
      const generate = vi
        .fn()
        .mockResolvedValueOnce(withContent("278億5,569万8千円を追加します。"))
        .mockResolvedValueOnce(withContent("27億8,569万8千円を追加します。"));
      const explanation = await generateBillExplanation({
        bill: DOCUMENT_BILL,
        difficulty: "normal",
        generate,
      });
      expect(explanation.content).toBe("27億8,569万8千円を追加します。");
      expect(generate).toHaveBeenCalledTimes(2);
      expect(generate.mock.calls[0][0].prompt).not.toContain(
        "前回の解説の誤り"
      );
      expect(generate.mock.calls[1][0].prompt).toContain(
        "材料と一致しない金額がありました: 278億5,569万8千円"
      );
    });

    it("作り直しても金額が合わなければ保存させずに落とす", async () => {
      const generate = vi
        .fn()
        .mockResolvedValue(withContent("2,785,000千円を追加します。"));
      await expect(
        generateBillExplanation({
          bill: DOCUMENT_BILL,
          difficulty: "normal",
          generate,
        })
      ).rejects.toThrow("材料に無い金額が解説に含まれる: 2,785,000千円");
      expect(generate).toHaveBeenCalledTimes(3);
    });

    it("会議録の当局説明を材料にするときは金額を照合しない", async () => {
      // 当局説明は口頭の「約28億円」のような表現を含み、照合の前提が異なる
      const generate = vi
        .fn()
        .mockResolvedValue(withContent("約28億円を追加します。"));
      await generateBillExplanation({
        bill: BILL,
        difficulty: "normal",
        generate,
      });
      expect(generate).toHaveBeenCalledTimes(1);
    });
  });

  it("生成関数の失敗はそのまま伝える", async () => {
    const generate = vi.fn().mockRejectedValue(new Error("timeout"));
    await expect(
      generateBillExplanation({ bill: BILL, difficulty: "normal", generate })
    ).rejects.toThrow("timeout");
  });
});
