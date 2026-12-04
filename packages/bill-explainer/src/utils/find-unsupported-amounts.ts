/**
 * 解説の文中から金額を拾うための式。numazu-ingest の parseJapaneseAmountToYen は
 * 表のセル1つを厳密に読むためのもので、文中の走査や「約」には対応しない。
 * 増減の符号（△）は照合しない。材料の数字は絶対値で一致すれば十分なため。
 *
 * 円で終わる金額表現（例: 2,785,698千円、27億8,569万8千円、2.5億円、約28億円、5,000 円）。
 * 単位ごとの数字を後で組み立てるため、億・万・千の部分を別々に取り出す。
 */
const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
const AMOUNT = new RegExp(
  String.raw`(約)?(?:(${NUM})\s*億)?\s*(?:(${NUM})\s*万)?\s*(?:(${NUM})\s*千)?\s*(${NUM})?\s*円`,
  "g"
);
/** 材料の数字と、その直後の単位。日付や条番号などは金額として扱わない */
const SOURCE_NUMBER = new RegExp(
  String.raw`(${NUM})\s*(千円|円|年|月|日|号|条|項|款|節|%|％)?`,
  "g"
);
const NOT_AMOUNT_UNITS = new Set([
  "年",
  "月",
  "日",
  "号",
  "条",
  "項",
  "款",
  "節",
  "%",
  "％",
]);

/** 「約」の付いた金額を、材料の金額と同じとみなす誤差 */
const APPROXIMATION_TOLERANCE = 0.005;

function toNumber(value: string | undefined): number {
  return value ? Number(value.replace(/,/g, "")) : 0;
}

/**
 * 材料に現れる金額を円で列挙する。単位が書かれていれば従う。表のセルのように
 * 単位が無い数字は円・千円のどちらでもありうるため両方を候補にするが、同じ数字が
 * 別の箇所で「千円」と書かれていれば千円としてだけ読む（千倍の取り違えを防ぐ）。
 */
function collectSourceYen(source: string): Set<number> {
  const numbers = Array.from(source.matchAll(SOURCE_NUMBER), (match) => ({
    value: toNumber(match[1]),
    unit: match[2],
  })).filter(({ unit }) => !unit || !NOT_AMOUNT_UNITS.has(unit));
  const thousands = new Set(
    numbers.filter(({ unit }) => unit === "千円").map(({ value }) => value)
  );

  const yen = new Set<number>();
  for (const { value, unit } of numbers) {
    const canBeYen = unit === "円" || (!unit && !thousands.has(value));
    if (canBeYen) yen.add(value);
    if (unit !== "円") yen.add(Math.round(value * 1_000));
  }
  for (const amount of parseAmounts(source)) yen.add(amount.yen);
  return yen;
}

type ParsedAmount = { text: string; yen: number; approximate: boolean };

function parseAmounts(text: string): ParsedAmount[] {
  const amounts: ParsedAmount[] = [];
  for (const match of text.matchAll(AMOUNT)) {
    const [whole, approx, oku, man, sen, rest] = match;
    if (!oku && !man && !sen && !rest) continue;
    amounts.push({
      text: whole.trim(),
      yen: Math.round(
        toNumber(oku) * 100_000_000 +
          toNumber(man) * 10_000 +
          toNumber(sen) * 1_000 +
          toNumber(rest)
      ),
      approximate: approx !== undefined,
    });
  }
  return amounts;
}

/**
 * 解説に書かれた金額のうち、材料の金額と一致しないものを返す。
 *
 * 議案本文の表は千円単位で、モデルは万円・億円への換算で桁を誤りやすい。
 * 解説の金額を円に直し、材料のいずれかの数字（円または千円単位）と一致するかを
 * 確かめる。材料に単位が書かれた数字はその単位で読み、単位の無い表の数字は
 * 円・千円の両方を候補にする。「約」の付いた金額は、わずかな丸めの範囲で一致すればよい。
 */
export function findUnsupportedAmounts(
  output: string,
  source: string
): string[] {
  const sourceYen = collectSourceYen(source.normalize("NFKC"));

  const isSupported = (amount: ParsedAmount) => {
    if (sourceYen.has(amount.yen)) return true;
    if (!amount.approximate) return false;
    for (const value of sourceYen) {
      if (
        value > 0 &&
        Math.abs(value - amount.yen) / value <= APPROXIMATION_TOLERANCE
      ) {
        return true;
      }
    }
    return false;
  };

  const unsupported = parseAmounts(output.normalize("NFKC"))
    .filter((amount) => !isSupported(amount))
    .map((amount) => amount.text);
  return [...new Set(unsupported)];
}
