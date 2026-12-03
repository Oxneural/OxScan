import { randomUUID } from "node:crypto";
import { realpath } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const fieldsByTable = { Restaurant: ["logoUrl", "coverUrl"], MenuItem: ["imageUrl"] };

async function remotePhoto(value) {
  const url = new URL(value);
  if (url.origin !== "https://images.unsplash.com") return null;
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(8000) });
  if (!response.ok || !response.body) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  while (true) {
    const { done, value: chunk } = await reader.read();
    if (done) return Buffer.concat(chunks);
    bytes += chunk.byteLength;
    if (bytes > 8 * 1024 * 1024) {
      await reader.cancel();
      return null;
    }
    chunks.push(chunk);
  }
}

export async function prepareImportPhotos(sqlite) {
  const publicRoot = await realpath("public");
  const unique = new Map();
  const categories = new Map(sqlite.prepare("SELECT id, restaurantId FROM Category").all().map(row => [row.id, row.restaurantId]));
  for (const table of ["Restaurant", "MenuItem"]) {
    for (const row of sqlite.prepare('SELECT * FROM "' + table + '"').iterate()) {
      const restaurantId = table === "Restaurant" ? row.id : categories.get(row.categoryId);
      for (const field of fieldsByTable[table]) {
        const url = row[field];
        if (restaurantId && typeof url === "string" && !url.startsWith("/api/images/") && url) {
          if (!unique.has(url)) unique.set(url, new Set());
          unique.get(url).add(restaurantId);
        }
      }
    }
  }

  const photos = [];
  const replacements = new Map();
  const sources = [...unique.entries()];
  let local = 0;
  let remote = 0;
  let retained = 0;
  for (let index = 0; index < sources.length; index += 6) {
    await Promise.all(sources.slice(index, index + 6).map(async ([url, restaurants]) => {
      const isLocal = url.startsWith("/images/");
      let input;
      try {
        if (isLocal) {
          const filename = await realpath(path.resolve(publicRoot, "." + decodeURIComponent(url)));
          if (!filename.startsWith(publicRoot + path.sep)) throw new Error("Photo escapes public directory");
          input = filename;
        } else {
          input = await remotePhoto(url);
        }
        if (!input) {
          retained++;
          return;
        }
        const webp = await sharp(input, { limitInputPixels: 24_000_000 })
          .rotate().resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 80 }).toBuffer();
        const byRestaurant = new Map();
        for (const restaurantId of restaurants) {
          const id = randomUUID();
          photos.push({ id, restaurantId, webp });
          byRestaurant.set(restaurantId, "/api/images/" + id);
        }
        replacements.set(url, byRestaurant);
        if (isLocal) local++;
        else remote++;
      } catch (error) {
        if (isLocal) throw new Error("Failed to copy local image " + url, { cause: error });
        retained++;
      }
    }));
  }

  console.log("Photo sources: " + local + " local copied, " + remote + " remote copied, " + retained + " original URLs retained.");
  console.log("Optimized photo data: " + photos.reduce((sum, photo) => sum + photo.webp.length, 0) + " bytes.");
  return {
    photos,
    update(table, record) {
      const restaurantId = table === "Restaurant" ? record.id : categories.get(record.categoryId);
      for (const field of fieldsByTable[table] ?? []) {
        const replacement = replacements.get(record[field])?.get(restaurantId);
        if (replacement) record[field] = replacement;
      }
    },
  };
}
