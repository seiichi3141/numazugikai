import type { DifficultyLevel } from "../shared/constants";

/** 解説の材料の種類。DB の bill_contents.generated_from と対応する。 */
export type ExplanationMaterialKind = "minutes" | "bill_document";

export type ExplanationMaterial = {
  kind: ExplanationMaterialKind;
  text: string;
};

export type ExplanationPlan = {
  material: ExplanationMaterial;
  /** 生成する難易度 */
  difficulties: DifficultyLevel[];
};

/**
 * 議案の解説を、どの材料で、どの難易度について生成するかを決める。
 *
 * - 会議録の当局説明があれば、それを材料にする。議案本文から作った解説は、
 *   当局説明が出た時点で難易度ごとに作り直す
 * - 当局説明が無ければ、現在の本文PDFから取ったテキストを材料にする。
 *   本文PDFのURLが変わってテキストが古いままなら使わない
 * - どちらも無い議案は生成しない。材料なしでは一般知識で埋めてしまう
 *
 * 生成元が null の解説（人が編集したもの）は、`force` でない限り上書きしない。
 */
export function planExplanation(params: {
  explanationSource: string | null;
  documentUrl: string | null;
  documentText: { text: string; sourceUrl: string } | null;
  contents: {
    difficulty: DifficultyLevel;
    generatedFrom: string | null;
  }[];
  difficulties: readonly DifficultyLevel[];
  force?: boolean;
}): ExplanationPlan | null {
  const material = chooseMaterial(params);
  if (!material) return null;

  const difficulties = params.difficulties.filter((difficulty) => {
    if (params.force) return true;
    const content = params.contents.find(
      (item) => item.difficulty === difficulty
    );
    if (!content) return true;
    return (
      material.kind === "minutes" && content.generatedFrom === "bill_document"
    );
  });
  return difficulties.length > 0 ? { material, difficulties } : null;
}

function chooseMaterial(params: {
  explanationSource: string | null;
  documentUrl: string | null;
  documentText: { text: string; sourceUrl: string } | null;
}): ExplanationMaterial | null {
  const explanationSource = params.explanationSource?.trim() ?? "";
  if (explanationSource) return { kind: "minutes", text: explanationSource };

  const documentText = params.documentText?.text.trim() ?? "";
  if (documentText && params.documentText?.sourceUrl === params.documentUrl) {
    return { kind: "bill_document", text: documentText };
  }
  return null;
}
