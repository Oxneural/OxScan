import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { prepareImportPhotos } from "./import-photos.mjs";

const [source, ...options] = process.argv.slice(2);
const includeStaff = options.includes("--include-staff");
const copyPhotos = options.includes("--copy-photos");
if (!source || !process.env.DIRECT_URL || options.some(option => !["--include-staff", "--copy-photos"].includes(option))) {
  throw new Error("Usage: npm run db:import-sqlite -- path/to/backup.db [--include-staff] [--copy-photos] (set DIRECT_URL first)");
}

const sqlite = new DatabaseSync(source, { readOnly: true });
const postgres = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL });
const sequence = [
  ["Restaurant", "restaurant"],
  ["Category", "category"],
  ["MenuItem", "menuItem"],
  ["QRCode", "qRCode"],
  ["ScanLog", "scanLog"],
  ["DiningTable", "diningTable"],
  ["DiningSession", "diningSession"],
  ["TableOrder", "tableOrder"],
  ["OrderLine", "orderLine"],
  ["FoodImage", "foodImage"],
];

function convert(value, type) {
  if (value === null) return null;
  if (type === "Boolean") return Boolean(value);
  if (type === "DateTime") {
    const date = new Date(typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value);
    if (!Number.isFinite(date.getTime())) throw new Error("Invalid SQLite timestamp");
    return date;
  }
  if (type === "Bytes") return Buffer.from(value);
  return value;
}

try {
  sqlite.exec("BEGIN");
  const prepared = copyPhotos ? await prepareImportPhotos(sqlite) : null;
  const counts = await postgres.$transaction(async tx => {
    for (const [, delegate] of [...sequence, ["User", "user"]]) {
      if (await tx[delegate].count()) throw new Error("Import requires an empty PostgreSQL deployment.");
    }
    const imported = [];
    for (const [table, delegate] of includeStaff ? [...sequence, ["User", "user"]] : sequence) {
      const model = Prisma.dmmf.datamodel.models.find(model => model.name === table);
      const types = new Map(model.fields.filter(field => field.kind === "scalar").map(field => [field.name, field.type]));
      const query = table === "User"
        ? "SELECT * FROM User WHERE role IN ('reception', 'kitchen', 'waiter') AND restaurantId IS NOT NULL"
        : 'SELECT * FROM "' + table + '"';
      const rows = sqlite.prepare(query).iterate();
      let batch = [];
      let count = 0;
      for (const row of rows) {
        const record = Object.fromEntries(Object.entries(row)
          .filter(([field]) => types.has(field))
          .map(([field, value]) => [field, convert(value, types.get(field))]));
        if (table === "DiningSession" && record.openTableId) {
          record.joinCode = randomBytes(5).toString("hex").toUpperCase();
        }
        prepared?.update(table, record);
        batch.push(record);
        if (batch.length === (table === "FoodImage" ? 10 : 250)) {
          count += (await tx[delegate].createMany({ data: batch })).count;
          batch = [];
        }
      }
      if (batch.length) count += (await tx[delegate].createMany({ data: batch })).count;
      imported.push([table, count]);
    }
    if (prepared) {
      for (let index = 0; index < prepared.photos.length; index += 10) {
        await tx.foodImage.createMany({ data: prepared.photos.slice(index, index + 10) });
      }
      imported.push(["Copied photo records", prepared.photos.length]);
    }
    return imported;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 300_000 });
  for (const [table, count] of counts) console.log(table, count);
} catch (error) {
  console.error("Import failed: " + (error.code ?? error.message));
  process.exitCode = 1;
} finally {
  sqlite.close();
  await postgres.$disconnect();
}
