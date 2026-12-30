# Baby Lotion: Handover Quest

흩어진 인수인계 자료를 넣으면, 후임자가 풀면서 배우는 퀘스트로 바꿔 줍니다. 화면은 한국어와 영어를 지원합니다.
Notion AI Hackathon Seoul(2026-11-21) 1위 작품을 실제로 쓸 수 있게 다시 만드는 저장소입니다.

[English](README.md) | 한국어 | [42초 영상 보기](docs/baby-lotion.mp4)

| 선배가 자료를 넣으면 | 후임자가 퀘스트로 풀고 |
| --- | --- |
| ![자료를 붙여 넣는 첫 화면](docs/home.png) | ![퀘스트를 푸는 화면](docs/quest.png) |
| **진행이 보드에 쌓이고** | **선배가 확인합니다** |
| ![퀘스트 보드](docs/board.png) | ![선배 확인 화면](docs/senior.png) |

## <img src="https://cdn.simpleicons.org/notion/000/fff" width="26" alt=""> 노션 연결하기

코드 없이 세 단계면 됩니다. Claude 계정과 노션 워크스페이스가 필요합니다.

![1단계 노션 연결하기, 2단계 Baby Lotion 넣기, 3단계 자료 링크 붙여 넣기](docs/connect-notion.ko.gif)

1. **노션 연결하기**: [claude.ai/plugins](https://claude.ai/plugins)에서 **Notion**을 찾아 **Connect**를 누르고 워크스페이스를 고릅니다.
2. **Baby Lotion 넣기**: [파일을 내려받고](https://github.com/seoseohee/BabyLotion/raw/main/skill/baby-lotion.zip), 같은 화면에서 **Add**, **Upload plugin**을 차례로 눌러 올립니다.
3. **자료 링크 붙여 넣기**: 새 대화에서 "이 노션 페이지로 인수인계 만들어줘"라고 쓰고 링크를 붙입니다. 몇 가지 질문에 답하면 노션에 퀘스트가 생깁니다.

만든 뒤에는 노션에서 허브를 열어 후임자를 **편집 가능**으로 초대하세요. 사이드바에 Plugins 대신 Customize가 보이면 노션은 Connectors에서, 파일은 Skills에서 넣습니다. 스킬이 돌지 않으면 Settings > Capabilities에서 코드 실행이 켜져 있는지 보세요.

## 바로 실행하기

Node.js 22.23.4 이상, npm 10.9.9 이상이 필요합니다.

```sh
git clone https://github.com/seoseohee/BabyLotion.git
cd BabyLotion
npm install
npm run dev
```

브라우저에 화면이 뜨면 **예시 자료로 해 보기**를 눌러 보세요. Claude나 노션 계정 없이도 끝까지 돌아갑니다. 이때 Claude와 노션은 정해진 답만 하는 가짜입니다.

주소 뒤에 역할을 붙이면 다른 사람으로 볼 수 있습니다. 같은 브라우저에서 탭을 두 개 열면 선배와 후임자를 함께 시험할 수 있습니다.

| 주소 | 역할 |
| --- | --- |
| `/web.html` | 선배(페이지 주인) |
| `/web.html?as=junior` | 초대받은 후임자 |
| `/web.html?as=guest` | 링크만 받은 외부인. 저장 권한과 Claude가 없음 |
| `/web.html?as=offline` | Claude를 쓸 수 없는 선배 |

저장된 데이터를 지우려면 브라우저 콘솔에서 `localStorage.clear()`를 실행하고 새로고침하세요.

### 명령어

| 명령어 | 하는 일 |
| --- | --- |
| `npm run dev` | 웹 앱을 개발 모드로 실행 |
| `npm run preview` | 노션 블록을 샘플 데이터(`data/`)로 미리 보기 |
| `npm run check` | 타입 검사 |
| `npm test` | 게임 규칙과 자료 정리 코드 시험 |
| `npm run web` | 웹 앱을 HTML 파일 하나로 묶기 |
| `npm run skill` | Claude 스킬을 `skill/baby-lotion.zip`으로 묶기 |

## 작동 구조

![선배가 어수선한 자료를 넣으면 Claude가 몇 가지를 묻고 매뉴얼과 퀘스트를 씁니다. 노션 속 Baby Lotion이 후임자에게 퀘스트와 힌트를 주고 답을 받습니다. 마지막 퀘스트는 선배가 승인합니다.](docs/how-it-works.ko.gif)

![자료가 Claude의 Baby Lotion 스킬로 들어가고, 스킬과 퀘스트 지도가 같은 노션 데이터베이스를 읽고 씁니다. 노하우 로그는 다음 인수인계의 자료가 됩니다.](docs/architecture.ko.png)

- <img src="https://cdn.simpleicons.org/notion/000/fff" width="16" alt=""> **모든 기록은 노션에 있습니다.** Claude와 퀘스트 지도가 같은 DB를 읽고 쓰므로, 대화로 풀다가 지도에서 이어 풀 수 있습니다.
- **흩어진 자료는 먼저 업무별로 정리합니다.** 자료끼리 다르면 선배에게 묻고, 답이 없으면 더 최근 자료를 따릅니다. 어느 쪽이 최근인지 모르면 `확인 필요`로 남기고 퀘스트로 내지 않습니다. 선배가 정리한 표를 확인한 뒤에 퀘스트를 씁니다.
- **답이 하나인 문제는 코드가 채점합니다.** 글로 쓴 답은 Claude나 선배가 봅니다.
- **블록에는 필요한 권한만 줍니다.** DB 세 개를 읽고, 고치는 것은 퀘스트 보드만, 노하우 로그에는 새 줄만 추가합니다.

## 무엇이 들어 있나

같은 게임을 세 가지 방법으로 쓸 수 있습니다.

| | 웹 앱 | 노션 블록 | Claude 스킬 |
| --- | --- | --- | --- |
| 쓰는 곳 | Claude 아티팩트 링크 | 노션 페이지 안 | Claude 대화 |
| 자료로 퀘스트 만들기 | 됨 | 안 됨(스킬로 만든 DB를 연결) | 됨 |
| 저장하는 곳 | 아티팩트 저장소 | 노션 DB 3개 | 노션 DB 3개 |
| 필요한 것 | Claude 계정 | 노션 비즈니스 이상 요금제, Workers 권한 | Claude 계정, 노션 커넥터 |
| 코드 | `src/web/` | `App.tsx`, `notion.tsx` | `skill/baby-lotion/` |

웹 앱과 노션 블록은 퀘스트 화면, 선배 화면, 게임 규칙을 함께 씁니다. **공용 파일을 고치면 양쪽을 모두 확인해야 합니다.**

## 폴더 구조

```
├─ blocks/handover-quest/
│  ├─ src/
│  │  ├─ i18n.ts           한국어와 영어 전환                  (공용)
│  │  ├─ rules.ts          게임 규칙: 채점, 잠금 해제, XP       (공용)
│  │  ├─ store.ts          저장 방식을 감추는 인터페이스        (공용)
│  │  ├─ Quest.tsx         퀘스트 풀기, 표지, 완료 화면         (공용)
│  │  ├─ Senior.tsx        선배 확인 화면                       (공용)
│  │  ├─ Map.tsx, Mascot.tsx, bits.tsx, style.css               (공용)
│  │  ├─ App.tsx, index.tsx, notion.tsx    노션 블록 전용
│  │  └─ web/              웹 앱 전용
│  │     ├─ main.tsx         사이드바, 화면 전환, 홈
│  │     ├─ Create.tsx       자료 넣기 → 빈틈 질문 → 정리 확인 → 검토
│  │     ├─ HandoverPage.tsx 인수인계 페이지, 초대, 매뉴얼, 노하우
│  │     ├─ Board.tsx        보드와 표 보기
│  │     ├─ ai.ts            Claude에게 보내는 지시문, 번역
│  │     ├─ pack.ts          비밀번호 가리기, Claude 답과 번역 정리
│  │     ├─ files.ts         파일에서 글자 꺼내기
│  │     ├─ notionLink.ts    노션 가져오기와 내보내기
│  │     └─ data.ts          저장과 불러오기
│  └─ dev/fake-claude.ts   개발용 가짜 Claude (빌드에는 안 들어감)
├─ src/index.ts            노션 블록 선언: 연결할 DB와 권한
├─ skill/baby-lotion/      Claude 스킬
├─ data/                   노션 블록 미리 보기용 샘플
├─ scripts/pack-skill.mjs  스킬 묶기
└─ docs/                   README 그림
```

### 이걸 고치려면

| 하고 싶은 것 | 볼 파일 |
| --- | --- |
| 퀘스트가 별로일 때, 채점이 후하거나 박할 때 | `src/web/ai.ts`(웹), `skill/baby-lotion/references/quest-design.md`(스킬) |
| 자료를 묶는 방법, 어긋난 내용을 고르는 규칙 | `src/web/ai.ts`의 `organize`(웹), `skill/baby-lotion/SKILL.md` 3-2(스킬). 두 곳을 함께 고칩니다 |
| XP, 레벨, 잠금 해제 규칙 | `src/rules.ts`와 `rules.test.ts` |
| 화면 문구, 영어 표현 | 그 문구가 있는 파일의 `L("한국어", "English")` |
| 색, 글꼴, 간격 | `src/style.css` |
| 받을 수 있는 파일 형식 추가 | `src/web/files.ts` |
| 노션 DB에 칸 추가 | `src/index.ts`(맨 위 폴더), `notion.tsx`, `skill/baby-lotion/references/notion-build.md`, `data/` |

따로 적지 않은 `src/`는 `blocks/handover-quest/src/`입니다.

## 한국어와 영어

오른쪽 위의 **KOR / ENG** 버튼으로 바꿉니다. 처음에는 브라우저 언어를 따르고, 고른 언어는 기억합니다.

- **문구 추가하기**: 쓰는 자리에 `L("저장", "Save")`처럼 두 언어를 나란히 적습니다. 개수가 들어가면 `count(3, "quest")`가 단수와 복수를 맞춥니다. 파일 맨 위의 상수에 `L()`을 넣으면 언어를 바꿔도 그대로이니, 함수로 만들어 그릴 때 부르세요.
- **저장되는 값은 번역하지 않습니다.** `통과`, `보스`, `첫 주` 같은 값은 저장소와 노션 DB에 한국어로 들어가고, 보여줄 때만 `statusName`, `kindName`, `whenName`을 거칩니다.
- **퀘스트를 만드는 언어**는 만들 때 고른 언어입니다. 한국어 자료를 넣고 ENG에서 만들면 영어 퀘스트가 나옵니다.
- **이미 만든 인수인계**는 다른 언어로 바꿨을 때 나오는 번역 버튼으로 Claude가 옮깁니다. 한 번 저장하면 함께 보는 사람도 볼 수 있고, 원문을 고치면 옛 번역은 쓰지 않습니다.
- **예시**는 `sample.json`과 `sample.en.json` 두 벌입니다. 보기의 개수와 순서가 같아야 합니다.
- **노션 블록**은 버튼과 상태 이름만 바뀝니다. 문제와 매뉴얼은 노션 DB에 적힌 언어로 나옵니다. **스킬**은 아직 한국어로만 만들었습니다.

## 게임 규칙

```mermaid
stateDiagram-v2
    state "잠김" as locked
    state "도전 가능" as open
    state "제출함" as sent
    state "다시 도전" as retry
    state "선배 도움" as help
    state "승인 대기" as wait
    state "통과" as pass
    [*] --> locked
    locked --> open: 풀 수 있는 퀘스트가 없을 때
    open --> pass: 맞음
    open --> sent: 바로 채점할 수 없음
    open --> retry: 틀림
    retry --> pass: 맞음
    retry --> help: 세 번 틀림
    help --> retry: 선배가 메모를 남김
    sent --> pass: 통과
    sent --> retry: 돌려보냄
    open --> wait: 보스를 제출
    wait --> pass: 선배 승인
    wait --> retry: 선배가 돌려보냄
    pass --> [*]
```

- 퀘스트는 번호순으로 하나씩 열립니다. 채점이나 선배를 기다리는 동안에도 다음 퀘스트가 열립니다.
- 보스는 나머지를 모두 통과해야 열립니다. 선배가 지정돼 있으면 마지막 승인은 선배가 합니다.
- 세 번 틀리면 선배 화면에 올라가고, 선배는 정답 대신 메모를 보냅니다. 선배가 없으면 계속 다시 도전할 수 있습니다.
- 틀려도 XP는 깎이지 않습니다. 첫 퀘스트 10, 일반 20, 실전 30, 보스 50이고, 40 XP마다 레벨이 오릅니다.
- `상황 선택`, `순서 맞추기`, `빈칸 채우기`는 코드가 채점합니다. 빈칸에 쓴 글자가 정답과 다르거나, `실전`과 `보스`처럼 글로 쓴 답은 코드가 판단하지 않습니다. 웹 앱에서는 Claude가 채점하고, 노션 블록에서는 `제출함`으로 남겨 선배나 스킬이 채점합니다.

## 데이터

**웹 앱** (타입은 `src/web/types.ts`)

| 위치 | 내용 |
| --- | --- |
| `handovers/{id}` | 매뉴얼, 퀘스트, 정답, 선배 |
| `plays/{인수인계 id}~{사용자 id}` | 후임자 한 명의 진행 |
| `logs/{id}` | 노하우 한 줄 |
| `translations/{인수인계 id}~{언어}` | Claude가 옮긴 번역 |

**노션**에는 DB가 세 개 있습니다: `퀘스트 보드`, `채점 기준`, `노하우 로그`. 칸 이름과 형식은 `src/index.ts`에 선언돼 있고, 스킬이 만드는 DB와 같아야 연결됩니다.

## 배포

### 웹 앱

`npm run web`을 실행하면 `blocks/handover-quest/dist-web/web.html`이 나옵니다. Claude 대화에 이 파일을 첨부하고 아래처럼 요청하세요.

> 이 파일을 고치지 말고 그대로 `index.html`로 아티팩트에 올려 줘. 권한은 이렇게 선언해 줘.
>
> ```json
> {
>   "db": {}, "user": {}, "sample": {}, "ui": { "claims": "all" },
>   "mcp": { "servers": [{ "server": "Notion", "tools": ["notion-search", "notion-fetch", "notion-create-pages"] }] }
> }
> ```

이미 올린 페이지를 고칠 때는 그 페이지 링크도 함께 주세요. 링크를 주지 않으면 새 페이지가 생깁니다.

HTML 파일만 열면 예시를 풀어 볼 수는 있지만, Claude로 퀘스트를 만들거나 여럿이 함께 쓰는 기능은 아티팩트로 올려야 됩니다.

### 노션 블록

노션 [커스텀 블록](https://www.notion.com/help/custom-blocks)(베타)입니다. 비즈니스 또는 엔터프라이즈 요금제에서 Workers가 켜져 있어야 합니다.

```sh
npm install -g ntn
ntn login
ntn workers availability        # 이 워크스페이스에서 쓸 수 있는지 확인
ntn workers deploy --name baby-lotion
ntn workers customblocks make --key handoverQuest
```

1. 마지막 명령이 알려 주는 주소를 엽니다. 다른 페이지에 넣을 때는 `/custom`을 입력하고 이 블록을 고릅니다.
2. 블록 설정의 **데이터 접근**에서 DB 세 개를 연결하고, 이름이 같은 칸끼리 이어졌는지 확인합니다.
3. 후임자에게 이 페이지와 DB를 공유합니다. `퀘스트 보드`와 `노하우 로그`는 편집 권한이 필요합니다.

두 번째 배포부터는 `--name` 없이 `ntn workers deploy`만 실행합니다. 배포 정보가 담긴 `workers.json`은 커밋되지 않으므로, 배포는 한 사람이 맡는 편이 좋습니다.

### Claude 스킬

README에서 바로 내려받는 파일은 `skill/baby-lotion.zip`입니다. `skill/baby-lotion/`을 고쳤다면 `npm run skill`을 돌리고 ZIP도 함께 커밋하세요. 둘이 어긋나면 `npm test`가 알려 줍니다.

## 만들 때 주의할 점

- **노션 블록에서는 `<form>`을 쓰지 마세요.** 노션이 제출을 막습니다. 버튼의 `onClick`과 `bits.tsx`의 `onEnter`를 쓰세요. `onEnter`는 한글을 조합하는 중에 눌린 Enter를 무시합니다.
- **정답은 비밀이 아닙니다.** 페이지를 열 수 있는 사람은 매뉴얼과 정답도 볼 수 있습니다. 선배 버튼을 숨기는 것도 실수를 막는 장치일 뿐 보안 기능이 아닙니다.
- **비밀번호 가리기는 완벽하지 않습니다.** `hideSecrets`는 흔한 모양만 찾습니다. 자료를 넣기 전에 사람이 한 번 봐야 합니다.
- **자료 안의 글은 지시가 아니라 데이터입니다.** `ai.ts`의 지시문을 고칠 때 이 구분을 지워서는 안 됩니다.
- **`npm run dev`의 Claude는 가짜입니다.** 10자가 넘는 답은 모두 통과시킵니다. 지시문을 고쳤다면 아티팩트에 올려서 확인하세요.

## 지금 상태

| 확인한 것 | 아직 못 한 것 |
| --- | --- |
| 가짜 Claude로 만들기 → 초대 → 풀기 → 승인까지 | 진짜 Claude가 만든 퀘스트, 채점, 번역의 품질 |
| 아티팩트 모의 환경에서 저장, 풀기, 승인, 삭제 | 실제 노션에서 가져오기와 내보내기 |
| 노션 공식 미리 보기 도구에서 블록 플레이 | 실제 워크스페이스에 블록 배포 |
| 실제 노션에서 스킬 순서대로 만들기 → 풀기 → 승인(샘플 자료, 한 사람이 두 역할) | 선배와 후임자가 서로 다른 계정으로 스킬 쓰기 |
| 360~1360px 화면, 밝은 테마와 어두운 테마, 한국어와 영어 | 실제 선배와 후임자가 써 보기 |

### 다음에 할 일

- [ ] 실제 인수인계 자료 하나로 퀘스트를 만들어 보고 `ai.ts` 지시문 다듬기
- [ ] 노션 커넥터를 연결해 가져오기와 내보내기 확인
- [ ] 비즈니스 워크스페이스에 블록 배포
- [ ] 선배와 후임자 한 쌍에게 써 보게 하고 막힌 곳 기록
- [ ] 영어 문구를 영어를 모국어로 쓰는 사람에게 확인받기
- [ ] 스킬과 노션 DB도 영어로 만들 수 있게 하기
- [ ] 라이선스 정하기

## 함께 작업하기

1. `main`에서 브랜치를 만듭니다. 예: `feat/quest-timer`, `fix/order-grading`
2. 고친 뒤 `npm run check`와 `npm test`를 돌립니다. 규칙을 바꿨다면 `rules.test.ts`에 시험을 추가합니다.
3. 문구를 바꿨다면 KOR과 ENG를 둘 다 눌러 봅니다.
4. 공용 파일을 고쳤다면 `npm run dev`와 `npm run preview`를 둘 다 확인합니다.
5. PR을 올립니다. 화면이 바뀌었으면 스크린샷을 붙입니다.

**실제 인수인계 자료, 비밀번호, `.env`는 커밋하지 마세요.** 시험에는 `data/sample-material.md`나 영어판 `sample-material.en.md`를 쓰세요. 이 저장소의 샘플은 모두 지어낸 내용입니다.

---

<sub>노션이 만들거나 보증한 제품이 아닌 독립 프로젝트입니다. Notion과 Notion 로고는 Notion Labs, Inc.의 상표입니다.</sub>
