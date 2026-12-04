import { createAdminClient } from "@mirai-gikai/supabase";
import type { DifficultyLevel } from "../shared/constants";
import {
  type ExplanationMaterial,
  type ExplanationMaterialKind,
  planExplanation,
} from "../utils/choose-explanation-material";

const FETCH_PAGE_SIZE = 500;

/** 解説の生成対象となる議案 */
export type ExplainTargetBill = {
  id: string;
  billNumber: string | null;
  name: string;
  category: string | null;
  submitter: string | null;
  committee: string | null;
  status: string;
  material: ExplanationMaterial;
  /** 生成する難易度 */
  difficulties: DifficultyLevel[];
  sessionName: string | null;
};

/**
 * 解説の生成対象を取得する。
 *
 * 会議録の当局説明か議案本文PDFのテキストがある議案だけが対象。
 * どちらを材料にするか、どの難易度を作り直すかは `planExplanation` が決める。
 * 判定は取得後に行うため、件数の上限も判定後に適用する。
 */
export async function findBillsToExplain(params: {
  /** 会期の slug で絞る。省略時は全会期 */
  sessionSlug?: string;
  /** 既に解説がある議案も対象にする */
  force?: boolean;
  limit?: number;
  difficulties: readonly DifficultyLevel[];
}): Promise<ExplainTargetBill[]> {
  const supabase = createAdminClient();
  const targets: ExplainTargetBill[] = [];

  for (let from = 0; ; from += FETCH_PAGE_SIZE) {
    let query = supabase
      .from("bills")
      .select(
        `id, bill_number, name, category, submitter, status, explanation_source,
         document_url,
         committees ( short_name ),
         council_sessions!inner ( name, slug ),
         bill_contents ( difficulty_level, generated_from ),
         bill_document_texts ( text, source_url )`
      )
      .order("bill_number_value", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1);
    if (params.sessionSlug) {
      query = query.eq("council_sessions.slug", params.sessionSlug);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`解説対象の取得に失敗した: ${error.message}`);
    }

    for (const row of data ?? []) {
      const documentText = row.bill_document_texts;
      const plan = planExplanation({
        explanationSource: row.explanation_source,
        documentUrl: row.document_url,
        documentText: documentText
          ? { text: documentText.text, sourceUrl: documentText.source_url }
          : null,
        contents: (row.bill_contents ?? []).map((content) => ({
          difficulty: content.difficulty_level,
          generatedFrom: content.generated_from,
        })),
        difficulties: params.difficulties,
        force: params.force,
      });
      if (!plan) continue;
      targets.push({
        id: row.id,
        billNumber: row.bill_number,
        name: row.name,
        category: row.category,
        submitter: row.submitter,
        committee: row.committees?.short_name ?? null,
        status: row.status,
        material: plan.material,
        difficulties: plan.difficulties,
        sessionName: row.council_sessions?.name ?? null,
      });
      if (params.limit !== undefined && targets.length >= params.limit) {
        return targets;
      }
    }
    if ((data ?? []).length < FETCH_PAGE_SIZE) break;
  }
  return targets;
}

/**
 * 生成した解説を保存する。
 *
 * 同じ議案・同じ難易度の解説は1件に保つ。既にある解説は、議案本文から
 * 自動生成したものだけを差し替える。対象を選んでから保存するまでの間に
 * 人が編集した解説を上書きしないよう、保存の時点でも生成元を確かめる。
 * `force` のときは生成元を問わず差し替える。
 *
 * @returns 保存したら true、人が編集した解説があり差し替えなかったら false
 */
export async function upsertBillContent(params: {
  billId: string;
  difficulty: DifficultyLevel;
  title: string;
  summary: string;
  content: string;
  generatedFrom: ExplanationMaterialKind;
  force?: boolean;
}): Promise<boolean> {
  const supabase = createAdminClient();

  const { data: existing, error: findError } = await supabase
    .from("bill_contents")
    .select("id")
    .eq("bill_id", params.billId)
    .eq("difficulty_level", params.difficulty)
    .maybeSingle();
  if (findError) {
    throw new Error(`既存の解説の取得に失敗した: ${findError.message}`);
  }

  const payload = {
    bill_id: params.billId,
    difficulty_level: params.difficulty,
    title: params.title,
    summary: params.summary,
    content: params.content,
    generated_from: params.generatedFrom,
  };

  if (!existing) {
    const { error } = await supabase.from("bill_contents").insert(payload);
    if (error) throw new Error(`解説の保存に失敗した: ${error.message}`);
    return true;
  }

  let update = supabase
    .from("bill_contents")
    .update(payload)
    .eq("id", existing.id);
  if (!params.force) update = update.eq("generated_from", "bill_document");
  const { data: updated, error } = await update.select("id");
  if (error) throw new Error(`解説の保存に失敗した: ${error.message}`);
  return (updated ?? []).length > 0;
}
