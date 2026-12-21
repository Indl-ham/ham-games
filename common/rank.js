// 모두가 같이 보는 랭킹: 선생님 구글 시트(Apps Script 웹 앱)에 기록을 모아요.
// 주소는 아래 RANK_URL 한 곳만 바꾸면 모든 게임에 적용돼요. 비어 있으면 이 기기 기록만 보여요.
window.RANK_URL = window.RANK_URL || "https://script.google.com/macros/s/AKfycbzex7Tn-Tka8mVc4DX10-mcq6oBIpDd_iTon0RopypEOFIqNRUi9zlZ0ndemxtPkqdPKQ/exec";
window.HamRank = {
  on: () => !!window.RANK_URL,
  async call(p) {
    const q = new URLSearchParams(p).toString();
    const r = await fetch(window.RANK_URL + "?" + q, { redirect: "follow" });
    if (!r.ok) throw new Error("rank " + r.status);
    const j = await r.json();
    if (!j || j.ok === false) throw new Error((j && j.err) || "rank");
    return j;
  },
  // 게임 하나의 모든 모드 TOP 10 → { 모드키: [{id,name,score,ms,ts}] }
  async top(game) { return (await this.call({ a: "top", g: game })).top || {}; },
  async add(game, mode, rec) {
    return this.call({ a: "add", g: game, m: mode, id: rec.id, n: rec.name, s: rec.score, t: rec.ms ?? "", ts: rec.ts });
  },
};
