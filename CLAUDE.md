# ham-games 규칙

## 게임 모음으로 돌아가는 버튼 (단어 사슬 배틀 이후 새 게임 모두)
- 화면 왼쪽 위에 고정된(`position:fixed`) 알약 모양 버튼 `← 게임 모음`을 `<body>` 바로 다음에 넣는다.
- 사이트 안에서는 `href="../"`.
- 스타일은 `word-chain/index.html`의 `.back-pill`을 그대로 쓰고, 색은 그 게임의 `--panel`, `--ink`, `--line`, `--acc` 변수를 따른다.
- 버튼이 제목을 가리지 않도록 첫 화면 위쪽에 여백(약 72px)을 둔다.
- 구구단·더하기·나눗셈·햄틀의 기존 `.hub-wrap` 버튼은 그대로 둔다.
- 인생 시뮬레이터(`life/`, `common/lifehist.js`를 쓰는 시뮬)는 예외: 버튼을 `position:absolute`로 두어 스크롤하면 사라지게 하고, 시간 막대(`.timebox`)가 `sticky`로 맨 위에 붙는다.

## 새 게임 추가
- 게임마다 폴더 하나(`이름/index.html`), 첫 화면 `index.html`의 `GAMES` 배열과 README에 한 줄씩 추가.
- `GAMES` 항목에는 `cat`(수학 / 국어·낱말 / 사회 / 과학 / 영어 / 놀이·기억력)을 꼭 넣는다. 첫 화면은 갈래별로 접고 펼 수 있다.

## 지도 자료
- `korea-map/`의 시·도 경계는 southkorea/southkorea-maps 저장소(통계청 2018 자료)를 단순화해 넣었다.

## 저작권
- 글꼴은 Google Fonts의 OFL 글꼴만 쓴다. 새 글꼴을 쓰면 README의 '사용한 자료와 출처'에 적는다.
- 남의 그림·소리·캐릭터·게임 이름을 가져오지 않는다. 그림은 CSS·SVG, 소리는 Web Audio로 직접 만든다.
- 문제와 문장은 새로 쓴다. 교과서나 문제집 문장을 그대로 옮기지 않는다.
