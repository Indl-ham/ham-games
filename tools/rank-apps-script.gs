// 햄 게임 공용 랭킹 — 구글 시트 Apps Script
// 시트의 [확장 프로그램] → [Apps Script]에 이 코드를 통째로 붙여 넣고,
// [배포] → [새 배포] → 유형 '웹 앱', 실행: 나, 액세스: 모든 사용자 → 배포 후 나온 주소(…/exec)를 알려 주세요.
// 이상한 이름이 올라오면 시트에서 그 줄을 지우면 랭킹에서도 사라져요.
const SHEET = "랭킹";
function sh_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let s = ss.getSheetByName(SHEET);
  if (!s) { s = ss.insertSheet(SHEET); s.appendRow(["게임", "모드", "이름", "점수", "걸린시간(ms)", "시각", "id"]); }
  return s;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function clean_(v, n) { return String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n); }
function doGet(e) {
  const p = (e && e.parameter) || {};
  const g = clean_(p.g, 30);
  if (!/^[a-z0-9-]+$/.test(g)) return out_({ ok: false, err: "game" });
  if (p.a === "add") {
    const m = clean_(p.m, 20), n = clean_(p.n, 12), s = Number(p.s), t = p.t === "" ? "" : Number(p.t), id = clean_(p.id, 24);
    if (!n || !/^[a-z0-9-]*$/.test(m) || !isFinite(s) || s < 0 || s > 100000 || (t !== "" && (!isFinite(t) || t < 0))) return out_({ ok: false, err: "bad" });
    const lock = LockService.getScriptLock(); lock.waitLock(5000);
    try { sh_().appendRow([g, m, n, s, t, Date.now(), id]); } finally { lock.releaseLock(); }
    return out_({ ok: true });
  }
  const rows = sh_().getDataRange().getValues().slice(1).filter(r => r[0] === g);
  const by = {};
  rows.forEach(r => { const k = String(r[1]); (by[k] = by[k] || []).push({ id: String(r[6]), name: String(r[2]), score: Number(r[3]) || 0, ms: r[4] === "" ? null : Number(r[4]), ts: Number(r[5]) || 0 }); });
  const cmp = (x, y) => y.score - x.score || (x.ms == null ? 1e15 : x.ms) - (y.ms == null ? 1e15 : y.ms) || x.ts - y.ts;
  Object.keys(by).forEach(k => { by[k] = by[k].sort(cmp).slice(0, 10); });
  return out_({ ok: true, top: by });
}
