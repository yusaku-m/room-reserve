import { KINDS, buildDays, parseData } from "./slots.js";
import { TOKEN_RE, fetchSlots, isMock } from "./api.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};

const STATE = {
  open: ["○", "空き"], join: ["△", "参加可"], busy: ["×", "予約済み"],
  limit: ["–", "1日1枠まで"], early: ["–", "受付前"], past: ["–", "終了"], closed: ["–", "予約不可"],
};
const ERROR = {
  no_token: "専用URLから開いてください。URLが途中で切れていないかも確認してください。",
  unauthorized: "このURLは使えません。新しい専用URLが届いていないか確認してください。",
  network: "通信できませんでした。電波の状態を確認して、再読み込みしてください。",
};

let data = null;
let kind = "band";
let loadId = 0;

// 選択肢はフローが返す、本人が所属するバンド（Teams のタグ）だけ。再読み込みしても選択を保つ。
function renderBands() {
  const selected = $("band").value;
  $("band").replaceChildren(
    new Option(data.bands.length ? "選択してください" : "所属バンドが登録されていません", ""),
    ...data.bands.map((name) => new Option(name, name)));
  $("band").value = data.bands.includes(selected) ? selected : "";
  $("band").disabled = !data.bands.length;
}

function render() {
  $("band-field").hidden = kind !== "band";
  const days = buildDays(kind, data, data.now, $("band").value);
  $("status").textContent = days.length
    ? `${KINDS[kind].days}日前から予約できます。${kind === "band" ? "同じバンドの練習は1日1枠までです。" : ""}`
    : "予約できる日がありません。";
  $("days").replaceChildren(...days.map(({ date, slots }) => {
    const title = new Date(`${date}T00:00:00Z`).toLocaleDateString("ja-JP",
      { timeZone: "UTC", month: "long", day: "numeric", weekday: "short" });
    return el("section", {},
      el("h2", { textContent: title }),
      el("ul", {}, ...slots.map((s) => {
        const [mark, text] = STATE[s.state];
        const m = el("span", { className: "mark", textContent: mark });
        m.setAttribute("aria-hidden", "true");
        return el("li", { className: s.state },
          el("span", { className: "time", textContent: `${s.from}–${s.to}` }),
          el("span", { className: "state" }, m, text));
      })));
  }));
}

async function load() {
  const id = ++loadId; // 遅れて届いた古い応答で上書きしない
  data = null;
  $("days").replaceChildren();
  $("kinds").hidden = $("band-field").hidden = $("reload").hidden = true;
  $("status").textContent = "読み込み中…";
  try {
    const token = new URLSearchParams(location.hash.slice(1)).get("t") || "";
    if (!TOKEN_RE.test(token)) throw new Error("no_token");
    const next = parseData(await fetchSlots(token));
    if (id !== loadId) return;
    data = next;
    $("kinds").hidden = false;
    renderBands();
    render();
  } catch (e) {
    if (id !== loadId) return;
    $("status").textContent = ERROR[e.message] || "空き枠を表示できませんでした。時間をおいて再読み込みしてください。";
  }
  $("reload").hidden = false;
}

for (const [key, { label }] of Object.entries(KINDS)) {
  $("kinds").append(el("label", {},
    el("input", { type: "radio", name: "kind", value: key, checked: key === kind,
      onchange: () => { kind = key; if (data) render(); } }), label));
}
$("mock").hidden = !isMock;
$("band").onchange = () => { if (data) render(); };
$("reload").onclick = load;
addEventListener("hashchange", load);
load();
