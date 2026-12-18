// 기록 통계와 공유 문구. 화면과 분리한 순수 함수라 테스트하기 쉽다.
import { tierOf } from "./tiers.js";

export const BUCKETS = [
  { label: "1–10", max: 10 },
  { label: "11–20", max: 20 },
  { label: "21–30", max: 30 },
  { label: "31–50", max: 50 },
  { label: "51–100", max: 100 },
  { label: "100+", max: Infinity },
];

/**
 * @param {number} lastNo  지금 풀 수 있는 마지막 문제 번호
 * @param {(no:number) => ({words:string[], solvedAt:number|null, gaveUp:boolean}|null)} getGame
 */
export function computeStats(lastNo, getGame) {
  let solved = 0;
  let failed = 0;
  let guessSum = 0;
  const dist = BUCKETS.map(() => 0);
  const result = []; // 문제 번호 순서대로 "win" | "fail" | null

  for (let no = 1; no <= lastNo; no++) {
    const g = getGame(no);
    let r = null;
    if (g?.gaveUp) {
      failed++;
      r = "fail";
    } else if (g?.solvedAt) {
      solved++;
      guessSum += g.words.length;
      dist[BUCKETS.findIndex((b) => g.words.length <= b.max)]++;
      r = "win";
    }
    result.push(r);
  }

  // 연속 성공: 마지막 문제부터 거꾸로. 오늘 문제가 아직 안 끝났으면 어제부터 센다.
  let i = result.length - 1;
  if (i >= 0 && result[i] === null) i--;
  let current = 0;
  for (; i >= 0 && result[i] === "win"; i--) current++;

  let max = 0;
  let run = 0;
  for (const r of result) {
    run = r === "win" ? run + 1 : 0;
    max = Math.max(max, run);
  }

  return {
    played: solved + failed,
    solved,
    failed,
    average: solved ? guessSum / solved : null,
    currentStreak: current,
    maxStreak: max,
    distribution: BUCKETS.map((b, k) => ({ label: b.label, count: dist[k] })),
  };
}

const EMOJI = { hot: "🟥", warm: "🟧", near: "🟩", far: "🟦", cold: "⬜" };

/** 공유 문구 — 정답은 넣지 않고 단계별 추측 수만 담는다 */
export function shareText({ no, title, guesses, gaveUp, hintsUsed, url }) {
  // title: 매일 문제가 아닐 때 'No.N' 대신 쓸 이름 (예: '친구 문제')
  const name = `햄틀 ${title ?? `No.${no}`}`;
  const lines = [];
  if (gaveUp) {
    lines.push(`${name} · 🏳️ ${guesses.length}번 추측 후 정답 봄`);
  } else {
    lines.push(`${name} · 🎯 ${guesses.length}번 만에 맞힘`);
  }
  const counts = { hot: 0, warm: 0, near: 0, far: 0, cold: 0 };
  for (const g of guesses) {
    const k = tierOf(g.rank).key;
    if (k in counts) counts[k]++;
  }
  lines.push(
    Object.entries(counts)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => `${EMOJI[k]}${n}`)
      .join(" ") || "-",
  );
  if (hintsUsed) lines.push("💡 힌트 사용");
  if (url) lines.push(url);
  return lines.join("\n");
}
