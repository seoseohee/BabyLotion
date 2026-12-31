// 서버가 기억하는 것: 누가 노션을 연결했는지, 어느 DB가 어느 인수인계인지. 문제와 답은 모두 노션에 있다.
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto"
import { DatabaseSync } from "node:sqlite"

export interface Tokens { access: string; refresh: string | null }
export interface Owner { id: string; name: string; workspace: string; tokens: Tokens }
export interface Handover {
  id: string; owner: string; role: string; senior: string; lang: "ko" | "en"; createdOn: string
  hub: string; hubUrl: string; manual: string; quests: string; keys: string; log: string
}
const DAY = 86_400_000
export const secretId = (bytes = 24) => randomBytes(bytes).toString("base64url")
/** 로그인과 참가 열쇠는 해시만 저장한다. 파일이 새어도 그 값으로 들어올 수 없다. */
const hash = (s: string) => createHash("sha256").update(s).digest("hex")

export function openStore(file: string, secret: string) {
  const db = new DatabaseSync(file)
  const key = scryptSync(secret, "baby-lotion-tokens", 32)
  db.exec(`
    PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS owners (id TEXT PRIMARY KEY, name TEXT NOT NULL, workspace TEXT NOT NULL, tokens BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS handovers (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES owners(id) ON DELETE CASCADE, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS players (hash TEXT PRIMARY KEY, handover TEXT NOT NULL REFERENCES handovers(id) ON DELETE CASCADE, name TEXT NOT NULL, UNIQUE (handover, name));
  `)
  const seal = (t: Tokens) => {
    const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv)
    const body = Buffer.concat([c.update(JSON.stringify(t), "utf8"), c.final()])
    return Buffer.concat([iv, c.getAuthTag(), body])
  }
  const open = (raw: Uint8Array): Tokens => {
    const b = Buffer.from(raw), d = createDecipheriv("aes-256-gcm", key, b.subarray(0, 12))
    d.setAuthTag(b.subarray(12, 28))
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8")) as Tokens
  }
  const toOwner = (r: Record<string, unknown> | undefined): Owner | null =>
    r ? { id: String(r.id), name: String(r.name), workspace: String(r.workspace), tokens: open(r.tokens as Uint8Array) } : null
  const toHandover = (r: Record<string, unknown> | undefined): Handover | null => (r ? (JSON.parse(String(r.data)) as Handover) : null)

  return {
    saveOwner(o: Owner) {
      db.prepare("INSERT INTO owners VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, workspace = excluded.workspace, tokens = excluded.tokens").run(o.id, o.name, o.workspace, seal(o.tokens))
    },
    owner: (id: string) => toOwner(db.prepare("SELECT * FROM owners WHERE id = ?").get(id)),
    saveTokens(id: string, t: Tokens) { db.prepare("UPDATE owners SET tokens = ? WHERE id = ?").run(seal(t), id) },
    removeOwner(id: string) { db.prepare("DELETE FROM owners WHERE id = ?").run(id) },

    startSession(owner: string): string {
      const token = secretId()
      db.prepare("DELETE FROM sessions WHERE expires < ?").run(Date.now())
      db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(hash(token), owner, Date.now() + 30 * DAY)
      return token
    },
    session: (token: string) => toOwner(db.prepare("SELECT o.* FROM sessions s JOIN owners o ON o.id = s.owner WHERE s.hash = ? AND s.expires > ?").get(hash(token), Date.now())),
    endSession(token: string) { db.prepare("DELETE FROM sessions WHERE hash = ?").run(hash(token)) },

    addHandover(h: Handover) { db.prepare("INSERT INTO handovers VALUES (?, ?, ?)").run(h.id, h.owner, JSON.stringify(h)) },
    handover: (id: string) => toHandover(db.prepare("SELECT data FROM handovers WHERE id = ?").get(id)),
    handoversOf: (owner: string) => db.prepare("SELECT data FROM handovers WHERE owner = ? ORDER BY rowid DESC").all(owner).map(r => toHandover(r)!),
    removeHandover(id: string) { db.prepare("DELETE FROM handovers WHERE id = ?").run(id) },

    /** 같은 이름이 이미 있으면 null */
    addPlayer(handover: string, name: string): string | null {
      const token = secretId()
      return db.prepare("INSERT OR IGNORE INTO players VALUES (?, ?, ?)").run(hash(token), handover, name).changes ? token : null
    },
    player: (handover: string, token: string) => (db.prepare("SELECT name FROM players WHERE hash = ? AND handover = ?").get(hash(token), handover) as { name: string } | undefined)?.name ?? null,
    removePlayer(handover: string, name: string) { db.prepare("DELETE FROM players WHERE handover = ? AND name = ?").run(handover, name) },
    countPlayers: (handover: string) => Number((db.prepare("SELECT count(*) AS n FROM players WHERE handover = ?").get(handover) as { n: number }).n),
    close: () => db.close(),
  }
}
export type Store = ReturnType<typeof openStore>
