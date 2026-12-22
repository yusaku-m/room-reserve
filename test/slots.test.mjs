// 実行: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { buildDays, parseData, slotState } from "../slots.js";
import { MOCK_TOKEN, respond } from "../mock.js";

const T = (s) => Date.parse(`${s}:00+09:00`);
const NOW = T("2027-01-10T12:00");
const range = (a, b, kind) => ({ start: T(a), end: T(b), kind });
const allDay = (n) => range(`2027-01-${n}T00:00`, `2027-01-${n + 1}T00:00`);
const state = (day, kind, events = [], windows = [allDay(day)]) =>
  slotState(T(`2027-01-${day}T14:30`), T(`2027-01-${day}T16:00`), kind, { windows, events }, NOW);

test("在室予定が枠全体を含むときだけ予約できる", () => {
  assert.equal(state(11, "band"), "open");
  assert.equal(state(11, "band", [], []), "closed");
  assert.equal(state(11, "band", [], [range("2027-01-11T14:30", "2027-01-11T16:00")]), "open");
  assert.equal(state(11, "band", [], [range("2027-01-11T14:30", "2027-01-11T15:59")]), "closed");
});

test("開始時刻を過ぎた枠は予約できない", () => {
  const s = (now) => slotState(T("2027-01-11T14:30"), T("2027-01-11T16:00"), "band", { windows: [allDay(11)], events: [] }, now);
  assert.equal(s(T("2027-01-11T14:29")), "open");
  assert.equal(s(T("2027-01-11T14:30")), "past");
});

test("受付開始は現行フローと同じく、開始が41日後・4日後の同時刻より前", () => {
  const s = (kind, start) => slotState(T(start), T(start) + 90 * 60000, kind,
    { windows: [range("2027-01-01T00:00", "2027-03-31T00:00")], events: [] }, NOW);
  for (const kind of ["solo", "shared"]) {
    assert.equal(s(kind, "2027-01-14T11:59"), "open");
    assert.equal(s(kind, "2027-01-14T12:00"), "early");
  }
  assert.equal(s("band", "2027-02-20T11:59"), "open");
  assert.equal(s("band", "2027-02-20T12:00"), "early");
});

test("参加可の個人練習どうしだけ同じ枠に入れる", () => {
  const ev = (kind) => range("2027-01-11T14:30", "2027-01-11T16:00", kind);
  assert.equal(state(11, "shared", [ev("shared"), ev("shared")]), "join");
  assert.equal(state(11, "shared", [ev("shared"), ev("band")]), "busy");
  assert.equal(state(11, "shared", [ev("other")]), "busy");
  assert.equal(state(11, "solo", [ev("shared")]), "busy");
  assert.equal(state(11, "band", [ev("solo")]), "busy");
});

test("隣の枠の予定は重複とみなさず、一部でも重なれば重複とみなす", () => {
  assert.equal(state(11, "band", [range("2027-01-11T13:00", "2027-01-11T14:30", "band")]), "open");
  assert.equal(state(11, "band", [range("2027-01-11T13:00", "2027-01-11T14:31", "band")]), "busy");
});

test("ダミー応答から日ごとの枠を作る", () => {
  const data = parseData(respond(MOCK_TOKEN, NOW));
  assert.equal(data.bands.length, 3);
  const days = buildDays("band", data, data.now);
  assert.deepEqual(days.map((d) => d.date), ["2027-01-10", "2027-01-11", "2027-01-13", "2027-01-20"]);
  assert.deepEqual(days[1].slots.map((s) => s.state), ["open", "busy", "open", "busy", "open", "open"]);
});

test("同じバンドの練習は1日1枠まで", () => {
  const data = parseData(respond(MOCK_TOKEN, NOW));
  const states = (kind, band, day) => buildDays(kind, data, data.now, band).find((d) => d.date === day).slots.map((s) => s.state);
  assert.deepEqual(states("band", "ダミーバンドA", "2027-01-11"), ["limit", "busy", "limit", "busy", "limit", "limit"]);
  for (const band of ["", "ダミーバンドB"]) assert.equal(states("band", band, "2027-01-11")[0], "open"); // 未選択・別のバンド
  assert.ok(!states("band", "ダミーバンドA", "2027-01-13").includes("limit")); // 別の日
  assert.equal(states("solo", "ダミーバンドA", "2027-01-11")[0], "open"); // 個人練習には掛からない
});

test("無効な仮IDは拒否し、形の違う応答は例外にする", () => {
  assert.equal(respond("x".repeat(32)).ok, false);
  assert.throws(() => parseData({ ok: true }));
  assert.throws(() => parseData({ now: "2027-01-10T12:00:00", windows: [], events: [], bands: [] }));
  assert.throws(() => parseData({ now: "2027-01-10T12:00:00Z", windows: [], events: [] }));
});
