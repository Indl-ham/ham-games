// 시각화: 의미 지도(원형)와 순위 흐름 그래프. 모두 SVG로 직접 그린다.
import { tierOf, formatRank, TIERS } from "./tiers.js";

const NS = "http://www.w3.org/2000/svg";
const MAX_RANK = 10_000;

function el(tag, attrs = {}, parent) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.append(node);
  return node;
}

/* ================= 의미 지도 =================
 * 정답(?)이 가운데. 중심과의 거리는 순위의 세제곱근에 비례하고(제곱근은 10~100위 영역이 너무 좁아 바꿈),
 * 각도는 단어마다 고정된 값(글자로 만든 해시)이라 같은 단어는 늘 같은 방향에 놓인다.
 * 지도에는 순위 숫자를 쓰지 않는다 — 가까움은 위치와 색으로만 보여 준다.
 */
const C = 100; // viewBox 0..200 의 중심
const R0 = 10; // 정답 원 바깥 (1위가 놓이는 거리)
const R = 86; // 1만 위가 놓이는 거리
const R_COLD = 94; // 1만 위 밖

export function mapRadius(rank) {
  if (rank === 0) return 0;
  if (!Number.isFinite(rank) || rank > MAX_RANK) return R_COLD;
  return R0 + (R - R0) * Math.cbrt(rank / MAX_RANK);
}

/** 단어 → 0..2π 고정 각도 (FNV-1a 해시) */
export function wordAngle(word) {
  let h = 0x811c9dc5;
  for (const ch of word) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) / 0x1_0000_0000) * Math.PI * 2;
}

/**
 * @param {SVGSVGElement} svg
 * @param {{ guesses: Array<{word:string, rank:number, order:number}>, latest: object|null,
 *           selected: string|null, answer: string|null, onSelect: (word:string)=>void }} opts
 */
export function renderMap(svg, { guesses, latest, selected, answer, onSelect }) {
  svg.replaceChildren();
  svg.setAttribute("viewBox", "0 0 200 200");

  // 단계별 영역: 바깥(1만 위 안)부터 안쪽(10위 안)으로 겹쳐 칠한다
  const zones = el("g", { class: "zones" }, svg);
  for (const t of [...TIERS].reverse()) {
    if (!Number.isFinite(t.max)) continue;
    el("circle", { cx: C, cy: C, r: mapRadius(t.max), class: `zone tier-${t.key}` }, zones);
  }

  // 정답 자리
  const center = el("g", { class: answer ? "center solved" : "center" }, svg);
  el("circle", { cx: C, cy: C, r: 7.5 }, center);
  const q = el("text", { x: C, y: C, class: "center-text" }, center);
  q.textContent = answer ? "★" : "?";

  // 점: 나쁜 순위부터 그려서 좋은 순위가 위에 오게
  const sorted = [...guesses].sort((a, b) => b.rank - a.rank);
  const best = new Set(
    [...guesses].sort((a, b) => a.rank - b.rank).slice(0, 3).map((g) => g.word),
  );
  const dots = el("g", { class: "dots" }, svg);
  const labels = el("g", { class: "labels" }, svg);

  const labelQueue = [];
  const dotBoxes = []; // 이름표가 다른 점을 덮지 않게
  const hover = el("g", { class: "labels hover" }, svg);
  for (const g of sorted) {
    if (g.rank === 0) continue; // 정답은 가운데 ★로 표시
    const isLatest = latest && g.word === latest.word;
    const isSelected = g.word === selected;
    let x = C;
    let y = C;
    if (g.rank !== 0) {
      const a = wordAngle(g.word);
      const r = mapRadius(g.rank);
      x = C + r * Math.cos(a);
      y = C + r * Math.sin(a);
    }
    const dot = el("g", {
      class: `dot tier-${tierOf(g.rank).key}${isLatest ? " latest" : ""}${isSelected ? " selected" : ""}`,
      tabindex: "-1",
    }, dots);
    // 눌러 고르기 쉽게 점보다 큰 투명 영역
    el("circle", { cx: x, cy: y, r: 9, class: "hit" }, dot);
    el("circle", { cx: x, cy: y, r: isLatest || isSelected ? 5 : 4, class: "mark" }, dot);
    el("title", {}, dot).textContent = g.word;
    dot.addEventListener("click", () => onSelect?.(g.word));
    dotBoxes.push({ word: g.word, x1: x - 4.5, x2: x + 4.5, y1: y - 4.5, y2: y + 4.5 });
    // 이름표가 없는 점은 마우스를 올렸을 때만 이름을 보여 준다
    dot.addEventListener("mouseenter", () => {
      if (labels.querySelector(`[data-w="${CSS.escape(g.word)}"]`)) return;
      const right = x < C + 40;
      const t = el("text", { x: x + (right ? 7 : -7), y, class: "label strong", "text-anchor": right ? "start" : "end" }, hover);
      t.textContent = g.word;
    });
    dot.addEventListener("mouseleave", () => hover.replaceChildren());

    if (g.rank !== 0 && (isLatest || isSelected || best.has(g.word))) {
      const priority = isSelected ? 0 : isLatest ? 1 : 2 + g.rank / 1e6;
      labelQueue.push({ g, x, y, strong: isLatest || isSelected, priority });
    }
  }

  // 이름표: 중요한 것(고른 단어 > 방금 넣은 단어 > 가장 가까운 단어)부터 놓고, 겹치면 뺀다
  const placed = [];
  labelQueue.sort((a, b) => a.priority - b.priority);
  for (const { g, x, y, strong } of labelQueue) {
    const size = strong ? 9 : 7.5;
    const w = [...g.word].length * size * 1.02;
    let right = Math.cos(wordAngle(g.word)) >= 0;
    // 지도 밖으로 나가면 반대쪽에 붙인다 (가장자리의 '1만 위 밖' 점)
    if (right && x + 7 + w > 2 * C - 2) right = false;
    else if (!right && x - 7 - w < 2) right = true;
    const lx = x + (right ? 7 : -7);
    const box = { x1: right ? lx : lx - w, x2: right ? lx + w : lx, y1: y - size * 0.6, y2: y + size * 0.6 };
    const over = (b) => box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1;
    const hit = placed.some(over) || (!strong && dotBoxes.some((b) => b.word !== g.word && over(b)));
    if (hit) continue;
    placed.push(box);
    const t = el("text", {
      x: lx,
      y,
      class: `label${strong ? " strong" : ""}`,
      "text-anchor": right ? "start" : "end",
      "data-w": g.word,
    }, labels);
    t.textContent = g.word;
  }

  svg.setAttribute(
    "aria-label",
    guesses.length
      ? `의미 지도: 정답을 가운데 두고 추측한 단어 ${guesses.length}개를 가까운 정도에 따라 놓았어요`
      : "의미 지도: 아직 추측한 단어가 없어요",
  );
}

/* ================= 순위 흐름 =================
 * 가로: 몇 번째 추측인지, 세로: 순위(로그 눈금, 위쪽이 정답에 가까움).
 */
const FLOW_H = 76;
const PAD = { top: 8, right: 34, bottom: 8, left: 6 };

function flowY(rank) {
  // 1위 → 0, 10위 → 1, ... 1만 위 → 4, 1만 위 밖 → 4.4, 정답 → -0.4
  let v;
  if (rank === 0) v = -0.4;
  else if (!Number.isFinite(rank) || rank > MAX_RANK) v = 4.4;
  else v = Math.log10(rank);
  return PAD.top + ((v + 0.4) / 4.8) * (FLOW_H - PAD.top - PAD.bottom);
}

/**
 * @param {SVGSVGElement} svg
 * @param {HTMLElement} tip  툴팁 요소
 */
export function renderFlow(svg, tip, guesses) {
  const W = Math.max(200, Math.round(svg.getBoundingClientRect().width) || 320);
  svg.replaceChildren();
  svg.setAttribute("viewBox", `0 0 ${W} ${FLOW_H}`);
  svg.setAttribute("height", FLOW_H);
  if (!guesses.length) return;

  const inner = W - PAD.left - PAD.right;
  const n = guesses.length;
  const x = (i) => PAD.left + (n === 1 ? inner / 2 : (i / (n - 1)) * inner);

  // 단계 경계 눈금 (10, 100, 1000, 1만)
  const grid = el("g", { class: "grid" }, svg);
  for (const [rank, text] of [[10, "10"], [100, "100"], [1000, "1000"], [10000, "1만"]]) {
    const y = flowY(rank);
    el("line", { x1: PAD.left, x2: W - PAD.right, y1: y, y2: y }, grid);
    el("text", { x: W - PAD.right + 4, y }, grid).textContent = text;
  }

  // 선 (넣은 순서대로)
  const pts = guesses.map((g, i) => [x(i), flowY(g.rank)]);
  el("polyline", { points: pts.map((p) => p.join(",")).join(" "), class: "line" }, svg);

  // 지금까지의 최고 순위를 따라가는 점선
  let bestSoFar = Infinity;
  const bestPts = guesses.map((g, i) => {
    bestSoFar = Math.min(bestSoFar, g.rank);
    return [x(i), flowY(bestSoFar)];
  });
  el("polyline", { points: bestPts.map((p) => p.join(",")).join(" "), class: "best-line" }, svg);

  // 점: 추측이 많으면 작게
  const r = n > 40 ? 2.5 : 4;
  const dots = el("g", { class: "flow-dots" }, svg);
  guesses.forEach((g, i) => {
    el("circle", { cx: pts[i][0], cy: pts[i][1], r, class: `tier-${tierOf(g.rank).key}` }, dots);
  });

  // 가장 가까운 점에 툴팁
  const focus = el("circle", { r: 6, class: "flow-focus", visibility: "hidden" }, svg);
  const show = (clientX) => {
    const box = svg.getBoundingClientRect();
    const px = ((clientX - box.left) / box.width) * W;
    let i = n === 1 ? 0 : Math.round(((px - PAD.left) / inner) * (n - 1));
    i = Math.max(0, Math.min(n - 1, i));
    const g = guesses[i];
    focus.setAttribute("cx", pts[i][0]);
    focus.setAttribute("cy", pts[i][1]);
    focus.setAttribute("visibility", "visible");
    tip.hidden = false;
    tip.textContent = `${g.order}번째 · ${g.word} ${formatRank(g.rank)}`;
    const left = (pts[i][0] / W) * box.width;
    tip.style.left = `${Math.max(0, Math.min(box.width - tip.offsetWidth, left - tip.offsetWidth / 2))}px`;
  };
  const hide = () => {
    focus.setAttribute("visibility", "hidden");
    tip.hidden = true;
  };
  svg.onpointermove = (e) => show(e.clientX);
  svg.onpointerdown = (e) => show(e.clientX);
  svg.onpointerleave = hide;
}
