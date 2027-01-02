import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weekOf, holdings, buildReport, shareTexts } from "./weekly-report.mjs";

const read = (f) => JSON.parse(readFileSync(new URL("../scripts/fixtures/" + f, import.meta.url), "utf8"));
const paper = read("paper.json");
const pick = (ticker, entryRefPrice, extra = {}) => ({ ticker, name: ticker, market: "KR", horizon: "단기", entryRefPrice, targetRange: "120~130원", stopRef: "90원", ...extra });
const first = (over = {}) => buildReport({ week: 1, saturday: "2027-01-02", asOf: "2027-01-02T09:00:00+09:00", paper, picksByDate: { "2026-12-30": [pick("A", 100), pick("B", 100)] }, quotes: { "069500": 79720, BTC: 68301000, A: 125, B: 85 }, market: [], ...over });

test("토요일 기준으로 회차를 센다", () => {
  assert.equal(weekOf("2027-01-02").week, 1);
  assert.equal(weekOf("2027-01-03").week, 1);
  assert.equal(weekOf("2027-01-08").week, 1);
  assert.equal(weekOf("2027-01-09").week, 2);
  assert.equal(weekOf("2027-01-08").weekend, false);
});

test("같은 시세면 사이트에 기록된 평가액과 일치한다", () => {
  const r = first();
  assert.equal(r.paper.evalKrw, 502574);
  assert.equal(r.paper.totalPct, 0.51);
  assert.equal(r.paper.trades.length, 2);
});

test("추천주 성적과 목표·손절 상태", () => {
  const k = first().picks;
  assert.deepEqual([k.avgPct, k.up, k.down, k.hitTarget, k.hitStop], [5, 1, 1, 1, 1]);
});

test("둘째 주는 지난 리포트와 비교하고 입금은 수익으로 치지 않는다", () => {
  const prev = first();
  const p2 = structuredClone(paper);
  p2.deposits.push({ date: "2027-01-05", type: "입금", amountKrw: 10000 });
  p2.state.cashKrw += 10000;
  const r = first({ week: 2, saturday: "2027-01-09", asOf: "2027-01-09T09:00:00+09:00", paper: p2, prev, quotes: { "069500": 80720, BTC: 68301000, A: 130, B: 85 } });
  assert.equal(r.from, "2027-01-03");
  assert.equal(r.paper.weekDeltaKrw, 1000);
  assert.equal(r.picks.weekAvgPct, 2);
  assert.equal(r.paper.trades.length, 0);
});

test("매도하면 보유 수량이 줄어든다", () => {
  const p2 = structuredClone(paper);
  const b = p2.signals[0];
  p2.signals.push({ ...b, id: "S", action: "1차 절반 익절", fillPriceKrw: 70000000, amountKrw: (b.amountKrw / b.fillPriceKrw / 2) * 70000000 });
  const before = holdings(paper).find((h) => h.key === "BTC"), after = holdings(p2).find((h) => h.key === "BTC");
  assert.ok(Math.abs(after.qty / before.qty - 0.5) < 1e-9 && Math.abs(after.costKrw / before.costKrw - 0.5) < 1e-9);
});

test("시세가 모자라면 리포트를 만들지 않는다", () => {
  assert.throws(() => first({ quotes: { "069500": 79720, A: 1, B: 1 } }), /비트코인/);
  assert.throws(() => first({ quotes: { "069500": 79720, BTC: 68301000, A: 125 } }), /시세 부족/);
});

test("홍보글에 사이트 링크와 가상투자 안내가 들어간다", () => {
  const t = Object.fromEntries(shareTexts(first()));
  for (const k of ["네이버 블로그 본문", "유튜브 설명"]) { assert.match(t[k], /pages\.dev\/weekly-1/); assert.match(t[k], /투자 권유가 아닙니다/); }
});
