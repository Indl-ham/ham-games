// 각자 컴퓨터로 같이 풀기 (방 모드) — 문제 게임 공용
// 방장이 방을 만들고 설정을 고른 뒤 시작하면, 모두에게 같은 순서로 같은 문제가 나와요.
// 점수는 실시간으로 모여 순위가 보여요. common/room.js가 먼저 있어야 해요.
//
// 게임 쪽에서 할 일:
//   HamRQ.init({ game, anchor, get, apply, start, describe })  // 설정 읽기·적용, 게임 시작
//   S.q = HamRQ.q(i, () => makeQ(i))      // i번째 문제를 모두 같게
//   HamRQ.progress({ score, n, total })    // 한 문제 풀 때마다
//   HamRQ.done({ score, n, total, ms })    // 게임이 끝났을 때
window.HamRQ = (() => {
  let A = null, room = null, code = "", isHost = false, myName = "", data = null, stop = null;
  let cntSel = null, chain = Promise.resolve(), myRound = 0, seed = 0, playing = false, finished = false, last = null, sendT = 0, sendTimer = 0, boardOpen = false, lobbyHidden = false;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const R = p => `rooms/${room}/${p}`;
  const active = () => !!room && playing;

  // 같은 씨앗이면 같은 수가 나오는 난수
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function q(i, fn) {
    if (!active()) return fn();
    const orig = Math.random; Math.random = mulberry(seed * 1000003 + i * 7919 + 13);
    try { return fn(); } finally { Math.random = orig; }
  }

  /* ---------- 화면 ---------- */
  const css = `
.hrq-btn{display:inline-flex;align-items:center;gap:.4em;margin:14px auto 0;padding:.7em 1.2em;border-radius:999px;border:2px solid var(--acc,#3f68e0);background:#fff;color:var(--acc,#3f68e0);font:inherit;font-weight:800;font-size:1rem;cursor:pointer}
.hrq-btn:hover{background:var(--acc,#3f68e0);color:#fff}
.hrq-wrap{position:fixed;inset:0;z-index:9000;background:rgba(20,24,40,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:inherit}
.hrq-card{background:#fff;color:#1d2238;border-radius:22px;padding:24px 22px;width:min(520px,100%);max-height:92vh;overflow:auto;box-shadow:0 18px 50px rgba(0,0,0,.25);position:relative;text-align:center}
.hrq-card h2{margin:.1em 0 .5em;font-size:1.35rem}
.hrq-card p{margin:.4em 0;line-height:1.5}
.hrq-x{position:absolute;top:10px;right:12px;border:0;background:none;font-size:1.5rem;cursor:pointer;color:#666;line-height:1}
.hrq-tabs{display:flex;gap:8px;margin:6px 0 14px}
.hrq-tabs button{flex:1;padding:.7em;border-radius:14px;border:2px solid #d6dbea;background:#f4f6fb;font:inherit;font-weight:800;cursor:pointer;color:#1d2238}
.hrq-tabs button[aria-pressed=true]{border-color:var(--acc,#3f68e0);background:var(--acc,#3f68e0);color:#fff}
.hrq-card label{display:block;text-align:left;font-weight:700;margin:10px 0 4px}
.hrq-card input{width:100%;box-sizing:border-box;padding:.65em .8em;border-radius:12px;border:2px solid #d6dbea;font:inherit;font-size:1.1rem}
.hrq-card input:focus{outline:none;border-color:var(--acc,#3f68e0)}
.hrq-go{margin-top:16px;width:100%;padding:.8em;border-radius:14px;border:0;background:var(--acc,#3f68e0);color:#fff;font:inherit;font-weight:800;font-size:1.1rem;cursor:pointer}
.hrq-go:disabled{opacity:.45;cursor:default}
.hrq-sub{margin-top:8px;width:100%;padding:.65em;border-radius:14px;border:2px solid #d6dbea;background:#fff;font:inherit;font-weight:700;cursor:pointer;color:#1d2238}
.hrq-err{color:#c0392b;font-weight:700;min-height:1.4em;margin-top:8px}
.hrq-hint{font-size:.88rem;color:#667}
.hrq-code{font-size:3.2rem;font-weight:900;letter-spacing:.12em;color:var(--acc,#3f68e0);margin:.1em 0}
.hrq-chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:10px 0}
.hrq-chips span{padding:.35em .8em;border-radius:999px;background:#eef1fa;font-weight:700}
.hrq-chips span.me{background:var(--acc,#3f68e0);color:#fff}
.hrq-set{background:#f4f6fb;border-radius:14px;padding:.6em .8em;font-weight:700;margin:10px 0}
.hrq-rank{list-style:none;padding:0;margin:10px 0;text-align:left}
.hrq-rank li{display:grid;grid-template-columns:2.2em 1fr auto;align-items:center;gap:8px;padding:.5em .7em;border-radius:12px;margin:4px 0;background:#f4f6fb}
.hrq-rank li.me{outline:3px solid var(--acc,#3f68e0)}
.hrq-rank b.n{font-size:1.1rem;text-align:center}
.hrq-rank li:nth-child(1) b.n{color:#b8860b}.hrq-rank li:nth-child(2) b.n{color:#7a8291}.hrq-rank li:nth-child(3) b.n{color:#a0522d}
.hrq-rank em{font-style:normal;color:#667;font-size:.9rem;text-align:right}
.hrq-cnt{display:flex;gap:8px;justify-content:center;margin:4px 0 6px}
.hrq-cnt button{flex:1;padding:.55em;border-radius:12px;border:2px solid #d6dbea;background:#fff;font:inherit;font-weight:800;cursor:pointer;color:#1d2238}
.hrq-cnt button[aria-pressed=true]{border-color:var(--acc,#3f68e0);background:var(--acc,#3f68e0);color:#fff}
.hrq-wrap[hidden],.hrq-pill[hidden]{display:none!important}
.hrq-btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px}.hrq-btns .hrq-btn{margin:0}
.hrq-pill{position:fixed;right:12px;bottom:12px;z-index:8900;display:flex;flex-direction:column;align-items:stretch;gap:6px;max-width:min(260px,70vw);font-family:inherit}
.hrq-pill>button{border:0;border-radius:999px;padding:.55em 1em;background:var(--acc,#3f68e0);color:#fff;font:inherit;font-weight:800;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.2)}
.hrq-mini{background:rgba(255,255,255,.96);color:#1d2238;border-radius:16px;padding:8px 10px;box-shadow:0 6px 18px rgba(0,0,0,.18);font-size:.9rem;text-align:left}
.hrq-mini div{display:flex;justify-content:space-between;gap:8px;padding:2px 0}
.hrq-mini div.me{font-weight:900;color:var(--acc,#3f68e0)}
.hrq-big .hrq-card{width:min(880px,100%);font-size:1.25rem}.hrq-big .hrq-card h2{font-size:1.8rem}.hrq-big .hrq-rank li{padding:.75em 1em}.hrq-big .hrq-rank em{font-size:1.05rem}.hrq-big .hrq-code{font-size:5rem}
@media (max-width:520px){.hrq-code{font-size:2.6rem}}
.hrq-inv{font:inherit;font-weight:800;padding:.6em 1.2em;border-radius:999px;border:0;background:var(--acc,#3f68e0);color:#fff;cursor:pointer;margin:.2em 0}.hrq-inv:hover{filter:brightness(1.08)}.hrq-link{font-size:.78rem;color:#777;word-break:break-all;margin:.3em 0 .6em}
`;
  let wrap = null, pill = null;
  function modal(html) {
    if (!wrap) { wrap = document.createElement("div"); wrap.className = "hrq-wrap"; document.body.appendChild(wrap); }
    wrap.innerHTML = `<div class="hrq-card" role="dialog" aria-modal="true">${html}</div>`;
    wrap.classList.toggle("hrq-big", !!room && !myName); // 선생님 화면은 크게
    wrap.hidden = false;
    return wrap.firstChild;
  }
  const close = () => { if (wrap) wrap.hidden = true; };

  function entry(tab = "make", err = "") {
    const pre = new URLSearchParams(location.search).get("room") || "";
    const c = modal(`<button class="hrq-x" aria-label="닫기">✕</button>
      <h2>🏁 방에서 같이 풀기</h2>
      <p class="hrq-hint">모두 같은 문제를 풀고, 점수와 걸린 시간으로 순위를 겨뤄요.</p>
      <div class="hrq-tabs"><button data-t="make" aria-pressed="${tab === "make"}">방 만들기</button><button data-t="join" aria-pressed="${tab === "join"}">방 들어가기</button></div>
      ${tab === "make" ? `
        <label for="hrqName">내 닉네임</label><input id="hrqName" maxlength="10" placeholder="비워 두면 선생님 화면" value="${esc(localStorage.getItem("hamroom-name") || "")}">
        <p class="hrq-hint">닉네임을 비우면 문제는 풀지 않고 순위만 크게 보여 줘요.</p>
        <button class="hrq-go" data-go="make">방 만들기</button>` : `
        <label for="hrqCode">방 번호 (4자리)</label><input id="hrqCode" inputmode="numeric" maxlength="4" value="${esc(pre)}" placeholder="예: 1234">
        <label for="hrqName">내 닉네임</label><input id="hrqName" maxlength="10" value="${esc(localStorage.getItem("hamroom-name") || "")}">
        <button class="hrq-go" data-go="join">들어가기</button>`}
      <div class="hrq-err">${esc(err)}</div>`);
    c.querySelector(".hrq-x").onclick = close;
    c.querySelector(".hrq-tabs").onclick = e => { const b = e.target.closest("button"); if (b) entry(b.dataset.t); };
    const go = c.querySelector(".hrq-go");
    go.onclick = () => (go.dataset.go === "make" ? make : join)(c, go);
    c.querySelectorAll("input").forEach(i => i.onkeydown = e => { if (e.key === "Enter") go.click(); });
    (c.querySelector(tab === "join" && !pre ? "#hrqCode" : "#hrqName") || {}).focus?.();
  }
  const fail = (c, go, m) => { c.querySelector(".hrq-err").textContent = m; go.disabled = false; };

  async function make(c, go) {
    const name = c.querySelector("#hrqName").value.trim();
    go.disabled = true; go.textContent = "방을 만드는 중…";
    try {
      const r = await HamRoom.create(A.game, { game: A.game, g: { status: "lobby", round: 0 } });
      room = r.room; code = r.code; isHost = true; myName = name;
      if (name) { localStorage.setItem("hamroom-name", name); await HamRoom.put(R(`p/${HamRoom.me}`), { name, at: HamRoom.TS }); }
      begin();
    } catch (e) { fail(c, go, "방을 만들지 못했어요. 인터넷 연결을 확인해 주세요."); go.textContent = "방 만들기"; }
  }
  async function join(c, go) {
    const cd = c.querySelector("#hrqCode").value.replace(/\D/g, ""), name = c.querySelector("#hrqName").value.trim();
    if (cd.length !== 4) return fail(c, go, "방 번호 4자리를 넣어 주세요.");
    if (!name) return fail(c, go, "닉네임을 넣어 주세요.");
    go.disabled = true;
    try {
      if (!(await HamRoom.exists(A.game, cd))) return fail(c, go, `${cd}번 방이 없어요. 번호를 다시 확인해 주세요.`);
      room = `${A.game}-${cd}`;
      const ps = (await HamRoom.get(R("p"))) || {};
      if (Object.entries(ps).some(([id, p]) => id !== HamRoom.me && p && p.name === name)) { room = null; return fail(c, go, `‘${name}’ 닉네임은 이미 있어요. 다른 닉네임을 써 주세요.`); }
      code = cd; isHost = false; myName = name; localStorage.setItem("hamroom-name", name);
      await HamRoom.put(R(`p/${HamRoom.me}`), { name, at: HamRoom.TS });
      begin();
    } catch (e) { room = null; fail(c, go, "들어가지 못했어요. 인터넷 연결을 확인해 주세요."); }
  }

  function begin() {
    HamRoom.sync(room).catch(() => {});
    lobbyHidden = false; myRound = 0; playing = false;
    stop = HamRoom.listen(room, d => { data = d || {}; update(); });
    update();
  }
  function leave() {
    if (!room) return;
    if (myName) HamRoom.del(R(`p/${HamRoom.me}`)).catch(() => {});
    stop && stop(); room = null; data = null; playing = false; isHost = false; close();
    if (pill) pill.remove(); pill = null;
  }

  const players = () => Object.entries((data && data.p) || {}).filter(([, p]) => p && p.name).map(([id, p]) => ({ id, name: p.name }));
  function standings() {
    const g = (data && data.g) || {}, sc = (data && data.s) || {};
    return players().map(p => { const s = sc[p.id]; return { ...p, ...(s && s.round === g.round ? s : { score: 0, n: 0, total: 0, ms: 0, done: false }) }; })
      .sort((a, b) => (b.score - a.score) || ((b.done ? 1 : 0) - (a.done ? 1 : 0)) || (a.ms - b.ms) || (b.n - a.n));
  }
  const sec = ms => (ms / 1000).toFixed(1) + "초";

  function update() {
    if (!room) return;
    const g = (data && data.g) || { status: "lobby", round: 0 };
    renderPill(g);
    if (g.status === "play" && myName && g.round !== myRound) {
      // 새 판 시작: 방장 설정을 적용하고 같은 씨앗으로 시작
      myRound = g.round; seed = g.seed; finished = false; last = null;
      try { A.apply(g.settings || {}); } catch (e) {}
      playing = true; close(); boardOpen = false;
      A.start();
      send({ score: 0, n: 0, total: 0, ms: 0, done: false }, true);
      return;
    }
    if (g.status === "lobby") { playing = false; if (!lobbyHidden) lobby(g); return; }
    if (g.status === "play" && (!myName || finished || boardOpen)) board(g);
  }

  function lobby(g) {
    const ps = players();
    const set = withCnt(A.get());
    const link = location.origin + location.pathname + "?room=" + code;
    const c = modal(`<h2>${isHost ? "방을 만들었어요" : "방에 들어왔어요"}</h2>
      <p>방 번호</p><div class="hrq-code">${code}</div>
      <p class="hrq-hint">친구들은 아래 링크로 바로 들어오거나, 같은 게임에서 ‘방 들어가기’를 누르고 이 번호를 넣어요.</p>
      <button class="hrq-inv" data-inv>🔗 초대 링크 보내기</button><p class="hrq-link">${esc(link)}</p>
      <div class="hrq-chips">${ps.length ? ps.map(p => `<span class="${p.id === HamRoom.me ? "me" : ""}">${esc(p.name)}</span>`).join("") : '<span>아직 아무도 없어요</span>'}</div>
      <p><b>${ps.length}명</b> 들어왔어요</p>
      ${isHost ? `<div class="hrq-set">문제 설정: ${esc(A.describe(set))}</div>
        ${A.counts ? `<div class="hrq-cnt">${A.counts.map(n => `<button data-c="${n}" aria-pressed="${n === set.__cnt}">${n}문제</button>`).join("")}</div>` : ""}
        <button class="hrq-go" data-a="start" ${ps.length < 1 ? "disabled" : ""}>이 설정으로 시작</button>
        <button class="hrq-sub" data-a="set">설정 바꾸기 (게임 화면에서 고른 뒤 아래 ‘대기실’ 버튼)</button>`
        : `<div class="hrq-set">방장이 시작하기를 기다리고 있어요…</div>`}
      <button class="hrq-sub" data-a="leave">방 나가기</button>`);
    c.onclick = e => {
      const inv = e.target.closest("[data-inv]");
      if (inv) return HamRoom.invite(link, inv, `${document.title.split(/[·|]/)[0].trim()} ${code}번 방`);
      const a = e.target.closest("[data-a]");
      const cb = e.target.closest("[data-c]"); if (cb) { cntSel = +cb.dataset.c; return lobby(g); }
      if (!a) return;
      if (a.dataset.a === "start") hostStart(a);
      if (a.dataset.a === "set") { lobbyHidden = true; close(); }
      if (a.dataset.a === "leave") leave();
    };
  }

  // 모둠 게임: 방에서는 각자 몇 문제를 풀지 방장이 고름
  const withCnt = o => A.counts ? { ...o, __cnt: cntSel || A.countDefault || A.counts[1] } : o;
  async function hostStart(btn) {
    btn.disabled = true;
    const g = (data && data.g) || {};
    const settings = withCnt(A.get());
    try {
      await HamRoom.put(R("s"), null);
      await HamRoom.put(R("g"), { status: "play", round: (g.round || 0) + 1, seed: Math.floor(Math.random() * 2 ** 31), settings, desc: A.describe(settings), at: HamRoom.TS });
    } catch (e) { btn.disabled = false; }
  }

  function board(g) {
    const st = standings(), left = st.filter(p => !p.done).length;
    const c = modal(`${myName ? '<button class="hrq-x" aria-label="닫기">✕</button>' : ""}
      <h2>🏁 ${code}번 방 순위</h2>
      <p class="hrq-hint">${esc(g.desc || "")}</p>
      <ol class="hrq-rank">${st.map((p, i) => `<li class="${p.id === HamRoom.me ? "me" : ""}"><b class="n">${i + 1}</b><span><b>${esc(p.name)}</b></span><em>${p.label ? esc(p.label) : p.score + "점"} · ${p.done ? sec(p.ms) : `푸는 중 ${p.n}${p.total ? "/" + p.total : ""}`}</em></li>`).join("") || "<li>아직 아무도 없어요</li>"}</ol>
      <p><b>${left ? `${left}명이 아직 풀고 있어요` : "모두 다 풀었어요!"}</b></p>
      ${isHost ? `<button class="hrq-go" data-a="again">대기실로 (다시 하기)</button>` : ""}
      <button class="hrq-sub" data-a="leave">방 나가기</button>`);
    const x = c.querySelector(".hrq-x"); if (x) x.onclick = () => { boardOpen = false; close(); };
    c.onclick = e => {
      const a = e.target.closest("[data-a]"); if (!a) return;
      if (a.dataset.a === "again") { lobbyHidden = false; HamRoom.patch(R("g"), { status: "lobby" }).catch(() => {}); }
      if (a.dataset.a === "leave") leave();
    };
  }

  function renderPill(g) {
    if (!pill) { pill = document.createElement("div"); pill.className = "hrq-pill"; document.body.appendChild(pill); pill.onclick = e => {
      const b = e.target.closest("button"); if (!b) return;
      const g2 = (data && data.g) || {};
      if (g2.status === "lobby") { lobbyHidden = false; lobby(g2); } else { boardOpen = true; board(g2); }
    }; }
    let mini = "";
    if (g.status === "play" && playing && !finished) {
      const st = standings().slice(0, 5);
      mini = `<div class="hrq-mini">${st.map((p, i) => `<div class="${p.id === HamRoom.me ? "me" : ""}"><span>${i + 1}. ${esc(p.name)}</span><span>${p.label ? esc(p.label) : p.score + "점"}</span></div>`).join("")}</div>`;
    }
    pill.innerHTML = mini + `<button>🏁 ${code}번 방 · ${g.status === "lobby" ? "대기실" : "순위 보기"}</button>`;
  }

  /* ---------- 게임에서 부르는 것 ---------- */
  function send(o, now) {
    last = { ...(last || {}), ...o, round: myRound, name: myName };
    const go = () => { sendT = Date.now(); const v = last, path = R(`s/${HamRoom.me}`); chain = chain.then(() => HamRoom.put(path, v)).catch(() => {}); }; // 보낸 순서대로 도착하게
    clearTimeout(sendTimer);
    if (now || Date.now() - sendT > 700) go(); else sendTimer = setTimeout(go, 700);
  }
  function progress(o) { if (active()) send({ ...o, done: false }); }
  function done(o) {
    if (!active()) return;
    finished = true; playing = false;
    send({ ...o, done: true }, true);
    setTimeout(() => { if (room) board((data && data.g) || {}); }, 1600);
  }

  function init(adapter) {
    A = adapter;
    if (!window.HamRoom) return;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    const hosts = typeof A.anchor === "string" ? [...document.querySelectorAll(A.anchor)] : [A.anchor];
    for (const host of hosts) if (host) {
      const holder = document.createElement("div"); holder.className = "hrq-btns";
      for (const [t, label] of [["make", "🏠 방 만들기"], ["join", "🚪 방 들어가기"]]) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "hrq-btn"; b.textContent = label;
        b.onclick = () => { if (room) { lobbyHidden = false; boardOpen = true; update(); } else entry(t); };
        holder.appendChild(b);
      }
      host.appendChild(holder);
    }
    if (new URLSearchParams(location.search).get("room")) setTimeout(() => entry("join"), 300);
    // Esc 또는 바깥 어두운 곳을 누르면 닫기 (✕가 있는 창만)
    document.addEventListener("keydown", e => { if (e.key === "Escape" && wrap && !wrap.hidden) wrap.querySelector(".hrq-x")?.click(); });
    document.addEventListener("click", e => { if (wrap && !wrap.hidden && e.target === wrap) wrap.querySelector(".hrq-x")?.click(); });
  }

  /* ---------- 모둠 게임 공용 연결 ----------
     setup(설정)·G(진행: G.tm 모둠, G.k 몇 번째, G.total 전체)를 쓰는 게임에 한 줄로 붙여요.
     방에서는 각자 '혼자' 모드로, 방장이 고른 문제 수만큼 풀어요.
     문제마다(G.k가 바뀔 때마다) 같은 씨앗으로 난수를 다시 맞춰서, 모두에게 같은 문제가 나와요. */
  function team(c) {
    window.__RQG = c.G; // 시험용
    const orig = Math.random;
    let on = false, inStart = false, lastK = null, rng = orig, t0 = 0, poll = 0;
    const ser = o => { const r = {}; for (const k in o) if (k !== "n" && k !== "names") r[k] = o[k] instanceof Set ? { __set: [...o[k]] } : o[k]; return r; };
    const rows = () => [...document.querySelectorAll((c.setupSel || "#setup") + " .row")].map(r => { const b = r.querySelector('[aria-pressed="true"]'); return b ? b.textContent.replace(/\s+/g, " ").trim() : null; });
    const sc = t => +(t.score ?? t.coin ?? t.words ?? 0) || 0;
    // 게임마다 바꿀 수 있는 것: key(G) 문제 번호, prog(G) {n,total,done}, metric(G) {score,label}
    const keyOf = G => c.key ? c.key(G) : G.k;
    const prog = G => c.prog ? c.prog(G) : { n: G.k, total: G.total, done: G.done || G.k >= G.total };
    const metric = G => c.metric ? c.metric(G) : { score: sc(G.tm[0]) };
    Math.random = () => {
      if (!on) return orig();
      if (!inStart) { const G = c.G(), k = G ? keyOf(G) : -1; if (k !== lastK) { lastK = k; rng = mulberry(seed * 1000003 + (k + 2) * 7919 + 13); } }
      return rng();
    };
    function check() {
      const G = c.G(); if (!on || !G) return;
      let p, m; try { p = prog(G); m = metric(G); } catch (e) { return; }
      const o = { score: m.score, label: m.label || "", n: p.n, total: p.total };
      if (p.done) { on = false; clearInterval(poll); done({ ...o, n: p.total, ms: c.ms ? c.ms(G) : Date.now() - t0 }); }
      else progress(o);
    }
    init({
      game: c.game, anchor: c.anchor || "#setup", counts: c.counts === false ? null : c.counts || [5, 10, 15], countDefault: c.countDefault || 10,
      get: () => ser(c.setup()),
      apply: o => {
        const s = c.setup();
        for (const k in o) if (k !== "__cnt") s[k] = o[k] && o[k].__set ? new Set(o[k].__set) : o[k];
        s.n = 1; s.names = [myName];
        try { c.render(); } catch (e) {}
        if (o.__cnt) s[c.cntKey || "per"] = o.__cnt; // 화면 그리기가 문제 수를 바꾸지 않도록 마지막에
      },
      start: () => {
        on = true; inStart = true; rng = mulberry(seed * 1000003 + 7); t0 = Date.now();
        try { c.start(); } finally { inStart = false; const G = c.G(); lastK = G ? keyOf(G) : null; }
        clearInterval(poll); poll = setInterval(check, 400);
      },
      describe: o => {
        // 게임 화면에서 고른 버튼 글자로 설정을 설명 (모둠 수·모둠마다 문제 수 줄은 빼고)
        let d = [];
        try {
          const s = c.setup(), base = rows(), ck = c.cntKey || "per", sn = s.n, sp = s[ck];
          try { s.n = -7; if (c.counts !== false) s[ck] = -7; c.render(); const t = rows(); d = base.filter((x, i) => x && t[i] === x); }
          finally { s.n = sn; s[ck] = sp; try { c.render(); } catch (e) {} }
        } catch (e) {}
        if (c.desc) try { d = [c.desc(o)]; } catch (e) {} // 게임이 직접 설명을 정할 때
        if (c.extra) try { d.unshift(c.extra()); } catch (e) {}
        if (o.__cnt) d.push(`${o.__cnt}${c.cntUnit || "문제"}`);
        return d.join(" · ") || "방장이 고른 설정";
      }
    });
  }

  return { init, team, q, progress, done, get active() { return active(); }, get room() { return room; } };
})();
