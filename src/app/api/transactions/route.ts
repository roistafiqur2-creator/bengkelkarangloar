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
    const paymentMethod = sanitizeString(searchParams.get("paymentmethod"), 20);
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
      conditions.push(`(invoiceno ILIKE $${idx} OR cashiername ILIKE $${idx})`);
    }

    if (paymentMethod && paymentMethod !== "ALL") {
      params.push(paymentMethod);
      conditions.push(`paymentmethod = $${params.length}`);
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

    const countRes = await pool.query<{
      total: number;
      sumsales: string;
      sumcost: string;
    }>(
      `SELECT
        COUNT(*)::int AS total,
        COALESCE(SUM(totalamount), 0)::text AS sumsales,
        COALESCE(SUM(totalcost), 0)::text AS sumcost
       FROM transactions ${whereClause}`,
      params
    );

    const total = countRes.rows[0]?.total || 0;
    const sumSales = Number(countRes.rows[0]?.sumsales || "0");
    const sumCost = Number(countRes.rows[0]?.sumcost || "0");

    const cols = isAdmin
      ? `id, invoiceno, totalamount, totalcost, paymentmethod, paidamount, changeamount, cashiername, createdat`
      : `id, invoiceno, totalamount, paymentmethod, paidamount, changeamount, cashiername, createdat`;

    const dataRes = await pool.query(
      `SELECT ${cols}
       FROM transactions
       ${whereClause}
       ORDER BY createdat DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );

    return NextResponse.json({
      items: dataRes.rows,
      summary: {
        totalSales: sumSales,
        ...(isAdmin ? { totalProfit: sumSales - sumCost } : {}),
      },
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
    const user = await requireSession();
    const isAdmin = user.role === "admin";
    const body = await req.json();

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const paymentMethodRaw = sanitizeString(body.paymentMethod, 20).toUpperCase();
    const paymentMethod = ["TUNAI", "QRIS", "TRANSFER"].includes(paymentMethodRaw)
      ? paymentMethodRaw
      : "TUNAI";

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "Keranjang kasir masih kosong." },
        { status: 400 }
      );
    }

    // Gabungkan item duplikat jika ada productId yang sama
    const mergedMap = new Map<number, number>();
    for (const entry of rawItems) {
      const pid = sanitizeInt(entry?.productId, 0);
      const qty = sanitizeInt(entry?.qty, 0);
      if (pid <= 0 || qty <= 0) {
        return NextResponse.json(
          { error: "Jumlah barang pada keranjang tidak valid." },
          { status: 400 }
        );
      }
      mergedMap.set(pid, (mergedMap.get(pid) || 0) + qty);
    }

    const itemsInput = Array.from(mergedMap.entries()).map(([productId, qty]) => ({
      productId,
      qty,
    }));

    const paidInput = Math.max(0, sanitizeInt(body.paidAmount, 0));

    const result = await withTransaction(async (client) => {
      let totalAmount = 0;
      let totalCost = 0;

      const resolvedItems: Array<{
        productid: number;
        barcode: string;
        productname: string;
        unit: string;
        qty: number;
        buyprice: number;
        sellprice: number;
        subtotal: number;
      }> = [];

      // Urutkan productId agar tidak pernah deadlock saat transaksi paralel
      itemsInput.sort((a, b) => a.productId - b.productId);

      for (const item of itemsInput) {
        const prodRes = await client.query<{
          id: number;
          barcode: string;
          name: string;
          unit: string;
          buyprice: number;
          sellprice: number;
          stock: number;
        }>(
          `SELECT id, barcode, name, unit, buyprice, sellprice, stock
           FROM products
           WHERE id = $1
           FOR UPDATE`,
          [item.productId]
        );

        const prod = prodRes.rows[0];
        if (!prod) {
          throw new Error(`Barang ID ${item.productId} tidak ditemukan.`);
        }

        if (prod.stock < item.qty) {
          throw new Error(
            `Stok "${prod.name}" tidak mencukupi (tersisa ${prod.stock} ${prod.unit}).`
          );
        }

        const subtotal = prod.sellprice * item.qty;
        const costSubtotal = prod.buyprice * item.qty;
        totalAmount += subtotal;
        totalCost += costSubtotal;

        await client.query(
          `UPDATE products SET stock = stock - $1, updatedat = NOW() WHERE id = $2`,
          [item.qty, prod.id]
        );

        resolvedItems.push({
          productid: prod.id,
          barcode: prod.barcode,
          productname: prod.name,
          unit: prod.unit,
          qty: item.qty,
          buyprice: prod.buyprice,
          sellprice: prod.sellprice,
          subtotal,
        });
      }

      const paidAmount = paymentMethod === "TUNAI" ? paidInput : totalAmount;
      if (paymentMethod === "TUNAI" && paidAmount < totalAmount) {
        throw new Error("Uang bayar Tunai kurang dari total belanja.");
      }
      const changeAmount = Math.max(0, paidAmount - totalAmount);

      const invoiceno = await generateNextSequentialCode(client, {
        table: "transactions",
        column: "invoiceno",
        prefix: "TRX",
        period: "ymd",
      });

      const txRes = await client.query<{
        id: number;
        invoiceno: string;
        totalamount: number;
        totalcost: number;
        paymentmethod: string;
        paidamount: number;
        changeamount: number;
        cashiername: string;
        createdat: string;
      }>(
        `INSERT INTO transactions (invoiceno, totalamount, totalcost, paymentmethod, paidamount, changeamount, cashierid, cashiername)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, invoiceno, totalamount, totalcost, paymentmethod, paidamount, changeamount, cashiername, createdat`,
        [
          invoiceno,
          totalAmount,
          totalCost,
          paymentMethod,
          paidAmount,
          changeAmount,
          user.id,
          user.fullname,
        ]
      );

      const tx = txRes.rows[0];

      for (const r of resolvedItems) {
        await client.query(
          `INSERT INTO transactionitems (transactionid, productid, barcode, productname, qty, buyprice, sellprice, subtotal)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            tx.id,
            r.productid,
            r.barcode,
            r.productname,
            r.qty,
            r.buyprice,
            r.sellprice,
            r.subtotal,
          ]
        );
      }

      const settingsRes = await client.query<{ key: string; value: string }>(
        `SELECT key, value FROM settings WHERE key IN ('shopname', 'shopaddress', 'shopphone', 'receiptfooter')`
      );
      const shop: Record<string, string> = {};
      for (const row of settingsRes.rows) {
        shop[row.key] = row.value;
      }

      return {
        transaction: {
          id: tx.id,
          invoiceno: tx.invoiceno,
          totalamount: tx.totalamount,
          ...(isAdmin ? { totalcost: tx.totalcost } : {}),
          paymentmethod: tx.paymentmethod,
          paidamount: tx.paidamount,
          changeamount: tx.changeamount,
          cashiername: tx.cashiername,
          createdat: tx.createdat,
        },
        items: resolvedItems.map((r) => ({
          productid: r.productid,
          barcode: r.barcode,
          productname: r.productname,
          unit: r.unit,
          qty: r.qty,
          sellprice: r.sellprice,
          subtotal: r.subtotal,
          ...(isAdmin ? { buyprice: r.buyprice } : {}),
        })),
        shop,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
