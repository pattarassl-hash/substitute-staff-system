"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { checkPassword } from "@/lib/auth";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession } from "@/lib/session";

export async function login(_: unknown, fd: FormData): Promise<{ error?: string }> {
  const username = String(fd.get("username") || "").trim();
  const password = String(fd.get("password") || "");
  const u = await prisma.appUser.findUnique({ where: { username } });
  if (!u || !u.active || !checkPassword(password, u.passwordHash)) return { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" };
  const c = await cookies();
  c.set(SESSION_COOKIE, await signSession(u.id, u.displayName), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    maxAge: SESSION_MAX_AGE,
    path: "/",
  });
  redirect("/");
}

export async function logout() {
  const c = await cookies();
  c.delete(SESSION_COOKIE);
  redirect("/login");
}
