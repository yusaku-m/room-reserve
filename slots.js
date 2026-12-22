// 予約枠の計算（画面にも通信にも依存しない）。ルールの変更時は、フロー側の判定も合わせる。
// ここでの判定は表示用。予約を受け付けるかどうかは、フローが登録直前に改めて判定する。

export const SLOT_TIMES = [
  ["08:50", "10:20"], ["10:30", "12:00"], ["12:50", "14:20"],
  ["14:30", "16:00"], ["16:10", "17:40"], ["17:50", "19:20"],
];

// days: 何日前から予約できるか。現行フローと同じく、開始が「現在 + (days + 1)日」より前なら受け付ける。
export const KINDS = {
  band: { label: "バンド練習", days: 40 },
  solo: { label: "個人練習(単独)", days: 3 },
  shared: { label: "個人練習(他の部員も参加可)", days: 3 },
};

const DAY = 86400000;
const JST = 9 * 3600000; // 端末のタイムゾーンによらず日本時間で扱う

export const jstDate = (ms) => new Date(ms + JST).toISOString().slice(0, 10);
const at = (date, time) => Date.parse(`${date}T${time}:00+09:00`);

// 1枠の状態。
// open: 予約可 / join: 相乗り可 / busy: 予約済み / early: 受付開始前 / past: 開始済み / closed: 在室予定なし
export function slotState(start, end, kind, { windows, events }, now) {
  if (!windows.some((w) => w.start <= start && end <= w.end)) return "closed";
  if (start <= now) return "past";
  const hits = events.filter((e) => e.start < end && start < e.end);
  if (hits.length && !(kind === "shared" && hits.every((e) => e.kind === "shared"))) return "busy";
  if (start >= now + (KINDS[kind].days + 1) * DAY) return "early";
  return hits.length ? "join" : "open";
}

// 同じバンドの練習は1日1枠まで。band（選択中のバンド名）の予約がある日は、空き枠を limit にする。
// 在室予定に含まれる枠が1つでもある日だけを、今日から41日後まで（41日後も、現在時刻より早い枠は予約できる）並べる。
export function buildDays(kind, data, now, band = "") {
  const days = [];
  for (let i = 0; i <= KINDS.band.days + 1; i++) {
    const date = jstDate(now + i * DAY);
    const limited = kind === "band" && band !== "" &&
      data.events.some((e) => e.kind === "band" && e.band === band && jstDate(e.start) === date);
    const slots = SLOT_TIMES.map(([from, to]) => {
      const state = slotState(at(date, from), at(date, to), kind, data, now);
      return { from, to, state: limited && state === "open" ? "limit" : state };
    });
    if (slots.some((s) => s.state !== "closed")) days.push({ date, slots });
  }
  return days;
}

// フローの応答 → 計算用のデータ。形が違えば例外にする（空きがあるように見せない）。
export function parseData(res) {
  const time = (s) => {
    // タイムゾーンの無い日時は端末ごとに解釈が変わるので受け付けない
    const ms = /(Z|[+-]\d\d:\d\d)$/.test(s) ? Date.parse(s) : NaN;
    if (Number.isNaN(ms)) throw new Error("bad_response");
    return ms;
  };
  if (![res.windows, res.events, res.bands].every(Array.isArray)) throw new Error("bad_response");
  const range = (x) => ({ start: time(x.start), end: time(x.end) });
  return {
    now: time(res.now),
    bands: res.bands.map(String),
    windows: res.windows.map(range),
    // band は、本人が所属するバンドの予約にだけ付く
    events: res.events.map((e) => ({ ...range(e), kind: e.kind, band: e.band })),
  };
}
