import { del, get, list, put } from "@vercel/blob";

const READ = { access: "private" as const, useCache: false };
const WRITE = {
  access: "private" as const,
  addRandomSuffix: false,
  allowOverwrite: true,
  cacheControlMaxAge: 60,
};

export async function readJson<T>(pathname: string): Promise<T | null> {
  try {
    const res = await get(pathname, READ);
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const text = await new Response(res.stream).text();
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export async function writeJson(pathname: string, value: unknown): Promise<void> {
  await put(pathname, JSON.stringify(value), { ...WRITE, contentType: "application/json" });
}

export async function deleteBlobs(pathnames: string | string[]): Promise<void> {
  await del(pathnames);
}

export async function listBlobs(prefix: string) {
  const { blobs } = await list({ prefix, limit: 1000 });
  return blobs;
}
