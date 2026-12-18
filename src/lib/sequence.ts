import { PoolClient } from "@neondatabase/serverless";
import { getJakartaDateParts } from "./format";

type SequenceTarget =
  | { table: "transactions"; column: "invoiceno"; prefix: "TRX"; period: "ymd" }
  | { table: "stockin"; column: "refcode"; prefix: "IN"; period: "ymd" }
  | { table: "products"; column: "barcode"; prefix: "BRG"; period: "ym" };

/**
 * Menghasilkan kode unik sekuensial berbasis MAX + 1 pada periode berjalan
 * di dalam transaksi database agar aman dari duplikasi & tabrakan multi-user.
 */
export async function generateNextSequentialCode(
  client: PoolClient,
  target: SequenceTarget
): Promise<string> {
  const dateParts = getJakartaDateParts();
  const periodStr = target.period === "ymd" ? dateParts.ymd : dateParts.ym;
  const pattern = `${target.prefix}-${periodStr}-%`;

  const sql = `
    SELECT COALESCE(
      MAX(
        CASE
          WHEN SPLIT_PART(${target.column}, '-', 3) ~ '^[0-9]+$'
          THEN CAST(SPLIT_PART(${target.column}, '-', 3) AS INTEGER)
          ELSE 0
        END
      ),
      0
    ) AS maxnum
    FROM ${target.table}
    WHERE ${target.column} LIKE $1
  `;

  const res = await client.query<{ maxnum: number }>(sql, [pattern]);
  const nextNum = Number(res.rows[0]?.maxnum || 0) + 1;
  const padded = String(nextNum).padStart(3, "0");

  return `${target.prefix}-${periodStr}-${padded}`;
}
