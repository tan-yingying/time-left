// smoke.mjs — zero-dependency static server + headless Chromium smoke test.
// Never shipped, never imported by the app. Hard gate for each spec.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};

function fail(msg) {
  console.error("✖ SMOKE FAILED: " + msg);
  process.exit(1);
}

const server = createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent(req.url.split("?")[0]);
    if (urlPath === "/") urlPath = "/index.html";
    const filePath = join(ROOT, normalize(urlPath).replace(/^(\.\.[/\\])+/, ""));
    const body = await readFile(filePath);
    res.writeHead(200, { "content-type": TYPES[extname(filePath)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}/`;

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  fail("Playwright is not installed. Run: npm install  (then: npx playwright install chromium)");
}

let browser;
try {
  try {
    browser = await chromium.launch({ headless: true });
  } catch (e) {
    fail("Chromium failed to launch. Run: npx playwright install chromium\n  (" + e.message + ")");
  }

  const errors = [];
  const externalRequests = [];

  async function runChecks(reduceMotion) {
    const context = await browser.newContext(
      reduceMotion
        ? { reducedMotion: "reduce", acceptDownloads: true }
        : { acceptDownloads: true, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await context.newPage();
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("requestfailed", (r) => errors.push("requestfailed: " + r.url()));
    page.on("request", (r) => {
      const u = r.url();
      if (!u.startsWith(base) && !u.startsWith("data:") && !u.startsWith("blob:")) {
        externalRequests.push(u);
      }
    });

    await page.goto(base, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts && document.fonts.ready);
    return { context, page };
  }

  // ── Run 1: normal motion ──────────────────────────────────────────────────
  const { context, page } = await runChecks(false);

  if (externalRequests.length) fail("external network request(s): " + externalRequests.join(", "));

  // Canvas exists and has non-zero pixels drawn.
  const canvasDrawn = await page.evaluate(() => {
    const c = document.getElementById("lifegrid");
    if (!c || !c.width || !c.height) return false;
    const ctx = c.getContext("2d");
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return true; // any non-zero alpha
    return false;
  });
  if (!canvasDrawn) fail("life-grid <canvas> has no pixels drawn");

  // Each module's hero headline present and non-empty.
  const heroes = await page.evaluate(() =>
    [...document.querySelectorAll(".module .hero")].map((h) => h.textContent.trim()));
  if (heroes.length < 3) fail(`expected 3 module heroes, found ${heroes.length}`);
  heroes.forEach((t, i) => { if (!t) fail(`module hero ${i} is empty`); });

  // Headline font-family is a loaded, non-system-default face.
  const fontOk = await page.evaluate(() => {
    const h = document.getElementById("m1-hero");
    const fam = getComputedStyle(h).fontFamily;
    const usesDisplay = /Playfair Display/i.test(fam);
    const loaded = document.fonts && document.fonts.check('700 40px "Playfair Display"');
    return { fam, usesDisplay, loaded };
  });
  if (!fontOk.usesDisplay) fail("headline does not use the editorial display face (font-family: " + fontOk.fam + ")");
  if (!fontOk.loaded) fail("editorial display face is not actually loaded");

  // Headline reacts to the unit toggle.
  const beforeUnit = await page.textContent("#m1-unit");
  await page.click('.toggle button[data-unit="years"]');
  const afterUnit = await page.textContent("#m1-unit");
  if (beforeUnit === afterUnit || afterUnit.trim() !== "years") fail("unit toggle did not update the headline");

  // Reveal everything (so reflection buttons are interactable in headless).
  await page.evaluate(() => document.querySelectorAll(".reveal").forEach((e) => e.classList.add("in")));

  // Module 3 facts rendered with dot legends.
  const factLegends = await page.evaluate(() =>
    [...document.querySelectorAll("#facts .fact .legend-cap")].map((e) => e.textContent.trim()));
  if (factLegends.length < 4) fail(`expected >=4 fun-fact legends, found ${factLegends.length}`);
  if (factLegends.some((t) => !t)) fail("a fun-fact dot legend is empty");

  // Save-as-image button wires up (downloads a PNG) without console error.
  const dl = page.waitForEvent("download", { timeout: 4000 }).catch(() => null);
  await page.click("#save-img");
  const download = await dl;
  if (!download) fail("Save-as-image did not produce a download");
  if (!/\.png$/.test(download.suggestedFilename())) fail("share image is not a .png");

  // Copy-link button wires up without throwing.
  await page.click("#copy-link");
  await page.waitForTimeout(150);

  await context.close();

  // ── Run 2: reduced motion honored (page must still render clean) ──────────
  const r2 = await runChecks(true);
  const reducedOk = await r2.page.evaluate(() => {
    const c = document.getElementById("lifegrid");
    return !!(c && c.width && c.height);
  });
  if (!reducedOk) fail("page did not render under prefers-reduced-motion");
  await r2.context.close();

  if (errors.length) fail("console/page errors:\n  " + errors.join("\n  "));

  console.log("✔ SMOKE PASSED — console-clean, canvas drawn, 3 heroes, editorial font loaded, unit toggle live, reduced-motion ok, no external network.");
} finally {
  if (browser) await browser.close();
  server.close();
}
