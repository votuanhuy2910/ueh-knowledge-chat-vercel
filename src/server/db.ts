/**
 * Lớp truy cập cơ sở dữ liệu dùng chung cho hai trường hợp:
 * - Deploy (Vercel): Postgres của Neon qua thư viện `pg` (DATABASE_URL).
 * - Chạy trên máy: PGlite – Postgres chạy ngay trong Node, lưu ở .data/pglite, không cần cài gì.
 * Cả hai đều có pgvector nên câu SQL giống hệt nhau.
 */
import bcrypt from "bcryptjs"

import { env } from "./env"

type Params = unknown[]
export type Query = <T = Record<string, unknown>>(text: string, params?: Params) => Promise<T[]>

interface Driver {
  query: Query
  tx<T>(fn: (q: Query) => Promise<T>): Promise<T>
}

async function createPgDriver(): Promise<Driver> {
  const { Pool } = await import("pg")
  const pool = new Pool({ connectionString: env.databaseUrl, max: 5, idleTimeoutMillis: 10_000 })
  return {
    query: async (text, params) => (await pool.query(text, params as unknown[])).rows,
    async tx(fn) {
      const client = await pool.connect()
      try {
        await client.query("BEGIN")
        const result = await fn(async (text, params) => (await client.query(text, params as unknown[])).rows)
        await client.query("COMMIT")
        return result
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {})
        throw e
      } finally {
        client.release()
      }
    },
  }
}

async function createPgliteDriver(): Promise<Driver> {
  if (env.isVercel) {
    throw new Error("Chưa cấu hình DATABASE_URL. Hãy kết nối Neon trong Vercel → Storage rồi deploy lại.")
  }
  const { PGlite } = await import("@electric-sql/pglite")
  const { vector } = await import("@electric-sql/pglite-pgvector")
  const path = await import("node:path")
  const fs = await import("node:fs/promises")
  const dataDir = path.join(process.cwd(), ".data", "pglite")
  await fs.mkdir(path.dirname(dataDir), { recursive: true })
  const db = await PGlite.create({ dataDir, extensions: { vector } })
  // PGlite chỉ chạy một truy vấn mỗi lúc; xếp hàng để giao dịch không bị chen ngang.
  let chain: Promise<unknown> = Promise.resolve()
  const serial = <T,>(job: () => Promise<T>): Promise<T> => {
    const run = chain.then(job, job)
    chain = run.catch(() => {})
    return run
  }
  return {
    query: (text, params) => serial(async () => (await db.query(text, params)).rows as never),
    tx: (fn) =>
      serial(() => db.transaction((t) => fn(async (text, params) => (await t.query(text, params)).rows as never))),
  }
}

const SCHEMA = (dim: number) => `
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Người của UEH Admin Hub (xem hub.ts); NULL là tài khoản riêng của Knowledge Chat
ALTER TABLE users ADD COLUMN IF NOT EXISTS hub_id TEXT UNIQUE;

CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  filename TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  category TEXT,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'failed')),
  error TEXT,
  page_count INT,
  chunk_count INT NOT NULL DEFAULT 0,
  uploaded_by INT REFERENCES users(id) ON DELETE SET NULL,
  lease_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS documents_status_idx ON documents(status);
-- Tài liệu thêm từ link: địa chỉ trang và mã băm nội dung để biết trang có thay đổi hay không; NULL là tệp tải lên
ALTER TABLE documents ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS source_hash TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS documents_source_url_idx ON documents(source_url);

-- Thư mục chỉ để sắp xếp ở trang Tài liệu, không ảnh hưởng tìm kiếm; folder_id NULL là để ở ngoài
CREATE TABLE IF NOT EXISTS folders (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS folders_name_idx ON folders(lower(name));
ALTER TABLE documents ADD COLUMN IF NOT EXISTS folder_id INT REFERENCES folders(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS documents_folder_idx ON documents(folder_id);

CREATE TABLE IF NOT EXISTS chunks (
  id SERIAL PRIMARY KEY,
  document_id INT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  heading TEXT,
  content TEXT NOT NULL,
  page_start INT,
  page_end INT,
  embedding vector(${dim}),
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(heading, '') || ' ' || content)) STORED
);
CREATE INDEX IF NOT EXISTS chunks_document_idx ON chunks(document_id, chunk_index);
CREATE INDEX IF NOT EXISTS chunks_tsv_idx ON chunks USING GIN (tsv);
CREATE INDEX IF NOT EXISTS chunks_embedding_idx ON chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS conversations (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Cuộc trò chuyện mới',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversations_user_idx ON conversations(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  conversation_id INT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  sources JSONB,
  no_answer BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages(conversation_id, id);

CREATE TABLE IF NOT EXISTS ai_usage (
  id SERIAL PRIMARY KEY,
  model TEXT NOT NULL,
  prompt_tokens INT NOT NULL DEFAULT 0,
  completion_tokens INT NOT NULL DEFAULT 0,
  limit_requests INT,
  remaining_requests INT,
  requests_reset_at TIMESTAMPTZ,
  limit_tokens_minute INT,
  exhausted_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_usage_created_idx ON ai_usage(created_at);
-- Số lượt gọi tính vào hạn mức ngày: Gemini tính mỗi đoạn trong một lô là một lượt
ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS requests INT NOT NULL DEFAULT 1;
`

async function init(): Promise<Driver> {
  const driver = env.databaseUrl ? await createPgDriver() : await createPgliteDriver()
  await driver.tx(async (q) => {
    // Khóa để nhiều hàm serverless khởi động cùng lúc không tạo bảng chồng lên nhau
    await q("SELECT pg_advisory_xact_lock(424242)")
    for (const stmt of SCHEMA(env.embedDim).split(/;\s*\n/)) {
      if (stmt.trim()) await q(stmt)
    }
    const [{ n }] = await q<{ n: number }>("SELECT count(*)::int AS n FROM users")
    if (n === 0 && env.adminPassword) {
      await q(
        `INSERT INTO users (email, full_name, password_hash, role) VALUES ($1, $2, $3, 'admin')
         ON CONFLICT (email) DO NOTHING`,
        [env.adminEmail, env.adminName, await bcrypt.hash(env.adminPassword, 10)],
      )
    }
  })
  return driver
}

const g = globalThis as unknown as { __uehDb?: Promise<Driver> }

function driver(): Promise<Driver> {
  if (!g.__uehDb) {
    g.__uehDb = init().catch((e) => {
      g.__uehDb = undefined // lần gọi sau thử lại
      throw e
    })
  }
  return g.__uehDb
}

export const sql: Query = async (text, params) => (await driver()).query(text, params)
export const transaction = async <T,>(fn: (q: Query) => Promise<T>) => (await driver()).tx(fn)

/** Chuyển mảng số thành chuỗi `[a,b,c]` để truyền vào cột vector. */
export const toVector = (v: number[]) => `[${v.join(",")}]`
