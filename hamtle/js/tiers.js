// 순위 단계 (기획서 '순위 단계' 표)
export const TIERS = [
  { key: "hot", max: 10, label: "10위 안", desc: "정답 바로 옆" },
  { key: "warm", max: 100, label: "100위 안", desc: "아주 가까움" },
  { key: "near", max: 1000, label: "1000위 안", desc: "가까움" },
  { key: "far", max: 10000, label: "1만 위 안", desc: "멂" },
  { key: "cold", max: Infinity, label: "1만 위 밖", desc: "아주 멂" },
];

const WIN = { key: "win", label: "정답", desc: "정답" };

export function tierOf(rank) {
  if (rank === 0) return WIN;
  return TIERS.find((t) => rank <= t.max);
}

export function formatRank(rank) {
  if (rank === 0) return "정답";
  if (!Number.isFinite(rank)) return "1만 위 밖";
  return `${rank.toLocaleString("ko-KR")}위`;
}

/**
 * 단계 막대 위 위치 (0 = 왼쪽 끝 '아주 멂', 1 = 오른쪽 끝 '정답').
 * 단계마다 같은 폭(1/5)을 주고, 단계 안에서는 로그 눈금으로 놓는다.
 *   1만 위 → 0.2, 1000위 → 0.4, 100위 → 0.6, 10위 → 0.8, 1위 → 1.0
 */
export function barPosition(rank) {
  if (rank === 0) return 1;
  if (!Number.isFinite(rank)) return 0.1;
  return Math.max(0.2, 1 - Math.log10(rank) / 5);
}

/** 다음 단계까지 남은 거리 문구 */
export function nextTierText(rank) {
  if (rank === 0) return "정답이에요!";
  if (!Number.isFinite(rank)) return "아직 1만 위 밖이에요. 전혀 다른 쪽을 떠올려 보세요";
  const i = TIERS.findIndex((t) => rank <= t.max);
  if (i === 0) return "정답 바로 옆이에요!";
  const next = TIERS[i - 1];
  const gap = rank - next.max;
  return `${next.label}까지 ${gap.toLocaleString("ko-KR")}위 더 올라가야 해요`;
}
