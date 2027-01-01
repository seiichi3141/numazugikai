import { describe, expect, it } from "vitest";
import type { FetchedText } from "../fetchers/numazu-site-client";
import type { BillDocumentTextTarget } from "../repositories/bill-document-text-repository";
import {
  type BillDocumentTextClient,
  type BillDocumentTextDependencies,
  ingestBillDocumentTexts,
} from "./ingest-bill-document-texts";

class FakePdfClient implements BillDocumentTextClient {
  readonly requested: string[] = [];

  constructor(private readonly texts: Record<string, string>) {}

  async fetchPdfText(url: string): Promise<FetchedText> {
    this.requested.push(url);
    const text = this.texts[url];
    if (text === undefined) throw new Error(`${url} が 404 を返した`);
    return {
      url,
      text,
      contentHash: `hash:${url}`,
      etag: null,
      lastModified: null,
    };
  }
}

function target(
  billNumber: string,
  documentUrl: string
): BillDocumentTextTarget {
  return { billId: `id:${billNumber}`, billNumber, documentUrl };
}

function createDependencies(options: {
  sessionExists?: boolean;
  targets: BillDocumentTextTarget[];
}) {
  const findOptions: { includeFetched: boolean }[] = [];
  const saved: Parameters<
    BillDocumentTextDependencies["saveBillDocumentText"]
  >[0][] = [];
  const dependencies: BillDocumentTextDependencies = {
    findCouncilSessionBySlug: async () =>
      options.sessionExists === false
        ? null
        : { id: "session-1", startDate: "2026-11-19" },
    findBillsNeedingDocumentText: async (_sessionId, findOption) => {
      findOptions.push(findOption);
      return options.targets;
    },
    saveBillDocumentText: async (params) => {
      saved.push(params);
    },
  };
  return { dependencies, saved, findOptions };
}

describe("ingestBillDocumentTexts", () => {
  it("対象の議案本文PDFを詰めたテキストで保存する", async () => {
    const client = new FakePdfClient({
      "https://www.city.numazu.shizuoka.jp/gian/gi-1.pdf":
        "  議第93号  \n\n\n「提案理由」\n－議第 93号－\n",
    });
    const { dependencies, saved } = createDependencies({
      targets: [
        target("議第93号", "https://www.city.numazu.shizuoka.jp/gian/gi-1.pdf"),
      ],
    });

    const result = await ingestBillDocumentTexts({
      sessionSlug: "2026-15",
      client,
      dependencies,
    });

    expect(result).toEqual({
      sessionSlug: "2026-15",
      targetCount: 1,
      savedCount: 1,
      failures: [],
    });
    expect(saved).toEqual([
      {
        billId: "id:議第93号",
        sourceUrl: "https://www.city.numazu.shizuoka.jp/gian/gi-1.pdf",
        contentHash: "hash:https://www.city.numazu.shizuoka.jp/gian/gi-1.pdf",
        text: "議第93号\n\n「提案理由」",
      },
    ]);
  });

  it("取得できない議案は失敗として記録し、残りの議案を続けて保存する", async () => {
    const client = new FakePdfClient({
      "https://www.city.numazu.shizuoka.jp/gian/gi-2.pdf": "議第94号",
    });
    const { dependencies, saved } = createDependencies({
      targets: [
        target(
          "議第93号",
          "https://www.city.numazu.shizuoka.jp/gian/missing.pdf"
        ),
        target("議第94号", "https://www.city.numazu.shizuoka.jp/gian/gi-2.pdf"),
      ],
    });

    const result = await ingestBillDocumentTexts({
      sessionSlug: "2026-15",
      client,
      dependencies,
    });

    expect(result.savedCount).toBe(1);
    expect(result.failures).toEqual([
      {
        billNumber: "議第93号",
        reason:
          "https://www.city.numazu.shizuoka.jp/gian/missing.pdf が 404 を返した",
      },
    ]);
    expect(saved.map((item) => item.billId)).toEqual(["id:議第94号"]);
  });

  it("本文が空のPDFは保存せず失敗として記録する", async () => {
    const client = new FakePdfClient({
      "https://www.city.numazu.shizuoka.jp/gian/scan.pdf": "\f\n",
    });
    const { dependencies, saved } = createDependencies({
      targets: [
        target("議第95号", "https://www.city.numazu.shizuoka.jp/gian/scan.pdf"),
      ],
    });

    const result = await ingestBillDocumentTexts({
      sessionSlug: "2026-15",
      client,
      dependencies,
    });

    expect(result.failures).toEqual([
      { billNumber: "議第95号", reason: "本文を読み取れなかった" },
    ]);
    expect(saved).toEqual([]);
  });

  it("会期がまだ無ければ何も取得しない", async () => {
    const client = new FakePdfClient({});
    const { dependencies } = createDependencies({
      sessionExists: false,
      targets: [
        target("議第93号", "https://www.city.numazu.shizuoka.jp/gian/gi-1.pdf"),
      ],
    });

    const result = await ingestBillDocumentTexts({
      sessionSlug: "2026-15",
      client,
      dependencies,
    });

    expect(result.targetCount).toBe(0);
    expect(client.requested).toEqual([]);
  });

  it("沼津市のサイト以外のURLは取得せず失敗として記録する", async () => {
    const client = new FakePdfClient({
      "https://example.com/gi-1.pdf": "本文",
    });
    const { dependencies, saved } = createDependencies({
      targets: [target("議第93号", "https://example.com/gi-1.pdf")],
    });

    const result = await ingestBillDocumentTexts({
      sessionSlug: "2026-15",
      client,
      dependencies,
    });

    expect(client.requested).toEqual([]);
    expect(saved).toEqual([]);
    expect(result.failures).toEqual([
      {
        billNumber: "議第93号",
        reason:
          "沼津市のサイト以外のURLは取得しない: https://example.com/gi-1.pdf",
      },
    ]);
  });

  it("force のときは取得済みの本文も取り直す", async () => {
    const { dependencies, findOptions } = createDependencies({ targets: [] });

    await ingestBillDocumentTexts({
      sessionSlug: "2026-15",
      force: true,
      client: new FakePdfClient({}),
      dependencies,
    });
    await ingestBillDocumentTexts({
      sessionSlug: "2026-15",
      client: new FakePdfClient({}),
      dependencies,
    });

    expect(findOptions).toEqual([
      { includeFetched: true },
      { includeFetched: false },
    ]);
  });
});
