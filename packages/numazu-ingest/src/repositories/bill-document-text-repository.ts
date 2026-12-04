import { createAdminClient } from "@mirai-gikai/supabase";

/** 議案本文テキストの取得対象 */
export type BillDocumentTextTarget = {
  billId: string;
  billNumber: string | null;
  documentUrl: string;
};

/**
 * 会期内で、議案本文テキストを取得すべき議案を返す。
 *
 * 会議録の当局説明が既にある議案は、そちらを解説の材料にするので対象外。
 * 本文PDFのURLが変わった議案は取り直す。`includeFetched` なら取得済みも返す。
 */
export async function findBillsNeedingDocumentText(
  councilSessionId: string,
  options: { includeFetched: boolean }
): Promise<BillDocumentTextTarget[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("bills")
    .select("id, bill_number, document_url, bill_document_texts ( source_url )")
    .eq("council_session_id", councilSessionId)
    .is("explanation_source", null)
    .not("document_url", "is", null);
  if (error) {
    throw new Error(`議案本文の取得対象の取得に失敗した: ${error.message}`);
  }

  return (data ?? []).flatMap((row) => {
    if (!row.document_url) return [];
    const fetched = row.bill_document_texts?.source_url === row.document_url;
    if (fetched && !options.includeFetched) return [];
    return [
      {
        billId: row.id,
        billNumber: row.bill_number,
        documentUrl: row.document_url,
      },
    ];
  });
}

/** 議案本文テキストを保存する。同じ議案のテキストは1件に保つ。 */
export async function saveBillDocumentText(params: {
  billId: string;
  sourceUrl: string;
  contentHash: string;
  text: string;
}): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase.from("bill_document_texts").upsert(
    {
      bill_id: params.billId,
      source_url: params.sourceUrl,
      content_hash: params.contentHash,
      text: params.text,
      fetched_at: new Date().toISOString(),
    },
    { onConflict: "bill_id" }
  );
  if (error) {
    throw new Error(`議案本文の保存に失敗した: ${error.message}`);
  }
}
