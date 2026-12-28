// skill/baby-lotion 폴더를 skill/baby-lotion.skill로 묶는다. 윈도우에서도 돌아가도록 zip 명령을 쓰지 않는다.
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { zipSync } from "fflate"

const files = {}
for (const f of readdirSync("skill/baby-lotion", { recursive: true, withFileTypes: true })) {
  const path = join(f.parentPath, f.name)
  if (!f.isFile() || path.includes("__pycache__") || f.name === ".DS_Store") continue
  files[path.replaceAll("\\", "/").replace("skill/", "")] = readFileSync(path)
}
writeFileSync("skill/baby-lotion.skill", zipSync(files))
console.log(`skill/baby-lotion.skill: 파일 ${Object.keys(files).length}개`)
