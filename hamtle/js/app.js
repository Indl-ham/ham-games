import { loadDictionary, loadPuzzle, loadPracticeOnce, makePracticePuzzle } from "./data.js";
import { findWord, normalize } from "./josa.js";
import { tierOf, formatRank, barPosition, nextTierText } from "./tiers.js";
import { todayNo, puzzleDateLabel, msUntilNextPuzzle } from "./date.js";
import {
  loadGame, loadPlay, savePlay, hasSeenHelp, markHelpSeen, loadPracticeSeen, addPracticeSeen,
} from "./storage.js";
import { encodeChallenge, decodeChallenge } from "./challenge.js";
import { computeStats, shareText } from "./stats.js";
import { renderMap, renderFlow } from "./viz.js";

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
  hints: { length: false, thousand: false },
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
  if (!hasSeenHelp()) {
    markHelpSeen();
    openSheet(els.helpSheet);
  }
}

const isDone = () => !!(state.solvedAt || state.gaveUp);

/* ---------- 문제 열기 ---------- */

let openToken = 0;

async function openPuzzle(no, { keepMessage = false } = {}) {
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
  state.hints = { length: false, thousand: false };

  // 저장된 기록 되살리기 (순위는 지금 데이터로 다시 계산)
  const saved = loadPlay(puzzle.key);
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
  if (!isDone()) els.input.focus();
}

function renderHeader() {
  const { no, kind } = state.puzzle;
  els.newPuzzle.hidden = true;
  els.nextPractice.hidden = kind !== "practice";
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
  return kind === "practice" ? "연습 문제" : kind === "challenge" ? "친구 문제" : `No.${no}`;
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
    showMessage(`'${word}'은(는) 이미 넣은 단어예요`, "info");
    renderCard(existing);
    renderList(existing);
    flash(existing.word);
    return;
  }

  const id = index.get(word);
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
  els.cardRank.textContent = formatRank(g.rank);
  els.cardOrder.textContent = `${g.order}번째 추측 · ${t.desc}`;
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
      li.className = `row tier-${tierOf(g.rank).key}`;
      if (g === latest) li.classList.add("latest");
      if (g.word === state.selected) li.classList.add("selected");
      li.dataset.word = g.word;
      li.title = `${g.order}번째 추측`;
      li.addEventListener("click", () => select(g.word));
      li.innerHTML = `
        <span class="dot" aria-hidden="true"></span>
        <span class="word"></span>
        <span class="rank">${formatRank(g.rank)}</span>`;
      li.querySelector(".word").textContent = g.word;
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
  row.classList.add("flash");
  row.scrollIntoView({ block: "nearest", behavior: "smooth" });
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
  els.answerSummary.textContent = state.gaveUp
    ? `${n}번 추측 후 정답을 봤어요${counted ? " · 실패로 기록돼요" : ""}`
    : `${n}번 만에 맞혔어요`;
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
    hintsUsed: state.hints.length || state.hints.thousand,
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
  if (!isDone()) els.input.focus();
});
els.openHint.addEventListener("click", () => {
  renderHints();
  openSheet(els.hintSheet);
});
els.hintLength.addEventListener("click", () => useHint("length"));
els.hintThousand.addEventListener("click", () => useHint("thousand"));
els.openGiveup.addEventListener("click", () => openSheet(els.giveupSheet));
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

init();
