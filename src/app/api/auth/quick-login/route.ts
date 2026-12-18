import { NextRequest, NextResponse } from "next/server";
import { ensureSchema, getPool } from "@/lib/db";
import {
  createDeviceQuickToken,
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  UserRole,
  verifySessionToken,
} from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";

export async function POST(req: NextRequest) {
  try {
    await ensureSchema();
    const body = await req.json();
    const deviceToken = typeof body.deviceToken === "string" ? body.deviceToken : "";

    if (!deviceToken) {
      return NextResponse.json(
        { error: "Token login cepat tidak ditemukan." },
        { status: 400 }
      );
    }

    const parsed = await verifySessionToken(deviceToken, "device_quick_login");
    if (!parsed) {
      return NextResponse.json(
        { error: "Sesi cepat perangkat sudah kedaluwarsa. Silakan login ulang." },
        { status: 401 }
      );
    }

    const pool = getPool();
    const res = await pool.query<{
      id: number;
      username: string;
      fullname: string;
      role: UserRole;
      isactive: boolean;
    }>(
      `SELECT id, username, fullname, role, isactive
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [parsed.id]
    );

    const user = res.rows[0];
    if (!user || !user.isactive) {
      return NextResponse.json(
        { error: "Akun tidak ditemukan atau sudah dinonaktifkan." },
        { status: 403 }
      );
    }

    const sessionUser = {
      id: user.id,
      username: user.username,
      fullname: user.fullname,
      role: user.role,
    };

    const [sessionToken, freshDeviceToken] = await Promise.all([
      createSessionToken(sessionUser),
      createDeviceQuickToken(sessionUser),
    ]);

    const response = NextResponse.json({
      user: sessionUser,
      deviceToken: freshDeviceToken,
    });

    response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
