/* 모둠 모드에서 한 모둠에 나온 문제가 다른 모둠에 다시 나오지 않게 돕는 도구
   - HamUniq.deck(pool, n, total): 문제 목록을 섞어 total개를 뽑는다. 문제가 모자라 되풀이될 때는
     같은 모둠(k % n이 같은 차례)에게만 다시 나오도록 목록 길이를 모둠 수의 배수로 맞춘다.
   - HamUniq.pick(G, make, key): 새로 만든 문제가 이미 나온 문제와 같으면 다시 만든다.
     정말 모자라면 그 모둠이 전에 본 문제까지만 허용한다. */
(function () {
  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function deck(pool, n, total, keepOrder) {
    const base = keepOrder ? pool.slice() : shuffle(pool.slice());
    n = Math.max(1, n | 0);
    const L = base.length >= n ? base.length - base.length % n : base.length;
    const b = base.slice(0, L), out = [];
    if (!b.length) return out;
    for (let k = 0; k < total; k++) out.push(b[k % b.length]);
    return out;
  }
  const defKey = q => JSON.stringify(q, (k, v) => (k === "opts" || k === "optsFor" || typeof v === "function") ? undefined : v);
  function pick(G, make, key, team) {
    key = key || defKey;
    const seen = G.__seen || (G.__seen = new Map());
    const me = team != null ? team : (G.tm && G.tm.length ? G.k % G.tm.length : 0);
    let q, k, best = null;
    for (let t = 0; t < 120; t++) {
      q = make(); k = key(q);
      if (!seen.has(k)) { best = null; break; }
      if (!best && seen.get(k) === me) best = [q, k];
    }
    if (seen.has(k) && best) [q, k] = best;
    seen.set(k, seen.has(k) ? seen.get(k) : me);
    return q;
  }
  // 이미 섞인 순서 목록을 모둠 수의 배수 길이로 자른다 (order[k % 길이] 방식 게임용)
  const trim = (order, n) => { n = Math.max(1, n | 0); return order.length >= n ? order.slice(0, order.length - order.length % n) : order; };
  // 이미 만든 덱을 고친다: 처음 나온 차례를 지키고, 되풀이는 같은 모둠 차례에만 오게 한다
  function fix(dk, n, key) {
    key = key || (x => typeof x === "object" ? JSON.stringify(x) : String(x));
    const seen = new Set(), U = [];
    for (const x of dk) { const k = key(x); if (!seen.has(k)) { seen.add(k); U.push(x); } }
    if (U.length >= dk.length) return dk;
    const b = trim(U, n);
    return dk.map((_, k) => b[k % b.length]);
  }
  window.HamUniq = { deck, pick, trim, fix, key: defKey };
})();
