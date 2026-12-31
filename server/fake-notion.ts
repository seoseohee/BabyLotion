// 시험용 가짜 노션. 이 서버가 쓰는 API만 흉내 내고, 실제 노션이 거절하는 것은 여기서도 거절한다.
import { randomUUID } from "node:crypto"
import { createServer, type IncomingMessage } from "node:http"
import type { AddressInfo } from "node:net"

type Json = Record<string, any>
export async function fakeNotion(port = 0) {
  const pages = new Map<string, Json>(), sources = new Map<string, Json>(), codes = new Map<string, string>(), comments: Json[] = [], seen: string[] = []
  let access = "access-1", refresh = "refresh-1", turn = 1, busy = 0, broken: string | null = null
  const read = async (req: IncomingMessage) => { let s = ""; for await (const c of req) s += c; return s ? (JSON.parse(s) as Json) : {} }
  const bad = (message: string) => ({ status: 400, body: { object: "error", status: 400, code: "validation_error", message } })
  const checkRich = (v: Json[]) => { for (const t of v) if (t.text.content.length > 2000) throw new Error("text.content.length should be ≤ 2000"); if (v.length > 100) throw new Error("rich_text.length should be ≤ 100") }
  const withPlain = (v: Json[]) => v.map(t => ({ ...t, plain_text: t.text.content }))
  function props(input: Json, schema: Json | null, old: Json = {}) {
    const out: Json = { ...old }
    for (const [name, v] of Object.entries(input)) {
      const type = Object.keys(v)[0]!
      if (schema && !(name in schema)) throw new Error(`${name} is not a property that exists.`)
      if (schema && !(type in schema[name])) throw new Error(`${name} is expected to be ${Object.keys(schema[name])[0]}.`)
      if (type === "title" || type === "rich_text") { checkRich(v[type]); out[name] = { type, [type]: withPlain(v[type]) } } else out[name] = { type, [type]: v[type] }
    }
    return out
  }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, "http://x"), path = url.pathname.replace(/^\/v1\//, ""), send = (status: number, body: unknown, h: Json = {}) => res.writeHead(status, { "Content-Type": "application/json", ...h }).end(JSON.stringify(body))
    try {
      if (path === "oauth/authorize") {
        const code = randomUUID()
        codes.set(code, url.searchParams.get("redirect_uri")!)
        return void res.writeHead(302, { Location: `${url.searchParams.get("redirect_uri")}?${new URLSearchParams({ code, state: url.searchParams.get("state") ?? "" })}` }).end()
      }
      const b = await read(req)
      if (path === "oauth/token") {
        if (req.headers.authorization !== `Basic ${Buffer.from("fake-id:fake-secret").toString("base64")}`) return void send(401, { error: "invalid_client" })
        if (b.grant_type === "refresh_token" ? b.refresh_token !== refresh : codes.get(b.code) !== b.redirect_uri) return void send(400, { error: "invalid_grant" })
        codes.delete(b.code)
        if (b.grant_type === "refresh_token") { turn++; access = `access-${turn}`; refresh = `refresh-${turn}` }
        return void send(200, { access_token: access, refresh_token: refresh, bot_id: "bot", workspace_id: "ws", workspace_name: "가짜 워크스페이스", owner: { type: "user", user: { id: "u1", name: "한지우" } } })
      }
      if (path === "oauth/revoke") return void send(200, {})
      if (req.headers.authorization !== `Bearer ${access}`) return void send(401, { code: "unauthorized", message: "API token is invalid." })
      if (!req.headers["notion-version"]) return void send(400, { code: "missing_version", message: "version" })
      if (busy > 0) { busy--; return void send(429, { code: "rate_limited" }, { "Retry-After": "0" }) }
      seen.push(`${req.method} ${path}`)
      if (broken && `${req.method} ${path}`.startsWith(broken)) return void (broken === "POST comments" ? send(403, { code: "restricted_resource", message: "Insufficient permissions" }) : send(400, { code: "validation_error", message: "broken on purpose" }))
      const [kind, id, sub] = path.split("/")
      if (path === "users/me") return void send(200, { id: "bot", name: "bot", bot: { workspace_name: "가짜 워크스페이스", owner: { user: { id: "u1", name: "한지우" } } } })
      if (kind === "pages" && req.method === "POST") {
        const ds = b.parent?.data_source_id, up = b.parent?.page_id
        if ((ds && !sources.has(ds)) || (up && !pages.has(up))) return void send(404, { code: "object_not_found", message: "Could not find" })
        if ((b.children ?? []).length > 100) return void send(400, bad("children").body)
        for (const c of b.children ?? []) if (c[c.type].rich_text) { checkRich(c[c.type].rich_text); c[c.type].rich_text = withPlain(c[c.type].rich_text) }
        const page = { object: "page", id: randomUUID(), url: "", in_trash: false, parent: b.parent ?? { type: "workspace", workspace: true }, properties: props(b.properties, ds ? sources.get(ds)!.properties : null), children: b.children ?? [] }
        page.url = `https://app.notion.com/p/${page.id.replaceAll("-", "")}`
        pages.set(page.id, page)
        return void send(200, page)
      }
      if (kind === "pages" && req.method === "PATCH") {
        const p = pages.get(id!)
        if (!p) return void send(404, { code: "object_not_found", message: "Could not find" })
        if (b.in_trash) p.in_trash = true
        if (b.properties) p.properties = props(b.properties, p.parent.data_source_id ? sources.get(p.parent.data_source_id)!.properties : null, p.properties)
        return void send(200, p)
      }
      if (path === "comments" && req.method === "POST") {
        if (!pages.has(b.parent?.page_id)) return void send(404, { code: "object_not_found", message: "Could not find" })
        comments.push(b)
        return void send(200, { object: "comment", id: randomUUID() })
      }
      if (kind === "databases" && req.method === "POST") {
        const ds = { id: randomUUID(), title: b.title[0].text.content, parent: b.parent.page_id, properties: b.initial_data_source.properties }
        sources.set(ds.id, ds)
        return void send(200, { object: "database", id: randomUUID(), data_sources: [{ id: ds.id, name: ds.title }] })
      }
      if (kind === "data_sources" && sub === "query") {
        const rows = [...pages.values()].filter(p => p.parent.data_source_id === id && !p.in_trash), from = Number(b.start_cursor ?? 0), to = from + (b.page_size ?? 100)
        return void send(200, { results: rows.slice(from, to), has_more: to < rows.length, next_cursor: to < rows.length ? String(to) : null })
      }
      if (kind === "blocks" && sub === "children") return void send(200, { results: pages.get(id!)?.children ?? [], has_more: false, next_cursor: null })
      send(404, { code: "invalid_request_url", message: path })
    } catch (e) { send(400, bad(String((e as Error).message)).body) }
  })
  await new Promise<void>(r => server.listen(port, "127.0.0.1", r))
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, pages, sources, comments, seen,
    expire: () => { turn++; access = `access-${turn}` }, beBusy: (n: number) => { busy = n }, breakOn: (s: string | null) => { broken = s },
    rows: (title: string) => { const ds = [...sources.values()].filter(s => s.title === title).at(-1); return [...pages.values()].filter(p => p.parent.data_source_id === ds?.id && !p.in_trash) },
    close: () => new Promise<void>(r => { server.closeAllConnections(); server.close(() => r()) }),
  }
}
