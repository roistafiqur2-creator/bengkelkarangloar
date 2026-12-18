import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { ensureSchema, getPool } from "@/lib/db";
import { sanitizeInt, sanitizeString } from "@/lib/format";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSession("admin");
    await ensureSchema();
    const { id } = await context.params;
    const productId = sanitizeInt(id, 0);
    if (productId <= 0) {
      return NextResponse.json({ error: "ID barang tidak valid." }, { status: 400 });
    }

    const body = await req.json();
    const barcode = sanitizeString(body.barcode, 80);
    const name = sanitizeString(body.name, 160);
    const category = sanitizeString(body.category, 80) || "Sparepart";
    const unit = sanitizeString(body.unit, 30) || "Pcs";
    const buyprice = Math.max(0, sanitizeInt(body.buyprice, 0));
    const sellprice = Math.max(0, sanitizeInt(body.sellprice, 0));
    const minstock = Math.max(0, sanitizeInt(body.minstock, 5));
    const photourl =
      typeof body.photourl === "string" ? sanitizeString(body.photourl, 500) : undefined;

    if (!name || !barcode) {
      return NextResponse.json(
        { error: "Kode barcode dan nama barang wajib diisi." },
        { status: 400 }
      );
    }

    const pool = getPool();
    const dupRes = await pool.query(
      `SELECT id FROM products WHERE LOWER(barcode) = LOWER($1) AND id <> $2 LIMIT 1`,
      [barcode, productId]
    );
    if (dupRes.rows.length > 0) {
      return NextResponse.json(
        { error: `Kode/Barcode "${barcode}" sudah dipakai barang lain.` },
        { status: 409 }
      );
    }

    const updateSql =
      photourl !== undefined
        ? `UPDATE products
           SET barcode = $1, name = $2, category = $3, unit = $4, buyprice = $5, sellprice = $6, minstock = $7, photourl = $8, updatedat = NOW()
           WHERE id = $9
           RETURNING id, barcode, name, category, unit, buyprice, sellprice, stock, minstock, photourl, updatedat`
        : `UPDATE products
           SET barcode = $1, name = $2, category = $3, unit = $4, buyprice = $5, sellprice = $6, minstock = $7, updatedat = NOW()
           WHERE id = $8
           RETURNING id, barcode, name, category, unit, buyprice, sellprice, stock, minstock, photourl, updatedat`;

    const params =
      photourl !== undefined
        ? [barcode, name, category, unit, buyprice, sellprice, minstock, photourl, productId]
        : [barcode, name, category, unit, buyprice, sellprice, minstock, productId];

    const res = await pool.query(updateSql, params);
    if (res.rows.length === 0) {
      return NextResponse.json({ error: "Barang tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({ item: res.rows[0] });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSession("admin");
    await ensureSchema();
    const { id } = await context.params;
    const productId = sanitizeInt(id, 0);
    if (productId <= 0) {
      return NextResponse.json({ error: "ID barang tidak valid." }, { status: 400 });
    }

    const pool = getPool();
    const refCheck = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM stockin WHERE productid = $1`,
      [productId]
    );
    const txCheck = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM transactionitems WHERE productid = $1`,
      [productId]
    );

    if (
      Number(refCheck.rows[0]?.cnt || "0") > 0 ||
      Number(txCheck.rows[0]?.cnt || "0") > 0
    ) {
      return NextResponse.json(
        {
          error:
            "Barang ini sudah memiliki riwayat transaksi/stok masuk sehingga tidak dapat dihapus demi menjaga akurasi pembukuan.",
        },
        { status: 409 }
      );
    }

    const res = await pool.query(`DELETE FROM products WHERE id = $1 RETURNING id`, [
      productId,
    ]);
    if (res.rows.length === 0) {
      return NextResponse.json({ error: "Barang tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
