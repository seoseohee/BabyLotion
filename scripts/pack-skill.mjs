// skill/baby-lotion 폴더를 skill/baby-lotion.zip으로 묶는다. README에서 바로 내려받는 파일이라 커밋한다.
// 윈도우에서도 돌아가도록 zip 명령을 쓰지 않고, 내용이 같으면 같은 파일이 나오도록 이름순으로 담고 시각을 고정한다.
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { zipSync } from "fflate"

const files = {}
for (const f of readdirSync("skill/baby-lotion", { recursive: true, withFileTypes: true })) {
  const path = join(f.parentPath, f.name)
  if (!f.isFile() || path.includes("__pycache__") || f.name === ".DS_Store") continue
  files[path.replaceAll("\\", "/").replace("skill/", "")] = readFileSync(path)
}
const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)))
writeFileSync("skill/baby-lotion.zip", zipSync(sorted, { mtime: new Date(2026, 0, 1) }))
console.log(`skill/baby-lotion.zip: 파일 ${Object.keys(files).length}개`)
