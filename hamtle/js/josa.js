// 입력을 정리하고, 사전에 없으면 끝에 붙은 조사를 떼어 사전 단어를 찾는다.
// 브라우저에는 형태소 분석기가 없으므로 "사전에 있는가"를 기준으로 판단한다:
// 입력 그대로 사전에 있으면 그대로 쓰고(예: '도로'), 없을 때만 조사를 뗀다(예: '바다로' → '바다').

// 짧은 조사부터 떼어 본다: 남는 단어가 긴 쪽을 먼저 찾는다
// ('고양이다' → '고양이'+'다' 를 '고양'+'이다' 보다 먼저).
const JOSA = [
  "에서부터", "으로부터", "에게서는", "한테서는",
  "에서는", "에서도", "에게는", "에게도", "한테는", "한테도", "으로는", "으로도",
  "으로서", "으로써", "에게서", "한테서", "까지는", "까지도", "부터는", "보다는",
  "이라고", "이라는", "이랑은", "처럼은",
  "에서", "에게", "한테", "께서", "으로", "로서", "로써", "까지", "부터", "보다",
  "처럼", "같이", "마저", "조차", "밖에", "이랑", "하고", "이나", "이든", "이며",
  "이고", "이야", "이요", "라고", "라는", "에는", "에도", "로는", "로도", "만큼",
  "만은", "만도", "이지", "이다", "입니다", "이에요", "예요",
  "은", "는", "이", "가", "을", "를", "의", "에", "께", "로", "와", "과", "도",
  "만", "랑", "나", "든", "며", "야", "아", "요", "지", "다", "여",
].sort((a, b) => a.length - b.length);

/** 공백 제거, 유니코드 정규화(NFC: 맥 입력기의 풀어 쓴 한글 대비), 한글만 남기기 */
export function normalize(raw) {
  return (raw || "").normalize("NFC").replace(/\s+/g, "").trim();
}

/**
 * 사전에서 찾을 단어를 돌려준다. 못 찾으면 null.
 * @param {string} raw 사용자가 입력한 그대로
 * @param {(w: string) => boolean} has 사전에 있는지 확인하는 함수
 */
export function findWord(raw, has) {
  const word = normalize(raw);
  if (!word) return null;
  if (has(word)) return word;
  // 조사를 한 번 떼어 보고, 그래도 없으면 한 번 더 뗀다('바다에서는' 같은 겹친 꼴 대비).
  for (const stem of stripOnce(word)) {
    if (has(stem)) return stem;
  }
  for (const stem of stripOnce(word)) {
    for (const stem2 of stripOnce(stem)) {
      if (has(stem2)) return stem2;
    }
  }
  return null;
}

/** 끝에서 조사 하나를 뗀 후보들 (짧은 조사를 뗀 것 = 긴 단어부터) */
function stripOnce(word) {
  const out = [];
  for (const j of JOSA) {
    if (word.length > j.length && word.endsWith(j)) {
      out.push(word.slice(0, -j.length));
    }
  }
  return out;
}
