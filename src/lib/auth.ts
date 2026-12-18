import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { ensureSchema, getPool } from "./db";

export type UserRole = "admin" | "kasir";

export interface SessionUser {
  id: number;
  username: string;
  fullname: string;
  role: UserRole;
}

export const SESSION_COOKIE_NAME = "kl_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 hari

function getSecretKey(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET ||
    "karang-loar-fallback-secret-set-AUTH_SECRET-in-vercel-env";
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    id: user.id,
    username: user.username,
    fullname: user.fullname,
    role: user.role,
    purpose: "session",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecretKey());
}

export async function createDeviceQuickToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    id: user.id,
    username: user.username,
    fullname: user.fullname,
    role: user.role,
    purpose: "device_quick_login",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("90d")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string,
  expectedPurpose: "session" | "device_quick_login" = "session"
): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      expectedPurpose === "device_quick_login" &&
      payload.purpose !== "device_quick_login"
    ) {
      return null;
    }
    if (
      typeof payload.id === "number" &&
      typeof payload.username === "string" &&
      typeof payload.fullname === "string" &&
      (payload.role === "admin" || payload.role === "kasir")
    ) {
      return {
        id: payload.id,
        username: payload.username,
        fullname: payload.fullname,
        role: payload.role,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Verifikasi sesi langsung dari cookie JWT HS256 (0ms tanpa round-trip ke database
 * pada setiap request halaman). Pemeriksaan database tetap dilakukan saat login
 * dan pada aksi manajemen akun Admin.
 */
export async function getSessionUser(verifyInDb = false): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const parsed = await verifySessionToken(token, "session");
  if (!parsed) return null;

  if (!verifyInDb) {
    return parsed;
  }

  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<{
    id: number;
    username: string;
    fullname: string;
    role: UserRole;
    isactive: boolean;
  }>(
    `SELECT id, username, fullname, role, isactive FROM users WHERE id = $1 LIMIT 1`,
    [parsed.id]
  );

  const row = res.rows[0];
  if (!row || !row.isactive) return null;

  return {
    id: row.id,
    username: row.username,
    fullname: row.fullname,
    role: row.role,
  };
}

export async function requireSession(
  requiredRole?: UserRole
): Promise<SessionUser> {
  const user = await getSessionUser(false);
  if (!user) {
    throw new AuthError("Sesi berakhir, silakan login ulang.", 401);
  }
  if (requiredRole && user.role !== requiredRole) {
    throw new AuthError("Akses ditolak. Fitur ini khusus Admin.", 403);
  }
  return user;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
