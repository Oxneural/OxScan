import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
const db = new PrismaClient();
try {
  const email = process.argv[2];
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Error("Supply the first administrator's email.");
  const password = randomBytes(24).toString("base64url");
  await db.$transaction(async (tx) => {
    if (await tx.user.count({ where: { role: "admin" } }))
      throw new Error("An administrator already exists.");
    await tx.user.create({
      data: {
        email,
        name: "Super Admin",
        role: "admin",
        password: await bcrypt.hash(password, 12),
      },
    });
  });
  console.log(
    "Save this generated administrator password in your password manager:",
    password,
  );
} finally {
  await db.$disconnect();
}
