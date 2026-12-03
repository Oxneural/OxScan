import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";

const source = process.argv[2];
if (!source || !process.env.DIRECT_URL) {
  throw new Error("Usage: npm run db:import-sqlite -- path/to/backup.db (set DIRECT_URL first)");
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
  const counts = await postgres.$transaction(async tx => {
    for (const [, delegate] of [...sequence, ["User", "user"]]) {
      if (await tx[delegate].count()) throw new Error("Import requires an empty PostgreSQL deployment.");
    }
    const imported = [];
    for (const [table, delegate] of sequence) {
      const model = Prisma.dmmf.datamodel.models.find(model => model.name === table);
      const types = new Map(model.fields.filter(field => field.kind === "scalar").map(field => [field.name, field.type]));
      const rows = sqlite.prepare('SELECT * FROM "' + table + '"').iterate();
      let batch = [];
      let count = 0;
      for (const row of rows) {
        const record = Object.fromEntries(Object.entries(row)
          .filter(([field]) => types.has(field))
          .map(([field, value]) => [field, convert(value, types.get(field))]));
        if (table === "DiningSession" && record.openTableId) {
          record.joinCode = randomBytes(5).toString("hex").toUpperCase();
        }
        batch.push(record);
        if (batch.length === (table === "FoodImage" ? 10 : 250)) {
          count += (await tx[delegate].createMany({ data: batch })).count;
          batch = [];
        }
      }
      if (batch.length) count += (await tx[delegate].createMany({ data: batch })).count;
      imported.push([table, count]);
    }
    return imported;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 300_000 });
  for (const [table, count] of counts) console.log(table, count);
} finally {
  sqlite.close();
  await postgres.$disconnect();
}
