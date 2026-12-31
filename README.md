<div align="center">

<img src="docs/lotion.svg" width="96" alt="Lotion, a smiling bottle of lotion with its arms crossed">

# Baby Lotion

### Messy handover notes become a game, saved in your own Notion.

![1st place, Notion AI Hackathon Seoul 2026](https://img.shields.io/badge/1st_place-Notion_AI_Hackathon_Seoul_2026-FAEECB?labelColor=6D4F10)
![Works with a free Notion plan](https://img.shields.io/badge/Notion-free_plan-191918?logo=notion&logoColor=white)
![Use any AI](https://img.shields.io/badge/AI-any_or_none-EBE1F3?labelColor=5B3A7A)
![Korean and English](https://img.shields.io/badge/KOR-ENG-DCEBF9?labelColor=1D5185)

**[Connect Notion](#connect-notion)** &nbsp;|&nbsp; **[Try it without an account](#try-it-in-a-minute)** &nbsp;|&nbsp; **[Watch the film (42 s)](docs/baby-lotion.mp4)** &nbsp;|&nbsp; **[한국어](README.ko.md)**

<a href="docs/baby-lotion.mp4"><img src="docs/demo.gif" width="880" alt="A mentor picks a Notion page, Claude asks about a gap and writes five quests, the newcomer plays them inside a Notion page, and the mentor signs off"></a>

<sub>The hackathon version with sample data, where Claude writes the quests. The website plays the same way, and you bring any AI or none.</sub>

</div>

---

## Why

When a team changes hands, a year of know-how disappears into the group chat. Even a tidy handover document is easy to skim and forget.

Baby Lotion lets the next person **make the mistakes in a game first**. The mentor turns notes into quests, and the newcomer learns the job by solving real situations from them.

Nobody needs a paid plan. **The mentor needs a free Notion account, and the newcomer only needs a link.**

## How It Works

<img src="docs/how-it-works.gif" width="880" alt="The mentor gives messy notes to Claude, which asks a few questions and writes a manual and quests. Baby Lotion in Notion gives the newcomer quests and hints and takes the answers. The mentor signs off the final quest, and lessons feed the next handover.">

<sub>Drawn for the Claude skill. On the website, any AI you like takes Claude's place, or you write the quests yourself.</sub>

1. **Make quests.** Paste your notes, copy the ready-made prompt into ChatGPT, Gemini, Claude or any other AI, and paste its answer back. Or fill in a blank form without AI.
2. **Check and save.** The mentor reviews every question and answer, then saves them to their own Notion.
3. **Play.** The newcomer opens the link, enters a name and starts. If they miss a quest three times, the mentor is asked for a tip.
4. **Sign off.** The mentor passes written answers or sends them back with a note.

### Architecture

```mermaid
flowchart LR
    M["Mentor"] -->|"notes + prompt"| AI["Any AI (optional)"]
    AI -->|"quests to paste"| W["Website"]
    M -->|"checks, grades"| W
    J["Newcomer"] -->|"link, no account"| W
    W <--> S["Small server"]
    S <-->|"Notion API"| N[("Mentor's own Notion")]
```

- <img src="https://cdn.simpleicons.org/notion/000/fff" width="16" alt=""> **Notion holds the content.** The manual, quests, answers, progress and lessons live in the mentor's own workspace. The server keeps only what it needs to connect: encrypted Notion tokens, names and links.
- **Code checks what has one answer.** Scenarios and ordering are graded on the server. Open answers go to the mentor.
- **Answers stay on the server.** The newcomer's browser gets the choices, hints and pass criteria, but not the answer key.
- **One rulebook.** The website, the Notion block and the Claude web app share the same screens and game rules, in [`rules.ts`](blocks/handover-quest/src/rules.ts).

<a id="connect-notion"></a>

## <img src="https://cdn.simpleicons.org/notion/000/fff" width="26" alt=""> Connect Notion

Three steps for the mentor. A free Notion account is enough, and there are no keys to set up.

1. **Make your quests** on the site, with any AI or by hand.
2. **Press Connect Notion** and allow access. Your draft is still there when you come back.
3. **Press Save to Notion**, then send the invite link to the newcomer.

**Then keep an eye on it.** Written answers wait under **Progress**, where you pass them or send them back. The site also mentions you in a Notion comment when an answer needs you.

> There is no public address yet. Whoever runs the site registers it with Notion **once**. Everyone else just presses the button.

<details>
<summary><b>Run the site with your own Notion</b></summary>

<br>

1. In Notion's [developer portal](https://app.notion.com/developers/connections), create a connection with **OAuth**, installable in **Any workspace**, and the redirect URI `http://localhost:8787/auth/notion/callback`.
2. Turn on reading, updating and inserting content, and inserting comments.
3. Copy `.env.example` to `.env` and fill in `NOTION_CLIENT_ID` and `NOTION_CLIENT_SECRET`. Never commit this file.
4. Run `npm run site` and open `http://localhost:8787`.

To put it online, see [docs/site.md](docs/site.md) (Korean). It needs one server with a disk that survives restarts.

</details>

<details>
<summary><b>Something not working?</b></summary>

- **"This site isn't set up for Notion yet"?** `.env` is empty or not saved.
- **"This site's Notion key is wrong"?** Check that you copied the **OAuth client secret**, not the authorization URL.
- **An answer is still waiting?** Written answers are graded by the mentor, under **Progress**.
- **The AI's answer won't load?** Copy the whole answer. If it was cut off, ask the AI to output all of it again.

</details>

<details>
<summary><b>Use the Claude skill instead</b></summary>

<br>

If you already use Claude, you can skip the website and make the same kind of handover in a chat.

<img src="docs/connect-notion.gif" width="880" alt="Step 1: search for Notion on the plugins page and press Connect. Step 2: press Add, then Upload plugin, and pick baby-lotion.zip. Step 3: paste your Notion page link in a new chat and answer a few questions.">

1. **Connect Notion.** Open [claude.ai/plugins](https://claude.ai/plugins), search for **Notion** and press **Connect**.
2. **Add Baby Lotion.** [Download the file](https://github.com/seoseohee/BabyLotion/raw/main/skill/baby-lotion.zip). On the same page, press **Add**, then **Upload plugin**, and pick it.
3. **Paste your notes.** In a new chat, say **"Make a handover from this Notion page"** with the link. Then share the new hub with the newcomer with edit access.

No Plugins in the sidebar? Look for **Customize**: Notion is under **Connectors** and the file goes under **Skills**. If Claude doesn't use the skill, turn on code execution in **Settings > Capabilities**.

</details>

### What You Get in Notion <img src="https://cdn.simpleicons.org/notion/000/fff" width="20" alt="">

Your handover lives in ordinary Notion pages and databases, so you can read, edit and share it like the rest of your workspace. The site creates a new hub in your private pages and only writes there.

<img src="docs/notion-hub.png" width="880" alt="A Notion hub page with a manual, a mentor page, a quest board grouped by status and a lessons log">

<sub>An example made with the Claude skill, shown in English. The site makes the same databases, and their names and columns are in Korean for now. Don't rename the columns.</sub>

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
<summary><b>Compare the website with the other versions</b></summary>

<br>

| | Website | Claude skill | <img src="https://cdn.simpleicons.org/notion/000/fff" width="16" alt=""> Notion custom block | Claude web app |
|---|---|---|---|---|
| Where you play | A link in any browser | Claude chat and Notion | Inside a Notion page | A shared Claude artifact |
| Makes quests from notes | Yes, with any AI or by hand | Yes | No, it plays the ones the skill made | Yes, with **Import from Notion** |
| Checks open answers | The mentor | Claude or the mentor | The mentor | Claude, then the mentor |
| Saves to | The mentor's Notion | Notion databases | Notion databases | The artifact, with export to Notion |
| You need | A free Notion account | Claude and the Notion connector | Business or Enterprise plan | A Claude account |

</details>

## Try It in a Minute

No Claude or Notion account needed. You need Node.js 22.23.4 or later.

```sh
git clone https://github.com/seoseohee/BabyLotion.git
cd BabyLotion
npm install
npm run site:demo
```

Open `http://127.0.0.1:8790`. Notion is a stand-in here, so you can connect, save, play and grade without touching a real workspace. Everything disappears when you stop it. Play in one browser and grade in another to see both sides.

`npm run dev` shows the Claude web app with sample material, and `npm run preview` shows the Notion block in Notion's own preview tool.

## Safe by Design

- **Secrets are hidden first.** Passwords, phone numbers and account numbers are masked before your notes go into the prompt. It finds common patterns, not everything, so take a look yourself too.
- **No made-up answers.** If two notes disagree and nobody knows, the prompt tells the AI to leave it under "Still unknown" instead of making a quest from it.
- **Mistakes are free.** XP never goes down. After three misses, the mentor gets a nudge and sends a note, not the answer.
- **You can leave any time.** Disconnecting removes your Notion token and closes the links. Everything in Notion stays.

<details>
<summary><b>Quest types and rules</b></summary>

| Quest | How it is checked | XP |
|---|---|:-:|
| Fill in | By code. Different wording goes to the mentor | 20 (first quest 10) |
| Scenario | By code | 20 |
| Put in order | By code | 20 |
| Hands-on | By the mentor, against the pass criteria | 30 |
| Boss | The mentor has the last word | 50 |

Quests open one at a time, the boss opens when all others are passed, and every 40 XP is a new level. The next quest also opens while an answer is waiting for review, so nobody is left idle. In the Claude versions, Claude can check open answers too.

</details>

<details>
<summary><b>Commands and folders</b></summary>

| Command | What it does |
|---|---|
| `npm run site:demo` | Website with a stand-in Notion |
| `npm run site` | Website with your real Notion, using `.env` |
| `npm run dev` | Claude web app with sample data |
| `npm run preview` | Notion block in Notion's preview tool |
| `npm test`, `npm run check` | Tests and type check |
| `npm run web` | Bundle the Claude web app into one HTML file |
| `npm run skill` | Pack the Claude skill into `skill/baby-lotion.zip` |

```text
├── blocks/handover-quest/   # game screens, shared by every version
│   ├── src/site/            # website: prompt copy, writing by hand, play, grading
│   └── src/web/             # Claude web app: notes in, quests out
├── server/                  # website server: Notion connection, grading, permissions
├── src/index.ts             # Notion block: databases and permissions
├── skill/baby-lotion/       # Claude skill
├── data/                    # made-up sample notes and quests
└── docs/                    # images and film
```

The [Korean README](README.ko.md) has the full guide: publishing each version, data formats and how to contribute.

</details>

## Where It Stands

The hackathon entry is being rebuilt here into something teams can use every day.

- **Works:** the website from notes to sign-off with a stand-in Notion, and connecting and saving quests to a real Notion workspace.
- **Still to test:** mentor notifications in a real workspace, a mentor and a newcomer on separate devices, and the site on a public server.
- **Next:** a public address, and English names for the Notion databases.

Trying it with your own team? [Open an issue](https://github.com/seoseohee/BabyLotion/issues) and tell us where it got stuck.

---

<div align="center">
<sub>Made by team Baby Lotion. All sample material is fictional. This is an independent project, not made or endorsed by Notion.<br>Notion and the Notion logo are trademarks of Notion Labs, Inc.</sub>
</div>
