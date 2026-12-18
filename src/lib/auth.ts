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
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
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

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const parsed = await verifySessionToken(token);
  if (!parsed) return null;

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
  const user = await getSessionUser();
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
