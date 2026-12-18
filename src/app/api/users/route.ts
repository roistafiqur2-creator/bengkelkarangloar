import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireSession, UserRole } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import { ensureSchema, getPool } from "@/lib/db";
import { sanitizeInt, sanitizeString } from "@/lib/format";

export async function GET() {
  try {
    await requireSession("admin");
    await ensureSchema();
    const pool = getPool();
    const res = await pool.query(
      `SELECT id, username, fullname, role, isactive, createdat
       FROM users
       ORDER BY role ASC, id ASC`
    );
    return NextResponse.json({ users: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireSession("admin");
    await ensureSchema();
    const body = await req.json();

    const username = sanitizeString(body.username, 60).toLowerCase().replace(/\s+/g, "");
    const fullname = sanitizeString(body.fullname, 120);
    const password = typeof body.password === "string" ? body.password : "";
    const role: UserRole = body.role === "admin" ? "admin" : "kasir";

    if (!username || !fullname || password.length < 4) {
      return NextResponse.json(
        { error: "Username, nama lengkap, dan password (minimal 4 karakter) wajib diisi." },
        { status: 400 }
      );
    }

    const pool = getPool();
    const dup = await pool.query(
      `SELECT id FROM users WHERE LOWER(username) = $1 LIMIT 1`,
      [username]
    );
    if (dup.rows.length > 0) {
      return NextResponse.json(
        { error: `Username "${username}" sudah digunakan.` },
        { status: 409 }
      );
    }

    const hash = await bcrypt.hash(password, 10);
    const res = await pool.query(
      `INSERT INTO users (username, passwordhash, fullname, role, isactive)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING id, username, fullname, role, isactive, createdat`,
      [username, hash, fullname, role]
    );

    return NextResponse.json({ user: res.rows[0] }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const currentUser = await requireSession("admin");
    await ensureSchema();
    const body = await req.json();

    const targetId = sanitizeInt(body.id, 0);
    if (targetId <= 0) {
      return NextResponse.json({ error: "ID akun tidak valid." }, { status: 400 });
    }

    const pool = getPool();
    const existingRes = await pool.query<{
      id: number;
      role: UserRole;
      isactive: boolean;
    }>(`SELECT id, role, isactive FROM users WHERE id = $1 LIMIT 1`, [targetId]);

    const existing = existingRes.rows[0];
    if (!existing) {
      return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
    }

    const nextRole: UserRole =
      body.role === "admin" || body.role === "kasir" ? body.role : existing.role;
    const nextActive =
      typeof body.isactive === "boolean" ? body.isactive : existing.isactive;

    if (targetId === currentUser.id && (!nextActive || nextRole !== "admin")) {
      return NextResponse.json(
        { error: "Tidak dapat menonaktifkan atau menurunkan peran akun Anda sendiri." },
        { status: 400 }
      );
    }

    const fullname = sanitizeString(body.fullname, 120);
    const newPassword = typeof body.password === "string" ? body.password : "";

    if (newPassword && newPassword.length < 4) {
      return NextResponse.json(
        { error: "Password baru minimal 4 karakter." },
        { status: 400 }
      );
    }

    if (newPassword) {
      const hash = await bcrypt.hash(newPassword, 10);
      await pool.query(
        `UPDATE users
         SET fullname = COALESCE(NULLIF($1, ''), fullname),
             role = $2,
             isactive = $3,
             passwordhash = $4
         WHERE id = $5`,
        [fullname, nextRole, nextActive, hash, targetId]
      );
    } else {
      await pool.query(
        `UPDATE users
         SET fullname = COALESCE(NULLIF($1, ''), fullname),
             role = $2,
             isactive = $3
         WHERE id = $4`,
        [fullname, nextRole, nextActive, targetId]
      );
    }

    const updatedRes = await pool.query(
      `SELECT id, username, fullname, role, isactive, createdat FROM users WHERE id = $1`,
      [targetId]
    );

    return NextResponse.json({ user: updatedRes.rows[0] });
  } catch (err) {
    return handleApiError(err);
  }
}
