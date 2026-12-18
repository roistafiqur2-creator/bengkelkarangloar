import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { ensureSchema, getPool } from "@/lib/db";

export async function GET() {
  try {
    await requireSession();
    await ensureSchema();
    const pool = getPool();

    const res = await pool.query<{
      pmax: string;
      tmax: string;
      smax: string;
    }>(`
      SELECT
        COALESCE((SELECT MAX(EXTRACT(EPOCH FROM updatedat))::text FROM products), '0') AS pmax,
        COALESCE((SELECT MAX(id)::text FROM transactions), '0') AS tmax,
        COALESCE((SELECT MAX(id)::text FROM stockin), '0') AS smax
    `);

    const row = res.rows[0];
    return NextResponse.json({
      p: row?.pmax || "0",
      t: row?.tmax || "0",
      s: row?.smax || "0",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
