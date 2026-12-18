// 모든 게임이 함께 쓰는 화면 도우미
// 1) 화면 내용 가운데 정렬  2) '다음' 단추는 오른쪽  3) '몇 문제?'에 직접 입력  4) 영어 읽기는 원어민 목소리로
(() => {
  const css = `
main{text-align:center}
main :is(.row,.ctl,.nextRow,.next,.nudge,.choices,.opts,.btns){justify-content:center}
main :is(ul,ol){text-align:left}
main .lab{text-align:center}
main :is(input,textarea){text-align:inherit}
.ux-ctl{display:flex!important;flex-wrap:wrap;align-items:center;justify-content:center!important;gap:10px}
.ux-ctl>:is(#nextBtn,#goNext),.ux-next>:is(#nextBtn,#goNext){margin-left:auto!important;margin-right:0!important}
.ux-next{display:flex;justify-content:flex-end;margin-top:10px}
.ux-next:has(>#nextBtn[hidden]){display:none}
.ux-cust{display:inline-flex;align-items:center;gap:6px;padding:4px 10px 4px 14px;border-radius:14px;border:2px dashed currentColor;opacity:.75;font:inherit;cursor:text;min-height:44px}
.ux-cust.on{opacity:1;border-style:solid;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 18%,transparent)}
.ux-cust input{width:3.2em;font:inherit;font-size:18px;text-align:center!important;padding:4px 2px;border-radius:10px;border:1px solid color-mix(in srgb,currentColor 35%,transparent);background:transparent;color:inherit}
.ux-cust span{white-space:nowrap}
`;
  const st = document.createElement("style");
  st.textContent = css;
  document.head.append(st);

  // ── '다음' 단추를 오른쪽으로 ──
  function placeNext() {
    for (const id of ["nextBtn", "goNext"]) {
      const b = document.getElementById(id);
      if (!b || b.dataset.ux) continue;
      b.dataset.ux = 1;
      const p = b.parentElement;
      if (p.classList.contains("ux-next")) continue;
      const kids = [...p.children];
      if (p.tagName !== "SECTION" && p.tagName !== "MAIN" && kids.every(k => k.tagName === "BUTTON")) p.classList.add("ux-ctl");
      else { const w = document.createElement("div"); w.className = "ux-next"; p.insertBefore(w, b); w.append(b); }
    }
  }

  // ── '몇 문제?' 직접 입력 ──
  const store = {};
  const unitOf = t => (t.match(/몇\s*([가-힣]+)/) || [])[1] || "문제";
  function decorate(box, lab) {
    const key = box.id;
    if (box.querySelector(".ux-cust")) return;
    const btns = [...box.querySelectorAll("button:not(.ux-hb)")];
    if (!btns.length) return;
    const unit = unitOf(lab.textContent);
    const hb = document.createElement("button");
    hb.type = "button"; hb.hidden = true; hb.className = "ux-hb";
    const lb = document.createElement("label");
    lb.className = "ux-cust";
    lb.innerHTML = `<span>직접</span><input type="number" min="1" max="30" inputmode="numeric" aria-label="직접 입력 (1~30)"><span>${unit}</span>`;
    const inp = lb.querySelector("input");
    const pressed = btns.some(b => b.getAttribute("aria-pressed") === "true");
    if (store[key] && !pressed) { inp.value = store[key]; lb.classList.add("on"); }
    const commit = () => {
      let n = Math.round(+inp.value);
      if (!n) return;
      n = Math.max(1, Math.min(30, n));
      store[key] = n;
      hb.dataset.v = n;
      hb.click();
    };
    inp.addEventListener("change", commit);
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); inp.blur(); } });
    box.append(lb, hb);
    // 남이 고른 단추를 누르면 직접 입력 표시를 끈다
    btns.forEach(b => b.addEventListener("click", () => { delete store[key]; }));
  }
  function setupCustom() {
    document.querySelectorAll("#setup .lab").forEach(lab => {
      const t = lab.textContent;
      if (!/몇/.test(t) || /빙고|꺾/.test(t)) return;
      const box = lab.nextElementSibling;
      if (!box || !box.id) return;
      decorate(box, lab);
      if (!box.dataset.uxObs) {
        box.dataset.uxObs = 1;
        new MutationObserver(() => decorate(box, lab)).observe(box, { childList: true });
      }
    });
  }

  // ── 영어 읽기: 원어민 목소리 고르기 ──
  const synth = window.speechSynthesis;
  if (synth) {
    let best = null;
    const score = v => {
      if (!/^en[-_]/i.test(v.lang)) return -1;
      let s = 0; const n = v.name;
      if (/en[-_]US/i.test(v.lang)) s += 3; else if (/en[-_](GB|AU|CA|IE|NZ)/i.test(v.lang)) s += 1;
      if (/natural|neural|online|enhanced|premium/i.test(n)) s += 6;
      if (/Google US English|Google UK English/i.test(n)) s += 5;
      if (/Samantha|Ava|Allison|Susan|Zoe|Aria|Jenny|Guy|Emma|Michelle|Ana|Libby|Sonia|Karen|Daniel|Moira/i.test(n)) s += 4;
      if (/Fred|Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Kathy|Princess|Grandma|Grandpa|Rocko|Shelley|Sandy|Flo|Eddy|Reed/i.test(n)) s -= 8;
      if (!v.localService) s += 1;
      return s;
    };
    const pick = () => { const vs = synth.getVoices(); let b = null, bs = -1; for (const v of vs) { const s = score(v); if (s > bs) bs = s, b = v; } best = bs >= 0 ? b : null; };
    pick();
    try { synth.addEventListener("voiceschanged", pick); } catch (e) {}
    const speak = synth.speak.bind(synth);
    synth.speak = u => {
      try {
        if (/^en/i.test(u.lang || "") || (u.voice && /^en/i.test(u.voice.lang))) {
          if (!best) pick();
          if (best) { u.voice = best; u.lang = best.lang; }
          u.rate = Math.max(.75, Math.min(u.rate || 1, .9));
          u.pitch = 1;
        }
      } catch (e) {}
      speak(u);
    };
  }

  const run = () => { placeNext(); setupCustom(); };
  run();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  window.addEventListener("load", run);
  setTimeout(run, 300);
  let qd = 0;
  new MutationObserver(() => { if (qd) return; qd = requestAnimationFrame(() => { qd = 0; placeNext(); }); }).observe(document.body, { childList: true, subtree: true });
})();
