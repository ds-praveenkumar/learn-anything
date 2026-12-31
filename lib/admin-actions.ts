"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { SESSION_COOKIE, destroySession, getCurrentUser, normalizeEmail } from "./auth";
import { db } from "./db";

async function requireAdmin() {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "admin") {
    throw new Error("Not authorized.");
  }
  return admin;
}

export async function logoutAction() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await destroySession(token);
  store.delete(SESSION_COOKIE);
  redirect("/login");
}

export async function setUserRole(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const makeAdmin = formData.get("role") === "admin";
  if (normalizeEmail(admin.email) === email && !makeAdmin) return; // never demote yourself
  const q = db();
  await q`UPDATE users SET role = ${makeAdmin ? "admin" : "user"} WHERE email = ${email}`;
  revalidatePath("/admin");
}

export async function deleteUser(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!email || normalizeEmail(admin.email) === email) return;
  // Foreign-key cascades remove the user's auth sessions and saved tutor state.
  const q = db();
  await q`DELETE FROM users WHERE email = ${email}`;
  revalidatePath("/admin");
}
