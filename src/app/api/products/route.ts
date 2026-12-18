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
    const barcodeExact = sanitizeString(searchParams.get("barcodeExact"), 80);

    if (barcodeExact) {
      const res = await pool.query(
        `SELECT id, barcode, name, category, unit, buyprice, sellprice, stock, minstock, photourl, locationphotourl, updatedat
         FROM products
         WHERE LOWER(barcode) = LOWER($1)
         LIMIT 1`,
        [barcodeExact]
      );
      const item = res.rows[0];
      if (!item) {
        return NextResponse.json(
          { error: `Barang dengan kode "${barcodeExact}" tidak ditemukan.` },
          { status: 404 }
        );
      }
      if (!isAdmin) delete item.buyprice;
      return NextResponse.json({ item });
    }

    const q = sanitizeString(searchParams.get("q"), 100);
    const category = sanitizeString(searchParams.get("category"), 80);
    const lowStock = searchParams.get("lowstock") === "true";
    const sort = sanitizeString(searchParams.get("sort"), 20) || "name";
    const page = Math.max(1, sanitizeInt(searchParams.get("page"), 1));
    const limit = Math.min(
      100,
      Math.max(1, sanitizeInt(searchParams.get("limit"), 24))
    );
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(
        `(name ILIKE $${idx} OR barcode ILIKE $${idx} OR category ILIKE $${idx})`
      );
    }

    if (category && category !== "ALL") {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }

    if (lowStock) {
      conditions.push(`stock <= minstock`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    let orderBy = "name ASC, id DESC";
    if (sort === "stock_asc") orderBy = "stock ASC, name ASC";
    else if (sort === "newest") orderBy = "createdat DESC, id DESC";
    else if (sort === "price_asc") orderBy = "sellprice ASC, name ASC";

    const countSql = `SELECT COUNT(*)::int AS total FROM products ${whereClause}`;
    const countRes = await pool.query<{ total: number }>(countSql, params);
    const total = countRes.rows[0]?.total || 0;

    const dataParams = [...params, limit, offset];
    const selectCols = isAdmin
      ? `id, barcode, name, category, unit, buyprice, sellprice, stock, minstock, photourl, locationphotourl, updatedat, createdat`
      : `id, barcode, name, category, unit, sellprice, stock, minstock, photourl, locationphotourl, updatedat, createdat`;

    const dataSql = `
      SELECT ${selectCols}
      FROM products
      ${whereClause}
      ORDER BY ${orderBy}
      LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}
    `;

    const dataRes = await pool.query(dataSql, dataParams);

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

    let barcode = sanitizeString(body.barcode, 80);
    const name = sanitizeString(body.name, 160);
    const category = sanitizeString(body.category, 80) || "Sparepart Lainnya";
    const unit = sanitizeString(body.unit, 30) || "Pcs";
    const buyprice = Math.max(0, sanitizeInt(body.buyprice, 0));
    const sellprice = Math.max(0, sanitizeInt(body.sellprice, 0));
    const stock = Math.max(0, sanitizeInt(body.stock, 0));
    const minstock = Math.max(0, sanitizeInt(body.minstock, 5));
    const photourl = sanitizeString(body.photourl, 500);
    const locationphotourl = sanitizeString(body.locationphotourl, 500);
    const supplier = sanitizeString(body.supplier, 120);
    const notes = sanitizeString(body.notes, 300);

    if (!name) {
      return NextResponse.json(
        { error: "Nama barang wajib diisi." },
        { status: 400 }
      );
    }

    if (sellprice <= 0) {
      return NextResponse.json(
        { error: "Harga jual harus lebih dari 0." },
        { status: 400 }
      );
    }

    const created = await withTransaction(async (client) => {
      if (!barcode) {
        barcode = await generateNextSequentialCode(client, {
          table: "products",
          column: "barcode",
          prefix: "BRG",
          period: "ym",
        });
      } else {
        const dupRes = await client.query(
          `SELECT id, name FROM products WHERE LOWER(barcode) = LOWER($1) LIMIT 1`,
          [barcode]
        );
        if (dupRes.rows.length > 0) {
          throw new Error(
            `Kode/Barcode "${barcode}" sudah dipakai oleh barang "${dupRes.rows[0].name}". Gunakan menu + Stok jika ingin menambah jumlahnya.`
          );
        }
      }

      const insertRes = await client.query(
        `INSERT INTO products (barcode, name, category, unit, buyprice, sellprice, stock, minstock, photourl, locationphotourl)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, barcode, name, category, unit, buyprice, sellprice, stock, minstock, photourl, locationphotourl, updatedat, createdat`,
        [
          barcode,
          name,
          category,
          unit,
          buyprice,
          sellprice,
          stock,
          minstock,
          photourl,
          locationphotourl,
        ]
      );

      const newProduct = insertRes.rows[0];

      if (stock > 0) {
        const refcode = await generateNextSequentialCode(client, {
          table: "stockin",
          column: "refcode",
          prefix: "IN",
          period: "ymd",
        });

        await client.query(
          `INSERT INTO stockin (refcode, productid, productname, qty, buyprice, supplier, notes, userid, username)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            refcode,
            newProduct.id,
            newProduct.name,
            stock,
            buyprice,
            supplier || "Stok Awal",
            notes || "Barang baru masuk",
            user.id,
            user.fullname,
          ]
        );
      }

      return newProduct;
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
