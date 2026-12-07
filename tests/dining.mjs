import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";
import { spawn, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect as baseExpect, chromium } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import jsQR from "jsqr";
import sharp from "sharp";
import bcrypt from "bcryptjs";

const expect = baseExpect.configure({ timeout: 15000 });
const dir = await mkdtemp(path.join(tmpdir(), "menuqr-phase2-"));
const testDatabase = process.env.TEST_DATABASE_URL;
if (!testDatabase) throw new Error("Set TEST_DATABASE_URL to a disposable PostgreSQL instance.");
const isolatedUrl = new URL(testDatabase);
const schema = "menuqr_test_" + randomUUID().replaceAll("-", "");
isolatedUrl.searchParams.set("schema", schema);
process.env.DATABASE_URL = isolatedUrl.href;
process.env.DIRECT_URL = isolatedUrl.href;
process.env.JWT_SECRET = randomUUID() + randomUUID();
process.env.NODE_ENV = "production";
const db = new PrismaClient();
let server, browser;
const socket = net.createServer();
await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const base = "http://127.0.0.1:" + port;
const password = randomUUID();
try {
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { stdio: "pipe" },
  );
  const createVenue = (name) =>
    db.restaurant.create({
      data: {
        name,
        slug: name,
        categories: {
          create: {
            name: "Lunch",
            slug: "lunch",
            menuItems: { create: { name: "House thali", price: 100 } },
          },
        },
      },
      include: { categories: { include: { menuItems: true } } },
    });
  const venue = await createVenue("garden"),
    other = await createVenue("river");
  const dish = venue.categories[0].menuItems[0];
  for (const role of ["admin", "reception", "kitchen"])
    await db.user.create({
      data: {
        name: role,
        email: role + "@example.invalid",
        role,
        password: await bcrypt.hash(password, 4),
        restaurantId: role === "admin" ? null : venue.id,
      },
    });
  async function startServer() {
    server = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      { stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
    );
    let log = "";
    server.stdout.on("data", (d) => (log += d));
    server.stderr.on("data", (d) => (log += d));
    await expect
      .poll(
        async () => {
          if (server.exitCode !== null) throw new Error(log);
          return fetch(base + "/login")
            .then((r) => r.status)
            .catch(() => 0);
        },
        { timeout: 30000 },
      )
      .toBe(200);
  }
  await startServer();
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  async function open(role) {
    const context = await browser.newContext({
      baseURL: base,
      viewport: { width: !role || role === "waiter" ? 320 : role === "reception" ? 768 : 1280, height: 900 },
    });
    const page = await context.newPage();
    if (role) {
      await page.goto("/login");
      await page.getByLabel("Email Address").fill(role + "@example.invalid");
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Sign In", exact: true }).click();
      await page.waitForURL(role === "admin" ? "**/dashboard" : "**/service");
    }
    return page;
  }
  const admin = await open("admin"),
    reception = await open("reception"),
    kitchen = await open("kitchen"),
    guest = await open();
  let kitchenTicketFetches = 0;
  kitchen.on("request", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname === "/api/orders") {
      kitchenTicketFetches += 1;
    }
  });
  const manage = "/api/dining/manage?restaurant=" + venue.id;
  await expect(
    admin.getByText("Super Admin", { exact: true }).first(),
  ).toBeVisible();
  await reception.getByText("Table setup and tax", { exact: true }).click();
  await reception.getByLabel("New table name").fill("Terrace 7");
  await reception
    .getByRole("button", { name: "Add table", exact: true })
    .click();
  await reception.getByRole("button", { name: "Open session" }).click();
  await expect(reception.getByText(/Seating code/).first()).toBeVisible();
  const table = await db.diningTable.findFirstOrThrow({
    where: { restaurantId: venue.id },
  });
  const session = await db.diningSession.findUniqueOrThrow({
    where: { openTableId: table.id },
  });
  assert.match(session.joinCode, /^[0-9]{4}$/);
  assert.equal(session.codeRestaurantId, venue.id);
  assert.equal(session.codeDay, new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10));
  const card = await reception.context().newPage();
  await card.goto("/service/card/" + table.id);
  const qr = card.getByRole("link", { name: "Download QR" });
  await expect(qr).toHaveAttribute("href", /^data:image\/png;base64,/);
  await expect(
    card.getByRole("heading", { name: "Table Terrace 7" }),
  ).toBeVisible();
  const publicPath = "/menu/garden?table=" + table.token;
  const png = Buffer.from(
    (await qr.getAttribute("href")).split(",")[1],
    "base64",
  );
  const pixels = await sharp(png)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const decoded = jsQR(
    new Uint8ClampedArray(pixels.data),
    pixels.info.width,
    pixels.info.height,
  );
  assert.equal(decoded?.data, base + publicPath);
  await guest.goto("/menu/garden");
  await expect(
    guest.getByRole("button", { name: "Add House thali" }),
  ).toHaveCount(0);
  await guest.goto("/scanner");
  await guest.getByLabel("Take or upload QR photo").setInputFiles({
    name: "table.png", mimeType: "image/png", buffer: png,
  });
  await guest.waitForURL(base + publicPath);
  await expect(
    guest.getByText("Table Terrace 7", { exact: true }),
  ).toBeVisible();
  const payload = {
    restaurantId: venue.id,
    sessionId: session.id,
    source: "guest",
    requestId: randomUUID(),
    lines: [{ id: dish.id, quantity: 1 }],
  };
  assert.equal(
    (await guest.request.post("/api/orders", { data: payload })).status(),
    403,
  );
  await expect(guest.getByLabel("Seating code from reception or waiter")).toHaveAttribute("inputmode", "numeric");
  await guest.getByLabel("Seating code from reception").fill(session.joinCode);
  await guest.getByRole("button", { name: "Join table" }).click();
  async function order(page) {
    await page
      .getByRole("button", { name: "Add House thali", exact: true })
      .click();
    await page.getByRole("button", { name: /Review order/ }).click();
    await expect(page.getByRole("dialog").getByRole("textbox")).toHaveCount(0);
    await page.getByRole("button", { name: "Send to kitchen" }).click();
    await expect(
      page.getByText("Order received", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Done", exact: true }).click();
  }
  await order(guest);
  await expect(
    kitchen.getByRole("button", { name: "Start preparing" }),
  ).toBeVisible({ timeout: 12000 });
  await kitchen.getByRole("button", { name: "Start preparing" }).click();
  await guest.getByText(/Table orders ·/).click();
  await expect(guest.getByText(/#.+Preparing/)).toBeVisible();
  await kitchen.getByRole("button", { name: "Mark ready" }).click();
  await reception.getByRole("button", { name: "Mark served" }).click();
  assert.equal(kitchenTicketFetches, 0, "The kitchen receives tickets through the service refresh");
  await order(guest);
  const manual = await reception.context().newPage();
  await manual.goto(
    await reception
      .getByRole("link", { name: "New table order" })
      .getAttribute("href"),
  );
  await order(manual);
  await guest.getByRole("button", { name: "Request bill" }).click();
  await expect(reception.getByText(/Bill · .*Requested/)).toBeVisible();
  // Duplicate retries, foreign dish selection and tenant/role boundaries.
  const retry = { ...payload, requestId: randomUUID() };
  const [submitted, duplicate] = await Promise.all([
    guest.request.post("/api/orders", { data: retry }),
    guest.request.post("/api/orders", { data: retry }),
  ]);
  expect(submitted.ok()).toBeTruthy();
  expect(duplicate.ok()).toBeTruthy();
  assert.deepEqual(await duplicate.json(), await submitted.json());
  assert.equal(
    (
      await guest.request.post("/api/orders", {
        data: {
          ...payload,
          lines: [{ id: other.categories[0].menuItems[0].id, quantity: 1 }],
        },
      })
    ).status(),
    409,
  );
  assert.equal(
    (
      await reception.request.get("/api/orders?restaurantId=" + other.id)
    ).status(),
    403,
  );
  assert.equal(
    (
      await kitchen.request.post(manage, {
        data: { action: "create", label: "Foreign" },
      })
    ).status(),
    403,
  );
  assert.equal(
    (
      await reception.request.put(
        "/api/menu/" + other.categories[0].menuItems[0].id,
        { data: { archived: true } },
      )
    ).status(),
    403,
  );
  await reception.getByText(/Bill · .*Requested/).click();
  await reception.getByLabel("Discount (₹)").fill("20");
  await reception.getByLabel("Tax (%)", { exact: true }).fill("5");
  await reception.getByLabel("Payment method").selectOption("UPI");
  await expect(reception.getByText("Subtotal ₹400.00", { exact: true })).toBeVisible();
  await reception
    .getByRole("button", { name: "Record payment and close" })
    .click();
  await reception
    .getByRole("button", { name: "Okay, confirm" })
    .click();
  await expect(reception.getByRole("button", { name: "Open session" })).toBeVisible();
  await guest.bringToFront();
  await expect(
    guest.getByText("Ask reception to open your table for ordering."),
  ).toBeVisible();
  assert.equal(
    (await guest.request.post("/api/orders", { data: payload })).status(),
    409,
  );
  const paid = await db.diningSession.findUniqueOrThrow({
    where: { id: session.id },
    include: { orders: true },
  });
  assert.equal(paid.orders.length, 4);
  assert.equal(paid.paidPaise, 39900);
  assert.equal(paid.paymentMethod, "UPI");
  await reception
    .getByRole("link", { name: "Order history and invoices" })
    .click();
  await reception
    .getByRole("link", { name: "View consolidated invoice" })
    .first()
    .click();
  await expect(reception.getByText(/Paid by UPI/)).toContainText("399.00");
  assert.equal(
    (await kitchen.request.get("/service/invoice/" + session.id)).status(),
    404,
  );
  const command = async (data) =>
    expect((await reception.request.post(manage, { data })).ok()).toBeTruthy();
  await command({ action: "rename", tableId: table.id, label: "Courtyard" });
  await command({ action: "deactivate", tableId: table.id });
  assert.equal((await guest.request.get(publicPath)).status(), 404);
  await command({ action: "activate", tableId: table.id });
  await command({ action: "open", tableId: table.id });
  assert.equal(
    (
      await guest.request.post("/api/dining/join", {
        data: {
          token: table.token,
          restaurantId: venue.id,
          code: session.joinCode,
        },
      })
    ).status(),
    403,
  );
  assert.equal(
    (await db.diningTable.findUniqueOrThrow({ where: { id: table.id } })).token,
    table.token,
  );
  const itemPath = "/api/menu/" + dish.id;
  for (const data of [
    { archived: true },
    { archived: false, isAvailable: false },
    { isAvailable: true },
  ]) {
    expect((await reception.request.put(itemPath, { data })).ok()).toBeTruthy();
    const menu = await (
      await guest.request.get("/api/menu/public/garden")
    ).json();
    assert.equal(
      menu.restaurant.categories[0].menuItems.length,
      data.isAvailable === true ? 1 : 0,
    );
  }
  const image = await reception.request.post(
    "/api/images?restaurant=" + venue.id,
    { data: await readFile("public/images/placeholder-food.jpg") },
  );
  assert.equal(image.status(), 201);
  const photoUrl = (await image.json()).url;
  assert.equal(
    (await guest.request.get(photoUrl)).headers()[
      "content-type"
    ],
    "image/webp",
  );
  // Add and edit a dish through the same editor reception uses in service.
  await manual.goto("/service/menu/" + venue.id);
  await manual.getByRole("button", { name: "Add Item", exact: true }).click();
  await manual.getByPlaceholder("Butter Chicken").fill("Test dal");
  await manual.getByPlaceholder("280").fill("125.50");
  await manual
    .getByLabel("Upload food photo")
    .setInputFiles("public/images/placeholder-food.jpg");
  await expect(
    manual.getByPlaceholder("https://images.unsplash.com/..."),
  ).toHaveValue(/^\/api\/images\//);
  await manual
    .locator("form")
    .getByRole("button", { name: "Add Item", exact: true })
    .click();
  await expect(manual.getByRole("heading", { name: "Test dal" })).toBeVisible();
  const row = manual
    .locator(".card")
    .filter({ has: manual.getByRole("heading", { name: "Test dal" }) });
  await row.getByTitle("Edit", { exact: true }).click();
  await manual.getByPlaceholder("280").fill("130");
  await manual.getByRole("button", { name: "Save Changes" }).click();
  await expect(row).toContainText("130");
  await row.getByTitle("Archive", { exact: true }).click();
  await expect(row).toContainText("Archived");
  await row.getByTitle("Restore", { exact: true }).click();
  await expect(row.getByTitle("Archive", { exact: true })).toBeVisible();
  const invoiceUrl = "/service/invoice/" + session.id;
  for (const method of ["Cash", "Card"]) {
    let next = await db.diningSession.findUnique({
      where: { openTableId: table.id },
    });
    if (!next) {
      await command({ action: "open", tableId: table.id });
      next = await db.diningSession.findUniqueOrThrow({
        where: { openTableId: table.id },
      });
    }
    const res = await reception.request.post("/api/orders", {
      data: {
        ...payload,
        source: "reception",
        sessionId: next.id,
        requestId: randomUUID(),
        lines: [{ id: dish.id, quantity: 1, unitPaise: 1 }],
      },
    });
    assert.equal(res.status(), 200);
    await command({
      action: "settle",
      sessionId: next.id,
      taxBps: 0,
      discountPaise: 0,
      expectedTotal: 10000,
      paymentMethod: method,
    });
    assert.equal(
      (await db.diningSession.findUniqueOrThrow({ where: { id: next.id } }))
        .paidPaise,
      10000,
    );
  }
  await command({action:"open",tableId:table.id});
  const racing = await db.diningSession.findUniqueOrThrow({where:{openTableId:table.id}});
  const [placing, closing] = await Promise.all([
    reception.request.post("/api/orders",{data:{...payload,source:"reception",sessionId:racing.id,requestId:randomUUID()}}),
    reception.request.post(manage,{data:{action:"closeEmpty",sessionId:racing.id}}),
  ]);
  assert.deepEqual([placing.status(),closing.status()].sort(),[200,409]);
  const result = await db.diningSession.findUniqueOrThrow({where:{id:racing.id},include:{orders:true}});
  assert.equal(result.closedAt ? result.orders.length : 0,0);

  const sales = "/service/sales/" + venue.id;
  for (const period of ["day", "month"]) {
    await reception.goto(sales + "?period=" + period);
    await expect(reception.getByRole("row", {name:/UPI/})).toContainText("399.00");
    await expect(reception.getByRole("row", {name:/Cash/})).toContainText("100.00");
    await expect(reception.getByRole("row", {name:/Card/})).toContainText("100.00");
  }
  assert.equal((await kitchen.request.get(sales)).status(),404);
  assert.equal((await reception.request.get("/service/sales/"+other.id)).status(),404);
  const statsApi = "/api/dashboard/stats?days=7&restaurantId=" + venue.id;
  const stats = await admin.request.get(statsApi);
  assert.equal(stats.status(), 200);
  const overview = await stats.json();
  assert.equal(overview.dining.periodRevenuePaise, 59900);
  assert.equal(overview.dining.paidSessionsCount, 3);
  assert.equal((await reception.request.get(statsApi)).status(), 401);
  assert.equal((await guest.request.get("/api/health")).status(),200);
  const screenshotDir = process.env.MENUQR_SCREENSHOTS;
  if (screenshotDir) await mkdir(screenshotDir, {recursive:true});
  for (const width of [320, 390, 768, 1280]) {
    for (const [page, url] of [
      [admin, "/dashboard"],
      [reception, "/service"],
      [kitchen, "/service"],
      [guest, publicPath],
      [manual, "/service/menu/" + venue.id],
      [card, "/service/card/" + table.id],
      [reception, invoiceUrl],
      [admin, "/dashboard/analytics"],
      [admin, "/dashboard/scans"],
      [admin, "/dashboard/restaurants"],
    ]) {
      if (screenshotDir) await page.emulateMedia({media:url.startsWith("/service/invoice/")?"print":"screen"});
      await page.setViewportSize({ width, height: 850 });
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await page.locator("h1,h2,h3").first().waitFor();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      );
      assert.equal(overflow, false, url + " overflows at " + width + "px");
      if (screenshotDir) {
        await page.evaluate(() => document.fonts.ready);
        const name = url.includes("?") ? "customer" : url === "/service" ? (page === kitchen ? "kitchen" : "reception") : url.split("/").filter(Boolean).slice(0,2).join("-");
        await page.screenshot({path:path.join(screenshotDir,name+"-"+width+".png")});
      }
    }
  }
  await admin.goto("/service?restaurant=" + venue.id);
  await admin.getByText("Staff at garden · 2 active", { exact: true }).click();
  await admin.getByText("Add staff to garden", { exact: true }).click();
  await admin.getByLabel("Name", { exact: true }).fill("Test Waiter");
  await admin.getByLabel("Email", { exact: true }).fill("waiter@example.invalid");
  await admin.getByLabel("Password", { exact: true }).fill(password);
  await admin.getByRole("combobox", { name: /Role/ }).selectOption("waiter");
  await admin.getByRole("button", { name: "Create staff account" }).click();
  await expect(admin.getByText("Waiter · Active", { exact: true })).toBeVisible();
  const waiterAccount = await db.user.findUniqueOrThrow({ where: { email: "waiter@example.invalid" } });
  const wrongRestaurant = await admin.request.patch("/api/staff", {
    data: { restaurantId: other.id, staffId: waiterAccount.id, isActive: false },
  });
  assert.equal(wrongRestaurant.status(), 404);

  await command({ action: "create", label: "Waiter test" });
  const waiterTable = await db.diningTable.findFirstOrThrow({ where: { restaurantId: venue.id, label: "Waiter test" } });
  await command({ action: "open", tableId: waiterTable.id });
  const waiterSession = await db.diningSession.findUniqueOrThrow({ where: { openTableId: waiterTable.id } });
  assert.match(waiterSession.joinCode, /^[0-9]{4}$/);
  if (waiterSession.codeDay === session.codeDay) {
    assert.notEqual(waiterSession.joinCode, session.joinCode);
  }
  await assert.rejects(db.diningSession.update({
    where: { id: waiterSession.id },
    data: { codeDay: session.codeDay, reservedCode: session.joinCode },
  }), { code: "P2002" });
  const wrongCode = waiterSession.joinCode === "1234" ? "4321" : "1234";
  const join = code => guest.request.post("/api/dining/join", {
    data: { code, restaurantId: venue.id, token: waiterTable.token },
  });
  for (let attempt = 1; attempt <= 5; attempt++) {
    assert.equal((await join(wrongCode)).status(), attempt === 5 ? 429 : 403);
  }
  assert.equal((await join(waiterSession.joinCode)).status(), 429);
  await db.diningSession.update({
    where: { id: waiterSession.id },
    data: { joinWindowStartedAt: new Date(Date.now() - 16 * 60_000) },
  });
  assert.equal((await join(waiterSession.joinCode)).status(), 200);
  // An occupied session opened on an earlier day can still be joined.
  await db.diningSession.update({ where: { id: waiterSession.id }, data: { codeDay: "2000-01-01" } });
  assert.equal((await join(waiterSession.joinCode)).status(), 200);
  const waiter = await open("waiter");
  await expect(waiter.getByText(waiterSession.joinCode, { exact: true })).toBeVisible();
  await waiter.getByRole("link", { name: "Take order for table Waiter test" }).click();
  await order(waiter);
  const waiterTicket = await db.tableOrder.findFirstOrThrow({ where: { sessionId: waiterSession.id, source: "waiter" } });
  assert.equal(waiterTicket.restaurantId, venue.id);
  assert.equal((await waiter.request.get("/api/orders?restaurantId=" + other.id)).status(), 403);
  assert.equal((await waiter.request.patch("/api/orders", {
    data: { id: waiterTicket.id, restaurantId: venue.id, status: "Received" },
  })).status(), 403);
  assert.equal((await waiter.request.post(manage, { data: { action: "closeEmpty", sessionId: waiterSession.id } })).status(), 409);
  assert.equal((await waiter.request.post(manage, {
    data: { action: "settle", sessionId: waiterSession.id, taxBps: 0, discountPaise: 0, expectedTotal: 10000, paymentMethod: "Cash" },
  })).status(), 403);
  assert.equal((await waiter.request.post("/api/orders", {
    data: { ...payload, sessionId: waiterSession.id, source: "reception", requestId: randomUUID() },
  })).status(), 403);
  await kitchen.goto("/service");
  await expect(kitchen.getByText(/Waiter ·/)).toBeVisible();
  await admin.getByRole("button", { name: "Deactivate Test Waiter" }).click();
  await expect(admin.getByText("Waiter · Inactive", { exact: true })).toBeVisible();
  assert.equal((await waiter.request.get("/api/auth/me")).status(), 401);
  assert.equal((await waiter.request.post("/api/auth/login", {
    data: { email: "waiter@example.invalid", password },
  })).status(), 401);
  await admin.getByRole("button", { name: "Reactivate Test Waiter" }).click();
  await expect(admin.getByText("Waiter · Active", { exact: true })).toBeVisible();
  assert.equal((await waiter.request.get("/api/auth/me")).status(), 401);
  const reactivated = await open("waiter");
  assert.equal((await reactivated.request.get("/api/auth/me")).status(), 200);
  console.log("PASS restaurant staff roster, waiter checkout, tenant permissions and staff access revocation");

  const stopped = new Promise(resolve => server.once("exit", resolve));
  server.kill();
  await stopped;
  await startServer();
  assert.equal((await reception.request.get(invoiceUrl)).status(), 200);
  assert.equal((await guest.request.get(photoUrl)).headers()["content-type"], "image/webp");
  assert.equal((await guest.request.get("/api/health")).status(), 200);
  console.log("PASS production process restart preserves invoice, image, and staff session");
  console.log(
    "PASS isolated restaurant workflow, live updates, permanent QR lifecycle, billing, tenant checks, menu availability, image persistence and 40 viewport checks",
  );
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const stopped = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await stopped;
  }
  await db.$executeRawUnsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE');
  await db.$disconnect();
  await rm(dir, {
    recursive: true,
    force: true,
    maxRetries: 4,
    retryDelay: 200,
  });
}
