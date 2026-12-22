import { SLOTS_URL } from "./config.js";

export const TOKEN_RE = /^[A-Za-z0-9_-]{32,64}$/;
export const isMock = !SLOTS_URL;

// 失敗は Error(code) で返す: unauthorized / bad_request / network / bad_response
export async function fetchSlots(token) {
  let res;
  if (isMock) {
    res = (await import("./mock.js")).respond(token);
  } else {
    let http;
    try {
      // text/plain なのは CORS のプリフライトを避けるため
      http = await fetch(SLOTS_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
        body: JSON.stringify({ v: 1, op: "slots", t: token }),
        signal: AbortSignal.timeout(30000),
      });
    } catch {
      throw new Error("network");
    }
    if (!http.ok) throw new Error("network");
    try { res = await http.json(); } catch { throw new Error("bad_response"); }
  }
  if (!res || res.ok !== true) throw new Error((res && res.code) || "bad_response");
  return res;
}
