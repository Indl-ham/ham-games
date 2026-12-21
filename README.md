# ham-games — 게임 모음

로그인 없이 열리는 정적 사이트입니다 (GitHub Pages).

- `index.html` — 게임 모음 (첫 화면)
- `gugudan/` 구구단 게임 · `addition/` 더하기 게임 · `subtraction/` 빼기 게임 · `division/` 나눗셈 도전 · `arithmetic/` 사칙연산 게임 · `hamtle/` 햄틀 · `word-chain/` 단어 사슬 배틀 · `market/` 경제 시장 게임 · `riddle/` 수수께끼 놀이(수수께끼·넌센스·스무고개) · `stopwatch/` 몇 초 맞히기 · `spelling/` 맞춤법 OX 대결 · `estimate/` 어림하기 대결 · `korea-map/` 우리나라 지도 퍼즐 · `memory/` 카드 짝 맞추기 · `bingo/` 숫자 빙고 · `sentence/` 문장 순서 맞추기 · `escape/` 교실 방탈출 · `territory/` 퀴즈 땅따먹기 · `ecosystem/` 생태계 균형 게임 · `pizza/` 분수 피자 가게 · `timeline/` 역사 연표 줄 세우기 · `block-tower/` 알파벳 블록 탑 · `circuit/` 전기 회로 퍼즐 · `farm-area/` 넓이 땅따먹기 농장 · `clock/` 시계탑 시각 맞추기 · `spacing/` 원고지 띄어쓰기 · `proverb/` 속담 낚시 · `moon/` 달 관찰 일기 · `directions/` 길 안내 마을 · `angle/` 각도 등대 · `mixture/` 혼합물 분리 실험실 · `map-quest/` 지도 탐험대 · `rhythm/` 리듬 메아리 · `numberline/` 수직선 다트 · `honorific/` 높임말 편지 · `blocks/` 쌓기나무 공방 · `shadow/` 해와 그림자 · `where-cat/` 고양이는 어디에? · `recycle/` 분리배출 공장 · `mimetic/` 흉내말 극장 · `shop/` 꼬마 문구점 계산대 · `water-state/` 물의 변신 연구소 · `calendar/` 달력 탐정 · `village/` 어느 마을 엽서일까? · `missing/` 보물 선반의 비밀 · `pattern/` 규칙 구슬 공방 · `punctuation/` 문장 부호 타자기 · `plant/` 강낭콩 관찰 일기 · `word-bakery/` 알파벳 쿠키 빵집 · `allowance/` 용돈 기입장 챌린지 · `candy-jar/` 마지막 사탕 작전 · `symmetry/` 거울 타일 공방 · `life/` 인생 시뮬레이터 · `joseon-life/` 조선 인생 시뮬레이터 · `medieval-life/` 중세 유럽 인생 시뮬레이터 · `samguk-life/` 삼국·고려 위인 인생 시뮬레이터 · `fantasy-life/` 별빛 대륙 모험 · `solar/` 태양계 탐사선 · `bunny-farm/` 토끼네 당근밭

랭킹은 구글 시트로 모두 함께 봅니다(`common/rank.js`, 연결이 안 되면 각 기기에 저장).

각자 컴퓨터로 같이 하기(방 모드): 방장이 4자리 방 번호를 만들면 친구들이 닉네임으로 들어옵니다(Firebase 실시간 데이터베이스, `common/room.js`).
- 단어 사슬 배틀: `word-chain/room.html` (차례대로 이어 말하기)
- 구구단·더하기·빼기·사칙연산·나눗셈: `common/roomquiz.js` — 모두 같은 문제를 같은 순서로 풀고, 점수와 걸린 시간으로 실시간 순위를 겨룹니다. 방장이 닉네임을 비우면 선생님 화면(순위만 크게)이 됩니다.
- 모둠 문제 게임 32종(맞춤법·속담·문장 부호·시계·달력·지도·태양계 등): `HamRQ.team` 한 줄로 연결. 방에서는 각자 '혼자' 모드로, 방장이 고른 문제 수(5·10·15)만큼 같은 문제를 풉니다. 문제마다 같은 씨앗으로 난수를 다시 맞춰서, 답을 다르게 골라도 다음 문제가 같습니다.
- 수수께끼·넌센스: 같은 문제를 각자 풀고 점수로 순위. 스무고개 방(`riddle/twenty.html`): 출제자가 비밀 정답을 정하면(해시로만 저장) 참가자가 질문을 적고 출제자가 예·아니요로 대답, 정답 칸에 적어 맞힙니다.
- 놀이·기억력 7종(몇 초 맞히기·카드 짝 맞추기·교실 방탈출·퀴즈 땅따먹기·리듬 메아리·보물 선반의 비밀·마지막 사탕 작전): 각자 혼자 모드로 같은 판을 하고 게임마다 맞는 점수(차이 합·틀린 횟수·연 자물쇠·땅 점수 등)로 순위.
- 모든 방 모드: 방을 만들면 '🔗 초대 링크 보내기' 버튼이 생깁니다(폰·태블릿은 공유 창, 컴퓨터는 링크 복사). 링크를 열면 방 번호가 채워진 '방 들어가기' 창이 떠서 닉네임만 넣으면 됩니다.
- 햄틀 단어 추가: 단어 목록에 없거나 순위가 없던 학교 단어 76개(무궁화·태극기·세종대왕·미세먼지·붕어빵 등)를 순위 대상에 넣었습니다. 원래 계산 프로그램이 없어서 뜻이 가까운 단어 2~5개의 뜻 자료를 평균 내어 만든 근삿값이고, 단어와 참고한 단어 목록은 `hamtle/data/added-words.txt`에 있습니다. 힌트에 '첫 글자 초성 보기'도 있습니다.
- 햄틀: 👥 버튼으로 방 만들기·들어가기. 방장이 🎲 무작위 제시어(방장도 같이 풀기) 또는 ✏️ 방장이 문제 내기를 고르고(두 방식 모두 맞힌 사람이 다음 방장), 모두가 넣은 단어가 '누구·단어·몇 위'로 함께 보입니다. 다음 문제는 정답이 나오고 방장이 정해진 뒤 오른쪽 방 설정 창에서 고릅니다.
- 토끼네 당근밭: 일반 모드로 같은 퍼즐을 풀고 걸린 시간(힌트 1번 = 30초)으로 순위. 일일 도전 순위는 랭킹 시트(`daily-날짜`)에 하루 한 번 올라가요.
- 어림하기 대결·숫자 빙고·넓이 땅따먹기 농장: 각자 혼자 같은 문제·같은 주사위로 하고 점수(빙고는 몇 번째 문제에서 빙고했는지, 농장은 일군 넓이)로 순위.

## 사용한 자료와 출처
- 글꼴: Jua, Gowun Dodum, Gaegu, Yeon Sung, Poor Story, Gamja Flower, Song Myung, Gowun Batang, Fredoka, Hi Melody, Nanum Pen Script, Dongle, Single Day, East Sea Dokdo, Do Hyeon, Hahmlet, Gugi, Sunflower — Google Fonts, SIL Open Font License 1.1
- 지도(`korea-map/`): 시·도 경계는 통계청(KOSTAT) 2018 자료를 정리한 southkorea/southkorea-maps 저장소에서 가져와 단순화했습니다. (KOSTAT: 자유롭게 공유·변형 가능)
- 단어 사슬 배틀 사전(`word-chain/dict.txt`): 국립국어원 표준국어대사전·우리말샘·한국어기초사전의 명사 33만 3,242개(방언·옛말·북한어 제외). 표준국어대사전 전체 내려받기 자료(2023-09-06판), AIPMP/korean-dict의 우리말샘 가공 목록(2026-11-04판, CC BY-SA 2.0 KR), spellcheck-ko/hunspell-dict-ko 정리 자료(CC BY-SA 4.0), p-sw/STDICT_WORD_DB를 합쳤습니다. 원자료 출처: 국립국어원. 사전 낱말 두 개를 붙인 합성어도 인정합니다.
- 문제·문장·그림·효과음은 이 사이트를 위해 새로 만들었습니다. 그림은 CSS·SVG로 그렸고, 효과음은 브라우저에서 직접 만듭니다. 이모지는 각 기기의 글꼴로 보입니다.
