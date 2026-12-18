import { Pool, PoolClient, neon, neonConfig } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";

// Gunakan HTTP fetch berlatensi rendah untuk semua pool.query() tunggal,
// sementara pool.connect() tetap memakai WebSocket untuk transaksi atomik.
neonConfig.poolQueryViaFetch = true;

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL belum diatur. Tambahkan connection string Neon di .env.local atau Environment Variables Vercel."
    );
  }
  return url;
}

declare global {
  // eslint-disable-next-line no-var
  var __klPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __klSchemaV2Promise: Promise<void> | undefined;
}

export function getPool(): Pool {
  if (!global.__klPool) {
    global.__klPool = new Pool({
      connectionString: getDatabaseUrl(),
      max: 10,
    });
  }
  return global.__klPool;
}

export function getSql() {
  return neon(getDatabaseUrl());
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  await ensureSchema();
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function ensureSchema(): Promise<void> {
  if (!global.__klSchemaV2Promise) {
    global.__klSchemaV2Promise = verifyOrMigrateSchema().catch((err) => {
      global.__klSchemaV2Promise = undefined;
      throw err;
    });
  }
  return global.__klSchemaV2Promise;
}

async function verifyOrMigrateSchema(): Promise<void> {
  const pool = getPool();
  // Cek ringan 1 query apakah skema versi terbaru sudah terpasang
  try {
    const check = await pool.query<{ exists: number }>(
      `SELECT 1 AS exists
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'products'
         AND column_name = 'locationphotourl'
       LIMIT 1`
    );
    if (check.rows.length > 0) {
      return;
    }
  } catch {
    // lanjut jalankan migrasi lengkap
  }

  await runSafeMigration();
}

async function runSafeMigration(): Promise<void> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(60) UNIQUE NOT NULL,
        passwordhash TEXT NOT NULL,
        fullname VARCHAR(120) NOT NULL,
        role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'kasir')),
        isactive BOOLEAN NOT NULL DEFAULT TRUE,
        createdat TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS products (
        id SERIAL PRIMARY KEY,
        barcode VARCHAR(80) UNIQUE NOT NULL,
        name VARCHAR(160) NOT NULL,
        category VARCHAR(80) NOT NULL DEFAULT 'Umum',
        unit VARCHAR(30) NOT NULL DEFAULT 'Pcs',
        buyprice INTEGER NOT NULL DEFAULT 0,
        sellprice INTEGER NOT NULL DEFAULT 0,
        stock INTEGER NOT NULL DEFAULT 0,
        minstock INTEGER NOT NULL DEFAULT 5,
        photourl TEXT NOT NULL DEFAULT '',
        locationphotourl TEXT NOT NULL DEFAULT '',
        updatedat TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        createdat TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE products ADD COLUMN IF NOT EXISTS locationphotourl TEXT NOT NULL DEFAULT '';

      CREATE INDEX IF NOT EXISTS idxproductsbarcode ON products (barcode);
      CREATE INDEX IF NOT EXISTS idxproductsname ON products (LOWER(name));
      CREATE INDEX IF NOT EXISTS idxproductscategory ON products (category);

      CREATE TABLE IF NOT EXISTS stockin (
        id SERIAL PRIMARY KEY,
        refcode VARCHAR(40) UNIQUE NOT NULL,
        productid INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
        productname VARCHAR(160) NOT NULL,
        qty INTEGER NOT NULL CHECK (qty > 0),
        buyprice INTEGER NOT NULL DEFAULT 0,
        supplier VARCHAR(120) NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        userid INTEGER REFERENCES users(id) ON DELETE SET NULL,
        username VARCHAR(60) NOT NULL DEFAULT '',
        createdat TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idxstockincreated ON stockin (createdat DESC);

      CREATE TABLE IF NOT EXISTS transactions (
        id SERIAL PRIMARY KEY,
        invoiceno VARCHAR(40) UNIQUE NOT NULL,
        totalamount INTEGER NOT NULL DEFAULT 0,
        totalcost INTEGER NOT NULL DEFAULT 0,
        paymentmethod VARCHAR(20) NOT NULL DEFAULT 'TUNAI',
        paidamount INTEGER NOT NULL DEFAULT 0,
        changeamount INTEGER NOT NULL DEFAULT 0,
        cashierid INTEGER REFERENCES users(id) ON DELETE SET NULL,
        cashiername VARCHAR(120) NOT NULL DEFAULT '',
        createdat TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idxtransactionscreated ON transactions (createdat DESC);

      CREATE TABLE IF NOT EXISTS transactionitems (
        id SERIAL PRIMARY KEY,
        transactionid INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
        productid INTEGER REFERENCES products(id) ON DELETE SET NULL,
        barcode VARCHAR(80) NOT NULL,
        productname VARCHAR(160) NOT NULL,
        qty INTEGER NOT NULL CHECK (qty > 0),
        buyprice INTEGER NOT NULL DEFAULT 0,
        sellprice INTEGER NOT NULL DEFAULT 0,
        subtotal INTEGER NOT NULL DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idxtxitemsid ON transactionitems (transactionid);

      CREATE TABLE IF NOT EXISTS settings (
        key VARCHAR(80) PRIMARY KEY,
        value TEXT NOT NULL DEFAULT '',
        updatedat TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const defaultSettings: Array<[string, string]> = [
      ["shopname", "BENGKEL KARANG LOAR"],
      ["shopaddress", "Bengkel Motor & Sparepart"],
      ["shopphone", ""],
      ["receiptfooter", "Terima kasih atas kunjungan Anda!"],
      ["gdrivebridgeurl", process.env.GDRIVE_BRIDGE_URL || ""],
    ];

    for (const [key, value] of defaultSettings) {
      await client.query(
        `INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
        [key, value]
      );
    }

    const userCountRes = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM users`
    );
    const userCount = Number(userCountRes.rows[0]?.count || "0");

    if (userCount === 0) {
      const adminHash = await bcrypt.hash("admin123", 10);
      const kasirHash = await bcrypt.hash("kasir123", 10);

      await client.query(
        `INSERT INTO users (username, passwordhash, fullname, role, isactive)
         VALUES
           ($1, $2, $3, 'admin', TRUE),
           ($4, $5, $6, 'kasir', TRUE)
         ON CONFLICT (username) DO NOTHING`,
        [
          "admin",
          adminHash,
          "Admin Karang Loar",
          "kasir",
          kasirHash,
          "Kasir Karang Loar",
        ]
      );
    }
  } finally {
    client.release();
  }
}
