import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { ensureSchema, getPool } from "@/lib/db";
import { sanitizeInt } from "@/lib/format";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSession();
    await ensureSchema();
    const isAdmin = user.role === "admin";
    const { id } = await context.params;
    const txId = sanitizeInt(id, 0);

    if (txId <= 0) {
      return NextResponse.json({ error: "ID nota tidak valid." }, { status: 400 });
    }

    const pool = getPool();
    const txCols = isAdmin
      ? `id, invoiceno, totalamount, totalcost, paymentmethod, paidamount, changeamount, cashiername, createdat`
      : `id, invoiceno, totalamount, paymentmethod, paidamount, changeamount, cashiername, createdat`;

    const [txRes, itemsRes, settingsRes] = await Promise.all([
      pool.query(`SELECT ${txCols} FROM transactions WHERE id = $1 LIMIT 1`, [txId]),
      pool.query(
        `SELECT ${
          isAdmin
            ? "id, productid, barcode, productname, qty, buyprice, sellprice, subtotal"
            : "id, productid, barcode, productname, qty, sellprice, subtotal"
        }
         FROM transactionitems WHERE transactionid = $1 ORDER BY id ASC`,
        [txId]
      ),
      pool.query<{ key: string; value: string }>(
        `SELECT key, value FROM settings WHERE key IN ('shopname', 'shopaddress', 'shopphone', 'receiptfooter')`
      ),
    ]);

    if (txRes.rows.length === 0) {
      return NextResponse.json({ error: "Nota tidak ditemukan." }, { status: 404 });
    }

    const shop: Record<string, string> = {};
    for (const row of settingsRes.rows) {
      shop[row.key] = row.value;
    }

    return NextResponse.json({
      transaction: txRes.rows[0],
      items: itemsRes.rows,
      shop,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
