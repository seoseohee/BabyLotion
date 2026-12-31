// 실행: npm run site. 설정은 .env.example을 본다.
import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { extname, join, normalize, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { createApp } from "./app.ts"
import { openStore } from "./store.ts"

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..")
const STATIC = join(ROOT, "blocks/handover-quest/dist-site")
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" }
const SAFE = {
  "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
}

export function start(env: Record<string, string | undefined>) {
  const port = Number(env.PORT) || 8787
  const url = (env.APP_URL || `http://localhost:${port}`).replace(/\/+$/, "")
  const local = ["localhost", "127.0.0.1"].includes(new URL(url).hostname)
  const stop = (why: string): never => { console.error(`시작하지 못했어요: ${why}`); process.exit(1) }
  const data = env.DATA_DIR || join(ROOT, "server/data")
  mkdirSync(data, { recursive: true })

  let secret = env.APP_SECRET ?? ""
  if (!local && secret.length < 32) stop("인터넷에 올릴 때는 APP_SECRET을 32자 이상으로 정해 주세요. 노션 연결을 암호화하는 열쇠예요.")
  if (!secret) {
    const file = join(data, "local-secret")
    if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600 })
    secret = readFileSync(file, "utf8")
  }
  if (env.NOTION_TOKEN && !local) stop("NOTION_TOKEN은 내 컴퓨터에서 시험할 때만 쓸 수 있어요. 누구나 그 사람의 노션에 들어갈 수 있게 되기 때문이에요. NOTION_CLIENT_ID와 NOTION_CLIENT_SECRET을 써 주세요.")
  if (!env.NOTION_TOKEN && !(env.NOTION_CLIENT_ID && env.NOTION_CLIENT_SECRET)) console.warn("노션 설정이 없어 연결 버튼이 작동하지 않아요. .env.example을 봐 주세요.")

  if (/^https?:/.test(env.NOTION_CLIENT_SECRET ?? "")) console.warn("NOTION_CLIENT_SECRET에 주소가 들어 있어요. Authorization URL이 아니라 OAuth client secret을 넣어 주세요.")

  const store = openStore(join(data, "site.db"), secret)
  const app = createApp({
    url, notion: { api: env.NOTION_API || "https://api.notion.com", clientId: env.NOTION_CLIENT_ID, clientSecret: env.NOTION_CLIENT_SECRET }, localToken: env.NOTION_TOKEN,
  }, store)

  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = []
      let size = 0
      for await (const c of req) { size += (c as Buffer).length; if (size > 400_000) { res.writeHead(413, { Connection: "close" }).end(); return } chunks.push(c as Buffer) }
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v)
      const r = await app(new Request(new URL(req.url ?? "/", url), { method: req.method, headers, ...(size ? { body: Buffer.concat(chunks) } : {}) }))
      if (r) {
        for (const [k, v] of Object.entries(SAFE)) res.setHeader(k, v)
        r.headers.forEach((v, k) => { if (k !== "set-cookie") res.setHeader(k, v) })
        const cookies = r.headers.getSetCookie()
        if (cookies.length) res.setHeader("Set-Cookie", cookies)
        res.writeHead(r.status).end(Buffer.from(await r.arrayBuffer()))
        return
      }
      const path = decodeURIComponent(new URL(req.url ?? "/", url).pathname)
      const file = normalize(join(STATIC, path === "/" ? "site.html" : path))
      if (!file.startsWith(STATIC + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, SAFE).end("Not found"); return }
      res.writeHead(200, { ...SAFE, "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" }).end(readFileSync(file))
    } catch (e) {
      console.error(e)
      if (!res.headersSent) res.writeHead(400)
      res.end()
    }
  })
  // 내 컴퓨터에서 시험할 때는 같은 와이파이의 다른 기기도 들어오지 못하게 한다.
  server.listen(port, local ? "127.0.0.1" : "0.0.0.0", () => console.log(`열렸어요: ${url}`))
  return { server, store }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === normalize(process.argv[1])) start(process.env)
