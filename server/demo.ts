// 실행: npm run site:demo. 노션 계정 없이 처음부터 끝까지 눌러 볼 수 있다. 끄면 모두 사라진다.
import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fakeNotion } from "./fake-notion.ts"
import { start } from "./main.ts"

const notion = await fakeNotion()
console.log("가짜 노션으로 실행해요. 실제 노션에는 아무것도 만들지 않아요.")
// localhost로 연 진짜 사이트와 로그인이 섞이지 않게 주소를 다르게 쓴다.
const port = process.env.PORT || "8790"
start({ PORT: port, APP_URL: `http://127.0.0.1:${port}`, NOTION_API: notion.url, NOTION_CLIENT_ID: "fake-id", NOTION_CLIENT_SECRET: "fake-secret", DATA_DIR: mkdtempSync(join(tmpdir(), "baby-lotion-")) })
