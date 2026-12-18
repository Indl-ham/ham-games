// 정적 데이터 파일을 읽어 오는 부분.
//   data/words.json      단어 배열 (배열 순서 = 단어 번호)
//   data/answers.json    문제 순서대로 정답 단어 번호
//   data/meta.json       {"rankable": N, "dim": D, "vectorParts": K}
//                        단어 번호 N부터는 입력 전용(드문 단어, 순위 없음)
//   data/ranks/NNNN.bin  문제 NNNN의 순위: 단어 번호를 3바이트(빅엔디언)씩, 1위부터
//   data/practice.json   연습 모드 정답 단어 번호
//   data/vectors/K.bin   순위 대상 단어 벡터 (int8, 단어마다 D바이트, 단어 번호 순서). 연습 모드에서
//                        정답이 정해지면 브라우저에서 순위를 즉석 계산한다

// 페이지 위치와 상관없이 이 모듈 기준으로 data/ 폴더를 찾는다.
const dataUrl = (path) => new URL(`../data/${path}`, import.meta.url);

export const OUT_OF_RANGE = Infinity; // 순위 파일에 없는 단어 = '1만 위 밖'
export const TOP_N = 10_000;           // 순위를 매기는 단어 수 (정답 제외)

// 데이터를 base64 텍스트로 묶어 둔 빌드(claude.ai artifact용, tools/make_artifact.py)도 읽는다.
//   meta.packed = { ranksPerFile: G }  → data/ranks/gK.txt 한 줄 = 문제 하나 (base64)
//                                      data/vectors/K.txt = base64
function fromBase64(text) {
  const clean = text.trim();
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(clean);
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const rankGroups = new Map(); // 묶음 번호 → Promise<string[]>

async function packedRanks(packed, no) {
  const g = Math.floor((no - 1) / packed.ranksPerFile);
  if (!rankGroups.has(g)) {
    const p = fetchOk(dataUrl(`ranks/g${g}.txt`)).then((r) => r.text()).then((t) => t.split("\n"));
    p.catch(() => rankGroups.delete(g));
    rankGroups.set(g, p);
  }
  const lines = await rankGroups.get(g);
  return fromBase64(lines[(no - 1) % packed.ranksPerFile] || "");
}

async function fetchOk(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} 를 불러오지 못했어요 (${res.status})`);
  return res;
}

export async function loadDictionary() {
  const [words, answers, meta] = await Promise.all([
    fetchOk(dataUrl("words.json")).then((r) => r.json()),
    fetchOk(dataUrl("answers.json")).then((r) => r.json()),
    // meta.json 이 없으면(예전 데이터) 모든 단어가 순위 대상
    fetch(dataUrl("meta.json")).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  const index = new Map(words.map((w, i) => [w, i]));
  const rankable = Number.isInteger(meta.rankable) ? meta.rankable : words.length;
  // hidden: 비하어. 순위는 그대로지만 정답 화면 상위 목록·힌트에는 보여 주지 않는다
  const hidden = new Set(Array.isArray(meta.hide) ? meta.hide : []);
  return { words, answers, index, meta, rankable, hidden, isInputOnly: (id) => id >= rankable };
}

/**
 * 문제 하나를 불러온다.
 * @returns {{ no: number, answerId: number, rankOf: (id: number) => number, ranked: Uint32Array }}
 *   rankOf: 정답이면 0, 순위 파일에 있으면 1부터의 순위, 없으면 OUT_OF_RANGE
 */
export async function loadPuzzle(dict, no) {
  const answerId = dict.answers[no - 1];
  if (answerId === undefined) throw new Error(`No.${no} 문제가 없어요`);
  const packed = dict.meta.packed;
  const bytes = packed
    ? await packedRanks(packed, no)
    : new Uint8Array(await (await fetchOk(dataUrl(`ranks/${String(no).padStart(4, "0")}.bin`))).arrayBuffer());

  const ranked = new Uint32Array(bytes.length / 3);
  for (let i = 0; i < ranked.length; i++) {
    ranked[i] = (bytes[i * 3] << 16) | (bytes[i * 3 + 1] << 8) | bytes[i * 3 + 2];
  }
  return makePuzzle(no, answerId, ranked);
}

function makePuzzle(no, answerId, ranked) {
  const rankById = new Map();
  for (let i = 0; i < ranked.length; i++) rankById.set(ranked[i], i + 1);
  return {
    no,
    answerId,
    ranked,
    rankOf(id) {
      if (id === answerId) return 0;
      return rankById.get(id) ?? OUT_OF_RANGE;
    },
  };
}

/**
 * 연습 모드 데이터(정답 목록 + 단어 벡터)를 불러온다. 벡터가 커서(수십 MB) 연습 모드를 처음 열 때만 부른다.
 * @param {(loaded: number, total: number) => void} [onProgress] 받은 바이트 수 알림
 * @returns {{ answers: number[], vectors: { dim: number, data: Int8Array, norms: Float32Array } }}
 */
let practiceCache = null;

/** loadPractice 를 한 번만 부르도록 결과를 기억해 둔다 */
export function loadPracticeOnce(dict, onProgress) {
  practiceCache ??= loadPractice(dict, onProgress).catch((err) => {
    practiceCache = null; // 실패하면 다음에 다시 시도
    throw err;
  });
  return practiceCache;
}

export async function loadPractice(dict, onProgress) {
  const { dim, vectorParts } = dict.meta;
  if (!dim || !vectorParts) throw new Error("연습 모드 데이터가 없어요");
  const answers = await fetchOk(dataUrl("practice.json")).then((r) => r.json());

  const total = dict.rankable * dim;
  const data = new Int8Array(total);
  let loaded = 0;
  // 파일마다 따로 받되, 단어 번호 순서대로 이어 붙인다. 진행 상황은 파일 하나를 다 받을 때마다 알린다
  const parts = await Promise.all(
    Array.from({ length: vectorParts }, async (_, k) => {
      const buf = dict.meta.packed
        ? fromBase64(await (await fetchOk(dataUrl(`vectors/${k}.txt`))).text()).buffer
        : await (await fetchOk(dataUrl(`vectors/${k}.bin`))).arrayBuffer();
      loaded += buf.byteLength;
      onProgress?.(loaded, total);
      return new Int8Array(buf);
    }),
  );
  let offset = 0;
  for (const part of parts) {
    if (offset + part.length > total) break;
    data.set(part, offset);
    offset += part.length;
  }
  if (offset !== total) throw new Error(`단어 벡터 크기가 맞지 않아요 (${offset} / ${total})`);

  const norms = new Float32Array(dict.rankable);
  for (let w = 0; w < dict.rankable; w++) {
    let s = 0;
    for (let j = w * dim, end = j + dim; j < end; j++) s += data[j] * data[j];
    norms[w] = Math.sqrt(s) || 1;
  }
  return { answers, vectors: { dim, data, norms } };
}

/**
 * 연습 문제 하나를 즉석으로 만든다: 정답과 코사인 유사도가 높은 순으로 1만 개.
 * 매일 문제(loadPuzzle)와 같은 모양을 돌려준다. no 는 null.
 */
export function makePracticePuzzle(dict, practice, answerId) {
  const { dim, data, norms } = practice.vectors;
  const n = dict.rankable;
  const a = answerId * dim;
  const scores = new Float32Array(n);
  for (let w = 0; w < n; w++) {
    let s = 0;
    for (let i = 0, j = w * dim; i < dim; i++, j++) s += data[a + i] * data[j];
    scores[w] = s / norms[w];
  }
  scores[answerId] = -Infinity;
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort((x, y) => scores[y] - scores[x] || x - y); // 같은 점수면 단어 번호 순
  return makePuzzle(null, answerId, order.slice(0, Math.min(TOP_N, n - 1)));
}
