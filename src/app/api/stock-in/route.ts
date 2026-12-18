import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { ensureSchema, getPool, withTransaction } from "@/lib/db";
import { sanitizeInt, sanitizeString } from "@/lib/format";
import { generateNextSequentialCode } from "@/lib/sequence";

export async function GET(req: NextRequest) {
  try {
    const user = await requireSession();
    await ensureSchema();
    const isAdmin = user.role === "admin";
    const pool = getPool();

    const { searchParams } = new URL(req.url);
    const q = sanitizeString(searchParams.get("q"), 100);
    const dateFrom = sanitizeString(searchParams.get("dateFrom"), 20);
    const dateTo = sanitizeString(searchParams.get("dateTo"), 20);
    const page = Math.max(1, sanitizeInt(searchParams.get("page"), 1));
    const limit = Math.min(100, Math.max(1, sanitizeInt(searchParams.get("limit"), 20)));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(
        `(refcode ILIKE $${idx} OR productname ILIKE $${idx} OR supplier ILIKE $${idx})`
      );
    }

    if (dateFrom) {
      params.push(dateFrom);
      conditions.push(
        `(createdat AT TIME ZONE 'Asia/Jakarta')::date >= $${params.length}::date`
      );
    }

    if (dateTo) {
      params.push(dateTo);
      conditions.push(
        `(createdat AT TIME ZONE 'Asia/Jakarta')::date <= $${params.length}::date`
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const countRes = await pool.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM stockin ${whereClause}`,
      params
    );
    const total = countRes.rows[0]?.total || 0;

    const cols = isAdmin
      ? `id, refcode, productid, productname, qty, buyprice, supplier, notes, username, createdat`
      : `id, refcode, productid, productname, qty, supplier, notes, username, createdat`;

    const dataRes = await pool.query(
      `SELECT ${cols}
       FROM stockin
       ${whereClause}
       ORDER BY createdat DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );

    return NextResponse.json({
      items: dataRes.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireSession("admin");
    const body = await req.json();

    const productId = sanitizeInt(body.productId, 0);
    const qty = sanitizeInt(body.qty, 0);
    const hasBuyPrice = body.buyprice !== undefined && body.buyprice !== "";
    const buyprice = hasBuyPrice ? Math.max(0, sanitizeInt(body.buyprice, 0)) : null;
    const hasSellPrice = body.sellprice !== undefined && body.sellprice !== "";
    const sellprice = hasSellPrice ? Math.max(0, sanitizeInt(body.sellprice, 0)) : null;
    const supplier = sanitizeString(body.supplier, 120);
    const notes = sanitizeString(body.notes, 300);

    if (productId <= 0 || qty <= 0) {
      return NextResponse.json(
        { error: "Pilih barang dan masukkan jumlah stok masuk minimal 1." },
        { status: 400 }
      );
    }

    const result = await withTransaction(async (client) => {
      const prodRes = await client.query<{
        id: number;
        name: string;
        buyprice: number;
        sellprice: number;
        stock: number;
      }>(
        `SELECT id, name, buyprice, sellprice, stock FROM products WHERE id = $1 FOR UPDATE`,
        [productId]
      );

      const prod = prodRes.rows[0];
      if (!prod) {
        throw new Error("Barang tidak ditemukan.");
      }

      const nextBuy = buyprice !== null ? buyprice : prod.buyprice;
      const nextSell = sellprice !== null && sellprice > 0 ? sellprice : prod.sellprice;

      const updatedProdRes = await client.query(
        `UPDATE products
         SET stock = stock + $1, buyprice = $2, sellprice = $3, updatedat = NOW()
         WHERE id = $4
         RETURNING id, barcode, name, category, unit, buyprice, sellprice, stock, minstock, photourl`,
        [qty, nextBuy, nextSell, productId]
      );

      const refcode = await generateNextSequentialCode(client, {
        table: "stockin",
        column: "refcode",
        prefix: "IN",
        period: "ymd",
      });

      const stockInRes = await client.query(
        `INSERT INTO stockin (refcode, productid, productname, qty, buyprice, supplier, notes, userid, username)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, refcode, productid, productname, qty, buyprice, supplier, notes, username, createdat`,
        [refcode, prod.id, prod.name, qty, nextBuy, supplier, notes, user.id, user.fullname]
      );

      return {
        product: updatedProdRes.rows[0],
        stockIn: stockInRes.rows[0],
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
