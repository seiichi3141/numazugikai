import {
  type FetchedText,
  NumazuSiteClient,
} from "../fetchers/numazu-site-client";
import {
  findBillsNeedingDocumentText,
  saveBillDocumentText,
} from "../repositories/bill-document-text-repository";
import { findCouncilSessionBySlug } from "../repositories/ingest-repository";
import { compactBillDocumentText } from "../shared/utils/compact-bill-document-text";
import { isTrustedDocumentUrl } from "../shared/utils/is-trusted-document-url";

export interface BillDocumentTextClient {
  fetchPdfText(url: string): Promise<FetchedText>;
}

export type BillDocumentTextDependencies = {
  findCouncilSessionBySlug: typeof findCouncilSessionBySlug;
  findBillsNeedingDocumentText: typeof findBillsNeedingDocumentText;
  saveBillDocumentText: typeof saveBillDocumentText;
};

const defaultDependencies: BillDocumentTextDependencies = {
  findCouncilSessionBySlug,
  findBillsNeedingDocumentText,
  saveBillDocumentText,
};

export type IngestBillDocumentTextsResult = {
  sessionSlug: string;
  targetCount: number;
  savedCount: number;
  failures: { billNumber: string | null; reason: string }[];
};

/**
 * 開会中の会期の議案本文PDFをテキスト化して保存する。
 *
 * 会議録の当局説明は会期終了後しばらく公開されないため、それまでの間、
 * 議案本文（提案理由を含む）を解説の材料にする。
 *
 * 本文PDFのURLは管理画面で編集できるため、沼津市のサイトのURLだけを取得する。
 *
 * PDFの取得失敗は議案ごとに記録して次へ進む。保存できなかった議案は
 * 次回の実行で再び対象になるため、1件の失敗で他の議案を止めない。
 */
export async function ingestBillDocumentTexts(options: {
  sessionSlug: string;
  /** 取得済みの本文も取り直す（同じURLのPDFが差し替えられたとき） */
  force?: boolean;
  client?: BillDocumentTextClient;
  dependencies?: BillDocumentTextDependencies;
}): Promise<IngestBillDocumentTextsResult> {
  const client = options.client ?? new NumazuSiteClient();
  const dependencies = options.dependencies ?? defaultDependencies;
  const result: IngestBillDocumentTextsResult = {
    sessionSlug: options.sessionSlug,
    targetCount: 0,
    savedCount: 0,
    failures: [],
  };

  const session = await dependencies.findCouncilSessionBySlug(
    options.sessionSlug
  );
  if (!session) return result;

  const targets = await dependencies.findBillsNeedingDocumentText(session.id, {
    includeFetched: options.force ?? false,
  });
  result.targetCount = targets.length;

  for (const target of targets) {
    try {
      if (!isTrustedDocumentUrl(target.documentUrl)) {
        throw new Error(
          `沼津市のサイト以外のURLは取得しない: ${target.documentUrl}`
        );
      }
      const fetched = await client.fetchPdfText(target.documentUrl);
      const text = compactBillDocumentText(fetched.text);
      if (!text) throw new Error("本文を読み取れなかった");
      await dependencies.saveBillDocumentText({
        billId: target.billId,
        sourceUrl: target.documentUrl,
        contentHash: fetched.contentHash,
        text,
      });
      result.savedCount += 1;
    } catch (error) {
      result.failures.push({
        billNumber: target.billNumber,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return result;
}
