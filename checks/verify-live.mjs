import { chromium, webkit } from "playwright";

const base = process.env.SHIPSITE_URL || "http://localhost:4173";
const browserName = process.env.SHIPSITE_BROWSER || "chromium";
const launcher = browserName === "webkit" ? webkit : chromium;

const report = {
  controls: [],
  downloads: [],
  share: { ok: true },
  overflow: [],
  consoleErrors: [],
  failedRequests: [],
};
const routes = ["/", "/privacy/", "/terms/", "/contact/", "/cookies/"];
const pushCtrl = (name, ok, detail = "") => {
  report.controls.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 160) });
  if (!ok) process.exitCode = 1;
};
const origin = new URL(base).origin;

const browser = await launcher.launch({ headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  await context.addInitScript(() => {
    window.__printCalls = 0;
    window.print = () => { window.__printCalls += 1; };
  });
  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const t = msg.text();
    if (t.includes("[Report Only]") || t.includes("report-only mode")) return;
    report.consoleErrors.push(t.slice(0, 200));
  });
  page.on("requestfailed", (req) => {
    if (req.url().startsWith(origin)) report.failedRequests.push(`${req.url()} ${req.failure()?.errorText || ""}`);
  });
  page.on("response", (res) => {
    if (res.url().startsWith(origin) && res.status() >= 400 && !res.url().includes("/favicon")) {
      report.failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  for (const r of routes) {
    const res = await page.goto(base + r, { waitUntil: "networkidle" });
    pushCtrl(`route ${r}`, res && res.status() === 200, res ? String(res.status()) : "no response");
  }

  await page.goto(base + "/", { waitUntil: "networkidle" });
  const overflowTop = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  pushCtrl("no overflow home 1440", !overflowTop);

  // Sample first so rows exist for editing
  const sampleBtn = page.getByRole("button", { name: "Try the product launch example" });
  await sampleBtn.click();
  await page.waitForTimeout(300);
  const milestones = await page.locator("[data-milestone]").count();
  pushCtrl("launch sample milestones", milestones >= 1, `${milestones} milestones`);
  const initialRows = await page.locator("[data-task-row]").count();

  // Scale controls
  for (const s of ["week", "month", "day"]) {
    const btn = page.locator(`button[data-scale="${s}"]`).first();
    await btn.click();
    const pressed = await btn.getAttribute("aria-pressed");
    pushCtrl(`scale ${s}`, pressed === "true", `aria-pressed=${pressed}`);
  }

  // Add a custom task with an owner, progress, dependency
  await page.fill("#pt-task", "Verify release audit");
  await page.fill("#pt-owner", "QA");
  await page.fill("#pt-start", "2027-04-01");
  await page.fill("#pt-end", "2027-04-05");
  await page.fill("#pt-progress", "40");
  await page.locator(".pt-gantt-form button[type=submit]").click();
  await page.waitForTimeout(200);
  const addedRow = await page.locator("[data-task-row]", { hasText: "Verify release audit" }).count();
  pushCtrl("add custom task", addedRow === 1, `${addedRow} matching rows`);

  // Reversed dates error inline
  await page.fill("#pt-task", "Reversed task");
  await page.fill("#pt-start", "2027-03-10");
  await page.fill("#pt-end", "2027-03-01");
  await page.locator(".pt-gantt-form button[type=submit]").click();
  await page.waitForTimeout(200);
  const errText = await page.locator(".pt-error, [role=alert], .pt-field-error").allTextContents();
  const reversedCount = await page.locator("[data-task-row]", { hasText: "Reversed task" }).count();
  pushCtrl("reversed dates refused", reversedCount === 0, errText.join(" ").slice(0, 120));

  // Remove + undo
  const beforeRemove = await page.locator("[data-task-row]").count();
  await page.locator("[data-task-remove]").first().click();
  await page.waitForTimeout(150);
  const afterRemove = await page.locator("[data-task-row]").count();
  const undoBtn = page.locator(".pt-gantt button", { hasText: /undo/i }).first();
  let undoOk = false;
  if (await undoBtn.count()) {
    await undoBtn.click();
    await page.waitForTimeout(150);
    undoOk = (await page.locator("[data-task-row]").count()) === beforeRemove;
  }
  pushCtrl("remove and undo", afterRemove === beforeRemove - 1 && undoOk, `${beforeRemove}->${afterRemove}`);

  // Highlight toggle
  const hl = page.locator(".pt-row-toggle").first();
  await hl.click();
  pushCtrl("row highlight toggle", (await hl.getAttribute("aria-pressed")) === "true");

  // Downloads: CSV and PDF
  const csvBtn = page.locator(".pt-gantt button", { hasText: /CSV/i }).first();
  if (await csvBtn.count()) {
    const [dl] = await Promise.all([page.waitForEvent("download"), csvBtn.click()]);
    const stream = await dl.createReadStream();
    const chunks = [];
    for await (const c of stream) chunks.push(c);
    const buf = Buffer.concat(chunks);
    const text = buf.toString("utf8");
    report.downloads.push({ name: "csv", ok: buf.length > 50 && text.includes("Verify release audit"), type: text.slice(0, 24), bytes: buf.length });
    if (!report.downloads.at(-1).ok) process.exitCode = 1;
  } else {
    report.downloads.push({ name: "csv", ok: false, type: "missing button", bytes: 0 });
    process.exitCode = 1;
  }

  const pdfBtn = page.locator(".pt-gantt button", { hasText: /PDF/i }).first();
  if (await pdfBtn.count()) {
    const [dl] = await Promise.all([page.waitForEvent("download"), pdfBtn.click()]);
    const stream = await dl.createReadStream();
    const chunks = [];
    for await (const c of stream) chunks.push(c);
    const buf = Buffer.concat(chunks);
    const isPdf = buf.subarray(0, 5).toString("latin1") === "%PDF-";
    report.downloads.push({ name: "pdf", ok: isPdf && buf.length > 500, type: buf.subarray(0, 5).toString("latin1"), bytes: buf.length });
    if (!report.downloads.at(-1).ok) process.exitCode = 1;
  } else {
    report.downloads.push({ name: "pdf", ok: false, type: "missing button", bytes: 0 });
    process.exitCode = 1;
  }

  const printBtn = page.locator(".pt-gantt button", { hasText: /print/i }).first();
  if (await printBtn.count()) {
    await printBtn.click();
    await page.waitForTimeout(150);
    const calls = await page.evaluate(() => window.__printCalls || 0);
    pushCtrl("print preview action", calls >= 1, `${calls} print calls`);
  }

  // Desktop first-screen placement check
  await page.goto(base + "/", { waitUntil: "networkidle" });
  const firstScreen = await page.evaluate(() => {
    const f = document.querySelector(".pt-gantt-form");
    const btn = document.querySelector(".pt-gantt-form button[type=submit]");
    const fr = f?.getBoundingClientRect();
    const br = btn?.getBoundingClientRect();
    return { inputBottom: fr ? fr.bottom : 99999, btnBottom: br ? br.bottom : 99999, h: window.innerHeight };
  });
  pushCtrl("first screen input and action in view", firstScreen.inputBottom <= 900 && firstScreen.btnBottom <= 900, JSON.stringify(firstScreen));

  // Contact form: submit once per browser session (only Chromium posts to respect rate limit)
  await page.goto(base + "/contact/", { waitUntil: "networkidle" });
  const contactOk = await page.locator("form[data-shipsite-contact] textarea[name=message]").count();
  pushCtrl("contact form present", contactOk === 1);
  if (browserName === "chromium") {
    await page.fill("#contact-name", "Live Verify");
    await page.fill("#contact-email", "qa-verify@example.com");
    await page.fill("#contact-message", "Automated verify_live check message " + Date.now());
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/_site/contact") && r.request().method() === "POST"),
      page.locator("form[data-shipsite-contact] button[type=submit]").click(),
    ]);
    await page.waitForTimeout(300);
    const statusOk = await page.locator("form[data-shipsite-contact]").evaluate((f) => f.querySelector(".pt-status-ok") !== null);
    pushCtrl("contact form stored", statusOk);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const r of routes) {
    await page.goto(base + r, { waitUntil: "networkidle" });
    const ov = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    if (ov) report.overflow.push(r);
  }
  pushCtrl("no overflow at 390", report.overflow.length === 0, report.overflow.join(","));

  // Phone context without WebGPU
  if (browserName === "chromium") {
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await mctx.addInitScript(() => { delete Navigator.prototype.gpu; });
    const mp = await mctx.newPage();
    await mp.goto(base + "/", { waitUntil: "networkidle" });
    await mp.getByRole("button", { name: "Try the product launch example" }).tap();
    await mp.fill("#pt-task", "Mobile field check");
    await mp.fill("#pt-start", "2027-01-04");
    await mp.fill("#pt-end", "2027-01-06");
    await mp.locator(".pt-gantt-form button[type=submit]").tap();
    await mp.waitForTimeout(200);
    const mRows = await mp.locator("[data-task-row]", { hasText: "Mobile field check" }).count();
    const mOverflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    pushCtrl("phone no-webgpu flow", mRows === 1 && !mOverflow, `rows=${mRows} overflow=${mOverflow}`);
    await mctx.close();
  }

  // Fresh page load round trip
  const fresh = await context.newPage();
  await fresh.goto(base + "/", { waitUntil: "networkidle" });
  await fresh.close();
  await context.close();
} catch (err) {
  report.overflow.push("script exception: " + String(err && err.message ? err.message : err).slice(0, 300));
} finally {
  await browser.close();
}

const pass = process.exitCode !== 1 && report.overflow.length === 0 && report.consoleErrors.length === 0 && report.failedRequests.length === 0;
if (!pass) process.exitCode = 1;
console.log("VERIFY_LIVE " + JSON.stringify(report));
