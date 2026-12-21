// 틀린 문제 피드백 창: 정답과 까닭을 알려 주고, ✕·닫기·Esc·바깥 누르기로 닫아요.
// HamFB.wrong({ q: "문제", given: "내 답", answer: "정답", why: "까닭(줄바꿈 가능)" })
// HamFB.off(true)로 끌 수 있어요(설정은 기기에 저장). 창이 떠 있어도 게임은 그대로 흘러가요.
window.HamFB = (() => {
  let box = null, timer = null, last = null;
  const KEY = "ham-fb-off";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function css() {
    if (document.getElementById("hamfb-css")) return;
    const st = document.createElement("style");
    st.id = "hamfb-css";
    st.textContent = `
.hamfb{position:fixed;inset:0;z-index:9999;display:flex;align-items:flex-end;justify-content:center;padding:16px;background:rgb(20 16 40 / .28);animation:hamfbIn .18s ease-out}
.hamfb .card{position:relative;width:min(520px,100%);max-height:80vh;overflow:auto;background:#fffdf8;color:#2b2340;border-radius:22px;padding:18px 20px 16px;box-shadow:0 18px 50px rgb(0 0 0 / .3);border:3px solid #ff8a7a;font:17px/1.55 "Gowun Dodum",system-ui,sans-serif;text-align:left;word-break:keep-all}
.hamfb h3{margin:0 40px 8px 0;font:24px/1.2 Jua,"Gowun Dodum",system-ui,sans-serif;color:#d6455a}
.hamfb .q{margin:0 0 8px;color:#5b5370}
.hamfb dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0 0 8px}
.hamfb dt{color:#6b6382}
.hamfb dd{margin:0;font:20px/1.3 Jua,"Gowun Dodum",sans-serif}
.hamfb dd.ans{color:#1f8a5c}
.hamfb dd.my{color:#c2414f;text-decoration:line-through;text-decoration-thickness:2px}
.hamfb .why{margin:8px 0 0;padding:10px 12px;border-radius:14px;background:#fff1d6;white-space:pre-line}
.hamfb .x{position:absolute;top:10px;right:10px;width:44px;height:44px;border-radius:50%;border:2px solid #efdcae;background:#fff;color:#2b2340;font:22px/1 system-ui;cursor:pointer}
.hamfb .row{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:12px;flex-wrap:wrap}
.hamfb .row label{font-size:14px;color:#6b6382;display:flex;gap:6px;align-items:center}
.hamfb .ok{min-height:44px;padding:8px 22px;border-radius:14px;border:0;background:#ff6b4a;color:#fff;font:19px Jua,"Gowun Dodum",sans-serif;cursor:pointer}
.hamfb button:focus-visible{outline:3px solid #ff6b4a;outline-offset:2px}
@media (prefers-color-scheme:dark){.hamfb .card{background:#2a2640;color:#f4f0ff;border-color:#ff8a7a}.hamfb .q,.hamfb dt,.hamfb .row label{color:#bcb5d6}.hamfb .why{background:#3a3354}.hamfb .x{background:#2a2640;color:#f4f0ff;border-color:#40395e}.hamfb dd.ans{color:#5fd6a0}.hamfb dd.my{color:#ff8a95}}
@keyframes hamfbIn{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.hamfb{animation:none}}`;
    document.head.appendChild(st);
  }
  function close() {
    clearTimeout(timer);
    if (box) { box.remove(); box = null; }
    document.removeEventListener("keydown", onKey, true);
    if (last && document.contains(last)) try { last.focus({ preventScroll: true }); } catch (e) {}
  }
  function onKey(e) { if (e.key === "Escape") { e.stopPropagation(); close(); } }
  function wrong(o = {}) {
    try { if (localStorage.getItem(KEY) === "1") return; } catch (e) {}
    css(); close();
    last = document.activeElement;
    box = document.createElement("div");
    box.className = "hamfb";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "false");
    box.setAttribute("aria-label", "틀린 문제 풀이");
    const has = v => v !== undefined && v !== null && String(v) !== "";
    box.innerHTML = `<div class="card">
      <button class="x" type="button" aria-label="창 닫기">✕</button>
      <h3>${esc(o.title || "아쉬워요! 이렇게 풀어요")}</h3>
      ${has(o.q) ? `<p class="q">${esc(o.q)}</p>` : ""}
      <dl>${has(o.given) ? `<dt>내 답</dt><dd class="my">${esc(o.given)}</dd>` : ""}${has(o.answer) ? `<dt>정답</dt><dd class="ans">${esc(o.answer)}</dd>` : ""}</dl>
      ${has(o.why) ? `<p class="why">${esc(o.why)}</p>` : ""}
      <div class="row"><label><input type="checkbox" class="off"> 이 기기에서 풀이 창 그만 보기</label><button class="ok" type="button">닫기</button></div>
    </div>`;
    box.addEventListener("click", e => {
      if (e.target === box || e.target.closest(".x,.ok")) close();
    });
    box.querySelector(".off").onchange = e => { try { localStorage.setItem(KEY, e.target.checked ? "1" : "0"); } catch (x) {} };
    document.body.appendChild(box);
    document.addEventListener("keydown", onKey, true);
    // 시간 제한 게임에서는 o.ms 뒤에 저절로 닫혀요
    if (o.ms) timer = setTimeout(close, o.ms);
  }
  // 여러 문제를 한꺼번에: 끝난 뒤 '틀린 문제 돌아보기'
  function review(items, title) {
    if (!items || !items.length) return;
    css(); close();
    last = document.activeElement;
    box = document.createElement("div");
    box.className = "hamfb";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "틀린 문제 돌아보기");
    box.innerHTML = `<div class="card"><button class="x" type="button" aria-label="창 닫기">✕</button>
      <h3>${esc(title || `틀린 문제 돌아보기 (${items.length}개)`)}</h3>
      ${items.map(o => `<div style="border-top:2px dashed #efdcae;padding:8px 0">
        ${o.q ? `<p class="q" style="margin:0 0 4px">${esc(o.q)}</p>` : ""}
        <dl style="margin:0">${o.given !== undefined && o.given !== "" ? `<dt>내 답</dt><dd class="my">${esc(o.given)}</dd>` : ""}<dt>정답</dt><dd class="ans">${esc(o.answer)}</dd></dl>
        ${o.why ? `<p class="why">${esc(o.why)}</p>` : ""}</div>`).join("")}
      <div class="row"><span></span><button class="ok" type="button">닫기</button></div></div>`;
    box.addEventListener("click", e => { if (e.target === box || e.target.closest(".x,.ok")) close(); });
    document.body.appendChild(box);
    document.addEventListener("keydown", onKey, true);
    setTimeout(() => { const b = box && box.querySelector(".ok"); b && b.focus({ preventScroll: true }); }, 30);
  }

  // 사칙연산 풀이 글: "37 + 48", "52 − 17", "6 × 7", "56 ÷ 8" 같은 식
  function explain(q, ans) {
    const t = String(q).replace(/<[^>]+>/g, "").replace(/[=?\s]+$/g, "").replace(/−/g, "-").replace(/\s+/g, " ").trim();
    let m = t.match(/^(\d+) ([+\-×x*÷/]) (\d+)$/);
    if (!m) return `${t} = ${ans}`;
    const a = +m[1], op = m[2], b = +m[3];
    if (op === "+") {
      if (a < 10 && b < 10) return `${a}에서 ${b}만큼 이어 세면 ${a + b}이에요.` + (a + b >= 10 ? `\n10을 먼저 만들어요: ${a} + ${10 - a} = 10, 남은 ${b - (10 - a)}까지 더해 ${a + b}.` : "");
      const steps = []; let carry = 0, k = 0, x = a, y = b;
      const nm = ["일", "십", "백", "천", "만"];
      while (x || y || carry) { const s1 = x % 10 + y % 10 + carry; steps.push(`${nm[k] || ""}의 자리: ${x % 10} + ${y % 10}${carry ? " + 1(받아올림)" : ""} = ${s1}${s1 >= 10 ? ` → ${s1 % 10} 쓰고 1 올려요` : ""}`); carry = s1 >= 10 ? 1 : 0; x = Math.floor(x / 10); y = Math.floor(y / 10); k++; }
      return steps.join("\n") + `\n그래서 ${a} + ${b} = ${a + b}`;
    }
    if (op === "-") {
      if (a <= 20 && b < 10) return `${a}에서 ${b}만큼 거꾸로 세면 ${a - b}이에요.\n확인: ${a - b} + ${b} = ${a}`;
      const steps = []; let borrow = 0, k = 0, x = a, y = b;
      const nm = ["일", "십", "백", "천", "만"];
      while (x) {
        const top = x % 10, e = y % 10; let d = top - borrow, nb = 0, note = "";
        if (borrow) note = `아래 자리에 1을 빌려줘서 ${top} → ${d < 0 ? "0이 모자라" : d}. `;
        if (d < e) { d += 10; nb = 1; note += `${d - 10 < 0 ? "윗자리에서 10을 빌려 와 " + d : "10을 빌려 와 " + d}. `; }
        if (x >= 10 || d - e || k === 0) steps.push(`${nm[k] || ""}의 자리: ${note}${d} − ${e} = ${d - e}`);
        borrow = nb; x = Math.floor(x / 10); y = Math.floor(y / 10); k++;
      }
      return steps.join("\n") + `\n확인: ${a - b} + ${b} = ${a}`;
    }
    if (op === "×" || op === "x" || op === "*") {
      if (a <= 10 && b <= 10) return `${a} × ${b}는 ${a}씩 ${b}번 더한 것: ${Array(Math.min(b, 10)).fill(a).join(" + ")} = ${a * b}`;
      return `${a} × ${b}: 자리마다 곱해서 더해요.\n${String(b).split("").reverse().map((d, i) => `${a} × ${d}${"0".repeat(i)} = ${a * (+d) * 10 ** i}`).join("\n")}\n모두 더하면 ${a * b}`;
    }
    if (op === "÷" || op === "/") {
      const qn = Math.floor(a / b), r = a - qn * b;
      return `${b} × ${qn} = ${b * qn}${r ? `, 나머지 ${r}` : ""}\n그래서 ${a} ÷ ${b} = ${qn}${r ? ` … ${r}` : ""}\n확인: ${b} × ${qn}${r ? ` + ${r}` : ""} = ${a}`;
    }
    return `${t} = ${ans}`;
  }

  // 분수 HTML(<span class="frac"><span>3</span><span>4</span></span>)을 "3/4" 글자로
  function txt(h) {
    return String(h ?? "").replace(/<span class="mixed">(\d+)/g, "$1 ").replace(/<span class="frac"><span>([^<]*)<\/span><span>([^<]*)<\/span><\/span>/g, "$1/$2").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  }

  // 게임 화면의 피드백 칸(예: #fb)을 지켜보다가 '틀림'이 나오면 그 풀이를 창으로 띄워요.
  // <script src="../common/feedback.js" data-watch="#fb" data-q="#q"></script>
  const BAD = /아쉬워|틀렸|틀려|시간 초과|시간이 다 됐|아니에요|땡|오답|다시 생각/;
  function watch(sel, qsel) {
    let lastSig = "";
    const check = () => {
      const el = document.querySelector(sel);
      if (!el || el.closest(".hamfb")) return;
      const text = (el.innerText || el.textContent || "").trim();
      const bad = text && (el.matches(".no,.bad,.wrong") || el.querySelector(".no,.bad") || /var\(--no\)|var\(--bad\)/.test(el.innerHTML) || BAD.test(text.slice(0, 40)));
      const sig = bad ? text : "";
      if (sig === lastSig) return;
      lastSig = sig;
      if (!bad) return;
      const qEl = qsel && document.querySelector(qsel);
      const lines = text.split(/\n+/).map(x => x.trim()).filter(Boolean);
      wrong({ title: lines[0].length <= 40 ? lines[0] : "아쉬워요! 이렇게 풀어요", q: qEl ? (qEl.innerText || "").trim().slice(0, 120) : "", why: (lines[0].length <= 40 ? lines.slice(1) : lines).join("\n") || "정답을 확인하고 다음 문제에 도전해요!" });
    };
    let t = null;
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(check, 60); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class"] });
  }
  try {
    const me = document.currentScript;
    if (me && me.dataset.watch) { const go = () => watch(me.dataset.watch, me.dataset.q); document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", go) : go(); }
  } catch (e) {}

  return { wrong, review, explain, txt, watch, close, off(v) { try { localStorage.setItem(KEY, v ? "1" : "0"); } catch (e) {} }, get open() { return !!box; } };
})();
