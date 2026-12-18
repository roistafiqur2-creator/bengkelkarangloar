import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { ensureSchema, getPool } from "@/lib/db";

export async function GET() {
  try {
    await requireSession();
    await ensureSchema();
    const pool = getPool();
    const res = await pool.query<{ category: string }>(
      `SELECT DISTINCT category FROM products WHERE category <> '' ORDER BY category ASC`
    );
    return NextResponse.json({
      categories: res.rows.map((r) => r.category),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
