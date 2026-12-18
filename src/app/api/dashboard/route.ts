import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { ensureSchema, getPool } from "@/lib/db";

export async function GET() {
  try {
    const user = await requireSession();
    await ensureSchema();
    const pool = getPool();
    const isAdmin = user.role === "admin";

    const [todayRes, productStatRes, lowStockRes, recentTxRes] =
      await Promise.all([
        pool.query<{
          todaysales: string;
          todaycost: string;
          todaytxcount: string;
        }>(`
          SELECT
            COALESCE(SUM(totalamount), 0)::text AS todaysales,
            COALESCE(SUM(totalcost), 0)::text AS todaycost,
            COUNT(*)::text AS todaytxcount
          FROM transactions
          WHERE (createdat AT TIME ZONE 'Asia/Jakarta')::date = (NOW() AT TIME ZONE 'Asia/Jakarta')::date
        `),
        pool.query<{
          totalproducts: string;
          totalstockqty: string;
          lowstockcount: string;
        }>(`
          SELECT
            COUNT(*)::text AS totalproducts,
            COALESCE(SUM(stock), 0)::text AS totalstockqty,
            COUNT(*) FILTER (WHERE stock <= minstock)::text AS lowstockcount
          FROM products
        `),
        pool.query<{
          id: number;
          barcode: string;
          name: string;
          category: string;
          unit: string;
          stock: number;
          minstock: number;
          sellprice: number;
          buyprice: number;
          photourl: string;
        }>(`
          SELECT id, barcode, name, category, unit, stock, minstock, sellprice, buyprice, photourl
          FROM products
          WHERE stock <= minstock
          ORDER BY stock ASC, name ASC
          LIMIT 15
        `),
        pool.query<{
          id: number;
          invoiceno: string;
          totalamount: number;
          paymentmethod: string;
          cashiername: string;
          createdat: string;
        }>(`
          SELECT id, invoiceno, totalamount, paymentmethod, cashiername, createdat
          FROM transactions
          ORDER BY createdat DESC
          LIMIT 6
        `),
      ]);

    const todaySales = Number(todayRes.rows[0]?.todaysales || "0");
    const todayCost = Number(todayRes.rows[0]?.todaycost || "0");
    const todayTxCount = Number(todayRes.rows[0]?.todaytxcount || "0");

    const lowStockItems = lowStockRes.rows.map((item) => ({
      id: item.id,
      barcode: item.barcode,
      name: item.name,
      category: item.category,
      unit: item.unit,
      stock: item.stock,
      minstock: item.minstock,
      sellprice: item.sellprice,
      photourl: item.photourl,
      ...(isAdmin ? { buyprice: item.buyprice } : {}),
    }));

    return NextResponse.json({
      metrics: {
        todaySales,
        todayTxCount,
        ...(isAdmin ? { todayProfit: todaySales - todayCost } : {}),
        totalProducts: Number(productStatRes.rows[0]?.totalproducts || "0"),
        totalStockQty: Number(productStatRes.rows[0]?.totalstockqty || "0"),
        lowStockCount: Number(productStatRes.rows[0]?.lowstockcount || "0"),
      },
      lowStockItems,
      recentTransactions: recentTxRes.rows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
