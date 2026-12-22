// フローができるまでのダミー応答。実在の部員・予約は入れない。
import { jstDate } from "./slots.js";

export const MOCK_TOKEN = "dummy-active-00000000000000000001";

export function respond(token, now = Date.now()) {
  if (token !== MOCK_TOKEN) return { ok: false, code: "unauthorized" };
  const d = (n) => jstDate(now + n * 86400000);
  const range = (n, from, to) => ({ start: `${d(n)}T${from}:00+09:00`, end: `${d(n)}T${to}:00+09:00` });
  return {
    ok: true,
    now: new Date(now).toISOString(),
    bands: ["ダミーバンドA", "ダミーバンドB", "ダミーバンドC"],
    windows: [
      range(0, "08:30", "19:30"),
      { start: `${d(1)}T00:00:00+09:00`, end: `${d(2)}T00:00:00+09:00` }, // 終日
      range(3, "12:30", "17:45"),
      range(10, "08:30", "16:00"),
    ],
    events: [
      { ...range(1, "10:30", "12:00"), kind: "band", band: "ダミーバンドA" },
      { ...range(1, "14:30", "16:00"), kind: "shared" },
      { ...range(3, "12:50", "14:20"), kind: "solo" },
      { ...range(10, "08:50", "10:20"), kind: "band" },
    ],
  };
}
