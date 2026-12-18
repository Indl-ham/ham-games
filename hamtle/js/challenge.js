// 친구 도전 링크: 정답 단어 번호를 짧은 코드로 바꿔 주소(?c=코드)에 담는다.
// 링크를 보고 바로 정답을 알 수 없게 번호를 섞어 둔다 (암호는 아님 — 기획서 '친구용이라 감수').
//   코드 = 섞은 번호(36진수 4자리) + 확인 문자 1자리. 잘못 옮겨 적은 링크를 걸러 낸다.

const M = 1 << 20; // 단어 번호는 2^20(약 100만) 미만
const A = 0x9e37; // 홀수라서 M 에 대해 역원이 있다
const B = 0x5a5a5;
const INV = (() => {
  let x = A; // 뉴턴 반복으로 A 의 역원 (mod 2^20)
  for (let i = 0; i < 5; i++) x = (x * ((2 - ((A * x) % M) + M) % M)) % M;
  return x;
})();

const check = (id) => ((id * 31 + 7) % 36).toString(36);

export function encodeChallenge(id) {
  const x = (((id * A) % M) + B) % M;
  return x.toString(36).padStart(4, "0") + check(id);
}

/** 코드 → 단어 번호. 틀린 코드면 null */
export function decodeChallenge(code) {
  if (typeof code !== "string" || !/^[0-9a-z]{5}$/.test(code)) return null;
  const x = parseInt(code.slice(0, 4), 36);
  if (!(x < M)) return null;
  const id = ((((x - B + M) % M) * INV) % M);
  return check(id) === code[4] ? id : null;
}
