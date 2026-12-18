import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { ensureSchema, getPool } from "@/lib/db";
import {
  createDeviceQuickToken,
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  UserRole,
} from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { sanitizeString } from "@/lib/format";

export async function POST(req: NextRequest) {
  try {
    await ensureSchema();
    const body = await req.json();
    const username = sanitizeString(body.username, 60).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const rememberDevice = body.rememberDevice !== false;

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username dan password wajib diisi." },
        { status: 400 }
      );
    }

    const pool = getPool();
    const res = await pool.query<{
      id: number;
      username: string;
      passwordhash: string;
      fullname: string;
      role: UserRole;
      isactive: boolean;
    }>(
      `SELECT id, username, passwordhash, fullname, role, isactive
       FROM users
       WHERE LOWER(username) = $1
       LIMIT 1`,
      [username]
    );

    const user = res.rows[0];
    if (!user) {
      return NextResponse.json(
        { error: "Username atau password salah." },
        { status: 401 }
      );
    }

    if (!user.isactive) {
      return NextResponse.json(
        { error: "Akun ini sedang dinonaktifkan oleh Admin." },
        { status: 403 }
      );
    }

    const valid = await bcrypt.compare(password, user.passwordhash);
    if (!valid) {
      return NextResponse.json(
        { error: "Username atau password salah." },
        { status: 401 }
      );
    }

    const sessionUser = {
      id: user.id,
      username: user.username,
      fullname: user.fullname,
      role: user.role,
    };

    const [token, deviceToken] = await Promise.all([
      createSessionToken(sessionUser),
      rememberDevice ? createDeviceQuickToken(sessionUser) : Promise.resolve(""),
    ]);

    const response = NextResponse.json({
      user: sessionUser,
      ...(deviceToken ? { deviceToken } : {}),
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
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
