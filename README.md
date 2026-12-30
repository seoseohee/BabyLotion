<div align="center">

<img src="docs/lotion.svg" width="96" alt="Lotion, a smiling bottle of lotion with its arms crossed">

# Baby Lotion

### Messy handover notes become a game, right inside Notion.

![1st place, Notion AI Hackathon Seoul 2026](https://img.shields.io/badge/1st_place-Notion_AI_Hackathon_Seoul_2026-FAEECB?labelColor=6D4F10)
![Notion custom block](https://img.shields.io/badge/Notion-custom_block-191918?logo=notion&logoColor=white)
![Claude skill](https://img.shields.io/badge/Claude-skill-EBE1F3?labelColor=5B3A7A)
![Korean and English](https://img.shields.io/badge/KOR-ENG-DCEBF9?labelColor=1D5185)

**[Connect Notion](#connect-notion)** &nbsp;|&nbsp; **[Try it without an account](#try-it-in-a-minute)** &nbsp;|&nbsp; **[Watch the film (42 s)](docs/baby-lotion.mp4)** &nbsp;|&nbsp; **[한국어](README.ko.md)**

<a href="docs/baby-lotion.mp4"><img src="docs/demo.gif" width="880" alt="A mentor picks a Notion page, Claude asks about a gap and writes five quests, the newcomer plays them inside a Notion page, and the mentor signs off"></a>

<sub>The real app and Notion block with sample data. Claude's part is a prepared sample here.</sub>

</div>

---

## Why

When a team changes hands, a year of know-how disappears into the group chat. Even a tidy handover document is easy to skim and forget.

Baby Lotion lets the next person **make the mistakes in a game first**. The mentor drops in notes as they are, and the newcomer learns the job by solving real situations from them.

## How It Works

<img src="docs/how-it-works.gif" width="880" alt="The mentor gives messy notes to Claude, which asks a few questions and writes a manual and quests. Baby Lotion in Notion gives the newcomer quests and hints and takes the answers. The mentor signs off the final quest, and lessons feed the next handover.">

For example, Claude notices that *"dues are written as both 30,000 and 35,000"* and asks which one is right. If you skip the question, it goes with the more recent note and marks it as unconfirmed. Either way, it first sorts scattered notes by task and shows you the result before writing any quests. If the newcomer misses a quest three times, the mentor is asked for a tip.

### Architecture

<img src="docs/architecture.png" width="880" alt="Notes go to the Baby Lotion skill in Claude, which reads and writes Notion through the Notion connector. The quest map block uses the same Notion databases. Lessons from Notion feed the next handover. The web app offers the same screens as a Claude artifact.">

- <img src="https://cdn.simpleicons.org/notion/000/fff" width="16" alt=""> **Notion holds everything.** Claude and the quest map read and write the same databases, so a newcomer can start in chat and carry on in the map.
- **Code checks what has one answer.** Scenarios and ordering are graded in code. Open answers go to Claude or the mentor.
- **The block gets only the access it needs.** It reads three databases, edits only the quest board, and only adds new lines to the lessons log.
- **One rulebook.** The quest map and the web app share the same screens and game rules, in [`rules.ts`](blocks/handover-quest/src/rules.ts).

<a id="connect-notion"></a>

## <img src="https://cdn.simpleicons.org/notion/000/fff" width="26" alt=""> Connect Notion

Three steps, no code. You need a Claude account and a Notion workspace.

<p>
<a href="https://claude.ai/plugins"><img src="https://img.shields.io/badge/Connect_Notion-191918?style=for-the-badge&logo=notion&logoColor=white" alt="Connect Notion"></a>
&nbsp;
<a href="https://github.com/seoseohee/BabyLotion/raw/main/skill/baby-lotion.zip"><img src="https://img.shields.io/badge/Download_Baby_Lotion-1F76D0?style=for-the-badge" alt="Download Baby Lotion"></a>
</p>

<img src="docs/connect-notion.gif" width="880" alt="Step 1: search for Notion on the plugins page and press Connect. Step 2: press Add, then Upload plugin, and pick baby-lotion.zip. Step 3: paste your Notion page link in a new chat and answer a few questions.">

1. **Connect Notion.** Open [claude.ai/plugins](https://claude.ai/plugins), search for **Notion** and press **Connect**. Notion asks which workspace to use.
2. **Add Baby Lotion.** [Download the file](https://github.com/seoseohee/BabyLotion/raw/main/skill/baby-lotion.zip). On the same page, press **Add**, then **Upload plugin**, and pick it.
3. **Paste your notes.** In a new chat, say **"Make a handover from this Notion page"** with the link. Answer a few questions, and your quests appear in Notion.

**Then hand it over.** In Notion, open the new hub, press **Share** and invite the newcomer with edit access. They can play in Notion, or connect Claude the same way and say **"Next quest"**.

<details>
<summary><b>Something not working?</b></summary>

- **No Plugins in the sidebar?** Some accounts still show **Customize**. Notion is under **Connectors** there, and the file goes under **Skills**.
- **Claude doesn't use the skill?** In **Settings > Capabilities**, turn on code execution and file creation.
- **Claude can't see Notion?** In the chat, press **+** and check that Notion is switched on.
- **On a Team or Enterprise plan?** An owner may need to allow Notion and uploaded skills first.

</details>

### What You Get in Notion <img src="https://cdn.simpleicons.org/notion/000/fff" width="20" alt="">

Your handover lives in ordinary Notion pages and databases, so you can read, edit and share it like the rest of your workspace. The skill only adds new pages. It is told never to change, move or delete your originals.

<img src="docs/notion-hub.png" width="880" alt="A Notion hub page with a manual, a mentor page, a quest board grouped by status and a lessons log">

<sub>Shown in English. For now the Claude skill writes the hub in Korean.</sub>

<details>
<summary><b>Add the animated quest map to a Notion page</b> (Business and Enterprise plans)</summary>

<br>

This is the animated map in the film. It is a [Notion custom block](https://www.notion.com/help/custom-blocks), currently in beta, and needs a Business or Enterprise plan with Workers turned on.

```sh
npm install -g ntn
ntn login
ntn workers deploy --name baby-lotion
ntn workers customblocks make --key handoverQuest
```

Open the address that the last command prints, connect the three databases under **data access**, and you're ready. On any other page, type `/custom` and pick the block.

</details>

<details>
<summary><b>Compare the skill, the quest map and the web app</b></summary>

<br>

| | Claude skill | <img src="https://cdn.simpleicons.org/notion/000/fff" width="16" alt=""> Notion custom block | Web app |
|---|---|---|---|
| Where you play | Claude chat and Notion | Inside a Notion page | A shared Claude artifact |
| Makes quests from notes | Yes | No, it plays the ones the skill made | Yes, with **Import from Notion** |
| Saves to | Notion databases | Notion databases | The artifact, with export to Notion |
| You need | Claude and the Notion connector | Business or Enterprise plan | A Claude account |

</details>

## Try It in a Minute

No Claude or Notion account needed. You need Node.js 22.23.4 or later.

```sh
git clone https://github.com/seoseohee/BabyLotion.git
cd BabyLotion
npm install
npm run dev
```

Choose **Try it with sample material** and play to the end. Claude and Notion are stand-ins with fixed answers here. To see both sides, open `/web.html` as the mentor and `/web.html?as=junior` as the newcomer in two tabs.

`npm run preview` shows the Notion block in Notion's own preview tool, with Korean sample quests.

## Safe by Design

- **Secrets are hidden first.** In the web app, passwords, phone numbers and account numbers are masked before anything goes to Claude. It finds common patterns, not everything, so take a look yourself too.
- **No made-up answers.** If two notes disagree and nobody knows, Claude is told to leave it under "Still unknown" instead of making a quest from it.
- **Mistakes are free.** XP never goes down. After three misses, the mentor gets a nudge and sends a note, not the answer.

<details>
<summary><b>Quest types and rules</b></summary>

| Quest | How it is checked | XP |
|---|---|:-:|
| Fill in | By code. Different wording goes to Claude or the mentor | 20 (first quest 10) |
| Scenario | By code | 20 |
| Put in order | By code | 20 |
| Hands-on | By Claude or the mentor, against the pass criteria | 30 |
| Boss | The mentor has the last word | 50 |

Quests open one at a time, the boss opens when all others are passed, and every 40 XP is a new level. The next quest also opens while an answer is waiting for review, so nobody is left idle.

</details>

<details>
<summary><b>Commands and folders</b></summary>

| Command | What it does |
|---|---|
| `npm run dev` | Web app with sample data |
| `npm run preview` | Notion block in Notion's preview tool |
| `npm test`, `npm run check` | Tests and type check |
| `npm run web` | Bundle the web app into one HTML file |
| `npm run skill` | Pack the Claude skill into `skill/baby-lotion.zip` |

```text
├── blocks/handover-quest/   # game screens, shared by the web app and the Notion block
│   └── src/web/             # web app only: notes in, quests out
├── src/index.ts             # Notion block: databases and permissions
├── skill/baby-lotion/       # Claude skill
├── data/                    # made-up sample notes and quests
└── docs/                    # images and film
```

The [Korean README](README.ko.md) has the full guide: publishing the web app, data formats and how to contribute.

</details>

## Where It Stands

The hackathon entry is being rebuilt here into something teams can use every day.

- **Works:** the whole loop from notes to sign-off with sample data: on the web, in Notion's block preview, and with the skill's steps in a live Notion workspace.
- **Still to test:** real handover notes, a mentor and a newcomer on separate accounts, and the block deployed to a live workspace.
- **Next:** English for the skill and its Notion databases.

Trying it with your own team? [Open an issue](https://github.com/seoseohee/BabyLotion/issues) and tell us where it got stuck.

---

<div align="center">
<sub>Made by team Baby Lotion. All sample material is fictional. This is an independent project, not made or endorsed by Notion.<br>Notion and the Notion logo are trademarks of Notion Labs, Inc.</sub>
</div>
