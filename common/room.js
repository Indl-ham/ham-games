// 각자 컴퓨터로 같이 하기: 선생님 Firebase 실시간 데이터베이스(REST + 실시간 스트림)
// 규칙상 rooms/<방> 아래만 읽고 쓸 수 있어요. 방 이름 = "<게임>-<4자리 번호>".
window.ROOM_DB = window.ROOM_DB || "https://ham-games-default-rtdb.asia-southeast1.firebasedatabase.app";
window.HamRoom = (() => {
  const url = p => `${window.ROOM_DB}/${p}.json`;
  const TS = { ".sv": "timestamp" };
  // 탭마다 다른 참가자 번호 (같은 컴퓨터에서 창을 두 개 열어도 따로)
  let me = sessionStorage.getItem("hamroom-me");
  if (!me) { me = Math.random().toString(36).slice(2, 10); sessionStorage.setItem("hamroom-me", me); }
  let offset = 0; // 서버 시각 - 내 시각

  async function req(method, path, body, headers = {}) {
    const r = await fetch(url(path), { method, headers: { "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) throw new Error("db " + r.status);
    return { val: await r.json() };
  }
  const get = async p => (await req("GET", p)).val;
  const put = (p, v) => req("PUT", p, v);
  const patch = (p, v) => req("PATCH", p, v);
  const del = p => req("DELETE", p);

  // 참가자는 "행동"만 차례로 쌓고(POST), 방장 화면이 순서대로 처리해요
  const push = (p, v) => req("POST", p, v);

  // 서버 시각 맞추기 (기기마다 시계가 조금씩 달라요)
  async function sync(room) {
    const t0 = Date.now();
    const { val } = await put(`rooms/${room}/clock/${me}`, TS);
    const t1 = Date.now();
    if (typeof val === "number") offset = val - (t0 + t1) / 2;
    return offset;
  }
  const now = () => Date.now() + offset;

  // 실시간으로 방 전체를 받아요. cb(방 전체 값)
  function listen(room, cb, onErr) {
    let data = null, es = null, closed = false, retry = 0;
    const setAt = (path, v, merge) => {
      const keys = path.split("/").filter(Boolean);
      if (!keys.length) { data = merge ? { ...(data || {}), ...v } : v; if (merge) for (const k in v) if (v[k] === null) delete data[k]; return; }
      data = data && typeof data === "object" ? data : {};
      let o = data;
      for (let i = 0; i < keys.length - 1; i++) { if (!o[keys[i]] || typeof o[keys[i]] !== "object") o[keys[i]] = {}; o = o[keys[i]]; }
      const last = keys[keys.length - 1];
      if (merge) { o[last] = o[last] && typeof o[last] === "object" ? o[last] : {}; for (const k in v) { if (v[k] === null) delete o[last][k]; else o[last][k] = v[k]; } }
      else if (v === null) delete o[last]; else o[last] = v;
    };
    const open = () => {
      if (closed) return;
      es = new EventSource(url(`rooms/${room}`));
      const on = merge => e => { try { const m = JSON.parse(e.data); setAt(m.path, m.data, merge); retry = 0; cb(data); } catch (x) {} };
      es.addEventListener("put", on(false));
      es.addEventListener("patch", on(true));
      es.addEventListener("cancel", () => onErr && onErr("cancel"));
      es.onerror = () => { if (closed) return; onErr && onErr("net"); es.close(); setTimeout(open, Math.min(5000, 500 * ++retry)); };
    };
    open();
    return () => { closed = true; es && es.close(); };
  }

  // 새 방: 아무도 안 쓰는(또는 6시간 지난) 4자리 번호
  async function create(game, init) {
    for (let k = 0; k < 20; k++) {
      const code = String(1000 + Math.floor(Math.random() * 9000));
      const room = `${game}-${code}`;
      const old = await get(`rooms/${room}/at`);
      if (old && Date.now() - old < 6 * 3600e3) continue;
      await put(`rooms/${room}`, { at: TS, host: me, ...init });
      return { code, room };
    }
    throw new Error("방 번호를 만들지 못했어요");
  }
  async function exists(game, code) {
    const at = await get(`rooms/${game}-${code}/at`);
    return !!at && Date.now() - at < 12 * 3600e3;
  }

  // 초대 링크 보내기: 폰·태블릿은 공유 창, 컴퓨터는 복사
  async function invite(link, btn, label) {
    const text = `${label || "게임 방"}에 들어와요! 링크를 누르고 닉네임만 넣으면 돼요.`;
    const say = t => { if (!btn) return; const o = btn.dataset.label || (btn.dataset.label = btn.textContent); btn.textContent = t; clearTimeout(btn._t); btn._t = setTimeout(() => (btn.textContent = o), 2600); };
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        try { await navigator.share({ title: label || "게임 방", text, url: link }); return; } catch (e) { if (e && e.name === "AbortError") return; }
      }
      await navigator.clipboard.writeText(link);
      say("✅ 링크를 복사했어요! 메신저·클래스룸에 붙여 넣으세요");
    } catch (e) { window.prompt("이 링크를 복사해서 보내 주세요", link); }
  }
  const inviteLink = code => location.origin + location.pathname + "?room=" + code;
  return { me, TS, get, put, patch, del, push, sync, now, listen, create, exists, invite, inviteLink };
})();
