// 문제 번호 ↔ 날짜. 새 문제는 한국 시간(UTC+9) 자정에 바뀐다.
// No.1 = START_DATE, No.2 = 다음 날 ...

export const START_DATE = "2026-12-17"; // No.1이 나온 날 (한국 날짜)

const DAY = 86_400_000;
const KST = 9 * 3_600_000;
const startUtc = Date.parse(`${START_DATE}T00:00:00Z`);

/** 지금 시각. 테스트용으로 localStorage "hamtle:debug:now"(밀리초)에 값을 넣으면 그 시각을 쓴다. */
export function currentTime() {
  try {
    const fake = Number(localStorage.getItem("hamtle:debug:now"));
    if (fake > 0) return fake;
  } catch {
    // localStorage를 못 쓰는 환경
  }
  return Date.now();
}

/** 한국 시간 기준 오늘의 문제 번호 (시작일 전이면 0) */
export function todayNo(now = currentTime()) {
  return Math.floor((now + KST - startUtc) / DAY) + 1;
}

/** 문제 번호의 한국 날짜, 예: "12월 17일 (목)" */
export function puzzleDateLabel(no) {
  const d = new Date(startUtc + (no - 1) * DAY);
  const week = "일월화수목금토"[d.getUTCDay()];
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${week})`;
}

/** 다음 한국 자정까지 남은 밀리초 */
export function msUntilNextPuzzle(now = currentTime()) {
  const kstNow = now + KST;
  return DAY - (kstNow % DAY);
}
