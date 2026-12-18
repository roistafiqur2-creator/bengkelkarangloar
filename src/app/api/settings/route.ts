import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { ensureSchema, getPool } from "@/lib/db";
import { sanitizeString } from "@/lib/format";

const PUBLIC_KEYS = ["shopname", "shopaddress", "shopphone", "receiptfooter"];
const ALL_KEYS = [...PUBLIC_KEYS, "gdrivebridgeurl"];

export async function GET() {
  try {
    const user = await requireSession();
    await ensureSchema();
    const isAdmin = user.role === "admin";
    const pool = getPool();

    const keys = isAdmin ? ALL_KEYS : PUBLIC_KEYS;
    const res = await pool.query<{ key: string; value: string }>(
      `SELECT key, value FROM settings WHERE key = ANY($1::text[])`,
      [keys]
    );

    const data: Record<string, string> = {};
    for (const k of keys) data[k] = "";
    for (const row of res.rows) {
      data[row.key] = row.value;
    }

    return NextResponse.json({ settings: data });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await requireSession("admin");
    await ensureSchema();
    const body = await req.json();
    const pool = getPool();

    for (const key of ALL_KEYS) {
      if (typeof body[key] === "string") {
        const val = sanitizeString(body[key], 500);
        await pool.query(
          `INSERT INTO settings (key, value, updatedat)
           VALUES ($1, $2, NOW())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updatedat = NOW()`,
          [key, val]
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
