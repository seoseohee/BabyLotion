import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { strFromU8, unzipSync } from "fflate"
import { expect, it } from "vitest"

// README에서 내려받는 파일이 옛 내용으로 남지 않게 한다. 어긋나면 npm run skill을 돌리고 함께 커밋한다.
it("내려받는 스킬 ZIP이 skill/baby-lotion 폴더와 같다", () => {
  const zip = unzipSync(readFileSync("skill/baby-lotion.zip"))
  const want = readdirSync("skill/baby-lotion", { recursive: true, withFileTypes: true })
    .filter(f => f.isFile() && f.name !== ".DS_Store" && !f.parentPath.includes("__pycache__"))
    .map(f => join(f.parentPath, f.name).replaceAll("\\", "/").replace("skill/", ""))
  expect(Object.keys(zip).sort()).toEqual(want.sort())
  for (const name of want) expect(strFromU8(zip[name]), name).toBe(readFileSync(`skill/${name}`, "utf8"))
})
