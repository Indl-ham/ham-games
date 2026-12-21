// 모두가 같이 보는 랭킹: 선생님 구글 시트(Apps Script 웹 앱)에 기록을 모아요.
// 주소는 아래 RANK_URL 한 곳만 바꾸면 모든 게임에 적용돼요. 비어 있으면 이 기기 기록만 보여요.
window.RANK_URL = window.RANK_URL || "https://script.google.com/macros/s/AKfycbxUdHqy1bNGY6l1x4IiHZuPUWKS6DxjzzmzBUSwxR2J6yFna_SkCKWQM_WVd4qcKYsd/exec";
window.HamRank = {
  state: "wait", // wait(불러오는 중) · ok(모두의 기록) · fail(연결 안 됨)
  on: () => !!window.RANK_URL,
  note() {
    return !this.on() ? "📱 이 기기에 저장된 기록이에요."
      : this.state === "ok" ? "🌐 모두의 기록이에요. 같은 학년·난이도·문제 수를 고른 친구들과 비교돼요."
      : this.state === "fail" ? "⚠️ 모두의 기록에 연결하지 못했어요(학교 인터넷이 막았을 수 있어요). 지금은 이 기기 기록만 보여요."
      : "⏳ 모두의 기록을 불러오는 중…";
  },
  async call(p) {
    const q = new URLSearchParams(p).toString();
    try {
      const r = await fetch(window.RANK_URL + "?" + q, { redirect: "follow" });
      if (!r.ok) throw new Error("rank " + r.status);
      const j = await r.json();
      if (!j || j.ok === false) throw new Error((j && j.err) || "rank");
      this.state = "ok";
      return j;
    } catch (e) { if (p.a === "top") this.state = "fail"; throw e; }
  },
  // 게임 하나의 모든 모드 TOP 10 → { 모드키: [{id,name,score,ms,ts}] }
  async top(game) { return (await this.call({ a: "top", g: game })).top || {}; },
  async add(game, mode, rec) {
    return this.call({ a: "add", g: game, m: mode, id: rec.id, n: rec.name, s: rec.score, t: rec.ms ?? "", ts: rec.ts });
  },
};

// claude 저장소와 같은 모양(collection().onSnapshot, doc().set)으로 시트를 쓰게 해 주는 연결 도구.
// spec.enc(col, data) → { m, s, t }   (모드키, 점수, 걸린시간 ms)
// spec.dec(col, m, row) → data 또는 null (이 모음에 속하지 않으면 null)
HamRank.fakeDb = function (game, spec) {
  const subs = []; let last = null, busy = null, at = 0;
  const pull = async (force) => {
    if (!force && last && Date.now() - at < 5000) return last;
    if (busy) return busy;
    busy = HamRank.top(game).then(t => { last = t; at = Date.now(); busy = null; return t; }, e => { busy = null; throw e; });
    return busy;
  };
  const emit = (top) => subs.forEach(({ col, cb }) => {
    const docs = [];
    for (const [m, rows] of Object.entries(top)) for (const r of rows) {
      const d = spec.dec(col, m, r); if (d) docs.push({ id: r.id, data: () => d });
    }
    cb({ docs });
  });
  const refresh = (force) => pull(force).then(emit, () => subs.forEach(s => s.err && s.err()));
  setInterval(() => { if (subs.length && !document.hidden) refresh(true); }, 20000);
  return {
    collection: col => ({ onSnapshot(cb, err) { subs.push({ col, cb, err }); refresh(false); return () => {}; } }),
    doc: path => ({
      async set(data) {
        const [col, id] = path.split("/"), e = spec.enc(col, data);
        await HamRank.add(game, e.m, { id, name: data.name, score: e.s, ms: e.t, ts: data.ts || data.at || Date.now() });
        refresh(true);
      },
    }),
  };
};
// 덧셈·뺄셈·사칙연산: 모음 이름 rank_학년_난이도(_s) + 문제 수
HamRank.gradeSpec = {
  enc: (col, d) => ({ m: col.replace(/^rank_/, "").replace(/_/g, "-") + "-c" + (Number(d.cnt) || 0), s: d.score, t: Number.isFinite(d.time) ? Math.round(d.time) : "" }),
  dec: (col, m, r) => {
    const p = col.replace(/^rank_/, "").replace(/_/g, "-") + "-c";
    if (!m.startsWith(p) || !/^\d+$/.test(m.slice(p.length))) return null;
    return { name: r.name, cnt: +m.slice(p.length), score: r.score, time: r.ms == null ? Infinity : r.ms, ts: r.ts };
  },
};

// 시트 연결 전에 이 기기에만 저장된 기록을 한 번씩 시트로 올려요 (올린 기록 id는 기억해서 다시 안 올려요)
HamRank.migrate = async function (game, recs) {
  if (!HamRank.on()) return 0;
  let done = {}; try { done = JSON.parse(localStorage.getItem("hamrank-up") || "{}"); } catch (e) {}
  let n = 0;
  for (const r of recs) {
    if (!r || !r.id || done[game + "/" + r.id] || !(r.s > 0) || !r.m || !r.name) continue;
    try {
      await HamRank.add(game, r.m, { id: r.id, name: r.name, score: r.s, ms: r.t, ts: r.ts || Date.now() });
      done[game + "/" + r.id] = 1; n++;
      try { localStorage.setItem("hamrank-up", JSON.stringify(done)); } catch (e) {}
    } catch (e) { break; }
  }
  return n;
};
