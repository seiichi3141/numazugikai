import type { DifficultyLevel } from "../shared/constants";
import { type BillExplanation, billExplanationSchema } from "../shared/schemas";
import {
  type BillExplanationInput,
  buildExplanationPrompt,
} from "../utils/build-explanation-prompt";
import { findUnsupportedAmounts } from "../utils/find-unsupported-amounts";
import { createOpenAiObjectGenerator } from "./openai-object-generator";

/** 議案本文を材料にした解説で、金額が材料と合わないときに生成し直す回数の上限 */
const MAX_BILL_DOCUMENT_ATTEMPTS = 3;

/** 生成の実行部。テストで Fake に差し替えられるよう切り出す。 */
export type GenerateExplanationFn = (params: {
  prompt: string;
}) => Promise<BillExplanation>;

/**
 * OpenAI API を直接呼ぶ実装。
 *
 * Vercel AI Gateway は経由しない。モデル名に `openai/` の接頭辞を付けないこと。
 */
export function createOpenAiGenerator(options: {
  apiKey: string;
  model?: string;
  timeoutMs?: number;
}): GenerateExplanationFn {
  return createOpenAiObjectGenerator({
    ...options,
    schema: billExplanationSchema,
  });
}

/**
 * 議案1件・1難易度分の解説を生成する。
 *
 * 材料（会議録の当局説明、または議案本文）が無い議案は生成しない。
 * 材料なしで書かせるとモデルが一般知識で埋め、市政への誤解を招く。
 */
export async function generateBillExplanation(params: {
  bill: BillExplanationInput;
  difficulty: DifficultyLevel;
  generate: GenerateExplanationFn;
}): Promise<BillExplanation> {
  if (!params.bill.material.text.trim()) {
    throw new Error(
      `議案説明が無いため解説を生成できない: ${params.bill.name}`
    );
  }

  const prompt = buildExplanationPrompt({
    bill: params.bill,
    difficulty: params.difficulty,
  });
  const { material } = params.bill;
  if (material.kind !== "bill_document") return params.generate({ prompt });

  // 議案本文の表は千円単位で、モデルは換算で桁を誤りやすい。材料に無い金額が
  // 混ざった解説は保存せず、作り直す。直らなければ失敗として扱う。
  let unsupported: string[] = [];
  for (let attempt = 0; attempt < MAX_BILL_DOCUMENT_ATTEMPTS; attempt++) {
    // 作り直すときは、どの金額が合わなかったかを伝えて同じ誤りを避けさせる
    const retryNote =
      unsupported.length > 0
        ? `\n\n## 前回の解説の誤り\n\n前回の解説には、材料と一致しない金額がありました: ${unsupported.join("、")}。\n材料の数字を確かめ、正しい金額で書き直してください。`
        : "";
    const explanation = await params.generate({ prompt: prompt + retryNote });
    unsupported = findUnsupportedAmounts(
      [explanation.title, explanation.summary, explanation.content].join("\n"),
      material.text
    );
    if (unsupported.length === 0) return explanation;
  }
  throw new Error(
    `材料に無い金額が解説に含まれる: ${unsupported.slice(0, 5).join("、")}`
  );
}
