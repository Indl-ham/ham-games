import { loadDictionary, loadPuzzle, loadPracticeOnce, makePracticePuzzle } from "./data.js?v=2";
import { findWord, normalize } from "./josa.js";
import { tierOf, formatRank, barPosition, nextTierText } from "./tiers.js";
import { todayNo, puzzleDateLabel, msUntilNextPuzzle } from "./date.js";
import {
  loadGame, loadPlay, savePlay, hasSeenHelp, markHelpSeen, loadPracticeSeen, addPracticeSeen,
} from "./storage.js?v=2";
import { encodeChallenge, decodeChallenge } from "./challenge.js";
import { computeStats, shareText } from "./stats.js";
import { renderMap, renderFlow } from "./viz.js?v=2";

const $ = (sel) => document.querySelector(sel);
const els = {
  no: $("#puzzle-no"),
  date: $("#puzzle-date"),
  pastTag: $("#past-tag"),
  goToday: $("#go-today"),
  newPuzzle: $("#new-puzzle"),
  newPuzzleGo: $("#new-puzzle-go"),
  form: $("#guess-form"),
  input: $("#guess-input"),
  submit: $("#guess-submit"),
  message: $("#message"),
  list: $("#guess-list"),
  count: $("#guess-count"),
  // 시각화
  map: $("#map"),
  flow: $("#flow"),
  flowChart: $("#flow-chart"),
  flowTip: $("#flow-tip"),
  bestRank: $("#best-rank"),
  // 결과 카드
  card: $("#card"),
  cardWord: $("#card-word"),
  cardRank: $("#card-rank"),
  cardOrder: $("#card-order"),
  cardMarker: $("#card-marker"),
  cardNext: $("#card-next"),
  // 맞힌 뒤
  solvedBar: $("#solved-bar"),
  solvedText: $("#solved-text"),
  reopen: $("#reopen-answer"),
  answerSheet: $("#answer-sheet"),
    answerWord: $("#answer-title"),
  answerSummary: $("#answer-summary"),
  answerTop: $("#answer-top"),
  // 지난 문제
  openArchive: $("#open-archive"),
  archiveSheet: $("#archive-sheet"),
  archiveList: $("#archive-list"),
  // 6단계
  answerKicker: $("#answer-kicker"),
  share: $("#share"),
  shareStatus: $("#share-status"),
  actions: $("#game-actions"),
  hintLines: $("#hint-lines"),
  openHint: $("#open-hint"),
  hintSheet: $("#hint-sheet"),
  hintLength: $("#hint-length"),
  hintThousand: $("#hint-thousand"),
  hintThousandDesc: $("#hint-thousand-desc"),
  openGiveup: $("#open-giveup"),
  giveupSheet: $("#giveup-sheet"),
  giveupConfirm: $("#giveup-confirm"),
  openHelp: $("#open-help"),
  helpSheet: $("#help-sheet"),
  openStats: $("#open-stats"),
  statsSheet: $("#stats-sheet"),
  statsTiles: $("#stats-tiles"),
  statsDist: $("#stats-dist"),
  // 8단계: 연습 모드 · 친구 도전 링크
  openPractice: $("#open-practice"),
  nextPractice: $("#next-practice"),
  answerNext: $("#answer-next"),
  openMake: $("#open-make"),
  makeSheet: $("#make-sheet"),
  makeForm: $("#make-form"),
  makeInput: $("#make-input"),
  makeMessage: $("#make-message"),
  makeResult: $("#make-result"),
  makeLink: $("#make-link"),
  makeSend: $("#make-send"),
};

// 1000위 힌트를 열 수 있는 조건: 10번 추측해도 1000위 안에 못 들었을 때
const HINT_AFTER = 10;
const HINT_RANK = 1000;

const state = {
  dict: null,
  today: 0, // 오늘의 문제 번호 (한국 시간)
  // 지금 푸는 문제. kind: 'daily'(매일 문제) | 'practice'(연습) | 'challenge'(친구 문제)
  // key: 기록을 저장하는 localStorage 키
  puzzle: null,
  guesses: [], // { word, id, rank, order }
  solvedAt: null,
  gaveUp: false, // 정답 보기를 눌렀는지 (실패)
  hints: { length: false, initial: false, thousand: false },
  latest: null, // 결과 카드에 보이는 추측
  selected: null, // 지도·목록에서 고른 단어
};

/** 지금 풀 수 있는 마지막 문제 번호 (오늘 번호와 준비된 정답 수 중 작은 쪽) */
const latestNo = () => Math.min(state.today, state.dict.answers.length);

async function init() {
  try {
    state.dict = await loadDictionary();
  } catch (err) {
    showMessage(`데이터를 불러오지 못했어요: ${err.message}`, "error");
    return;
  }
  state.today = todayNo();
  scheduleNewPuzzleCheck();

  if (latestNo() < 1) {
    showMessage("아직 첫 문제가 나오지 않았어요", "error");
    return;
  }
  if (state.today > state.dict.answers.length) {
    showMessage("오늘 문제가 아직 준비되지 않았어요. 지난 문제를 풀어 보세요", "error");
  }
  const params = readParams();
  if (await roomResume()) return;
  // 초대 링크(?room=1234)로 왔으면 방 들어가기 창을 번호를 채워서 연다
  const inv = params.get("room");
  if (/^\d{4}$/.test(inv || "")) {
    setTimeout(() => {
      entryTab = "join"; openRoomSheet();
      rmEl("room-code").value = inv;
      rmEl("room-name").focus();
    }, 0);
  }
  if (params.has("c")) {
    // ?c=코드 : 친구 도전 링크
    const id = decodeChallenge(params.get("c"));
    if (id !== null && id < state.dict.rankable) {
      await openChallenge(id);
    } else {
      showMessage("도전 링크가 올바르지 않아요. 오늘 문제를 열었어요", "error");
      await openPuzzle(latestNo(), { keepMessage: true });
    }
  } else if (params.get("mode") === "practice") {
    await openPractice();
  } else {
    // ?no=N 으로 지난 문제를 바로 열 수 있다 (오늘 이후 문제는 열 수 없다)
    const asked = parseInt(params.get("no"), 10);
    const no = Number.isInteger(asked) && asked >= 1 && asked <= latestNo() ? asked : latestNo();
    await openPuzzle(no, { keepMessage: true });
  }

  // 처음 들어왔을 때 한 번 게임 방법을 연다
  if (!hasSeenHelp() && !/^\d{4}$/.test(params.get("room") || "")) {
    markHelpSeen();
    openSheet(els.helpSheet);
  }
}

const isDone = () => !!(state.solvedAt || state.gaveUp);

/* ---------- 문제 열기 ---------- */

let openToken = 0;

async function openPuzzle(no, { keepMessage = false } = {}) {
  roomLeave();
  const token = ++openToken;
  setInputEnabled(false);
  let puzzle;
  try {
    puzzle = await loadPuzzle(state.dict, no);
  } catch (err) {
    showMessage(`문제를 불러오지 못했어요: ${err.message}`, "error");
    return;
  }
  if (token !== openToken) return; // 그사이 다른 문제를 골랐다

  puzzle.kind = "daily";
  puzzle.key = `game:${no}`;
  // 주소: 오늘 문제는 깔끔하게, 지난 문제는 ?no=N
  setUrl(no === state.today ? {} : { no });
  startGame(puzzle, { keepMessage });
}

/* ---------- 연습 모드 · 친구 문제 (브라우저에서 순위를 즉석 계산) ---------- */

/** 연습용 단어 벡터를 받는다 (처음 한 번만, 받는 동안 진행률 표시) */
function ensurePracticeData() {
  showMessage("연습 데이터를 받는 중이에요… (처음 한 번만)", "info");
  return loadPracticeOnce(state.dict, (loaded, total) =>
    showMessage(`연습 데이터를 받는 중이에요… ${Math.floor((loaded / total) * 100)}% (처음 한 번만)`, "info"),
  );
}

/** 최근에 안 나온 연습 정답 하나를 무작위로 고른다 */
function pickPracticeAnswer(answers) {
  const seen = new Set(loadPracticeSeen());
  let pool = answers.filter((id) => !seen.has(id));
  if (!pool.length) pool = answers; // 다 풀었으면 처음부터 다시
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * 연습 문제를 연다. next: 새 문제를 고른다 (아니면 풀던 연습 문제를 이어서)
 */
async function openPractice({ next = false } = {}) {
  roomLeave();
  const token = ++openToken;
  setInputEnabled(false);
  let practice;
  try {
    practice = await ensurePracticeData();
  } catch (err) {
    if (token === openToken) {
      showMessage(`연습 데이터를 불러오지 못했어요: ${err.message}`, "error");
      setInputEnabled(!!state.puzzle);
    }
    return;
  }
  if (token !== openToken) return;

  const saved = loadPlay("practice");
  let answerId = saved?.answerId;
  if (next || !Number.isInteger(answerId) || answerId >= state.dict.rankable) {
    answerId = pickPracticeAnswer(practice.answers);
    savePlay("practice", { words: [], solvedAt: null, gaveUp: false, hints: {}, answerId });
    addPracticeSeen(answerId);
  }
  const puzzle = makePracticePuzzle(state.dict, practice, answerId);
  puzzle.kind = "practice";
  puzzle.key = "practice";
  setUrl({ mode: "practice" });
  startGame(puzzle, {});
}

/** 친구가 보낸 도전 링크의 문제를 연다 */
async function openChallenge(answerId) {
  roomLeave();
  const token = ++openToken;
  setInputEnabled(false);
  let practice;
  try {
    practice = await ensurePracticeData();
  } catch (err) {
    if (token === openToken) showMessage(`친구 문제를 불러오지 못했어요: ${err.message}`, "error");
    return;
  }
  if (token !== openToken) return;
  const puzzle = makePracticePuzzle(state.dict, practice, answerId);
  puzzle.kind = "challenge";
  puzzle.key = `challenge:${answerId}`;
  setUrl({ c: encodeChallenge(answerId) });
  startGame(puzzle, {});
}

/* 주소 방식 두 가지
   - 보통 호스팅: ?c=코드, ?no=3, ?mode=practice
   - claude.ai artifact: 주소에 #이름 만 오갈 수 있어서 #c-코드, #no-3, #practice
     index.html 에 <meta name="hamtle:share-base" content="https://claude.ai/artifact/..."> 가
     있으면 artifact 방식으로 보고, 공유 링크도 그 주소로 만든다 */
const SHARE_BASE = document.querySelector('meta[name="hamtle:share-base"]')?.content || "";

function readParams() {
  const params = new URLSearchParams(location.search);
  const m = location.hash.match(/^#(c|no)-([0-9a-z]+)$|^#(practice)$/);
  if (m && m[3]) params.set("mode", "practice");
  else if (m) params.set(m[1], m[2]);
  return params;
}

function toHash(params) {
  if (params.c) return `c-${params.c}`;
  if (params.no) return `no-${params.no}`;
  if (params.mode === "practice") return "practice";
  return "";
}

function linkFor(params) {
  if (SHARE_BASE) {
    const h = toHash(params);
    return SHARE_BASE + (h ? "#" + h : "");
  }
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.href;
}

function challengeUrl(answerId) {
  return linkFor({ c: encodeChallenge(answerId) });
}

function setUrl(params) {
  if (SHARE_BASE) {
    const h = toHash(params);
    if (h) location.replace("#" + h);
    else history.replaceState(null, "", location.pathname + location.search);
    return;
  }
  const url = new URL(location.href);
  url.search = "";
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  history.replaceState(null, "", url);
}

/* ---------- 한 판 시작 (문제 종류와 상관없이 공통) ---------- */

function startGame(puzzle, { keepMessage = false } = {}) {
  state.puzzle = puzzle;
  state.guesses = [];
  state.solvedAt = null;
  state.gaveUp = false;
  state.hints = { length: false, initial: false, thousand: false };

  // 저장된 기록 되살리기 (순위는 지금 데이터로 다시 계산)
  const saved = puzzle.kind === "room" ? null : loadPlay(puzzle.key);
  if (saved) {
    for (const word of saved.words) {
      const id = state.dict.index.get(word);
      if (id === undefined) continue; // 사전이 바뀌어 사라진 단어
      state.guesses.push({ word, id, rank: puzzle.rankOf(id), order: state.guesses.length + 1 });
    }
    state.solvedAt = state.guesses.some((g) => g.rank === 0) ? saved.solvedAt ?? Date.now() : null;
    state.gaveUp = !state.solvedAt && saved.gaveUp;
    state.hints = saved.hints;
  }

  renderHeader();
  if (!keepMessage) showMessage("", "");
  const last = state.guesses.at(-1);
  if (last) {
    renderCard(last);
    renderList(last);
  } else {
    els.card.hidden = true;
    renderList(null);
  }
  if (isDone()) renderDone();
  else els.solvedBar.hidden = true;
  renderHints();

  setInputEnabled(!isDone());
  if (!isDone()) els.input.focus({ preventScroll: true });
}

function renderHeader() {
  const { no, kind } = state.puzzle;
  els.newPuzzle.hidden = true;
  els.nextPractice.hidden = kind !== "practice";
  if (kind === "room") {
    els.no.textContent = `방 ${RM.code}`;
    els.date.textContent = "방에서 같이 푸는 중 · 통계 제외";
    els.pastTag.hidden = true;
    els.goToday.hidden = true;
    document.title = `햄틀 방 ${RM.code}`;
    return;
  }
  if (kind !== "daily") {
    const label = kind === "practice" ? "연습" : "친구 문제";
    els.no.textContent = label;
    els.date.textContent = kind === "practice" ? "무작위 정답 · 통계 제외" : "친구가 낸 문제 · 통계 제외";
    els.pastTag.hidden = true;
    els.goToday.hidden = latestNo() < 1;
    document.title = `햄틀 ${label}`;
    return;
  }
  const isPast = no !== state.today;
  els.no.textContent = `No.${no}`;
  els.date.textContent = puzzleDateLabel(no);
  els.pastTag.hidden = !isPast;
  els.goToday.hidden = !isPast || state.today > state.dict.answers.length;
  document.title = `햄틀 No.${no}`;
}

/** 정답 쪽 이름 (정답 화면·공유 문구) */
function puzzleLabel() {
  const { kind, no } = state.puzzle;
  return kind === "room" ? `방 ${RM.code} 문제` : kind === "practice" ? "연습 문제" : kind === "challenge" ? "친구 문제" : `No.${no}`;
}

/* ---------- 추측 ---------- */

function guess(raw) {
  if (isDone() || !state.puzzle) return;
  const typed = normalize(raw);
  if (!typed) return;

  const { index } = state.dict;
  const word = findWord(typed, (w) => index.has(w));
  if (!word) {
    showMessage(`'${typed}'은(는) 모르는 단어예요`, "error");
    return;
  }

  // 입력 전용(드문 단어): 알아는 듣지만 순위가 없으니 추측 수에 넣지 않는다
  if (state.dict.isInputOnly(index.get(word))) {
    showMessage(`'${word}'은(는) 드문 단어라 순위를 매기지 않아요. 더 흔한 말로 바꿔 보세요`, "info rare");
    return;
  }

  const existing = state.guesses.find((g) => g.word === word);
  if (existing) {
    showMessage(existing.who && existing.who !== RM.name ? `'${word}'은(는) ${nim(existing.who)}이 이미 넣은 단어예요` : `'${word}'은(는) 이미 넣은 단어예요`, "info");
    renderCard(existing);
    renderList(existing);
    flash(existing.word);
    return;
  }

  const id = index.get(word);
  if (state.puzzle.kind === "room") {
    if (RM.setter) return showMessage("내가 낸 문제라 친구들이 푸는 걸 지켜봐요", "info");
    roomSend(word);
    showMessage(word !== typed ? `'${typed}' → '${word}'(으)로 찾았어요` : "", "info");
    return;
  }
  const g = { word, id, rank: state.puzzle.rankOf(id), order: state.guesses.length + 1 };
  state.guesses.push(g);
  if (g.rank === 0) state.solvedAt = Date.now();
  persist();

  showMessage(word !== typed ? `'${typed}' → '${word}'(으)로 찾았어요` : "", "info");
  renderCard(g);
  renderList(g);
  renderHints();

  if (state.solvedAt) {
    setInputEnabled(false);
    renderDone();
    openSheet(els.answerSheet);
  }
}

function persist() {
  const { key, kind, answerId } = state.puzzle;
  if (kind === "room") return; // 방 문제는 기록하지 않는다
  savePlay(key, {
    words: state.guesses.map((g) => g.word),
    solvedAt: state.solvedAt,
    gaveUp: state.gaveUp,
    hints: state.hints,
    answerId: kind === "daily" ? null : answerId,
  });
}

/* ---------- 결과 카드 ---------- */

function renderCard(g) {
  const t = tierOf(g.rank);
  els.card.hidden = false;
  els.card.className = `card tier-${t.key}`;
  els.cardWord.textContent = g.word;
  // 큰 숫자 + 작은 '위'
  const rk = formatRank(g.rank), m = rk.match(/^(.*?)(\s?위.*)$/);
  els.cardRank.replaceChildren(...(m ? [m[1], Object.assign(document.createElement("small"), { textContent: m[2].trim() })] : [rk]));
  // 지금까지의 최고 순위(이 단어 빼고)와 비교
  const others = state.guesses.filter((x) => x !== g && x.order !== g.order).map((x) => x.rank);
  const best = others.length ? Math.min(...others) : null;
  let cmp = "";
  if (g.rank === 0) cmp = "정답이에요!";
  else if (best === null) cmp = "첫 추측";
  else if (g.rank < best) cmp = "새 최고 기록!";
  else if (g.rank === best) cmp = "최고 기록과 같아요";
  else if (Number.isFinite(g.rank) && Number.isFinite(best)) cmp = `최고보다 ${(g.rank - best).toLocaleString("ko-KR")}위 낮아요`;
  else cmp = `최고 기록 ${formatRank(best)}보다 낮아요`;
  els.cardOrder.textContent = `${g.who ? g.who + " · " : ""}${g.order}번째 · ${cmp}`;
  els.cardMarker.style.left = `${barPosition(g.rank) * 100}%`;
  els.cardNext.textContent = nextTierText(g.rank);
}

/* ---------- 추측 목록 ---------- */

function renderList(latest) {
  state.latest = latest;
  if (latest) state.selected = null;
  // 순위 순 (같은 순위 밖 단어끼리는 넣은 순서대로)
  const sorted = [...state.guesses].sort((a, b) => a.rank - b.rank || a.order - b.order);
  els.list.replaceChildren(
    ...sorted.map((g) => {
      const li = document.createElement("li");
      li.className = `row tier-${tierOf(g.rank).key}${g.who ? " has-who" : ""}`;
      if (g === latest) li.classList.add("latest");
      if (g.word === state.selected) li.classList.add("selected");
      li.dataset.word = g.word;
      li.title = g.who ? `${g.who} · ${g.order}번째 추측` : `${g.order}번째 추측`;
      li.addEventListener("click", () => select(g.word));
      li.innerHTML = `
        <span class="dot" aria-hidden="true"></span>${g.who ? `<span class="who${g.who === RM.name ? " mine" : ""}"></span>` : ""}
        <span class="word"></span>
        <span class="rank">${formatRank(g.rank)}</span>`;
      li.querySelector(".word").textContent = g.word;
      if (g.who) li.querySelector(".who").textContent = g.who;
      return li;
    }),
  );
  els.count.textContent = state.guesses.length ? `${state.guesses.length}번` : "";
  renderViz();
}

/* ---------- 의미 지도 · 순위 흐름 ---------- */

function renderViz() {
  const { guesses } = state;
  renderMap(els.map, {
    guesses,
    latest: state.latest,
    selected: state.selected,
    answer: state.solvedAt ? state.dict.words[state.puzzle.answerId] : null,
    onSelect: select,
  });
  els.flow.hidden = guesses.length === 0;
  if (guesses.length) {
    renderFlow(els.flowChart, els.flowTip, guesses);
    const best = Math.min(...guesses.map((g) => g.rank));
    els.bestRank.textContent = best === 0 ? "정답!" : `최고 ${formatRank(best)}`;
  }
}

/** 지도 점이나 목록 줄을 누르면 그 단어를 양쪽에서 강조 (다시 누르면 해제) */
function select(word) {
  state.selected = state.selected === word ? null : word;
  for (const row of els.list.children) {
    row.classList.toggle("selected", row.dataset.word === state.selected);
  }
  renderViz();
  if (state.selected) flash(state.selected);
}

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => state.guesses.length && renderViz(), 150);
});

function flash(word) {
  const row = els.list.querySelector(`[data-word="${CSS.escape(word)}"]`);
  if (!row) return;
  row.classList.remove("flash");
  void row.offsetWidth; // 애니메이션 다시 시작
  row.classList.add("flash"); // 화면은 움직이지 않는다 (스크롤은 사용자가 직접)
}

/* ---------- 정답 화면 ---------- */

function renderDone() {
  const { words } = state.dict;
  const answer = words[state.puzzle.answerId];
  const n = state.guesses.length;

  els.solvedBar.hidden = false;
  els.solvedBar.classList.toggle("failed", state.gaveUp);
  els.actions.hidden = true;
  renderViz();
  els.solvedText.textContent = state.gaveUp
    ? `정답 '${answer}' · 정답 봄`
    : `정답 '${answer}' · ${n}번 추측`;

  els.answerSheet.classList.toggle("failed", state.gaveUp);
  els.answerKicker.textContent = state.gaveUp
    ? `${puzzleLabel()} 정답은`
    : `${puzzleLabel()} 정답! 축하해요`;
  els.answerNext.hidden = state.puzzle.kind !== "practice";
  els.answerWord.textContent = answer;
  const counted = state.puzzle.kind === "daily";
  els.answerSummary.textContent = state.puzzle.kind === "room"
    ? (state.gaveUp ? `모두 ${n}번 추측했고 방장이 정답을 공개했어요` : `🎉 ${nim(RM.winner)}이 맞혔어요! 모두 함께 ${n}번 만에`)
    : state.gaveUp
    ? `${n}번 추측 후 정답을 봤어요${counted ? " · 실패로 기록돼요" : ""}`
    : `${n}번 만에 맞혔어요`;
  if (state.puzzle.kind === "room" && !state.gaveUp) els.answerKicker.textContent = `${puzzleLabel()} 정답! ${nim(RM.winner)}이 찾았어요`;
  els.shareStatus.textContent = "";

  const guessed = new Set(state.guesses.map((g) => g.id));
  // 가까운 단어 10개 (비하어는 건너뛴다. 순위 숫자는 실제 순위)
  const top = [];
  const { ranked } = state.puzzle;
  for (let i = 0; i < ranked.length && top.length < 10; i++) {
    if (!state.dict.hidden.has(ranked[i])) top.push([ranked[i], i + 1]);
  }
  els.answerTop.replaceChildren(
    ...top.map(([id, rank]) => {
      const li = document.createElement("li");
      li.className = `tier-${tierOf(rank).key}`;
      if (guessed.has(id)) li.classList.add("guessed");
      li.innerHTML = `<span class="r">${rank}</span><span class="w"></span>`;
      li.querySelector(".w").textContent = words[id];
      return li;
    }),
  );
}

/* ---------- 힌트 ---------- */

/** 1000위 힌트 단어: 1000위가 비하어면 그다음 단어 */
/** 첫 글자 초성: '무궁화' → 'ㅁ' (한글이 아니면 그 글자 그대로) */
const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
function firstInitial(word) {
  const c = word.charCodeAt(0) - 0xac00;
  return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : word[0];
}

function thousandHintWord() {
  const { ranked } = state.puzzle;
  let i = HINT_RANK - 1;
  while (i < ranked.length - 1 && state.dict.hidden.has(ranked[i])) i++;
  return { word: state.dict.words[ranked[i]], rank: i + 1 };
}

function thousandHintReady() {
  return state.guesses.length >= HINT_AFTER && !state.guesses.some((g) => g.rank <= HINT_RANK);
}

function renderHints() {
  if (!state.puzzle) return;
  els.actions.hidden = isDone();
  const lines = [];
  if (state.hints.length) {
    const len = [...state.dict.words[state.puzzle.answerId]].length;
    lines.push(`정답은 <b>${len}글자</b>예요`);
  }
  if (state.hints.initial) {
    lines.push(`정답의 첫 글자 초성은 <b class="cho">${firstInitial(state.dict.words[state.puzzle.answerId])}</b>이에요`);
  }
  if (state.hints.thousand) {
    const { word, rank } = thousandHintWord();
    lines.push(`정답과 <b>${rank}위</b>로 가까운 단어는 <b class="hw"></b>예요`);
    lines.hw = word;
  }
  els.hintLines.replaceChildren(
    ...lines.map((html) => {
      const li = document.createElement("li");
      li.innerHTML = `💡 ${html}`;
      const hw = li.querySelector(".hw");
      if (hw) hw.textContent = `'${lines.hw}'`;
      return li;
    }),
  );

  // 힌트 시트 안 버튼 상태
  els.hintLength.disabled = state.hints.length;
  const ready = thousandHintReady();
  els.hintThousand.disabled = state.hints.thousand || !ready;
  if (state.hints.thousand) els.hintThousandDesc.textContent = "이미 봤어요";
  else if (ready) els.hintThousandDesc.textContent = "정답과 1000번째로 가까운 단어를 알려 줘요";
  else if (state.guesses.some((g) => g.rank <= HINT_RANK))
    els.hintThousandDesc.textContent = "이미 1000위 안에 들었어요";
  else
    els.hintThousandDesc.textContent =
      `${HINT_AFTER}번 추측해도 1000위 안에 못 들면 열려요 (지금 ${state.guesses.length}번)`;
  els.hintInitial.disabled = state.hints.initial;
  els.hintInitial.querySelector("span").textContent = state.hints.initial ? "이미 봤어요" : "정답 첫 글자의 초성(ㄱ, ㄴ, ㄷ…)을 알려 줘요";
  if (state.hints.length) els.hintLength.querySelector("span").textContent = "이미 봤어요";
  else els.hintLength.querySelector("span").textContent = "정답이 몇 글자인지 알려 줘요";
}

function useHint(kind) {
  if (isDone() || state.hints[kind]) return;
  if (kind === "thousand" && !thousandHintReady()) return;
  state.hints[kind] = true;
  persist();
  renderHints();
  closeSheet(els.hintSheet);
}

/* ---------- 정답 보기 (실패) ---------- */

function giveUp() {
  if (isDone()) return;
  state.gaveUp = true;
  persist();
  closeSheet(els.giveupSheet);
  setInputEnabled(false);
  renderDone();
  openSheet(els.answerSheet);
}

/* ---------- 결과 공유 ---------- */

async function share() {
  const { kind, no, answerId } = state.puzzle;
  let link;
  if (kind === "daily") {
    link = linkFor({ no });
  } else {
    link = challengeUrl(answerId); // 연습 문제도 친구가 같은 문제를 풀 수 있게 도전 링크로
  }
  const text = shareText({
    no,
    title: kind === "daily" ? undefined : puzzleLabel(),
    guesses: state.guesses,
    gaveUp: state.gaveUp,
    hintsUsed: state.hints.length || state.hints.initial || state.hints.thousand,
    url: link,
  });
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return; // 공유 창을 닫음
        // 공유가 막힌 곳(예: artifact 화면)에서는 복사로 넘어간다
      }
    }
    await navigator.clipboard.writeText(text);
    els.shareStatus.textContent = "결과를 복사했어요. 친구에게 붙여 넣어 보내 보세요!";
  } catch (err) {
    if (err?.name === "AbortError") return; // 공유 창을 닫음
    els.shareStatus.textContent = "복사하지 못했어요. 아래 문구를 직접 복사해 주세요:\n" + text;
  }
}

/* ---------- 친구에게 문제 내기 ---------- */

function openMakeSheet() {
  if (!state.dict) return;
  els.makeMessage.textContent = "";
  els.makeMessage.className = "message";
  els.makeResult.hidden = true;
  els.makeInput.value = "";
  openSheet(els.makeSheet);
  els.makeInput.focus();
}

function makeChallenge(raw) {
  const typed = normalize(raw);
  const say = (text, kind = "error") => {
    els.makeMessage.textContent = text;
    els.makeMessage.className = `message ${kind}`;
  };
  els.makeResult.hidden = true;
  if (!typed) return;
  const { index } = state.dict;
  const word = findWord(typed, (w) => index.has(w));
  if (!word) return say(`'${typed}'은(는) 모르는 단어예요`);
  const id = index.get(word);
  if (state.dict.isInputOnly(id)) return say(`'${word}'은(는) 드문 단어라 문제로 낼 수 없어요`);
  if (state.dict.hidden.has(id)) return say(`'${word}'은(는) 문제로 낼 수 없는 단어예요`);
  say(`'${word}'을(를) 정답으로 하는 링크예요. 친구에게 보내 보세요!`, "info");
  els.makeLink.value = challengeUrl(id);
  els.makeResult.hidden = false;
}

async function sendChallenge() {
  const url = els.makeLink.value;
  const text = `햄틀 친구 문제가 왔어요! 내가 고른 단어를 맞혀 보세요\n${url}`;
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return; // 공유 창을 닫음
        // 공유가 막힌 곳(예: artifact 화면)에서는 복사로 넘어간다
      }
    }
    await navigator.clipboard.writeText(text);
    els.makeMessage.textContent = "링크를 복사했어요. 친구에게 붙여 넣어 보내 보세요!";
  } catch (err) {
    if (err?.name === "AbortError") return;
    els.makeLink.select();
    els.makeMessage.textContent = "복사하지 못했어요. 위 링크를 직접 복사해 주세요";
  }
}

/* ---------- 기록 ---------- */

function renderStats() {
  const s = computeStats(latestNo(), loadGame);
  const tiles = [
    ["푼 문제", s.played],
    ["성공", s.solved],
    ["실패", s.failed],
    ["평균 추측", s.average === null ? "-" : s.average.toFixed(1)],
    ["연속 성공", s.currentStreak],
    ["최고 연속", s.maxStreak],
  ];
  els.statsTiles.replaceChildren(
    ...tiles.map(([label, value]) => {
      const d = document.createElement("div");
      d.className = "stat";
      d.innerHTML = `<span class="v">${value}</span><span class="l">${label}</span>`;
      return d;
    }),
  );
  const max = Math.max(1, ...s.distribution.map((b) => b.count));
  els.statsDist.replaceChildren(
    ...s.distribution.map((b) => {
      const row = document.createElement("div");
      row.className = "dist-row";
      row.innerHTML = `<span class="dl">${b.label}</span>
        <span class="bar-track"><span class="bar" style="width:${(b.count / max) * 100}%"></span></span>
        <span class="dc">${b.count}</span>`;
      return row;
    }),
  );
}

/* ---------- 지난 문제 ---------- */

function renderArchive() {
  const items = [];
  for (let no = latestNo(); no >= 1; no--) {
    const saved = loadGame(no);
    let status = "안 풀었어요";
    let kind = "todo";
    if (saved?.solvedAt) {
      status = `${saved.words.length}번 만에 맞힘`;
      kind = "solved";
    } else if (saved?.gaveUp) {
      status = "정답 봄";
      kind = "failed";
    } else if (saved?.words.length) {
      status = `${saved.words.length}번 추측 중`;
      kind = "playing";
    }
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `archive-item ${kind}`;
    if (state.puzzle?.kind === "daily" && no === state.puzzle.no) btn.classList.add("current");
    btn.innerHTML = `
      <span class="a-no">No.${no}</span>
      <span class="a-date">${puzzleDateLabel(no)}${no === state.today ? " · 오늘" : ""}</span>
      <span class="a-status">${status}</span>`;
    btn.addEventListener("click", () => {
      closeSheet(els.archiveSheet);
      if (no !== state.puzzle?.no || state.puzzle?.kind !== "daily") openPuzzle(no);
    });
    li.append(btn);
    items.push(li);
  }
  els.archiveList.replaceChildren(...items);
}

/* ---------- 자정이 지나면 새 문제 알림 ---------- */

function scheduleNewPuzzleCheck() {
  // 탭이 잠들어 있으면 타이머가 늦을 수 있어서, 화면에 돌아올 때도 확인한다.
  setTimeout(checkNewPuzzle, msUntilNextPuzzle() + 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkNewPuzzle();
  });
}

function checkNewPuzzle() {
  const now = todayNo();
  if (now === state.today) return;
  const wasToday = state.puzzle?.kind === "daily" && state.puzzle.no === state.today;
  state.today = now;
  setTimeout(checkNewPuzzle, msUntilNextPuzzle() + 1000);
  if (!state.puzzle || now > state.dict.answers.length) return;
  renderHeader();
  if (wasToday) els.newPuzzle.hidden = false;
}

/* ---------- 시트 공통 ---------- */

let lastFocus = null;

function openSheet(sheet) {
  lastFocus = document.activeElement;
  sheet.hidden = false;
  requestAnimationFrame(() => sheet.classList.add("open"));
  sheet.querySelector("[data-close]")?.focus();
}

function closeSheet(sheet) {
  sheet.classList.remove("open");
  sheet.hidden = true;
  if (lastFocus && lastFocus !== document.body && !lastFocus.disabled) lastFocus.focus();
}

for (const sheet of document.querySelectorAll(".sheet-backdrop")) {
  sheet.addEventListener("click", (e) => {
    if (e.target === sheet || e.target.closest("[data-close]")) closeSheet(sheet);
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const open = [...document.querySelectorAll(".sheet-backdrop")].find((s) => !s.hidden);
  if (open) closeSheet(open);
});

/* ---------- 공통 ---------- */

function setInputEnabled(on) {
  if (on && isDone()) on = false;
  els.input.disabled = !on;
  els.submit.disabled = !on;
}

function showMessage(text, kind) {
  els.message.textContent = text;
  els.message.className = `message ${kind || ""}`;
}

els.form.addEventListener("submit", (e) => {
  e.preventDefault();
  guess(els.input.value);
  els.input.value = "";
  if (!isDone()) els.input.focus({ preventScroll: true });
});
els.openHint.addEventListener("click", () => {
  renderHints();
  openSheet(els.hintSheet);
});
els.hintLength.addEventListener("click", () => useHint("length"));
els.hintInitial = document.getElementById("hint-initial");
els.hintInitial.addEventListener("click", () => useHint("initial"));
els.hintThousand.addEventListener("click", () => useHint("thousand"));
els.openGiveup.addEventListener("click", () => {
  if (state.puzzle?.kind === "room") return roomReveal(); // 방에서는 방장만 정답 공개
  openSheet(els.giveupSheet);
});
els.giveupConfirm.addEventListener("click", giveUp);
els.share.addEventListener("click", share);
els.openHelp.addEventListener("click", () => openSheet(els.helpSheet));
els.openStats.addEventListener("click", () => {
  if (!state.dict) return;
  renderStats();
  openSheet(els.statsSheet);
});
els.reopen.addEventListener("click", () => openSheet(els.answerSheet));
els.openArchive.addEventListener("click", () => {
  if (!state.dict) return;
  renderArchive();
  openSheet(els.archiveSheet);
});
els.goToday.addEventListener("click", () => openPuzzle(latestNo()));
els.newPuzzleGo.addEventListener("click", () => openPuzzle(latestNo()));
els.openPractice.addEventListener("click", () => {
  if (!state.dict) return;
  if (state.puzzle?.kind === "practice" && !isDone()) return; // 이미 연습 중
  // 풀던 연습 문제가 끝났으면 새 문제, 아니면 이어서
  const saved = loadPlay("practice");
  openPractice({ next: !!(saved && (saved.solvedAt || saved.gaveUp)) });
});
els.nextPractice.addEventListener("click", () => openPractice({ next: true }));
els.answerNext.addEventListener("click", () => {
  closeSheet(els.answerSheet);
  openPractice({ next: true });
});
els.openMake.addEventListener("click", openMakeSheet);
els.makeForm.addEventListener("submit", (e) => {
  e.preventDefault();
  makeChallenge(els.makeInput.value);
});
els.makeSend.addEventListener("click", sendChallenge);

/* ---------- 방에서 같이 풀기 (Firebase: rooms/hamtle-번호) ----------
   방장이 두 방식 중 고른다
   - random: 무작위 제시어. 방장도 같이 푼다.
   - word: 방장이 단어를 낸다. 맞힌 사람이 다음 방장이 된다.
   g: { round, mode, id, setter, end }  ev: { round, by, name, word } — 순위는 각자 다시 계산 */
const HR = window.HamRoom;
const RM = { code: "", room: "", name: "", host: false, setter: false, round: 0, data: {}, stop: null, loading: false, pending: [], seenEv: new Set(), winner: "", winBy: "", shownDone: false };
const rmEl = (id) => document.getElementById(id);
{ // 최근 추측: 접고 편 상태를 기억해요 (처음엔 접힘)
  const f = rmEl("rp-fold");
  if (f) { try { f.open = localStorage.getItem("hamtle:feedOpen") === "1"; } catch {} f.addEventListener("toggle", () => { try { localStorage.setItem("hamtle:feedOpen", f.open ? "1" : "0"); } catch {} }); }
}
const MODES = [
  ["random", "🎲 무작위 제시어", "컴퓨터가 정답을 골라요. 방장도 같이 맞히고, 맞힌 사람이 다음 방장이 돼요."],
  ["word", "✏️ 방장이 문제 내기", "방장이 정답을 정해요. 맞힌 사람이 다음 방장이 돼요."],
];
const modeName = (m) => (MODES.find((x) => x[0] === m) || MODES[0])[1];
let modePick = { make: "random", next: "random" };
let entryTab = "make";

function bindModes(wrap, where) {
  const keep = wrap.querySelector(".room-word")?.value || "";
  const cur = modePick[where];
  wrap.innerHTML = `<div class="room-src">${MODES.map(([v, l, d]) => `<button type="button" data-mode="${v}" aria-pressed="${cur === v}">${l}<small>${d}</small></button>`).join("")}</div>
    <input class="room-word" maxlength="30" placeholder="정답으로 낼 단어 (친구들에게 안 보여요)" ${cur === "word" ? "" : "hidden"}>`;
  wrap.querySelector(".room-word").value = keep;
  wrap.onclick = (e) => {
    const b = e.target.closest("[data-mode]");
    if (!b) return;
    modePick[where] = b.dataset.mode;
    bindModes(wrap, where);
    if (modePick[where] === "word") wrap.querySelector(".room-word").focus();
  };
}
function rmSay(id, text, kind = "error") { const m = rmEl(id); m.textContent = text; m.className = `message ${kind}`; }

/** 고른 방식으로 새 문제(g) 만들기. 틀리면 { err } */
async function makeRound(where, wrap) {
  const mode = modePick[where];
  if (mode === "word") {
    const typed = normalize(wrap.querySelector(".room-word").value || "");
    if (!typed) return { err: "정답으로 낼 단어를 적어 주세요" };
    const { index } = state.dict;
    const word = findWord(typed, (w) => index.has(w));
    if (!word) return { err: `'${typed}'은(는) 모르는 단어예요` };
    const id = index.get(word);
    if (state.dict.isInputOnly(id) || state.dict.hidden.has(id)) return { err: `'${word}'은(는) 문제로 낼 수 없는 단어예요` };
    return { mode, id, setter: HR.me };
  }
  const practice = await ensurePracticeData();
  const a = practice.answers;
  return { mode, id: a[Math.floor(Math.random() * a.length)], setter: "" };
}

function openRoomSheet() {
  if (!state.dict) return;
  if (RM.code) return togglePanel(true);
  rmEl("rt-make").setAttribute("aria-pressed", entryTab === "make");
  rmEl("rt-join").setAttribute("aria-pressed", entryTab === "join");
  rmEl("room-code-row").hidden = entryTab !== "join";
  rmEl("room-src-wrap").hidden = entryTab !== "make";
  rmEl("room-go").textContent = entryTab === "make" ? "방 만들기" : "방 들어가기";
  if (entryTab === "make") bindModes(rmEl("room-src-wrap"), "make");
  rmEl("room-name").value ||= localStorage.getItem("hamtle:room-name") || "";
  rmSay("room-msg", "", "");
  openSheet(rmEl("room-sheet"));
  (entryTab === "join" ? rmEl("room-code") : rmEl("room-name")).focus();
}
function togglePanel(open) { rmEl("room-panel").classList.toggle("open", open); }

async function roomGo() {
  const btn = rmEl("room-go");
  const nick = rmEl("room-name").value.trim().slice(0, 10);
  if (!nick) return rmSay("room-msg", "닉네임을 적어 주세요");
  btn.disabled = true;
  try {
    if (entryTab === "make") {
      rmSay("room-msg", "방을 만드는 중이에요… (무작위 제시어는 처음 한 번 데이터를 받아요)", "info");
      const g = await makeRound("make", rmEl("room-src-wrap"));
      if (g.err) { btn.disabled = false; return rmSay("room-msg", g.err); }
      const r = await HR.create("hamtle", { game: "hamtle", host: HR.me, hostName: nick, g: { ...g, round: 1, end: false, at: HR.TS } });
      await HR.put(`rooms/${r.room}/p/${HR.me}`, { name: nick, at: HR.TS });
      enterRoom(r.code, nick);
    } else {
      const code = rmEl("room-code").value.trim();
      if (!/^\d{4}$/.test(code)) { btn.disabled = false; return rmSay("room-msg", "방 번호 4자리를 적어 주세요"); }
      rmSay("room-msg", "방에 들어가는 중이에요…", "info");
      if (!(await HR.exists("hamtle", code))) { btn.disabled = false; return rmSay("room-msg", `${code}번 방이 없어요. 번호를 다시 확인해 주세요`); }
      const room = `hamtle-${code}`;
      const ps = (await HR.get(`rooms/${room}/p`)) || {};
      if (Object.entries(ps).some(([id, p]) => id !== HR.me && p && p.name === nick)) { btn.disabled = false; return rmSay("room-msg", `'${nick}' 닉네임은 이미 있어요. 다른 닉네임을 써 주세요`); }
      await HR.put(`rooms/${room}/p/${HR.me}`, { name: nick, at: HR.TS });
      enterRoom(code, nick);
    }
    localStorage.setItem("hamtle:room-name", nick);
    closeSheet(rmEl("room-sheet"));
  } catch (err) {
    rmSay("room-msg", `연결하지 못했어요: ${err.message}`);
  }
  btn.disabled = false;
}

function enterRoom(code, name) {
  RM.stop?.();
  Object.assign(RM, { code, room: `hamtle-${code}`, name, round: 0, data: {}, pending: [], seenEv: new Set(), winner: "", winBy: "", shownDone: false });
  sessionStorage.setItem("hamtle:room", JSON.stringify({ code, name }));
  els.roomBar.hidden = false;
  rmEl("room-panel").hidden = false;
  document.body.classList.add("in-room");
  rmEl("rb-code").textContent = code;
  rmEl("rp-code").textContent = code;
  rmEl("rp-link").textContent = roomLink();
  ++openToken; // 열리던 다른 문제는 버린다
  setInputEnabled(false); // 방 문제가 열릴 때까지 입력 막기
  showMessage("방 문제를 불러오는 중이에요…", "info");
  HR.sync(RM.room).catch(() => {});
  RM.stop = HR.listen(RM.room, (d) => { RM.data = d || {}; roomUpdate(); });
  // 접속 표시: 15초마다 '살아 있음', 창을 닫으면 '나감'
  const beat = () => HR.patch(`rooms/${RM.room}/p/${HR.me}`, { seen: HR.TS }).catch(() => {});
  clearInterval(RM.beat); clearInterval(RM.tick);
  beat(); RM.beat = setInterval(beat, 15000);
  RM.tick = setInterval(() => RM.code && renderPanel(), 2000);
}
function roomGone() {
  if (!RM.code) return;
  try { fetch(`${window.ROOM_DB}/rooms/${RM.room}/p/${HR.me}.json`, { method: "PATCH", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seen: 0, typing: 0 }) }); } catch {}
}
window.addEventListener("pagehide", roomGone);
let lastTyping = 0;
els.input.addEventListener("input", () => {
  if (!RM.code || state.puzzle?.kind !== "room" || Date.now() - lastTyping < 1500) return;
  lastTyping = Date.now();
  HR.patch(`rooms/${RM.room}/p/${HR.me}`, { typing: HR.TS }).catch(() => {});
});

async function roomResume() {
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem("hamtle:room") || "null"); } catch { saved = null; }
  if (!saved || !HR) return false;
  try {
    if (!(await HR.exists("hamtle", saved.code))) { sessionStorage.removeItem("hamtle:room"); return false; }
    await HR.put(`rooms/hamtle-${saved.code}/p/${HR.me}`, { name: saved.name, at: HR.TS });
  } catch { return false; }
  enterRoom(saved.code, saved.name);
  return true;
}

function roomLeave() {
  if (!RM.code) return;
  RM.stop?.();
  clearInterval(RM.beat); clearInterval(RM.tick);
  HR.del(`rooms/${RM.room}/p/${HR.me}`).catch(() => {});
  sessionStorage.removeItem("hamtle:room");
  Object.assign(RM, { code: "", room: "", host: false, setter: false, stop: null, round: 0 });
  els.roomBar.hidden = true;
  rmEl("room-panel").hidden = true;
  document.body.classList.remove("in-room");
  els.openGiveup.hidden = false;
  els.openGiveup.textContent = "정답 보기";
}

/** 오른쪽 방 설정 창 */
function renderPanel() {
  const d = RM.data, g = d.g || {};
  const ps = Object.entries(d.p || {}).filter(([, p]) => p && p.name);
  const done = state.puzzle?.kind === "room" && isDone();
  els.rbPeople.textContent = `${ps.length}명 · ${ps.map(([, p]) => p.name).join(", ")}`;
  rmEl("rp-count").textContent = `${ps.length}명`;
  const hostName = d.hostName || "방장";
  rmEl("rp-mode").textContent = g.mode === "word" ? `✏️ ${g.setter === HR.me ? "내가" : nim(hostOf(g.setter)) + "이"} 낸 문제` : "🎲 무작위 제시어";
  const n = state.puzzle?.kind === "room" ? state.guesses.length : 0;
  const best = n ? Math.min(...state.guesses.map((x) => x.rank)) : null;
  rmEl("rp-status").textContent = !done
    ? `${g.round || 1}번째 문제 푸는 중 · 단어 ${n}개${best !== null ? ` · 최고 ${formatRank(best)}` : ""}`
    : state.gaveUp
    ? `정답 '${state.dict.words[state.puzzle.answerId]}' 공개 · 단어 ${n}개`
    : `🎉 ${nim(RM.winner)} 정답! '${state.dict.words[state.puzzle.answerId]}' · 단어 ${n}개 · ${nim(RM.winner)}이 새 방장`;
  // 사람마다 넣은 단어 수 · 최고 순위
  const by = {};
  for (const x of state.puzzle?.kind === "room" ? state.guesses : []) {
    const o = (by[x.who] ||= { n: 0, best: Infinity }); o.n++; o.best = Math.min(o.best, x.rank);
  }
  const now = HR.now();
  const on = (p) => p.seen === undefined ? true : !!p.seen && now - p.seen < 40000; // 40초 안에 소식이 있으면 접속 중
  const sortedPs = [...ps].sort((a, b) => on(b[1]) - on(a[1]));
  rmEl("rp-people").replaceChildren(...sortedPs.map(([id, p]) => {
    const li = document.createElement("li");
    const isOn = id === HR.me || on(p);
    li.className = `${id === HR.me ? "me " : ""}${isOn ? "on" : "off"}`;
    const o = by[p.name];
    const typing = isOn && p.typing && now - p.typing < 4000 && id !== HR.me;
    li.innerHTML = `<span class="nm"><i title="${isOn ? "접속 중" : "나감"}"></i></span><span class="st"></span>`;
    li.querySelector(".nm").append((id === d.host ? "👑 " : "") + p.name);
    const st = li.querySelector(".st");
    if (typing) st.innerHTML = `<span class="typing">입력 중…</span>`;
    else st.textContent = (o ? `${o.n}개 · ${o.best === 0 ? "정답!" : "최고 " + formatRank(o.best)}` : "0개") + (isOn ? "" : " · 나감");
    return li;
  }));
  // 최근 추측 (새것부터 8개)
  const recent = (state.puzzle?.kind === "room" ? [...state.guesses] : []).sort((a, b) => b.order - a.order).slice(0, 8);
  rmEl("rp-fcount").textContent = recent.length ? `(${recent.length})` : "";
  rmEl("rp-feed").replaceChildren(...(recent.length ? recent.map((x) => {
    const li = document.createElement("li");
    li.className = `tier-${tierOf(x.rank).key}`;
    li.innerHTML = `<span class="fw"></span><b></b><span class="fr"></span>`;
    li.querySelector(".fw").textContent = x.who || "";
    li.querySelector("b").textContent = x.word;
    li.querySelector(".fr").textContent = formatRank(x.rank);
    return li;
  }) : [Object.assign(document.createElement("li"), { className: "empty", textContent: "아직 넣은 단어가 없어요" })]));
  // 방장 고르기: 정답이 나와 끝나고, 방장이 정해진 뒤에만
  const hostReady = done && !(!state.gaveUp && RM.winBy && d.host !== RM.winBy);
  const showHost = RM.host && hostReady;
  const hostBox = rmEl("rp-host");
  if (showHost && hostBox.hidden) { bindModes(rmEl("rp-src-wrap"), "next"); rmSay("rp-msg", "", ""); }
  hostBox.hidden = !showHost;
  rmEl("rp-reveal").hidden = !(RM.host && !done);
  const wait = rmEl("rp-wait");
  wait.hidden = showHost;
  wait.textContent = !done
    ? (RM.setter ? "내가 낸 문제예요. 친구들이 넣는 단어를 지켜봐요." : "맞히면 내가 다음 방장이 돼요!")
    : hostReady ? `👑 ${nim(hostName)}이 다음 문제를 고르는 중이에요.` : "새 방장을 정하는 중이에요…";
}
const nim = (n) => (String(n).endsWith("님") ? n : n + "님");
const hostOf = (id) => (RM.data.p?.[id]?.name) || RM.data.hostName || "방장";

async function roomUpdate() {
  const g = RM.data.g;
  RM.host = RM.data.host === HR.me;
  if (!g || !g.round) return renderPanel();
  if (g.round !== RM.round && !RM.loading) {
    RM.loading = true;
    const token = ++openToken;
    setInputEnabled(false);
    showMessage("방 문제를 불러오는 중이에요… (처음 한 번은 데이터를 받아요)", "info");
    let puzzle;
    try {
      puzzle = makePracticePuzzle(state.dict, await ensurePracticeData(), g.id);
    } catch (err) {
      RM.loading = false;
      return showMessage(`방 문제를 불러오지 못했어요: ${err.message}`, "error");
    }
    RM.loading = false;
    if (token !== openToken || !RM.code) return;
    puzzle.kind = "room";
    puzzle.key = null;
    RM.round = g.round;
    RM.setter = !!g.setter && g.setter === HR.me;
    RM.pending = []; RM.seenEv = new Set(); RM.winner = ""; RM.winBy = ""; RM.shownDone = false;
    closeSheet(els.answerSheet);
    startGame(puzzle, {});
    showMessage(RM.setter ? "내가 낸 문제예요. 친구들이 넣는 단어를 같이 봐요" : `방 ${RM.code}에서 같이 풀어요! 친구가 넣은 단어도 바로 보여요`, "info");
    return roomUpdate();
  }
  if (g.round === RM.round && state.puzzle?.kind === "room") roomApply(g);
  renderPanel();
}

/** 모두가 넣은 단어로 목록을 다시 만든다 */
function roomApply(g) {
  const evs = Object.entries(RM.data.ev || {}).filter(([, e]) => e && e.round === RM.round).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const list = [], seen = new Set();
  let newest = null, mineNew = null;
  const add = (word, who, by, key) => {
    if (seen.has(word)) return null;
    const id = state.dict.index.get(word);
    if (id === undefined) return null;
    seen.add(word);
    const x = { word, id, rank: state.puzzle.rankOf(id), order: list.length + 1, who, by };
    list.push(x);
    if (key && !RM.seenEv.has(key)) { RM.seenEv.add(key); newest = x; }
    return x;
  };
  for (const [k, e] of evs) add(e.word, e.name, e.by, k);
  RM.pending = RM.pending.filter((w) => !seen.has(w));
  for (const w of RM.pending) mineNew = add(w, RM.name, HR.me) || mineNew;
  state.guesses = list;
  const win = list.find((x) => x.rank === 0 && !RM.pending.includes(x.word)); // 서버에 올라간 정답만
  if (win) {
    state.solvedAt ??= Date.now(); RM.winner = win.who; RM.winBy = win.by;
    // 맞힌 사람이 다음 방장 (두 방식 모두)
    if (win.by === HR.me && RM.data.host !== HR.me) HR.patch(`rooms/${RM.room}`, { host: HR.me, hostName: RM.name }).catch(() => {});
  }
  state.gaveUp = !win && !!g.end;
  const show = mineNew || newest || (state.latest && list.find((x) => x.word === state.latest.word)) || list.at(-1);
  if (show) { renderCard(show); renderList(show); } else { els.card.hidden = true; renderList(null); }
  if (newest && newest.who !== RM.name) flash(newest.word);
  renderHints();
  els.openGiveup.hidden = !RM.host;
  els.openGiveup.textContent = "정답 공개";
  if (isDone()) {
    setInputEnabled(false);
    renderDone();
    if (!RM.shownDone) { RM.shownDone = true; openSheet(els.answerSheet); }
  } else {
    els.solvedBar.hidden = true;
    setInputEnabled(!RM.setter);
  }
}

function roomSend(word) {
  RM.pending.push(word);
  roomApply(RM.data.g || {});
  renderPanel();
  lastTyping = 0;
  HR.patch(`rooms/${RM.room}/p/${HR.me}`, { typing: 0 }).catch(() => {});
  HR.push(`rooms/${RM.room}/ev`, { round: RM.round, by: HR.me, name: RM.name, word, at: HR.TS })
    .catch(() => { RM.pending = RM.pending.filter((w) => w !== word); roomApply(RM.data.g || {}); showMessage("보내지 못했어요. 인터넷 연결을 확인해 주세요", "error"); });
}

async function roomNew() {
  const btn = rmEl("rp-new");
  btn.disabled = true;
  try {
    rmSay("rp-msg", "새 문제를 준비하는 중이에요…", "info");
    const g = await makeRound("next", rmEl("rp-src-wrap"));
    if (g.err) { btn.disabled = false; return rmSay("rp-msg", g.err); }
    await HR.put(`rooms/${RM.room}/g`, { ...g, round: (RM.data.g?.round || 0) + 1, end: false, at: HR.TS });
    rmEl("rp-src-wrap").querySelector(".room-word").value = "";
    togglePanel(false);
  } catch (err) { rmSay("rp-msg", `시작하지 못했어요: ${err.message}`); }
  btn.disabled = false;
}
function roomReveal() {
  if (!RM.host || !confirm("정답을 공개하고 이번 문제를 끝낼까요?")) return;
  HR.patch(`rooms/${RM.room}/g`, { end: true }).catch(() => {});
}

els.roomBar = rmEl("room-bar");
els.rbPeople = rmEl("rb-people");
rmEl("open-room").addEventListener("click", openRoomSheet);
rmEl("rb-open").addEventListener("click", () => togglePanel(!rmEl("room-panel").classList.contains("open")));
rmEl("rp-close").addEventListener("click", () => togglePanel(false));
rmEl("rt-make").addEventListener("click", () => { entryTab = "make"; openRoomSheet(); });
rmEl("rt-join").addEventListener("click", () => { entryTab = "join"; openRoomSheet(); });
rmEl("room-go").addEventListener("click", roomGo);
for (const id of ["room-code", "room-name"]) rmEl(id).addEventListener("keydown", (e) => { if (e.key === "Enter") roomGo(); });
rmEl("rp-new").addEventListener("click", roomNew);
const roomLink = () => { const u = new URL(location.href); u.search = ""; u.hash = ""; u.searchParams.set("room", RM.code); return u.href; };
rmEl("rp-invite").addEventListener("click", () => HR.invite(roomLink(), rmEl("rp-invite"), `햄틀 ${RM.code}번 방`));
rmEl("rp-reveal").addEventListener("click", roomReveal);
rmEl("rp-leave").addEventListener("click", () => { roomLeave(); openPuzzle(latestNo()); });

init();
