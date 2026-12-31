# Baby Lotion: Handover Quest

흩어진 인수인계 자료를 후임자가 풀면서 배우는 퀘스트로 바꾸고, 기록은 선배의 노션에 남깁니다.
**선배는 무료 노션 계정, 후임자는 링크만 있으면 됩니다.** Claude나 유료 노션은 필요 없습니다. 화면은 한국어와 영어를 지원합니다.
Notion AI Hackathon Seoul(2026-11-21) 1위 작품을 실제로 쓸 수 있게 다시 만드는 저장소입니다.

[English](README.md) | 한국어 | [42초 영상 보기](docs/baby-lotion.mp4)

| 선배가 자료를 넣으면 | 후임자가 퀘스트로 풀고 |
| --- | --- |
| ![자료를 붙여 넣는 첫 화면](docs/home.png) | ![퀘스트를 푸는 화면](docs/quest.png) |
| **진행이 보드에 쌓이고** | **선배가 확인합니다** |
| ![퀘스트 보드](docs/board.png) | ![선배 확인 화면](docs/senior.png) |

## <img src="https://cdn.simpleicons.org/notion/000/fff" width="26" alt=""> 노션 연결하기

선배가 할 일은 세 단계입니다. 무료 노션 계정이면 되고, 키를 만들 필요는 없습니다.

1. **퀘스트 만들기**: 자료를 넣고 프롬프트를 복사해 ChatGPT, Gemini, Claude 등 아무 AI에나 맡긴 뒤, 나온 답을 붙여 넣습니다. AI 없이 직접 써도 됩니다.
2. **노션으로 연결** 누르기: 노션에서 허용하고 돌아옵니다. 쓰던 내용은 그대로 남아 있습니다.
3. **노션에 저장하기** 누르기: 노션에 허브가 생기면 초대 링크를 후임자에게 보냅니다.

글로 쓴 답은 **진행 확인** 탭에서 선배가 통과시키거나 돌려보냅니다. 채점할 답이 들어오면 노션 댓글로 선배를 멘션합니다.

아직 공개된 사이트 주소는 없습니다. 사이트를 운영하는 사람이 **처음 한 번만** 노션에 등록하면, 다른 사람은 버튼만 누르면 됩니다.

### 운영자가 한 번 할 일

1. [노션 개발자 페이지](https://app.notion.com/developers/connections)에서 연결을 만듭니다. 인증 방식은 **OAuth**, 설치 범위는 **Any workspace**, Redirect URI는 `http://localhost:8787/auth/notion/callback`입니다.
2. 콘텐츠 읽기·수정·추가와 댓글 추가 권한을 켭니다.
3. `.env.example`을 `.env`로 복사해 `NOTION_CLIENT_ID`와 `NOTION_CLIENT_SECRET`을 채웁니다. Authorization URL이 아니라 OAuth client secret을 넣어야 합니다.
4. `npm run site`를 실행하고 `http://localhost:8787`을 엽니다.

인터넷에 올리는 방법은 [docs/site.md](docs/site.md)에 있습니다.

## 바로 실행하기

Node.js 22.23.4 이상, npm 10.9.9 이상이 필요합니다.

```sh
git clone https://github.com/seoseohee/BabyLotion.git
cd BabyLotion
npm install
npm run site:demo
```

`http://127.0.0.1:8790`을 엽니다. 가짜 노션이라 계정 없이 연결, 저장, 풀기, 채점까지 해 볼 수 있고, 끄면 모두 사라집니다. 선배와 후임자를 함께 시험하려면 서로 다른 브라우저로 여세요.

### Claude 웹 앱 실행하기

`npm run dev`를 실행하고 **예시 자료로 해 보기**를 눌러 보세요. 이때 Claude와 노션은 정해진 답만 하는 가짜입니다. 주소 뒤에 역할을 붙이면 다른 사람으로 볼 수 있습니다. 같은 브라우저에서 탭을 두 개 열면 선배와 후임자를 함께 시험할 수 있습니다.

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
| `npm run site:demo` | 웹사이트를 가짜 노션으로 실행 |
| `npm run site` | 웹사이트를 실제 노션으로 실행(`.env` 필요) |
| `npm run site:build`, `npm run site:start` | 배포할 때 화면 빌드, 서버 시작 |
| `npm run dev` | Claude 웹 앱을 개발 모드로 실행 |
| `npm run preview` | 노션 블록을 샘플 데이터(`data/`)로 미리 보기 |
| `npm run check` | 타입 검사 |
| `npm test` | 게임 규칙, 자료 정리, 서버 시험 |
| `npm run web` | Claude 웹 앱을 HTML 파일 하나로 묶기 |
| `npm run skill` | Claude 스킬을 `skill/baby-lotion.zip`으로 묶기 |

## 작동 구조

![선배가 어수선한 자료를 넣으면 Claude가 몇 가지를 묻고 매뉴얼과 퀘스트를 씁니다. 노션 속 Baby Lotion이 후임자에게 퀘스트와 힌트를 주고 답을 받습니다. 마지막 퀘스트는 선배가 승인합니다.](docs/how-it-works.ko.gif)

<sub>Claude 스킬 기준 그림입니다. 웹사이트에서는 Claude 자리에 아무 AI나 쓰거나, 직접 씁니다.</sub>

```mermaid
flowchart LR
    M["선배"] -->|"자료 + 프롬프트"| AI["아무 AI (선택)"]
    AI -->|"퀘스트 붙여 넣기"| W["웹사이트"]
    M -->|"확인, 채점"| W
    J["후임자"] -->|"링크, 가입 없음"| W
    W <--> S["작은 서버"]
    S <-->|"노션 API"| N[("선배의 노션")]
```

- <img src="https://cdn.simpleicons.org/notion/000/fff" width="16" alt=""> **내용은 노션에 있습니다.** 매뉴얼, 문제, 답, 진행, 노하우는 선배의 노션에 저장합니다. 서버에는 연결에 필요한 것(암호화한 노션 토큰, 이름, 링크)만 둡니다.
- **답이 하나인 문제는 서버가 채점합니다.** 글로 쓴 답은 선배가 봅니다.
- **정답은 후임자의 브라우저로 보내지 않습니다.** 보기, 힌트, 합격 기준만 보냅니다.

## 무엇이 들어 있나

기본은 웹사이트입니다. Claude나 비즈니스 요금제를 쓴다면 다른 방법도 있습니다.

| | 웹사이트 | Claude 웹 앱 | 노션 블록 | Claude 스킬 |
| --- | --- | --- | --- | --- |
| 쓰는 곳 | 브라우저 링크 | Claude 아티팩트 링크 | 노션 페이지 안 | Claude 대화 |
| 자료로 퀘스트 만들기 | 됨(아무 AI, 직접 쓰기) | 됨 | 안 됨(스킬로 만든 DB를 연결) | 됨 |
| 글로 쓴 답 채점 | 선배 | Claude, 선배 | 선배 | Claude, 선배 |
| 저장하는 곳 | 선배의 노션 DB 3개 | 아티팩트 저장소 | 노션 DB 3개 | 노션 DB 3개 |
| 필요한 것 | 무료 노션 계정 | Claude 계정 | 노션 비즈니스 이상 요금제, Workers 권한 | Claude 계정, 노션 커넥터 |
| 코드 | `src/site/`, `server/` | `src/web/` | `App.tsx`, `notion.tsx` | `skill/baby-lotion/` |

웹사이트, Claude 웹 앱, 노션 블록은 퀘스트 화면, 선배 화면, 게임 규칙을 함께 씁니다. **공용 파일을 고치면 셋을 모두 확인해야 합니다.**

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
│  │  ├─ site/             웹사이트 전용
│  │  │  ├─ main.tsx         첫 화면, 노션 연결 상태
│  │  │  ├─ New.tsx          자료 → 프롬프트 복사 → 검토, 직접 쓰기
│  │  │  ├─ paste.ts         AI 답에서 퀘스트 꺼내기
│  │  │  ├─ RoomPage.tsx     풀기, 채점, 매뉴얼, 노하우
│  │  │  └─ api.ts           서버와 주고받기, 오류 문구
│  │  └─ web/              Claude 웹 앱(ai.ts, pack.ts, files.ts는 웹사이트도 씀)
│  │     ├─ main.tsx         사이드바, 화면 전환, 홈
│  │     ├─ Create.tsx       자료 넣기 → 빈틈 질문 → 검토
│  │     ├─ HandoverPage.tsx 인수인계 페이지, 초대, 매뉴얼, 노하우
│  │     ├─ Board.tsx        보드와 표 보기
│  │     ├─ ai.ts            Claude에게 보내는 지시문, 번역
│  │     ├─ pack.ts          비밀번호 가리기, Claude 답과 번역 정리
│  │     ├─ files.ts         파일에서 글자 꺼내기
│  │     ├─ notionLink.ts    노션 가져오기와 내보내기
│  │     └─ data.ts          저장과 불러오기
│  └─ dev/fake-claude.ts   개발용 가짜 Claude (빌드에는 안 들어감)
├─ server/                 웹사이트 서버
│  ├─ main.ts              설정 읽기, 화면 파일 보내기
│  ├─ app.ts               로그인, 권한, 채점, 알림
│  ├─ notion.ts            노션 API
│  ├─ store.ts             연결 정보 저장(SQLite, 토큰 암호화)
│  └─ demo.ts, fake-notion.ts    데모와 시험용 가짜 노션
├─ src/index.ts            노션 블록 선언: 연결할 DB와 권한
├─ skill/baby-lotion/      Claude 스킬
├─ data/                   노션 블록 미리 보기용 샘플
├─ scripts/pack-skill.mjs  스킬 묶기
└─ docs/                   README 그림
```

### 이걸 고치려면

| 하고 싶은 것 | 볼 파일 |
| --- | --- |
| 퀘스트가 별로일 때, 채점이 후하거나 박할 때 | `src/web/ai.ts`(웹사이트, Claude 웹 앱), `skill/baby-lotion/references/quest-design.md`(스킬) |
| XP, 레벨, 잠금 해제 규칙 | `src/rules.ts`와 `rules.test.ts` |
| 화면 문구, 영어 표현 | 그 문구가 있는 파일의 `L("한국어", "English")` |
| 색, 글꼴, 간격 | `src/style.css` |
| 받을 수 있는 파일 형식 추가 | `src/web/files.ts` |
| 웹사이트의 권한, 채점, 알림 | `server/app.ts`와 `app.test.ts` |
| 노션 DB에 칸 추가 | `server/notion.ts`, `src/index.ts`(맨 위 폴더), `notion.tsx`, `skill/baby-lotion/references/notion-build.md`, `data/` |

따로 적지 않은 `src/`는 `blocks/handover-quest/src/`입니다.

## 한국어와 영어

오른쪽 위의 **KOR / ENG** 버튼으로 바꿉니다. 처음에는 브라우저 언어를 따르고, 고른 언어는 기억합니다.

- **문구 추가하기**: 쓰는 자리에 `L("저장", "Save")`처럼 두 언어를 나란히 적습니다. 개수가 들어가면 `count(3, "quest")`가 단수와 복수를 맞춥니다. 파일 맨 위의 상수에 `L()`을 넣으면 언어를 바꿔도 그대로이니, 함수로 만들어 그릴 때 부르세요.
- **저장되는 값은 번역하지 않습니다.** `통과`, `보스`, `첫 주` 같은 값은 저장소와 노션 DB에 한국어로 들어가고, 보여줄 때만 `statusName`, `kindName`, `whenName`을 거칩니다.
- **퀘스트를 만드는 언어**는 만들 때 고른 언어입니다. 한국어 자료를 넣고 ENG에서 만들면 영어 퀘스트가 나옵니다.
- **이미 만든 인수인계**는 Claude 웹 앱에서 다른 언어로 바꿨을 때 나오는 번역 버튼으로 Claude가 옮깁니다. 한 번 저장하면 함께 보는 사람도 볼 수 있고, 원문을 고치면 옛 번역은 쓰지 않습니다.
- **예시**는 `sample.json`과 `sample.en.json` 두 벌입니다. 보기의 개수와 순서가 같아야 합니다.
- **웹사이트와 노션 블록**은 버튼과 상태 이름만 바뀝니다. 문제와 매뉴얼은 노션 DB에 적힌 언어로 나옵니다. **스킬**은 아직 한국어로만 만들었습니다.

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
- `상황 선택`, `순서 맞추기`, `빈칸 채우기`는 코드가 채점합니다. 빈칸에 쓴 글자가 정답과 다르거나, `실전`과 `보스`처럼 글로 쓴 답은 코드가 판단하지 않습니다. 웹사이트에서는 `제출함`으로 남겨 선배가 채점합니다. Claude 웹 앱에서는 Claude가, 노션 블록에서는 선배나 스킬이 채점합니다.

## 데이터

**웹사이트**는 내용을 선배의 노션에, 연결 정보를 서버의 SQLite(`server/data/site.db`)에 저장합니다.

| 서버의 표 | 내용 |
| --- | --- |
| `owners` | 노션을 연결한 사람과 암호화한 토큰 |
| `sessions` | 로그인(해시만 저장) |
| `handovers` | 인수인계 이름과 노션 DB 번호 |
| `players` | 후임자 이름과 참가 열쇠(해시만 저장) |

**Claude 웹 앱** (타입은 `src/web/types.ts`)

| 위치 | 내용 |
| --- | --- |
| `handovers/{id}` | 매뉴얼, 퀘스트, 정답, 선배 |
| `plays/{인수인계 id}~{사용자 id}` | 후임자 한 명의 진행 |
| `logs/{id}` | 노하우 한 줄 |
| `translations/{인수인계 id}~{언어}` | Claude가 옮긴 번역 |

**노션**에는 DB가 세 개 있습니다: `퀘스트 보드`, `채점 기준`, `노하우 로그`. 노션 블록의 칸 이름과 형식은 `src/index.ts`에 선언돼 있고, 스킬이 만드는 DB와 같아야 연결됩니다. 웹사이트가 만드는 DB도 같은 이름을 쓰지만, 칸 구성이 조금 다릅니다. 보드에 `선배` 칸이 없고, `채점 기준`에 문제 원본이 함께 있습니다.

## 배포

### 웹사이트

`npm ci && npm run site:build`로 빌드하고 `npm run site:start`로 켭니다. 다시 켜도 지워지지 않는 디스크가 있는 서버 한 대가 필요하고, 서버리스에는 올릴 수 없습니다. 환경 변수와 노션 등록 방법은 [docs/site.md](docs/site.md)를 보세요.

### Claude 웹 앱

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

![1단계 노션 연결하기, 2단계 Baby Lotion 넣기, 3단계 자료 링크 붙여 넣기](docs/connect-notion.ko.gif)

1. [claude.ai/plugins](https://claude.ai/plugins)에서 **Notion**을 찾아 **Connect**를 누릅니다.
2. [파일을 내려받고](https://github.com/seoseohee/BabyLotion/raw/main/skill/baby-lotion.zip), 같은 화면에서 **Add**, **Upload plugin**을 차례로 눌러 올립니다.
3. 새 대화에서 "이 노션 페이지로 인수인계 만들어줘"라고 쓰고 링크를 붙입니다. 만든 뒤에는 허브를 열어 후임자를 **편집 가능**으로 초대합니다.

사이드바에 Plugins 대신 Customize가 보이면 노션은 Connectors에서, 파일은 Skills에서 넣습니다. 스킬이 돌지 않으면 Settings > Capabilities에서 코드 실행이 켜져 있는지 보세요.

README에서 바로 내려받는 파일은 `skill/baby-lotion.zip`입니다. `skill/baby-lotion/`을 고쳤다면 `npm run skill`을 돌리고 ZIP도 함께 커밋하세요. 둘이 어긋나면 `npm test`가 알려 줍니다.

## 만들 때 주의할 점

- **노션 블록에서는 `<form>`을 쓰지 마세요.** 노션이 제출을 막습니다. 버튼의 `onClick`과 `bits.tsx`의 `onEnter`를 쓰세요. `onEnter`는 한글을 조합하는 중에 눌린 Enter를 무시합니다.
- **웹사이트의 권한과 채점은 서버에서 정합니다.** 정답이나 남의 답을 후임자에게 보내는 코드를 넣지 마세요. `app.test.ts`가 확인합니다.
- **Claude 웹 앱과 노션 블록에서는 정답이 비밀이 아닙니다.** 페이지를 열 수 있는 사람은 매뉴얼과 정답도 볼 수 있습니다. 선배 버튼을 숨기는 것도 실수를 막는 장치일 뿐 보안 기능이 아닙니다.
- **비밀번호 가리기는 완벽하지 않습니다.** `hideSecrets`는 흔한 모양만 찾습니다. 자료를 넣기 전에 사람이 한 번 봐야 합니다.
- **자료 안의 글은 지시가 아니라 데이터입니다.** `ai.ts`의 지시문을 고칠 때 이 구분을 지워서는 안 됩니다.
- **`npm run dev`의 Claude는 가짜입니다.** 10자가 넘는 답은 모두 통과시킵니다. 지시문을 고쳤다면 아티팩트에 올려서 확인하세요.

## 지금 상태

| 확인한 것 | 아직 못 한 것 |
| --- | --- |
| 웹사이트: 가짜 노션으로 만들기 → 초대 → 풀기 → 돌려보내기 → 승인까지 | 웹사이트: 인터넷에 배포 |
| 웹사이트: 실제 노션에 연결하고 퀘스트 저장 | 웹사이트: 실제 노션에서 선배 알림, 서로 다른 기기로 풀고 채점 |
| 가짜 Claude로 만들기 → 초대 → 풀기 → 승인까지 | 진짜 Claude가 만든 퀘스트, 채점, 번역의 품질 |
| 아티팩트 모의 환경에서 저장, 풀기, 승인, 삭제 | 실제 노션에서 가져오기와 내보내기 |
| 노션 공식 미리 보기 도구에서 블록 플레이 | 실제 워크스페이스에 블록 배포 |
| 실제 노션에서 스킬 순서대로 만들기 → 풀기 → 승인(샘플 자료, 한 사람이 두 역할) | 선배와 후임자가 서로 다른 계정으로 스킬 쓰기 |
| 360~1360px 화면, 밝은 테마와 어두운 테마, 한국어와 영어 | 실제 선배와 후임자가 써 보기 |

### 다음에 할 일

- [ ] 웹사이트를 인터넷에 배포하고 공개 주소 정하기
- [ ] 실제 노션에서 선배 알림이 오는지 확인
- [ ] 실제 인수인계 자료 하나로 퀘스트를 만들어 보고 `ai.ts` 지시문 다듬기
- [ ] 노션 커넥터를 연결해 가져오기와 내보내기 확인
- [ ] 비즈니스 워크스페이스에 블록 배포
- [ ] 선배와 후임자 한 쌍에게 써 보게 하고 막힌 곳 기록
- [ ] 영어 문구를 영어를 모국어로 쓰는 사람에게 확인받기
- [ ] 스킬과 노션 DB의 이름도 영어로 만들 수 있게 하기
- [ ] 라이선스 정하기

## 함께 작업하기

1. `main`에서 브랜치를 만듭니다. 예: `feat/quest-timer`, `fix/order-grading`
2. 고친 뒤 `npm run check`와 `npm test`를 돌립니다. 규칙을 바꿨다면 `rules.test.ts`에 시험을 추가합니다.
3. 문구를 바꿨다면 KOR과 ENG를 둘 다 눌러 봅니다.
4. 공용 파일을 고쳤다면 `npm run site:demo`, `npm run dev`, `npm run preview`를 모두 확인합니다.
5. PR을 올립니다. 화면이 바뀌었으면 스크린샷을 붙입니다.

**실제 인수인계 자료, 비밀번호, `.env`는 커밋하지 마세요.** 시험에는 `data/sample-material.md`나 영어판 `sample-material.en.md`를 쓰세요. 이 저장소의 샘플은 모두 지어낸 내용입니다.

---

<sub>노션이 만들거나 보증한 제품이 아닌 독립 프로젝트입니다. Notion과 Notion 로고는 Notion Labs, Inc.의 상표입니다.</sub>
