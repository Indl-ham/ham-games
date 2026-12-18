// localStorage 저장. 로그인 없이 이 브라우저에만 남는다.
// 문제마다 키 하나: "hamtle:v1:game:<번호>"
//   { words: ["바다", ...],   넣은 순서대로 (순위는 불러올 때 다시 계산)
//     solvedAt,               맞힌 시각(밀리초), 못 맞혔으면 null
//     gaveUp,                 정답 보기를 눌렀으면 true (실패로 기록)
//     hints: { length, thousand } }  쓴 힌트
// 연습 모드: "hamtle:v1:practice" { answerId, ...위와 같음 }  지금 푸는 연습 문제 하나
//           "hamtle:v1:practiceSeen" [단어 번호...]        최근에 낸 연습 정답 (겹치지 않게)
// 친구 문제: "hamtle:v1:challenge:<단어 번호>"            위와 같음
// 연습·친구 문제는 기록 통계에 넣지 않는다 (통계는 game:<번호> 만 읽음).
// 그 밖: "hamtle:v1:seenHelp" 게임 방법을 본 적 있는지

const PREFIX = "hamtle:v1:";

function read(key) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null; // 비공개 모드 등에서 막혀 있거나 깨진 값
  }
}

function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // 저장 공간이 꽉 찼거나 막혀 있으면 조용히 넘어간다 (게임은 계속된다)
  }
}

export function loadGame(no) {
  return loadPlay(`game:${no}`);
}

export function saveGame(no, game) {
  savePlay(`game:${no}`, game);
}

/** 키로 한 판의 기록을 읽는다 (key: 'game:N', 'practice', 'challenge:ID') */
export function loadPlay(key) {
  const g = read(key);
  if (!g || !Array.isArray(g.words)) return null;
  return {
    words: g.words,
    solvedAt: g.solvedAt ?? null,
    gaveUp: !!g.gaveUp,
    hints: { length: !!g.hints?.length, thousand: !!g.hints?.thousand },
    answerId: Number.isInteger(g.answerId) ? g.answerId : null,
  };
}

export function savePlay(key, game) {
  write(key, {
    words: game.words,
    solvedAt: game.solvedAt,
    gaveUp: game.gaveUp,
    hints: game.hints,
    ...(game.answerId != null ? { answerId: game.answerId } : {}),
  });
}

export function clearPlay(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // 무시
  }
}

const SEEN_MAX = 1000;

export function loadPracticeSeen() {
  const v = read("practiceSeen");
  return Array.isArray(v) ? v : [];
}

export function addPracticeSeen(id) {
  const seen = loadPracticeSeen().filter((x) => x !== id);
  seen.push(id);
  write("practiceSeen", seen.slice(-SEEN_MAX));
}

export function hasSeenHelp() {
  return read("seenHelp") === true;
}

export function markHelpSeen() {
  write("seenHelp", true);
}
