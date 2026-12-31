"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  SESSION_COOKIE,
  destroySession,
  getCurrentUser,
  getUserByEmail,
  saveUser,
  statePath,
  userPath,
  type StoredUser,
} from "./auth";
import { deleteBlobs, listBlobs, readJson } from "./blob";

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
  const email = String(formData.get("email") ?? "");
  const makeAdmin = formData.get("role") === "admin";
  const user = await getUserByEmail(email);
  if (!user) return;
  if (user.email === admin.email && !makeAdmin) return; // never demote yourself
  const next: StoredUser = { ...user, role: makeAdmin ? "admin" : "user" };
  await saveUser(next);
  revalidatePath("/admin");
}

export async function deleteUser(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const email = String(formData.get("email") ?? "");
  const user = await getUserByEmail(email);
  if (!user || user.email === admin.email) return;

  await deleteBlobs([userPath(user.emailHash), statePath(user.id)]);

  // Revoke this user's active sessions.
  const sessionBlobs = await listBlobs("sessions/");
  const owned: string[] = [];
  await Promise.all(
    sessionBlobs.map(async (blob) => {
      const record = await readJson<{ emailHash?: string }>(blob.pathname);
      if (record?.emailHash === user.emailHash) owned.push(blob.pathname);
    })
  );
  if (owned.length) await deleteBlobs(owned);

  revalidatePath("/admin");
}
