import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { ensureSchema, getPool } from "@/lib/db";
import { sanitizeString } from "@/lib/format";

export async function POST(req: NextRequest) {
  try {
    await requireSession("admin");
    await ensureSchema();

    const body = await req.json();
    const action = sanitizeString(body.action, 20);
    const overrideUrl = sanitizeString(body.bridgeUrl, 400);

    let bridgeUrl = overrideUrl;
    if (!bridgeUrl) {
      const pool = getPool();
      const res = await pool.query<{ value: string }>(
        `SELECT value FROM settings WHERE key = 'gdrivebridgeurl' LIMIT 1`
      );
      bridgeUrl = res.rows[0]?.value || process.env.GDRIVE_BRIDGE_URL || "";
    }

    if (!bridgeUrl || !bridgeUrl.startsWith("https://script.google.com/")) {
      return NextResponse.json(
        {
          error:
            "URL Jembatan Google Apps Script belum diatur atau tidak valid. Buka menu Pengaturan -> Integrasi Google Drive terlebih dahulu.",
        },
        { status: 400 }
      );
    }

    const payload =
      action === "ping"
        ? { action: "ping" }
        : {
            base64: typeof body.base64 === "string" ? body.base64 : "",
            fileName: sanitizeString(body.fileName, 120) || `barang-${Date.now()}.jpg`,
            mimeType: sanitizeString(body.mimeType, 60) || "image/jpeg",
          };

    if (action !== "ping" && !payload.base64) {
      return NextResponse.json(
        { error: "File gambar tidak ditemukan." },
        { status: 400 }
      );
    }

    const upstream = await fetch(bridgeUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow",
    });

    const text = await upstream.text();
    let parsed: { ok?: boolean; url?: string; message?: string; error?: string };
    try {
      parsed = JSON.parse(text);
    } catch {
      return NextResponse.json(
        {
          error:
            "Respon Google Apps Script tidak sesuai format JSON. Pastikan deployment Web App diset 'Execute as: Me' dan 'Who has access: Anyone'.",
        },
        { status: 502 }
      );
    }

    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error || "Gagal menyimpan foto ke Google Drive." },
        { status: 502 }
      );
    }

    return NextResponse.json(parsed);
  } catch (err) {
    return handleApiError(err);
  }
}
