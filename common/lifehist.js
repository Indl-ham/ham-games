// 역사 인생 시뮬레이터 공통 엔진 (조선·중세 등 시대별 페이지가 설정을 넘겨 씀)
// 시간 흐름(달 단위·멈춤·배속), 픽셀 그림, 가족, 인생 지도, 생애 기록, 결정 창을 맡는다.
// 시대마다 다른 것(신분·직업·사건·사망률·배경 그림)은 설정(cfg)에 들어 있다.
(function () {
const $ = id => document.getElementById(id);
const R = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = a => a[R(0, a.length - 1)];
const chance = p => Math.random() < p;
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const wpick = (items, w) => { let t = w.reduce((x, y) => x + y, 0) * Math.random(); for (let i = 0; i < items.length; i++) if ((t -= w[i]) < 0) return items[i]; return items[0]; };
const bat = w => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c < 11172 && c % 28 !== 0; };
const j = (w, a, b) => w + (bat(w) ? a : b);
const ro = w => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 !== 0 && c % 28 !== 8 ? "으로" : "로"); };
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const STATS = [["hp", "건강"], ["joy", "행복"], ["smart", "지식"], ["social", "관계"], ["fit", "힘"], ["art", "솜씨"]];
const SPEEDS = [1, 2, 4, 8, 16, 32];
const MONTH_MS = 3000;   // 1배: 한 해 36초

let cfg, S = null, setup = { g: 0 }, busy = false, running = false, speed = 1, tId = null, cdT = null, lastLogN = -1;
const Q = [];

// ---------- 상태 도우미 (설정에서도 LH.fx 처럼 씀) ----------
// 성격과 타고난 재능 (설명 아이콘으로 볼 수 있어요. 성격은 고르는 선택에 따라 바뀌어요)
const LPERS = [
  ["씩씩한", { fit: 6 }, "넘어져도 툭툭 털고 일어나요. 힘이 잘 올라요.", { fit: 1.2 }],
  ["차분한", { smart: 6 }, "조용히 생각하길 좋아해요. 지식이 잘 올라요.", { smart: 1.2 }],
  ["호기심 많은", { smart: 3, art: 3 }, "궁금한 게 많아요. 지식과 솜씨가 조금 더 잘 올라요.", { smart: 1.15, art: 1.15 }],
  ["다정한", { social: 6 }, "남을 잘 챙겨요. 관계가 잘 올라요.", { social: 1.2 }],
  ["고집 센", { fit: 3, smart: 2 }, "한번 정하면 끝까지 해요. 힘이 조금 더 잘 올라요.", { fit: 1.15 }],
  ["잘 웃는", { joy: 8 }, "작은 일에도 잘 웃어요. 행복이 잘 올라요.", { joy: 1.3 }],
  ["부지런한", { fit: 3, smart: 3 }, "쉬지 않고 움직여요. 모든 능력치가 조금씩 더 올라요.", { smart: 1.1, social: 1.1, fit: 1.1, art: 1.1 }],
  ["느긋한", { hp: 6 }, "서두르지 않아요. 건강이 잘 올라요.", { hp: 1.25 }],
  ["용감한", { fit: 4, social: 2 }, "겁이 없어요. 도전 판정에서 운이 +4 더해져요.", { fit: 1.1 }],
  ["신중한", { smart: 4, hp: 2 }, "돌다리도 두드려 보고 건너요. 지식이 잘 올라요.", { smart: 1.15 }],
  ["꼼꼼한", { smart: 3, art: 3 }, "작은 것도 놓치지 않아요. 솜씨가 잘 올라요.", { art: 1.2 }],
  ["수줍은", { art: 6 }, "낯을 가리지만 혼자 하는 일을 잘해요. 솜씨는 잘 오르고 관계는 덜 올라요.", { art: 1.2, social: .85 }],
  ["활발한", { social: 6, joy: 2 }, "어디서나 먼저 말을 걸어요. 관계가 아주 잘 올라요.", { social: 1.3 }],
  ["상상력 풍부한", { art: 7 }, "머릿속에 이야기가 가득해요. 솜씨가 아주 잘 올라요.", { art: 1.3 }],
  ["성실한", { smart: 3, social: 2 }, "맡은 일은 꼭 해내요. 지식이 조금 더 올라요.", { smart: 1.1, social: 1.05 }],
  ["장난꾸러기", { social: 3, joy: 5 }, "늘 장난칠 궁리를 해요. 행복·관계는 잘 오르고 지식은 덜 올라요.", { joy: 1.2, social: 1.1, smart: .9 }]
];
const LTALS = [
  { id: "smart", n: "총명함", b: { smart: 15 }, m: { smart: 1.4 }, d: "한 번 들으면 잊지 않아요. 지식 +15, 지식이 더 잘 올라요." },
  { id: "social", n: "사람 끄는 힘", b: { social: 15 }, m: { social: 1.4 }, d: "누구와도 금방 친해져요. 관계 +15, 관계가 더 잘 올라요." },
  { id: "fit", n: "장사 기운", b: { fit: 15 }, m: { fit: 1.4 }, d: "힘이 남달리 세요. 힘 +15, 힘이 더 잘 올라요." },
  { id: "art", n: "타고난 손재주", b: { art: 15 }, m: { art: 1.4 }, d: "손으로 하는 일은 무엇이든 잘해요. 솜씨 +15, 솜씨가 더 잘 올라요." },
  { id: "hp", n: "튼튼한 몸", b: { hp: 12 }, m: { hp: 1.4 }, d: "잔병치레가 적어요. 건강 +12, 건강이 더 잘 올라요." },
  { id: "music", n: "음악 귀", b: { art: 10, joy: 4 }, m: { art: 1.3, joy: 1.1 }, d: "한 번 들은 가락을 그대로 따라 해요. 솜씨 +10, 솜씨·행복이 잘 올라요." },
  { id: "talk", n: "말솜씨", b: { social: 10, smart: 5 }, m: { social: 1.3 }, d: "말을 조리 있게 잘해요. 관계 +10, 지식 +5." },
  { id: "grit", n: "끈기", b: { fit: 4, smart: 4 }, m: { smart: 1.15, social: 1.15, fit: 1.15, art: 1.15 }, d: "포기하지 않아요. 모든 능력치가 조금씩 더 잘 올라요." },
  { id: "luck", n: "행운", b: { joy: 6 }, m: {}, d: "운이 좋아요. 도전 판정에서 운이 +8 더해져요." }
];
const LPER = n => LPERS.find(p => p[0] === n) || LPERS[0], LTAL = id => LTALS.find(t => t.id === id) || LTALS[0];
const DRIFT = { social: ["다정한", "활발한"], smart: ["차분한", "신중한"], fit: ["씩씩한", "용감한"], art: ["상상력 풍부한", "꼼꼼한"], joy: ["잘 웃는", "느긋한"] };
function drift(t, b) {
  const P = S.prs ||= {}, add = n => P[n] = (P[n] || 0) + 1;
  if (/판정|도전|나간다|맡는다|뽐낸다|화해시킨다/.test(t)) add("용감한");
  else if (/모른 척|사양|양보|구경|넘어간다|미룬다|다음에|조용히|그만|응원/.test(t)) add(S.social < 40 ? "수줍은" : "신중한");
  let best = null, bv = 1;
  for (const k in DRIFT) { const d = S[k] - b[k]; if (d > bv) { bv = d; best = k; } }
  if (best) add(pick(DRIFT[best]));
}
function personaYear() {
  const P = S.prs || {}; let top = null, tv = 0;
  for (const n in P) if (P[n] > tv) { tv = P[n]; top = n; }
  if (top && top !== S.per && tv >= 5 && chance(.5)) {
    const old = S.per; S.per = top; S.prs = {};
    log(`그동안의 선택이 쌓여 ${old} 성격에서 ${top} 성격으로 바뀌었어요. 🌱`, true);
    Q.push({ t: "🌱 성격이 바뀌었어요", p: `그동안 고른 선택들이 쌓여 ‘${old}’ 성격에서 ‘${top}’ 성격이 되었어요.\n${LPER(top)[2]}`, ch: [{ t: "확인", f: () => null }] });
  } else if (tv >= 9) S.prs = {};
}
// 능력치(지식·관계·힘·솜씨)는 높을수록 오르기 어려워요
const SKILL = { smart: 1, social: 1, fit: 1, art: 1 };
function fx(o) { for (const k in o) { if (k === "money") { S.money += o[k]; continue; } let d = o[k]; if (d > 0 && S.started) { const mul = (LPER(S.per)[3][k] || 1) * (S.tal ? LTAL(S.tal).m[k] || 1 : 1); if (SKILL[k]) d = Math.floor(d * .55 * mul * Math.max(.12, 1 - S[k] / 115) + Math.random()); else if (mul !== 1) d = Math.floor(d * mul + Math.random()); } S[k] = clamp(S[k] + d); } }
// 돌발 상황과 선택 결과를 창으로 보여 줘요
function resPop(r, title) { const t = typeof r === "string" ? r : r && r.t; if (!t) return; Q.unshift({ t: title || "📋 결과", p: t, ch: [{ t: "확인", f: () => null }], minor: true, res: 1 }); }
const SNAME = Object.fromEntries(STATS);
function roll(k, need) { const luck = R(0, 30) + (S.per === "용감한" ? 4 : 0) + (S.tal === "luck" ? 8 : 0), sc = S[k] + luck; return { ok: sc >= need, line: `[${SNAME[k]} ${S[k]} + 운 ${luck} = ${sc} / 목표 ${need}] ` }; }
function trial(k, need, okT, okF, noT, noF) { const r = roll(k, need); if (r.ok) { okF(); return `✅ 성공! ${r.line}\n${okT}`; } noF(); return `❌ 실패… ${r.line}\n${noT}`; }
// 능력치 판정 사건 (시대와 상관없이 일어날 만한 일)
const CHECK = [
  { a: [8, 15], w: 3, q: "마을 아이들끼리 글 솜씨 겨루기를 해요.", ch: [
    { t: "나가 본다 (지식 판정)", f: () => trial("smart", 55, "어른들도 놀랄 만큼 글을 잘 써서 칭찬을 들었어요. 📜", () => fx({ joy: 5 }), "글자를 몇 개 틀려서 아이들이 놀렸어요.", () => fx({ joy: -3 })) },
    { t: "구경한다", f: () => "다른 아이들의 글을 구경했어요." }] },
  { a: [16, 60], w: 2, q: "어려운 셈과 기록을 맡아 달라는 부탁을 받았어요.", ch: [
    { t: "맡는다 (지식 판정)", f: () => trial("smart", 68, "꼼꼼하게 해내서 믿음을 얻었어요. 🧮", () => fx({ joy: 4, social: 2 }), "셈이 틀려 꾸중을 들었어요.", () => fx({ joy: -4, social: -2 })) },
    { t: "사양한다", f: () => "자신이 없어 정중히 사양했어요." }] },
  { a: [10, 70], w: 2, q: "이웃 두 집이 땅 경계 때문에 크게 다퉈요.", ch: [
    { t: "나서서 화해시킨다 (관계 판정)", f: () => trial("social", 62, "두 집을 잘 달래 화해시켰어요. 마을의 칭찬을 들었어요. 🤝", () => fx({ joy: 4 }), "말리다가 양쪽 모두에게 미움을 샀어요.", () => fx({ joy: -4, social: -3 })) },
    { t: "모른 척한다", f: () => "괜히 끼지 않고 지나갔어요." }] },
  { a: [14, 50], w: 2, q: "마을 잔치에서 힘겨루기 대회가 열려요!", ch: [
    { t: "나간다 (힘 판정)", f: () => trial("fit", 62, "상대를 넘어뜨리고 우승했어요! 상으로 곡식을 받았어요. 💪", () => fx({ joy: 6 }), "첫판에서 넘어져 엉덩이만 아팠어요.", () => fx({ hp: -2, joy: -3 })) },
    { t: "응원한다", f: () => { fx({ joy: 2 }); return "목이 쉬도록 응원했어요."; } }] },
  { a: [12, 70], w: 2, f: () => trial("fit", 52, "무거운 짐을 지고 먼 길을 거뜬히 다녀왔어요.", () => fx({ joy: 2 }), "먼 길을 가다 발목을 삐었어요. 🩹", () => fx({ hp: -5, joy: -2 })), st: 1 },
  { a: [10, 70], w: 2, q: "장터에서 솜씨 자랑 대회가 열렸어요.", ch: [
    { t: "솜씨를 뽐낸다 (솜씨 판정)", f: () => trial("art", 62, "내 솜씨에 구경꾼들이 감탄했어요! 🎨", () => fx({ joy: 6, social: 2 }), "손이 떨려서 망치고 말았어요.", () => fx({ joy: -4 })) },
    { t: "구경한다", f: () => "솜씨 좋은 사람들을 구경했어요." }] },
  { a: [3, 90], w: 3, f: () => trial("hp", 55, "돌림병이 돌았지만 나는 무사히 넘겼어요.", () => fx({ joy: 1 }), "돌림병에 걸려 한참을 앓아누웠어요. 🤒", () => fx({ hp: -7, joy: -3 })), st: 1 },
  { a: [15, 70], w: 2, f: () => trial("joy", 50, "힘든 일이 겹쳤지만 씩씩하게 버텼어요. 🌤️", () => fx({ hp: 1 }), "걱정이 쌓여 밤잠을 설쳤어요.", () => fx({ hp: -3, joy: -3 })), st: 1 },
];
function log(t, big, bad, fact) { S.log.push({ a: S.age, y: S.year, t, big: !!big, bad: !!bad, fact: !!fact, n: S.log.length }); if (bad) S.hit = true; }
function give(id) { if (!S.ach.includes(id) && cfg.ach[id]) { S.ach.push(id); log(`${cfg.ach[id][0]} 이룬 일: ${cfg.ach[id][1]}`, true); } }
function ask(item) { Q.push(item); }
function chgTxt(b) {
  const p = [];
  for (const k in SNAME) { const d = S[k] - b[k]; if (d) p.push(`${SNAME[k]} ${d > 0 ? "▲+" : "▼"}${d}`); }
  const dm = S.money - b.money; if (dm) p.push(`돈 ${dm > 0 ? "▲+" : "▼-"}${cfg.money(Math.abs(dm))}`);
  return p.length ? `(${p.join(", ")})` : "";
}
function withChg(r, b) {
  if (!r) return r; const c = chgTxt(b); if (!c) return r;
  return typeof r === "string" ? `${r}\n${c}` : { ...r, t: `${r.t}\n${c}` };
}
function logR(r) { if (!r) return; if (typeof r === "string") log(r); else log(r.t, r.big, r.bad, r.fact); }
const once = id => S.once[id] ? false : (S.once[id] = 1, true);
function addKid(g = R(0, 1)) {
  const k = { name: cfg.kidName(S, g), g, born: S.age, age: 0, alive: true, look: cfg.look(S, { g, age: 0, cls: S.cls }) };
  S.kids.push(k);
  return k;
}
const alive = () => S.kids.filter(k => k.alive);

// ---------- 픽셀 사람 (옷·머리·모자를 설정으로) ----------
const SKINS = ["#FFDCC2", "#F5C9A6", "#E8B48C", "#D7A07A", "#B9835E"];
function shade(hex, f = .78) { const n = parseInt(hex.slice(1), 16); const g = v => Math.max(0, Math.round(v * f)); return `rgb(${g(n >> 16)},${g(n >> 8 & 255)},${g(n & 255)})`; }
function personPx(lk, age) {
  const px = [], put = (x, y, c) => px.push([x, y, c]);
  const skin = SKINS[lk.skin ?? 1], hair = age >= 60 ? "#C9CCD3" : (lk.hc || "#2B1E16");
  const baby = age <= 2;
  const T = baby ? 0 : age <= 6 ? 3 : age <= 12 ? 4 : age <= 15 ? 5 : 6;
  const L = baby ? 0 : age <= 6 ? 2 : age <= 12 ? 3 : age <= 15 ? 4 : 5;
  const H = baby ? 18 : 12 + T + L, oy = 24 - H;
  const P = (x, y, c) => put(x, y + oy, c);
  for (let y = 3; y <= 9; y++) for (let x = 4; x <= 11; x++) if (!(y === 9 && (x === 4 || x === 11))) P(x, y, skin);
  P(6, 6, "#22190F"); P(9, 6, "#22190F"); P(5, 7, "#F29AA8"); P(10, 7, "#F29AA8"); P(7, 8, "#C2566A"); P(8, 8, "#C2566A");
  const Hh = (x, y, c = hair) => P(x, y, c);
  const row = (y, a, b, c = hair) => { for (let x = a; x <= b; x++) Hh(x, y, c); };
  const hs = baby ? "baby" : lk.hair || "short";
  if (hs === "baby") { Hh(7, 2); Hh(8, 1); Hh(8, 2); }
  else if (hs === "tonsure") { row(3, 4, 5); row(3, 10, 11); Hh(4, 4); Hh(11, 4); Hh(4, 5); Hh(11, 5); }
  else {
    row(1, 5, 10); row(2, 4, 11); row(3, 4, 11); Hh(4, 4); Hh(11, 4);
    if (hs !== "topknot" && hs !== "bun") { Hh(4, 5); Hh(11, 5); }
    if (hs === "topknot") { Hh(7, 0); Hh(8, 0); Hh(7, -1); Hh(8, -1); }
    if (hs === "bun") { Hh(12, 6); Hh(12, 7); Hh(13, 6); Hh(13, 7); P(11, 6, "#E8B931"); P(14, 6, "#E8B931"); }
    if (hs === "braid") { for (let y = 4; y <= 13; y++) Hh(12, y); P(12, 14, "#D8323C"); P(13, 14, "#D8323C"); }
    if (hs === "long") for (let y = 3; y <= 12; y++) { Hh(3, y); Hh(12, y); }
    if (hs === "curly") { [5, 7, 9].forEach(x => Hh(x, 0)); for (let y = 2; y <= 6; y++) { Hh(3, y); Hh(12, y); } }
  }
  // 모자·쓰개
  const hat = baby ? "none" : lk.hat || "none";
  if (hat === "gat") { const k = "#1E1B1A"; row(2, 1, 14, k); row(1, 6, 9, k); row(0, 6, 9, k); row(-1, 6, 9, k); P(5, 3, k); P(10, 3, k); for (let y = 4; y <= 9; y += 2) P(11, y, "#6B4E2E"); }
  if (hat === "pae") { const k = "#C9A66B"; row(2, 2, 13, k); row(1, 5, 10, k); row(0, 6, 9, k); }
  if (hat === "hood") { const k = lk.hatc || "#7A5A3A"; for (let y = 1; y <= 10; y++) for (let x = 3; x <= 12; x++) if (!(x >= 5 && x <= 10 && y >= 4)) P(x, y, k); row(0, 5, 10, k); }
  if (hat === "veil" || hat === "coif") { const k = lk.hatc || "#F4F1E8"; row(1, 5, 10, k); row(2, 4, 11, k); row(3, 4, 11, k); for (let y = 3; y <= (hat === "veil" ? 12 : 9); y++) { P(3, y, k); P(12, y, k); } if (hat === "coif") { P(4, 9, k); P(11, 9, k); } }
  if (hat === "helm") { const k = "#9AA3AE"; row(0, 5, 10, k); row(1, 4, 11, k); row(2, 4, 11, k); row(3, 4, 11, k); P(4, 4, k); P(11, 4, k); P(4, 5, k); P(11, 5, k); P(7, 4, k); P(8, 4, k); P(7, 5, k); P(8, 5, k); }
  if (hat === "crown") { const k = "#E8B931"; row(1, 4, 11, k); [4, 6, 9, 11].forEach(x => P(x, 0, k)); P(7, 1, "#D8323C"); }
  if (hat === "cap") { const k = lk.hatc || "#3A4A6B"; row(1, 4, 11, k); row(2, 3, 12, k); row(0, 5, 10, k); }
  if (baby) {
    const bl = lk.wrap || "#F2E4C8", bl2 = shade(bl, .9);
    P(7, 10, skin); P(8, 10, skin);
    for (let y = 10; y <= 17; y++) for (let x = 3; x <= 12; x++) if (!((y === 10 || y === 17) && (x === 3 || x === 12))) P(x, y, (y + x) % 4 === 0 ? bl2 : bl);
    return px;
  }
  P(7, 10, skin); P(8, 10, skin);
  const top = lk.top || "#F4F1E8", bot = lk.bottom || "#F4F1E8";
  const tRows = lk.dress ? Math.min(T, lk.shortTop ? 2 : T) : T;
  for (let y = 11; y < 11 + tRows; y++) for (let x = 4; x <= 11; x++) if (!(y === 11 && (x === 4 || x === 11))) P(x, y, top);
  if (lk.tie) { P(7, 12, lk.tie); P(8, 12, lk.tie); P(8, 13, lk.tie); }
  for (let y = 12; y < 11 + Math.min(T, 4); y++) { P(3, y, y === 10 + Math.min(T, 4) ? skin : top); P(12, y, y === 10 + Math.min(T, 4) ? skin : top); }
  if (lk.dress || lk.robe) {
    // 치마·드레스·도포: 허리 아래로 넓어지며 발목까지
    const start = 11 + tRows, end = 11 + T + L - 1, col = lk.dress ? bot : top;
    for (let y = start; y <= end; y++) { const w = Math.min(3, Math.floor((y - start) / 2) + (lk.dress ? 1 : 0)); for (let x = 4 - w; x <= 11 + w; x++) P(x, y, (lk.belt && y === start) ? lk.belt : col); }
    if (lk.robe && lk.belt) for (let x = 4; x <= 11; x++) P(x, 11 + tRows - 1, lk.belt);
  } else {
    const ly = 11 + T;
    for (let y = ly; y < ly + L; y++) { for (let x = 4; x <= 7; x++) P(x, y, bot); for (let x = 8; x <= 11; x++) P(x, y, bot); }
    if (L > 1) for (let y = ly + 1; y < ly + L; y++) P(7, y, shade(bot));
    if (lk.belt) for (let x = 4; x <= 11; x++) P(x, ly - 1, lk.belt);
  }
  const sy = 11 + T + L;
  for (let x = 5; x <= 7; x++) P(x, sy, lk.shoe || "#4A3A2E");
  for (let x = 8; x <= 10; x++) P(x, sy, lk.shoe || "#4A3A2E");
  if (age >= 72) for (let y = 13; y <= 23; y++) put(14, y, "#8B5E3C");
  return px;
}
const pxSvg = (px, tx, ty, sc = 1, op = 1) => `<g transform="translate(${tx} ${ty}) scale(${sc})"${op < 1 ? ` opacity="${op}"` : ""}>` + px.map(([x, y, c]) => `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${c}"/>`).join("") + "</g>";

// ---------- 화면 틀 ----------
function css(t) {
  return `:root{--bg:${t.bg};--panel:${t.panel};--ink:${t.ink};--line:${t.ink};--soft:${t.soft};--mute:${t.mute};--acc:${t.acc};--acc2:${t.acc2};
--hp:#D9474F;--joy:#E89B1A;--smart:#4470C9;--social:#D45B9F;--fit:#2E9E62;--art:#8559C9}
*{box-sizing:border-box;margin:0;padding:0}
html{background:var(--bg)}
body{min-height:100vh;color:var(--ink);font:17px/1.55 "${t.body || "Gowun Dodum"}",system-ui,sans-serif;background:${t.pattern || "var(--bg)"};padding:72px 12px 40px}
.back-pill{position:absolute;top:12px;left:12px;z-index:50;display:inline-flex;align-items:center;min-height:44px;padding:8px 18px;border-radius:999px;background:color-mix(in oklab,var(--panel) 90%,transparent);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:var(--ink);border:2px solid var(--line);box-shadow:0 4px 14px rgb(0 0 0 / .12);font:18px/1 "${t.head}","Gowun Dodum",system-ui,sans-serif;text-decoration:none;transition:transform .15s}
.back-pill:hover{transform:translateY(-1px)}.back-pill:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
main{max-width:640px;margin:0 auto;display:grid;gap:14px;text-align:center}
h1,h2,.big,.sec-t{font-family:"${t.head}",system-ui,sans-serif;font-weight:400}
.box{background:var(--panel);border:3px solid var(--line);border-radius:${t.radius ?? 8}px;box-shadow:5px 5px 0 rgb(0 0 0 / .28);padding:16px}
.hidden{display:none!important}
button{font:inherit;color:inherit;cursor:pointer}
button:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
.btn{border:3px solid var(--line);border-radius:8px;background:#fff;padding:10px 14px;box-shadow:3px 3px 0 var(--line);transition:transform .08s,box-shadow .08s}
.btn:active:not(:disabled){transform:translate(3px,3px);box-shadow:0 0 0 var(--line)}
.btn:disabled{opacity:.42;cursor:not-allowed;box-shadow:none}
.btn.go{background:var(--acc);color:#fff;font-family:"${t.head}";font-size:1.5rem;padding:12px 22px}
.btn.alt{background:var(--soft)}
/* 선택지는 모두 밝게, 고를 수 없는 것은 살짝 붉게 */
#dC .btn:disabled,.sp:disabled,.arow .btn:disabled,.acts .btn:disabled,.slist .btn:disabled{opacity:1;background:#FCE6E6!important;border-color:#C96A70;color:#9A4048;box-shadow:none}
#dC .btn:disabled small,.sp:disabled small,.acts .btn:disabled small{color:#9A4048}

#setup h1{font-size:clamp(2.2rem,8.5vw,3.2rem);line-height:1.1;color:${t.titleC || "#fff"};text-shadow:4px 4px 0 var(--acc)}
#setup .lead{color:${t.leadC || "#E7E2D6"};margin-top:6px}
.genders{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:6px}
.gbtn{display:grid;justify-items:center;gap:6px;padding:14px 8px}
.gbtn svg{width:96px;height:120px}
.gbtn b{font-family:"${t.head}";font-weight:400;font-size:1.35rem}
.gbtn[aria-pressed="true"]{background:color-mix(in oklab,var(--acc) 12%,#fff);border-color:var(--acc);box-shadow:3px 3px 0 var(--acc)}
.rand-note{color:var(--mute);font-size:.95rem;margin:12px 0;line-height:1.6}
.past h2{font-size:1.3rem;margin-bottom:8px}
.past ol{list-style:none;display:grid;gap:6px;text-align:left}
.past li{display:flex;gap:8px;align-items:center;padding:6px 10px;border-radius:6px;background:var(--soft);font-size:.95rem}
.past li b{font-family:"${t.head}";font-weight:400}
.past li span:last-child{margin-left:auto;color:var(--mute);white-space:nowrap}
.stage{padding:0;overflow:hidden;position:relative}
.stage svg{display:block;width:100%;height:auto}
.stage.hit::after{content:"";position:absolute;inset:0;background:#D9474F;mix-blend-mode:multiply;animation:hit 1.2s forwards;pointer-events:none}
@keyframes hit{from{opacity:.55}to{opacity:0}}
.tag{position:absolute;top:10px;padding:4px 12px;border:3px solid var(--line);border-radius:6px;background:var(--panel)}
.tag.l{left:10px;text-align:left}.tag.r{right:10px;text-align:right}
.tag .big{font-size:1.9rem;line-height:1}
.tag small{display:block;color:var(--mute);font-size:.82rem;line-height:1.25}
.era{position:absolute;left:10px;bottom:10px;padding:2px 10px;border-radius:999px;background:color-mix(in oklab,var(--ink) 78%,transparent);color:#fff;font-size:.85rem}
.chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
button.chip.info{border:2px solid var(--line);font:inherit;font-size:.92rem;color:inherit;cursor:pointer;min-height:0}
#infoDlg{max-width:380px}#infoDlg h3{margin:0 0 8px}#infoDlg p{margin:0 0 12px;white-space:pre-line}
.chip{padding:3px 10px;border-radius:999px;background:var(--soft);font-size:.92rem;white-space:nowrap}
.chip.neg{background:#FFE1E3;color:#B42335}
.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 14px;margin-top:12px;text-align:left}
.stat label{display:flex;justify-content:space-between;font-size:.88rem;color:var(--mute)}
.stat label b{color:var(--ink)}
.bar{height:12px;border:2px solid var(--line);border-radius:3px;background:#fff;overflow:hidden}
.bar i{display:block;height:100%;transition:width .35s}
@media(max-width:430px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
.fam{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px;text-align:left;font-size:.88rem;margin-top:12px;border-top:1px dashed color-mix(in oklab,var(--mute) 40%,transparent);padding-top:10px}
.fam .gone{color:#A3A9BA;text-decoration:line-through}
.sec-t{font-size:1.25rem;margin-bottom:8px}
.act small.gain{display:block;margin-top:3px;font-size:.78rem;font-weight:700;color:#2C7A4B;line-height:1.3}
.acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
.act{display:grid;gap:2px;padding:8px 6px;justify-items:center}
.act .ic{font-size:1.5rem;line-height:1.1}
.act small{color:var(--mute);font-size:.78rem;line-height:1.25}
.act[aria-pressed="true"]{background:color-mix(in oklab,var(--acc2) 14%,#fff);border-color:var(--acc2);box-shadow:3px 3px 0 var(--acc2)}
.life{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:12px}
.life .btn{padding:7px 12px;font-size:.95rem;background:#FFF7E0}
.hint{color:var(--mute);font-size:.88rem;margin-top:8px;min-height:1.3em}
.years{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px}
.lackmsg{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:80;background:#2A2236;color:#fff;padding:10px 18px;border-radius:10px;box-shadow:0 6px 18px rgb(0 0 0 / .3);font-size:1rem;max-width:calc(100vw - 32px);text-align:center;animation:lackIn .25s ease-out}@keyframes lackIn{from{opacity:0;transform:translate(-50%,10px)}}
.timebox{padding:12px 16px;position:sticky;top:8px;z-index:30;box-shadow:0 6px 18px rgb(20 26 44 / .18),4px 4px 0 var(--line)}
@media(max-width:560px){.timebox{padding:8px 8px 6px}.timebox .clock{gap:6px;flex-wrap:nowrap}.timebox .clock .go{min-width:0;padding:6px 9px;font-size:.95rem}.timebox .clock .alt{padding:6px 8px;font-size:.9rem}.timebox .spd button{padding:6px 5px;font-size:.82rem}.timebox button{white-space:nowrap;letter-spacing:-.02em}.timebox .yrbar{margin-top:6px}.timebox #spdNote{display:none}}
.clock .ctl{display:flex;gap:8px;align-items:center;justify-content:center;flex:none}
.clock .tside{flex:1 1 0;font-size:1.15rem;line-height:1.25;white-space:nowrap;color:var(--ink);-webkit-font-smoothing:antialiased}
.clock .tside small{display:block;font-size:.85rem;font-weight:700;color:var(--ink)}
.clock .tside.l{text-align:left}.clock .tside.r{text-align:right}.clock .tside{font-weight:700}
@media(max-width:1000px){.timebox .clock{flex-wrap:wrap!important;row-gap:6px}.clock .tside{order:-1;flex:1 1 40%;font-size:1.05rem}.clock .tside small{display:inline;margin-left:6px}.clock .ctl{flex:1 1 100%}}
@media(max-width:560px){.clock .ctl{gap:6px}.clock .tside{font-size:1rem}}
/* 이름·나이 칸이 아래로 밀리지 않게 자리를 고정 */
.timebox .clock{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:6px 8px}
.timebox .clock .tside.l{grid-column:1;grid-row:1}.timebox .clock .tside.r{grid-column:2;grid-row:1}.timebox .clock .ctl{grid-column:1/-1;grid-row:2;justify-content:center;min-width:0}
.timebox .clock .tside{min-width:0;overflow:hidden;text-overflow:ellipsis;order:0}
.timebox .clock .tside small{display:inline;margin-left:6px}
/* 아래로 내려도 보이는 작은 능력치 줄 */
.timebox .mini{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px 10px;margin-top:8px;font-size:.82rem;font-weight:700;color:var(--ink)}
.timebox .mini div{display:flex;flex-direction:column;gap:2px;min-width:0}
.timebox .mini span{display:flex;justify-content:space-between;gap:4px;white-space:nowrap}
.timebox .mini i{display:block;height:5px;border-radius:3px;background:rgb(0 0 0 / .12);overflow:hidden}.timebox .mini i b{display:block;height:100%}
@media(max-width:560px){.timebox .mini{grid-template-columns:repeat(3,minmax(0,1fr));font-size:.76rem;margin-top:6px}}


.clock{display:flex;gap:8px;justify-content:center;align-items:center;flex-wrap:wrap}
.clock .go{font-size:1.2rem;padding:8px 14px;min-width:96px}
.clock .alt{padding:8px 12px}
.spd{display:inline-flex;border:3px solid var(--line);border-radius:8px;overflow:hidden;box-shadow:3px 3px 0 var(--line)}
.spd button{border:0;border-left:2px solid var(--line);background:#fff;padding:9px 11px;font-family:"${t.head}";font-size:1.05rem}
.spd button:first-child{border-left:0}
.spd button[aria-pressed="true"]{background:var(--ink);color:#fff}
.yrbar{height:8px;margin:10px auto 0;max-width:360px;border:2px solid var(--line);border-radius:4px;background:#fff;overflow:hidden}
.yrbar i{display:block;height:100%;width:0;background:var(--acc2)}
.note{display:flex;justify-content:center;align-items:center;gap:6px;flex-wrap:wrap;font-size:.8rem;color:var(--mute);margin-top:6px}
.note b{display:inline-block;width:60px;height:8px;border-radius:2px;background:linear-gradient(90deg,#8FA0C8,#F5A623)}
.lmap{display:grid;grid-template-columns:repeat(10,1fr);gap:3px;max-width:360px;margin:0 auto}
.lmap i{aspect-ratio:1;border-radius:2px;background:color-mix(in oklab,var(--soft) 70%,#fff)}
.lmap i.exp{outline:2px solid var(--ink);outline-offset:-1px}
.lmap i.now{outline:2px solid var(--acc);outline-offset:-1px}
.hist{text-align:left}
.assets .sec-t small{font-size:.95rem;color:var(--mute);font-weight:400}
.alist{display:grid;gap:6px;text-align:left}
.arow{display:grid;grid-template-columns:34px 1fr auto;align-items:center;gap:8px;padding:6px 8px;border-radius:12px;background:var(--soft)}
.arow .ai{font-size:1.5rem;text-align:center}
.arow .an small{display:block;color:var(--mute);font-size:.82rem}
.arow .ab{display:flex;gap:6px}
.slist{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px;margin-top:6px}
.sp{display:flex;flex-direction:column;align-items:flex-start;gap:1px;text-align:left;padding:8px 10px;min-height:0;border-radius:12px;font-size:1rem}
.sp small{color:var(--mute);font-size:.78rem;line-height:1.3}
.sp.own{outline:2px solid var(--acc);outline-offset:-2px;opacity:1!important;filter:none!important}
.sec-t.sub{margin-top:14px}
.btn.mini{min-height:36px;padding:4px 12px;font-size:.95rem}
.fold>summary{cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:center;gap:8px;user-select:none}
.fold>summary::-webkit-details-marker{display:none}
.fold>summary::after{content:"접기 ▴";font-size:.8rem;font-weight:400;opacity:.6;padding:2px 8px;border-radius:999px;border:1px solid currentColor}
.fold:not([open])>summary::after{content:"펼치기 ▾"}
.fold:not([open])>summary{margin-bottom:0}
.fold>summary:focus-visible{outline:3px solid var(--acc);outline-offset:3px;border-radius:8px}
.hist ol{list-style:none;max-height:340px;overflow:auto;display:grid;gap:2px;padding-right:4px}
.end .hist ol{max-height:none}
.hist li{display:grid;grid-template-columns:62px 1fr;gap:8px;padding:6px 4px;border-bottom:1px dashed color-mix(in oklab,var(--mute) 35%,transparent)}
.hist li .a{font-family:"${t.head}";color:var(--acc);text-align:right;line-height:1.2}
.hist li .a small{display:block;font-family:"${t.body || "Gowun Dodum"}";color:var(--mute);font-size:.72rem}
.hist li.big-ev .t{font-weight:700}
.hist li.bad .a,.hist li.bad .t{color:#A3222F}
.hist li.quiet .t{color:#9AA1B5}
.hist li.fact .t{color:#3D6FB6;font-size:.92rem}
.hist li.fact .t::before{content:"📜 "}
.hist li.new{animation:flash 1s}
@keyframes flash{from{background:#FFF2B8}}
.cert{text-align:left}
.cert h2{font-size:1.6rem;text-align:center}
.cert .no{text-align:center;color:var(--mute);font-size:.85rem;margin-bottom:10px}
.cert dl{display:grid;grid-template-columns:110px 1fr;gap:6px 10px;border-top:2px dashed color-mix(in oklab,var(--mute) 45%,transparent);padding-top:10px}
.cert dt{color:var(--mute)}.cert dd{font-weight:700}
.cert dd small{font-weight:400;color:var(--mute)}
.end h2{font-size:2rem;line-height:1.15}
.end .cause{color:var(--mute);margin-top:4px}
.sum{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0}
.sum div{background:var(--soft);border-radius:6px;padding:8px}
.sum b{display:block;font-family:"${t.head}";font-weight:400;font-size:1.5rem}
.achs{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.achs span{padding:4px 10px;border:2px solid var(--line);border-radius:6px;background:#FFF7E0;font-size:.92rem}
#dP{white-space:pre-line}
dialog{margin:auto;border:3px solid var(--line);border-radius:10px;box-shadow:6px 6px 0 rgb(0 0 0 / .35);padding:18px;width:min(460px,calc(100vw - 24px));max-height:calc(100vh - 32px);background:var(--panel);color:var(--ink);text-align:center}
dialog::backdrop{background:rgb(20 20 30 / .6)}
dialog h3{font-family:"${t.head}";font-weight:400;font-size:1.5rem}
dialog p{margin:6px 0 12px}
.dch{display:grid;gap:8px}
.dch .btn{text-align:left;display:grid;gap:1px}
.dch .btn small{color:var(--mute);font-size:.82rem}
.cd{color:var(--mute);font-size:.85rem;margin:10px 0 0}
@media(prefers-reduced-motion:reduce){.bar i{transition:none}.hist li.new,.stage.hit::after{animation:none}.btn{transition:none}}`;
}
function markup() {
  return `
<section id="setup">
  <h1>${cfg.title}</h1>
  <p class="lead">${cfg.lead}</p>
  <div class="box" style="margin-top:14px">
    <div class="sec-t">누구로 태어날까요?</div>
    <div class="genders" id="gBtns"></div>
    <p class="rand-note">${cfg.intro}</p>
    <button class="btn go" id="bornBtn">태어나기</button>
  </div>
  <div class="box past hidden" id="past" style="margin-top:14px"></div>
</section>
<section id="certS" class="hidden"><div class="box cert" id="certBox"></div></section>
<section id="play" class="hidden" style="display:grid;gap:14px">
  <div class="box timebox">
    <div class="clock">
      <div class="tside l" id="tNm"></div>
      <div class="ctl">
        <button class="btn go" id="playBtn">⏸ 멈춤</button>
        <div class="spd" id="spd" role="group" aria-label="빠르기"></div>
        <button class="btn alt" id="stepBtn">한 해 ▸</button>
      </div>
      <div class="tside r" id="tAge"></div>
    </div>
    <div class="mini" id="miniSt" aria-label="능력치"></div>
      <div class="yrbar" aria-hidden="true"><i id="yrFill"></i></div>
    <div class="note" id="spdNote"></div>
  </div>
  <div class="box stage">
    <svg id="scene" viewBox="0 0 128 64" shape-rendering="crispEdges" role="img" aria-label="지금 모습"></svg>
    <div class="tag l"><b class="big" id="nm" style="font-size:1.25rem"></b><small id="stg"></small></div>
    <div class="tag r"><span class="big" id="ageT"></span><small id="monT"></small></div>
    <div class="era" id="eraT"></div>
  </div>
  <div class="box">
    <div class="chips" id="chips"></div>
    <div class="stats" id="stats"></div>
    <div class="fam" id="fam"></div>
  </div>
  <div class="box">
    <div class="sec-t" id="actT">올해 무엇에 힘쓸까요?</div>
    <div class="acts" id="acts"></div>
    <div class="life" id="life"></div>
    <div class="hint" id="hint"></div>
  </div>
  <div class="box assets" id="assetBox" hidden>
    <div class="sec-t">자산 <small id="netT"></small></div>
    <div class="alist" id="alist"></div>
    <div class="note">자산은 해마다 수입을 내고, 팔면 산 값의 80%쯤 돌려받아요. 값은 시대와 운에 따라 바뀌어요.</div>
    <div id="spendWrap"><div class="sec-t sub">돈 쓰기 <small>이사·물건·배움·여행</small></div>
    <div class="slist" id="slist"></div></div>
  </div>
  <details class="box hist fold" open><summary class="sec-t">생애 이력</summary><ol id="hist"></ol></details>
  <details class="box fold" open>
    <summary class="sec-t">인생 지도</summary>
    <div class="lmap" id="lmap"></div>
    <div class="note">한 칸 = 1년</div><div class="note">덜 행복 <b></b> 더 행복 · 굵은 테두리 = 그 시대 기대수명</div>
  </details>
</section>
<section id="end" class="hidden end" style="display:grid;gap:14px">
  <div class="box stage"><svg id="scene2" viewBox="0 0 128 64" shape-rendering="crispEdges" role="img" aria-label="밤하늘"></svg></div>
  <div class="box">
    <h2 id="endT"></h2><p class="cause" id="endC"></p>
    <div class="sum" id="sum"></div>
    <div class="sec-t">이룬 일</div><div class="achs" id="achs"></div>
    <div class="years"><button class="btn go" id="againBtn">새 인생 시작</button></div>
  </div>
  <details class="box hist fold" open><summary class="sec-t">생애 이력 전체</summary><ol id="hist2"></ol></details>
  <details class="box fold" open>
    <summary class="sec-t">인생 지도</summary>
    <div class="lmap" id="lmap2"></div>
    <div class="note">한 칸 = 1년</div><div class="note">덜 행복 <b></b> 더 행복 · 굵은 테두리 = 그 시대 기대수명</div>
  </details>
</section>
<dialog id="infoDlg"><h3 id="iT"></h3><p id="iP"></p><button class="btn go" type="button" id="iOk">닫기</button></dialog><dialog id="dlg"><h3 id="dT"></h3><p id="dP"></p><div class="dch" id="dC"></div><p class="cd" id="dCd" hidden></p></dialog>`;
}

// ---------- 태어나기 ----------
function born(g) {
  S = {
    g, age: 0, m: 0, year: 0, cls: "", hp: R(50, 85), joy: R(50, 75), smart: R(10, 45), social: R(15, 50), fit: R(15, 50), art: R(10, 45),
    money: 0, kids: [], fam: [], partner: null, married: false, job: null, ach: [], log: [], once: {}, act: null, big: false,
    assets: {}, spent: {}, perk: {}, joySum: 0, yrs: 0, joyHist: [], dead: false, cause: "", ill: false, evAt: -1, badAt: -1, flags: {}
  };
  S.year = R(cfg.years[0], cfg.years[1]);
  S.birthYear = S.year;
  cfg.born(S);           // 신분·이름·고향·가족·생김새·돈을 정하고 첫 기록을 남김
  if (!LPERS.some(p => p[0] === S.per)) S.per = pick(LPERS)[0];
  const tal = pick(LTALS); S.tal = tal.id; S.prs = {};
  for (const k in tal.b) S[k] = clamp(S[k] + tal.b[k]);
  log(`${S.per} 성격이에요. 타고난 재능은 '${tal.n}'!`);
  planYear();
}
function planYear() {
  S.evAt = chance(S.age < 3 ? .3 : .6) ? R(1, 11) : -1;
  S.badAt = chance(cfg.badRate ?? .04) ? R(1, 11) : -1;
  S.histDue = cfg.hist.filter(h => S.year >= h.y[0] && S.year <= h.y[1] && !S.once["h_" + h.id] && (!h.c || h.c(S)));
}

// ---------- 사건 ----------
function randomEvent() {
  const a = S.age;
  const pool = cfg.events.concat(CHECK).filter(e => a >= e.a[0] && a <= e.a[1] && !(e.o && S.once[e.o]) && (!e.y || (S.year >= e.y[0] && S.year <= e.y[1])) && (!e.c || e.c(S)));
  if (!pool.length) return;
  const e = wpick(pool, pool.map(x => x.w || 1));
  if (e.o) S.once[e.o] = 1;
  if (e.f) { const b0 = { ...S }; const r = withChg(e.f(S), b0); logR(r); resPop(r, e.st ? "🎲 도전 결과" : "⚡ 돌발 상황"); return; }
  ask({ t: `${a}세, ${S.year}년 어느 날`, p: e.q, ch: e.ch, minor: true, ev: 1 });
}
function badLuck() {
  const pool = cfg.bad.filter(e => S.age >= e.a[0] && S.age <= e.a[1] && (!e.c || e.c(S)));
  if (!pool.length) return;
  const r = pick(pool).f(S);
  if (typeof r === "string") log(r, true, true); else if (r) log(r.t, true, true);
}
function fireHist() {
  // 그 해의 역사적 사건: 시대를 함께 사는 모두가 겪음
  for (const h of S.histDue || []) {
    if (S.once["h_" + h.id]) continue;
    if (h.c && !h.c(S)) continue;
    S.once["h_" + h.id] = 1;
    if (h.ch) ask({ t: `${S.year}년 · ${h.title || "나라에 큰일이 생겼어요"}`, p: h.q, ch: h.ch, minor: false, hist: true });
    else { const r = h.f(S); if (r) { if (typeof r === "string") log(r, true, false, true); else log(r.t, r.big ?? true, r.bad, r.fact ?? true); } }
  }
  S.histDue = [];
}

// ---------- 달·해 흐름 ----------
function monthStep(after) {
  if (S.dead || S.dying) return;
  S.m++;
  if (S.m === 2) fireHist();
  if (S.m === S.badAt) badLuck();
  if (S.m === S.evAt) randomEvent();
  if (S.m >= 12) {
    S.m = 0;
    const act = curActs().find(x => x.id === S.act);
    if (act) { const before = { ...S }; logR(act.f(S)); if (chance(.5)) drift("", before); }
    S.joySum += S.joy; S.yrs++; if (S.age >= 6) personaYear(); S.joyHist.push(S.joy);
    if (!S.log.some(e => e.a === S.age)) S.log.push({ a: S.age, y: S.year, t: pick(cfg.quiet), quiet: true, n: S.log.length });
    if (chance(mort(S, true))) { S.dying = true; runQ(() => die()); return; }
    S.age++; S.year++; S.big = false;
    yearly();
    cfg.milestones(S);
    planYear();
  }
  runQ(() => {
    if (S.dead) return;
    if (!curActs().some(x => x.id === S.act)) S.act = null;
    render();
    after && after();
  });
}
// 나이·시대·병·신분에 따른 한 해 사망 확률 (설정이 정함)
function mort(p, me) { const q = cfg.mortality(p, S, me); return q >= 1 ? 1 : Math.min(.95, q); }
function yearly() {
  const a = S.age;
  if (a > 40 && chance(.5)) fx({ hp: -1 });
  if (a > 55) fx({ hp: -R(0, 2) });
  if (a > 70) fx({ hp: -R(1, 2), fit: -1 });
  S.joy += Math.sign(55 - S.joy);
  if (S.ill) {
    fx({ hp: -R(2, 5), joy: -2 });
    if (chance(.3)) { S.ill = false; log("오래 앓던 병이 나았어요. 💪", true); }
  }
  // 가족 나이 들기
  for (const f of S.fam) {
    if (!f.alive) continue;
    f.age++;
    if (chance(mort(f))) { f.alive = false; const par = f.rel === "아버지" || f.rel === "어머니"; fx({ joy: par ? -10 : -5 }); log(`${f.rel}${par ? "가" : "께서"} ${f.age}세로 세상을 떠나셨어요.`, par); }
  }
  if (S.partner && S.partner.alive) {
    S.partner.age++; S.partner.years++;
    if (S.married && chance(mort(S.partner))) { S.partner.alive = false; fx({ joy: -14 }); log(`${cfg.spouseWord(S)} ${j(S.partner.name, "이", "가")} ${S.partner.age}세로 세상을 떠났어요.`, true); }
  }
  for (const k of S.kids) {
    if (!k.alive) continue;
    k.age++;
    if (chance(mort(k))) { k.alive = false; fx({ joy: -14 }); log(`${k.g ? "딸" : "아들"} ${j(k.name, "이", "가")} ${k.age}세에 세상을 떠났어요. ${k.age < 6 ? "이 시대에는 어린아이가 병으로 떠나는 일이 아주 흔했어요." : ""}`, true, true); }
  }
  cfg.natural(S);
  assetYear(); spendYear();
}
// ---------- 자산 ----------
const AS = () => cfg.assets || [];
const aCount = id => S.assets?.[id] || 0;
function assetValue() { return AS().reduce((t, a) => t + aCount(a.id) * a.price(S), 0); }
const netWorth = () => S.money + assetValue();
function assetYear() {
  if (!S.assets) S.assets = {};
  let inc = 0;
  for (const a of AS()) {
    const n = aCount(a.id); if (!n) continue;
    inc += Math.round((a.inc ? a.inc(S) : 0) * n);
    if (a.risk && chance(a.risk)) { S.assets[a.id] = n - 1; log(a.lost || `${a.n} 하나를 잃었어요.`, true, true); }
  }
  if (inc) S.money += inc;
}
function lack(t) { let el = document.querySelector(".lackmsg"); if (!el) { el = document.createElement("div"); el.className = "lackmsg"; el.setAttribute("role", "status"); document.body.append(el); } el.textContent = "💸 " + t; el.style.display = ""; clearTimeout(lack.t); lack.t = setTimeout(() => el.style.display = "none", 2600); }
function buyAsset(id) {
  const a = AS().find(x => x.id === id); if (!a) return;
  const pr = a.price(S);
  if (S.money < pr) { lack(`돈이 부족해요! ${a.n}${j(a.n, "을", "를").slice(a.n.length)} 사려면 ${cfg.money(pr)}이 필요해요. (가진 돈 ${cfg.money(S.money)})`); return; }
  S.money -= pr; S.assets[id] = aCount(id) + 1; S.big = true;
  log(`${a.i} ${a.n}${j(a.n, "을", "를").slice(a.n.length)} 샀어요. (${cfg.money(pr)})${a.buyNote ? " " + a.buyNote : ""}`, true);
  render();
}
function sellAsset(id) {
  const a = AS().find(x => x.id === id); if (!a || !aCount(id)) return;
  const got = Math.round(a.price(S) * .8);
  S.money += got; S.assets[id]--; S.big = true;
  log(`${a.i} ${a.n}${j(a.n, "을", "를").slice(a.n.length)} 팔아 ${cfg.money(got)}${j(cfg.money(got), "을", "를").slice(cfg.money(got).length)} 받았어요.`, true);
  render();
}
// 자산 수입의 가장 적은 값과 가장 큰 값 (여러 번 굴려 봐요)
function incRange(a) { if (!a.inc) return [0, 0]; let lo = Infinity, hi = -Infinity; for (let k = 0; k < 400; k++) { const v = a.inc(S); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [Math.round(lo), Math.round(hi)]; }
function renderAssets() {
  const box = $("assetBox"); if ((!AS().length && !SP().length) || S.age < 12) { box.hidden = true; return; }
  box.hidden = false; renderSpend();
  const list = AS().filter(a => aCount(a.id) || !a.ok || a.ok(S));
  $("netT").textContent = `· 순자산 ${cfg.money(netWorth())}`;
  const sgn = v => (v > 0 ? "+" : v < 0 ? "-" : "") + cfg.money(Math.abs(v));
  $("alist").innerHTML = list.map(a => {
    const n = aCount(a.id), pr = a.price(S), [lo, hi] = incRange(a), canBuy = (!a.ok || a.ok(S)) && (!a.max || n < a.max);
    return `<div class="arow"><span class="ai">${a.i}</span><span class="an"><b>${a.n}</b> ${n ? `× ${n}` : ""}<small>값 ${cfg.money(pr)}${hi || lo ? ` · 해마다 ${lo === hi ? sgn(lo) : `${sgn(lo)} ~ ${sgn(hi)}`}` : ""}${a.risk ? ` · 해마다 ${Math.round(a.risk * 100)}% 확률로 잃어요` : ""}${a.note ? ` · ${a.note}` : ""}</small></span>
      <span class="ab"><button class="btn mini" data-buy="${a.id}" ${canBuy ? "" : "disabled"}>사기</button><button class="btn mini alt" data-sell="${a.id}" ${n ? "" : "disabled"}>팔기</button></span></div>`;
  }).join("");
}

// ---------- 돈 쓰기 ----------
const SP = () => cfg.spend || [];
function effText(e) { const nm = { hp: "건강", joy: "행복", smart: "지식", social: "관계", fit: "힘", art: "솜씨" }; return Object.entries(e || {}).filter(([k]) => nm[k]).map(([k, v]) => `${nm[k]} ${v > 0 ? "+" : ""}${v}`).join(" "); }
function spendState(x) {
  if (!S.spent) S.spent = {}; if (!S.perk) S.perk = {};
  const last = S.spent[x.id], cd = x.cd ?? 1;
  if (x.group && S.perk[x.group] === x.id) return "own";
  if (x.once && last != null) return "done";
  return "ok";
}
function doSpend(id) {
  const x = SP().find(v => v.id === id); if (!x || spendState(x) !== "ok") return;
  const pr = x.price(S);
  if (S.money < pr) { lack(`돈이 부족해요! ${x.n}에는 ${cfg.money(pr)}이 필요해요. (가진 돈 ${cfg.money(S.money)})`); return; }
  const key = x.id + "@" + S.age, n = (S.spentN ||= {})[key] || 0, mul = [1, .5, .25][n] ?? 0;
  S.money -= pr; S.spent[x.id] = S.age; S.spentN[key] = n + 1;
  const e0 = typeof x.eff === "function" ? x.eff(S) : x.eff, e = {}; for (const k in e0 || {}) e[k] = e0[k] > 0 ? Math.round(e0[k] * mul) : e0[k]; if (e0) fx(e);
  if (x.group) S.perk[x.group] = x.id;
  if (x.run) x.run(S);
  log(`${x.i} ${typeof x.t === "function" ? x.t(S) : x.t}${n ? (mul ? ` (올해 ${n + 1}번째라 효과가 줄었어요)` : " (올해는 더 해도 효과가 없어요)") : ""} (${cfg.money(pr)})`, !n);
  render();
}
function spendYear() {
  if (!S.perk) return;
  for (const g in S.perk) { const x = SP().find(v => v.id === S.perk[g]); if (x?.yearly) fx(x.yearly); }
}
function renderSpend() {
  const list = SP().filter(x => (!x.ok || x.ok(S)) || spendState(x) === "own");
  $("spendWrap").hidden = !list.length;
  $("slist").innerHTML = list.map(x => {
    const st = spendState(x), pr = x.price(S), e = typeof x.eff === "function" ? x.eff(S) : x.eff;
    const sub = st === "own" ? "지금 여기 살아요" : st === "done" ? "이미 했어요" : `${cfg.money(pr)} · ${x.yearly ? effText(x.yearly) + " /해" : effText(e)}${(S.spentN || {})[x.id + "@" + S.age] && !x.group ? ` · 올해 ${(S.spentN || {})[x.id + "@" + S.age]}번 삼` : ""}${S.money < pr ? " · 돈이 모자라요" : ""}`;
    return `<button class="btn alt sp${st === "own" ? " own" : ""}" data-sp="${x.id}" ${st === "ok" ? "" : "disabled"} title="${x.d || ""}"><span>${x.i} ${x.n}</span><small>${sub}</small></button>`;
  }).join("");
}

// ---------- 할 일 ----------
function curActs() { return cfg.acts(S); }

// ---------- 결정 창 ----------
function runQ(done) {
  if (!Q.length) { done(); return; }
  const it = Q.shift(), dlg = $("dlg");
  $("dT").textContent = it.t;
  $("dP").textContent = it.p || "";
  const box = $("dC");
  box.innerHTML = "";
  it.ch.forEach(c => {
    const b = document.createElement("button");
    b.className = "btn"; b.type = "button"; b.disabled = !!(typeof c.dis === "function" ? c.dis(S) : c.dis);
    b.innerHTML = `<span></span>${c.sub ? "<small></small>" : ""}`;
    b.firstChild.textContent = c.t;
    if (c.sub) b.lastChild.textContent = typeof c.sub === "function" ? c.sub(S) : c.sub;
    b.onclick = () => { clearInterval(cdT); dlg.close(); const before = { ...S }; const r = withChg(c.f && c.f(S), before); if (it.ev) drift(c.t, before); logR(r); if (it.ev && r) resPop(r, /^[✅❌]/.test(typeof r === "string" ? r : r.t || "") ? "🎲 도전 결과" : "📋 결과"); if (S && !S.dead) render(); runQ(done); };
    box.appendChild(b);
  });
  const cd = $("dCd");
  clearInterval(cdT);
  if (it.minor && running) {
    let left = it.res ? 5 : 10;
    const msg = () => cd.textContent = it.res ? `${left}초 뒤 저절로 닫혀요.` : `작은 선택이에요. ${left}초 안에 고르지 않으면 저절로 정해져요.`;
    cd.hidden = false; msg();
    cdT = setInterval(() => { if (--left > 0) return msg(); clearInterval(cdT); pick([...box.querySelectorAll("button:not([disabled])")]).click(); }, 1000);
  } else { cd.hidden = !!it.minor; cd.textContent = "중요한 결정이에요. 고를 때까지 시간이 멈춰 있어요."; }
  dlg.showModal();
}

// ---------- 그림 ----------
// 계절에 따라 하늘·땅 색과 꽃잎·낙엽·눈이 바뀌어요
const SEASON = m => m >= 3 && m <= 5 ? 0 : m >= 6 && m <= 8 ? 1 : m >= 9 && m <= 11 ? 2 : 3;
const SEA_N = ["봄", "여름", "가을", "겨울"], SEA_T = m => m === 7 ? "여름 장마" : SEA_N[SEASON(m)];
function mixHex(a, b, t) { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); }
function seaSky(m, s1, s2) { const k = SEASON(m); if (m === 7) return [mixHex(s1, "#8E9AA8", .6), mixHex(s2, "#C9D1DA", .5)]; return k === 0 ? [mixHex(s1, "#BFE3FF", .2), mixHex(s2, "#FFE4EE", .45)] : k === 1 ? [mixHex(s1, "#3FA8FF", .35), s2] : k === 2 ? [mixHex(s1, "#2F86E8", .45), mixHex(s2, "#D6ECFF", .35)] : [mixHex(s1, "#B9C6D6", .55), mixHex(s2, "#EEF2F7", .5)]; }
function seaGround(m, g) { if (!/^#[0-9A-F]{6}$/i.test(g)) return g; const k = SEASON(m), green = /^#[0-9A-F]{6}$/i.test(g) && parseInt(g.slice(3, 5), 16) > parseInt(g.slice(1, 3), 16) + 20; if (!green) return k === 3 ? mixHex(g, "#F4F7FA", .55) : g; return [mixHex(g, "#9BD77F", .4), mixHex(g, "#4E9E42", .35), mixHex(g, "#C99A45", .6), "#EEF3F8"][k]; }
// 배경 그림의 초록 잎을 계절 색으로 바꿔요 (가을 단풍, 겨울 눈)
function seaLeaf(m, svg) {
  const k = SEASON(m); if (k === 0) return svg;
  return svg.replace(/#[0-9A-Fa-f]{6}/g, h => { const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
    if (!(g > r + 25 && g > b + 5)) return h;
    return k === 1 ? mixHex(h, "#2F7A34", .35) : k === 2 ? mixHex(h, m === 11 ? "#B5532A" : "#E0862B", .75) : mixHex(h, "#EEF3F8", .8); });
}
function seaParts(m) {
  const k = SEASON(m);
  let x = (m * 97 + 13) % 233, s = "";
  const rnd = n => (x = (x * 71 + 37) % 233) % n, r = (a, b, w, h, c, o) => s += `<rect x="${a}" y="${b}" width="${w}" height="${h}" fill="${c}"${o ? ` opacity="${o}"` : ""}/>`;
  // 양쪽 끝 나무: 봄 벚꽃·개나리, 여름 짙은 초록, 가을 단풍·은행, 겨울 눈 덮인 빈 가지
  const tree = (tx, leaf, leaf2) => { r(tx + 4, 40, 3, 12, "#7A5236"); if (leaf) { r(tx, 31, 11, 8, leaf); r(tx + 2, 28, 7, 3, leaf); r(tx + 1, 39, 9, 2, leaf); if (leaf2) { r(tx + 2, 32, 2, 2, leaf2); r(tx + 7, 34, 2, 2, leaf2); r(tx + 4, 29, 2, 2, leaf2); } } };
  if (k === 0) { tree(1, "#FFC1D6", "#FF9DBD"); r(116, 46, 12, 6, "#F2C230"); r(118, 44, 8, 2, "#F2C230"); r(119, 47, 2, 2, "#4E9E42"); r(124, 45, 2, 2, "#4E9E42"); }
  else if (k === 1) { tree(1, "#2F8A3A", "#4FB04F"); tree(116, "#2F8A3A", "#4FB04F"); }
  else if (k === 2) { tree(1, m === 11 ? "#B5532A" : "#D9452B", "#F08A2E"); tree(116, "#F2C230", "#E0A21A"); }
  else { r(5, 40, 3, 12, "#6B4A32"); r(2, 34, 2, 7, "#6B4A32"); r(9, 33, 2, 8, "#6B4A32"); r(4, 38, 6, 2, "#6B4A32"); r(1, 32, 4, 2, "#FFFFFF"); r(8, 31, 4, 2, "#FFFFFF"); r(4, 37, 7, 1, "#FFFFFF"); r(118, 44, 10, 8, "#FFFFFF"); r(120, 42, 6, 2, "#FFFFFF"); }
  // 떨어지는 것: 봄 꽃잎, 여름 장마(7월)엔 빗줄기, 가을 낙엽, 겨울 눈송이
  if (m === 7) { for (let i = 0; i < 26; i++) r(rnd(127), rnd(48), 1, 4, "#7FA7D6", ".75"); }
  else if (k !== 1) {
    const col = k === 0 ? ["#FFB7CF", "#FFD3E2", "#FF9DBD"] : k === 2 ? ["#E8742C", "#D9A021", "#C9372C"] : ["#FFFFFF", "#F1F6FF", "#FFFFFF"];
    for (let i = 0; i < 16; i++) { const w = k === 3 ? 1 + rnd(2) : 2; r(rnd(126), rnd(50), w, k === 3 ? w : 1, col[rnd(3)], ".9"); }
  }
  if (k === 3) r(0, 51, 128, 2, "#FFFFFF");
  return s;
}
function scene() {
  const pl = cfg.place(S);
  const cm = S.m + 1;
  const [s1, s2] = seaSky(cm, ...(cfg.sky[pl] || cfg.sky.home));
  let s = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s1}"/><stop offset="1" stop-color="${s2}"/></linearGradient></defs><rect width="128" height="64" fill="url(#sk)"/>`;
  s += `<rect x="110" y="5" width="7" height="7" fill="#FFE27A"/><rect x="109" y="7" width="9" height="3" fill="#FFE27A"/>`;
  const cl = (x, y) => `<rect x="${x}" y="${y}" width="12" height="3" fill="#fff" opacity=".8"/><rect x="${x + 3}" y="${y - 2}" width="6" height="2" fill="#fff" opacity=".8"/>`;
  s += cl(62, 8) + cl(84, 15);
  let bd = "";
  const r = (x, y, w, h, c) => bd += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  cfg.backdrop(pl, r, S);
  s += seaLeaf(cm, bd);
  const g0 = seaGround(cm, cfg.ground(pl));
  s += `<rect y="52" width="128" height="12" fill="${g0}"/><rect y="52" width="128" height="2" fill="${shade(g0, .88)}"/>` + seaParts(cm);
  s += pxSvg(personPx(cfg.look(S, S), S.age), 58, 29);
  if (S.partner && S.partner.alive && S.married) s += pxSvg(personPx(S.partner.look, Math.max(15, S.partner.age)), 74, 29);
  alive().slice(-3).forEach((k, i) => { const sc = k.age < 13 ? .72 : .85; s += pxSvg(personPx(k.look, Math.min(k.age, 40)), 89 + i * 11 - (S.partner && S.partner.alive && S.married ? 0 : 16), 53 - 24 * sc, sc); });
  return s;
}
function nightScene() {
  let s = `<rect width="128" height="64" fill="#1E2547"/>`;
  for (let i = 0; i < 70; i++) s += `<rect x="${R(0, 127)}" y="${R(0, 50)}" width="${chance(.15) ? 2 : 1}" height="1" fill="${pick(["#FFFFFF", "#FFE27A", "#BFD4FF"])}" opacity="${(R(4, 10) / 10).toFixed(1)}"/>`;
  const st = [[3, 0], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [2, 4], [3, 4], [4, 4], [1, 5], [2, 5], [4, 5], [5, 5], [0, 6], [6, 6]];
  s += `<g transform="translate(57 10) scale(2)">` + st.map(([x, y]) => `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="#FFE27A"/>`).join("") + "</g>";
  s += `<rect y="54" width="128" height="10" fill="#2C3A5E"/><rect y="52" width="128" height="2" fill="#3B4C78"/>`;
  s += pxSvg(personPx(cfg.look(S, S), S.age), 10, 30, 1, .9);
  return s;
}
function lmap(el) {
  const exp = Math.round(cfg.lifeExp(S)), n = Math.max(100, Math.ceil((S.age + 1) / 10) * 10);
  let h = "";
  for (let i = 0; i < n; i++) {
    const v = S.joyHist[i];
    const bg = v == null ? "" : `background:color-mix(in oklab,#F5A623 ${clamp(Math.round((v - 25) / 65 * 100))}%,#8FA0C8)`;
    h += `<i style="${bg}" class="${i === exp ? "exp" : ""} ${i === S.age && !S.dead ? "now" : ""}" title="${i}세"></i>`;
  }
  el.innerHTML = h;
}

// ---------- 화면 그리기 ----------
function show(id) { ["setup", "certS", "play", "end"].forEach(x => $(x).classList.toggle("hidden", x !== id)); }
function renderSetup() {
  $("gBtns").innerHTML = [["남자아이", 0], ["여자아이", 1]].map(([t, g]) => `<button class="btn gbtn" data-g="${g}" aria-pressed="${setup.g === g}"><svg viewBox="-2 -3 20 29" shape-rendering="crispEdges">${pxSvg(personPx(cfg.preview(g), 10), 0, 0)}</svg><b>${t}</b></button>`).join("");
  const past = loadPast();
  $("past").classList.toggle("hidden", !past.length);
  $("past").innerHTML = `<h2>지난 인생들</h2><ol>${past.map(p => `<li><span>${p.g ? "👧" : "👦"}</span><b>${esc(p.name)}</b><span>${esc(p.info)}</span><span>${p.y0}~${p.y1} · ${p.age}세</span></li>`).join("")}</ol>`;
}
function renderCert() {
  const rows = cfg.cert(S);
  $("certBox").innerHTML = `<h2>${cfg.certTitle}</h2><p class="no">${S.year}년 · ${cfg.eraOf(S.year)}</p><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
  <p class="rand-note">${cfg.certNote}</p>
  <div class="years"><button class="btn go" id="startLife">삶을 시작하기</button></div>`;
  $("startLife").onclick = () => { S.started = true; running = true; show("play"); lastLogN = -1; render(); schedule(); window.scrollTo(0, 0); };
}
function renderClock() {
  $("playBtn").textContent = running ? "⏸ 멈춤" : "▶ 흐르기";
  $("stepBtn").disabled = busy || running;
  $("spd").innerHTML = SPEEDS.map(v => `<button type="button" data-s="${v}" aria-pressed="${v === speed}">${v}배</button>`).join("");
  $("spdNote").textContent = `1년 ≈ ${+(36 / speed).toFixed(2)}초 · 중요한 결정이 오면 시간이 멈춰요`;
}
// 할 일을 복사본에서 여러 번 미리 해 보고, 능력치가 얼마나 바뀌는지 범위를 보여 줘요
const gainCache = {};
function gainTxt(x) {
  const key = x.id + ":" + S.age + ":" + STATS.map(([k]) => S[k]).join(",");
  if (gainCache[key] != null) return gainCache[key];
  const keep = S, qn = Q.length, out = {};
  try {
    for (let i = 0; i < 30; i++) {
      S = structuredClone(keep); x.f(S);
      for (const [k] of STATS) { const d = S[k] - keep[k], o = out[k] ||= [d, d]; o[0] = Math.min(o[0], d); o[1] = Math.max(o[1], d); }
    }
  } catch (e) {} finally { S = keep; Q.length = qn; }
  const f = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v);
  return gainCache[key] = STATS.filter(([k]) => out[k] && (out[k][0] || out[k][1])).map(([k, n]) => { const [a, b] = out[k]; return `${n} ${a === b ? f(a) : f(a) + "~" + f(b)}`; }).join(" · ");
}
function render() {
  if (!S) return;
  $("scene").innerHTML = scene();
  if (S.hit) { S.hit = false; const st = $("scene").parentNode; st.classList.remove("hit"); void st.offsetWidth; st.classList.add("hit"); }
  $("nm").textContent = S.name;
  $("stg").textContent = cfg.stage(S);
  $("ageT").textContent = `${S.age}세`;
  $("monT").textContent = `${S.year}년 ${S.m + 1}월`;
  $("tNm").innerHTML = `${esc(S.name)}<small>${$("stg")?.textContent || ""}</small>`; $("tAge").innerHTML = `${S.age}세<small>${S.year}년 ${S.m + 1}월 · ${SEA_T(S.m + 1)}</small>`;
  $("eraT").textContent = cfg.eraOf(S.year);
  $("chips").innerHTML = `<button type="button" class="chip info" data-info="per">${S.per} 성격 ⓘ</button><button type="button" class="chip info" data-info="tal">🎁 ${LTAL(S.tal).n} ⓘ</button>` + cfg.chips(S).filter(Boolean).map(c => typeof c === "string" ? `<span class="chip">${c}</span>` : `<span class="chip ${c.cls || ""}">${c.t}</span>`).join("");
  $("miniSt").innerHTML = `${STATS.map(([k, n]) => `<div><span>${n}<em style="font-style:normal">${S[k]}</em></span><i><b style="width:${S[k]}%;background:var(--${k})"></b></i></div>`).join("")}`; $("stats").innerHTML = STATS.map(([k, n]) => `<div class="stat"><label>${n} <b>${S[k]}</b></label><div class="bar"><i style="width:${S[k]}%;background:var(--${k})"></i></div></div>`).join("");
  $("fam").innerHTML = S.fam.map(f => `<span class="${f.alive ? "" : "gone"}">${f.rel} ${f.alive ? f.age + "세" : "(떠나심)"}${f.job && f.alive ? " · " + f.job : ""}</span>`).join("")
    + (S.sibs ? `<span>형제자매 ${S.sibs}명</span>` : "")
    + (S.partner ? `<span class="${S.partner.alive ? "" : "gone"}">${cfg.spouseWord(S)} ${S.partner.name} ${S.partner.alive ? S.partner.age + "세" : "(떠남)"}</span>` : "")
    + S.kids.map(k => `<span class="${k.alive ? "" : "gone"}">${k.g ? "딸" : "아들"} ${k.name} ${k.alive ? k.age + "세" : "(떠남)"}</span>`).join("");
  renderAssets();
  const acts = curActs();
  $("actT").textContent = S.age <= 2 ? "아기는 무엇을 하며 자랄까요?" : "올해 무엇에 힘쓸까요?";
  $("acts").innerHTML = acts.map(x => `<button class="btn act" data-a="${x.id}" aria-pressed="${S.act === x.id}"><span class="ic">${x.ic}</span><span>${x.t}</span><small>${x.sub}</small>${(() => { const g = gainTxt(x); return g ? `<small class="gain">${g}</small>` : ""; })()}</button>`).join("");
  const life = cfg.life.filter(x => x.ok(S));
  $("life").innerHTML = life.map(x => `<button class="btn" data-l="${x.id}" ${S.big || busy ? "disabled" : ""}>${x.t(S)}</button>`).join("");
  if (!$("hint").dataset.keep) $("hint").textContent = S.big ? "올해 큰 결정은 이미 했어요." : (S.act ? "고른 일은 바꿀 때까지 해마다 계속해요." : "할 일을 고르지 않으면 그냥 평범한 한 해를 보내요.");
  $("hint").dataset.keep = "";
  renderClock();
  lmap($("lmap"));
  const ol = $("hist");
  if (S.log.length !== lastLogN || !ol.children.length) {
    const L = S.log.slice().reverse();
    ol.innerHTML = L.map(e => `<li class="${e.big ? "big-ev" : ""} ${e.bad ? "bad" : ""} ${e.quiet ? "quiet" : ""} ${e.fact ? "fact" : ""} ${e.n >= lastLogN && lastLogN >= 0 ? "new" : ""}"><span class="a">${e.a}세<small>${e.y}</small></span><span class="t"></span></li>`).join("");
    L.forEach((e, i) => ol.children[i].lastChild.textContent = e.t);
    lastLogN = S.log.length;
  }
}

// ---------- 끝 ----------
function die() {
  S.dead = true; busy = false; clearTimeout(tId);
  S.cause = cfg.deathCause(S);
  log(`${S.name}, ${S.year}년 ${S.age}세에 삶을 마쳤어요. ${S.cause}`, true);
  const past = loadPast();
  past.unshift({ name: S.name, g: S.g, age: S.age, y0: S.birthYear, y1: S.year, info: cfg.pastInfo(S) });
  try { localStorage.setItem(cfg.key + "-past", JSON.stringify(past.slice(0, 8))); } catch {}
  renderEnd();
}
function renderEnd() {
  $("scene2").innerHTML = nightScene();
  lmap($("lmap2"));
  $("endT").textContent = `${S.name}의 ${S.age}년 (${S.birthYear}~${S.year})`;
  $("endC").textContent = `${cfg.endTitle(S)} · ${S.cause}`;
  const avg = S.yrs ? Math.round(S.joySum / S.yrs) : 0;
  $("sum").innerHTML = `<div>살았던 해<b>${S.age}년</b></div><div>평균 행복<b>${avg}</b></div><div>${netWorth() < 0 ? "남은 빚" : "남긴 재산" + (AS().length ? " (자산 포함)" : "")}<b style="font-size:1.05rem;line-height:1.9">${cfg.money(netWorth())}</b></div>`;
  $("achs").innerHTML = S.ach.length ? S.ach.map(id => `<span>${cfg.ach[id][0]} ${cfg.ach[id][1]}</span>`).join("") : `<span>조용하고 평범한 삶</span>`;
  const ol = $("hist2");
  ol.innerHTML = S.log.map(e => `<li class="${e.big ? "big-ev" : ""} ${e.bad ? "bad" : ""} ${e.quiet ? "quiet" : ""} ${e.fact ? "fact" : ""}"><span class="a">${e.a}세<small>${e.y}</small></span><span class="t"></span></li>`).join("");
  S.log.forEach((e, i) => ol.children[i].lastChild.textContent = e.t);
  show("end"); window.scrollTo(0, 0);
}
function loadPast() { try { return JSON.parse(localStorage.getItem(cfg.key + "-past")) || []; } catch { return []; } }

// ---------- 시간 ----------
function schedule() {
  clearTimeout(tId);
  const f = $("yrFill"), m = S ? S.m : 0;
  f.style.transition = "none"; f.style.width = (m / 12 * 100) + "%";
  if (!running || !S || S.dead) return;
  const ms = MONTH_MS / speed;
  void f.offsetWidth;
  f.style.transition = `width ${ms}ms linear`; f.style.width = ((m + 1) / 12 * 100) + "%";
  tId = setTimeout(tick, ms);
}
function tick() {
  if (!running || !S || S.dead || busy || $("dlg").open) return;
  busy = true;
  monthStep(() => { busy = false; schedule(); });
}

// ---------- 시작 ----------
function start(c) {
  cfg = c;
  const st = document.createElement("style"); st.textContent = css(cfg.theme); document.head.appendChild(st);
  $("app").innerHTML = markup();
  $("gBtns").onclick = e => { const b = e.target.closest("[data-g]"); if (!b) return; setup.g = +b.dataset.g; renderSetup(); };
  $("bornBtn").onclick = () => { born(setup.g); busy = false; running = false; renderCert(); show("certS"); window.scrollTo(0, 0); };
  $("againBtn").onclick = () => { S = null; renderSetup(); show("setup"); window.scrollTo(0, 0); };
  $("slist").onclick = e => { const b = e.target.closest("[data-sp]"); if (b) doSpend(b.dataset.sp); };
  $("alist").onclick = e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.buy) buyAsset(b.dataset.buy); else if (b.dataset.sell) sellAsset(b.dataset.sell); };
  $("acts").onclick = e => { const b = e.target.closest("[data-a]"); if (!b) return; S.act = S.act === b.dataset.a ? null : b.dataset.a; render(); };
  $("life").onclick = e => {
    const b = e.target.closest("[data-l]"); if (!b || S.big || busy) return;
    const it = cfg.life.find(x => x.id === b.dataset.l);
    const r = it.go(S);
    if (typeof r === "string") { $("hint").dataset.keep = "1"; $("hint").textContent = r; render(); return; }
    runQ(() => render());
  };
  $("playBtn").onclick = () => { running = !running; renderClock(); schedule(); };
  $("stepBtn").onclick = () => {
    if (busy || running || S.dead) return;
    busy = true;
    const go = () => monthStep(() => { if (S.m === 0) { busy = false; render(); schedule(); } else go(); });
    go();
  };
  $("spd").onclick = e => { const b = e.target.closest("[data-s]"); if (!b) return; speed = +b.dataset.s; renderClock(); schedule(); };
  $("dlg").addEventListener("cancel", e => e.preventDefault());
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-info]"); if (!b || !S) return;
    if (b.dataset.info === "per") { const p = LPER(S.per); $("iT").textContent = `${p[0]} 성격`; $("iP").textContent = `${p[2]}\n\n성격은 살면서 고르는 선택에 따라 바뀔 수 있어요. 도전을 자주 하면 용감해지고, 사람을 챙기면 다정해져요.`; }
    else { const t = LTAL(S.tal); $("iT").textContent = `🎁 타고난 재능: ${t.n}`; $("iP").textContent = `${t.d}\n\n재능은 태어날 때 정해지고 평생 바뀌지 않아요.`; }
    $("infoDlg").showModal();
  });
  $("iOk").onclick = () => $("infoDlg").close();
  $("dlg").addEventListener("close", () => { if (!busy) setTimeout(() => { if (!$("dlg").open && !busy) schedule(); }, 0); });
  window.claude?.hot?.snapshot?.(() => ({ setup, S }));
  const boot = d => {
    if (d && d.setup) setup = d.setup;
    renderSetup();
    if (d && d.S && Array.isArray(d.S.log)) { S = d.S; if (S.dead) renderEnd(); else { show("play"); running = true; render(); schedule(); } }
    else show("setup");
  };
  window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
}

window.LH = {
  start, R, pick, chance, clamp, wpick, j, ro, fx, log, give, ask, once: id => once(id), addKid, alive, shade,
  get S() { return S; }
};
})();
