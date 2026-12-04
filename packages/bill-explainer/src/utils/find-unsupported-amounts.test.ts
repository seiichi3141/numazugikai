import { describe, expect, it } from "vitest";
import { findUnsupportedAmounts } from "./find-unsupported-amounts";

const SOURCE = [
  "令和８年11月19日提出",
  "第１条 歳入歳出予算の総額に歳入歳出それぞれ 2,785,698 千円を追加し",
  "1 議会費      ４６９，８８７      △４，８０４      ４６５，０８３",
  "2,785,698",
  "一食当たり500円",
  "限度額 3億円",
  "負担金 250,000",
].join("\n");

describe("findUnsupportedAmounts", () => {
  it("材料の数字を千円・円のまま書いた金額は一致とみなす", () => {
    expect(
      findUnsupportedAmounts(
        "総額に2,785,698千円を追加し、議会費を4,804千円減らします。1食500円です。",
        SOURCE
      )
    ).toEqual([]);
  });

  it("千円単位の数字を正しく万円・億円に換算した金額は一致とみなす", () => {
    expect(
      findUnsupportedAmounts(
        "27億8,569万8千円を追加し、議会費を480万4千円減らします。",
        SOURCE
      )
    ).toEqual([]);
  });

  it("小数を使った金額や、数字と単位の間に空白がある金額も読む", () => {
    expect(findUnsupportedAmounts("負担金は2.5億円です。", SOURCE)).toEqual([]);
    expect(
      findUnsupportedAmounts("1食 500 円、5,000 円です。", SOURCE)
    ).toEqual(["5,000 円"]);
  });

  it("全角数字の材料とも照合する", () => {
    expect(
      findUnsupportedAmounts("補正後は4億6,508万3千円です。", SOURCE)
    ).toEqual([]);
  });

  it("桁を誤って換算した金額を返す", () => {
    expect(
      findUnsupportedAmounts(
        "278億5,569万8千円を追加し、議会費を4,804万円減らします。",
        SOURCE
      )
    ).toEqual(["278億5,569万8千円", "4,804万円"]);
  });

  it("材料で千円と書かれた数字を円として書いた金額を返す", () => {
    // 表に単位なしで同じ数字があっても、千円と明記された数字は円とみなさない
    expect(findUnsupportedAmounts("2,785,698円を追加します。", SOURCE)).toEqual(
      ["2,785,698円"]
    );
  });

  it("日付の数字を金額の根拠にしない", () => {
    expect(findUnsupportedAmounts("19千円を追加します。", SOURCE)).toEqual([
      "19千円",
    ]);
  });

  it("「約」の付いた金額は、丸めの範囲なら一致とみなす", () => {
    expect(
      findUnsupportedAmounts("約27億9千万円を追加します。", SOURCE)
    ).toEqual([]);
    expect(findUnsupportedAmounts("約30億円を追加します。", SOURCE)).toEqual([
      "約30億円",
    ]);
  });

  it("材料の文章に書かれた億・万の金額とも照合する", () => {
    expect(findUnsupportedAmounts("限度額は3億円です。", SOURCE)).toEqual([]);
  });

  it("金額以外の数字は対象にしない", () => {
    expect(
      findUnsupportedAmounts(
        "令和8年11月19日に提出された第3条の改正です。",
        SOURCE
      )
    ).toEqual([]);
  });
});
