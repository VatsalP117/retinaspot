// Browser smoke test for the static Atlas build.
// Serves dist/ (needs dist/data from build-atlas-data), visits every view at desktop
// and mobile sizes in both themes, fails on any console error or page error, and
// writes screenshots to ./smoke-out/. Usage: npm run build && npm run smoke
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const root = new URL("../dist/", import.meta.url).pathname;
const outDir = new URL("../smoke-out/", import.meta.url).pathname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml" };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^\/+/, "");
  try {
    const file = path || "index.html";
    const body = await readFile(join(root, file));
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const errors = [];
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };

async function page(vpName, theme) {
  const ctx = await browser.newContext({ viewport: VIEWPORTS[vpName], deviceScaleFactor: 1 });
  await ctx.addInitScript((t) => localStorage.setItem("retinaspot-theme", t), theme);
  const p = await ctx.newPage();
  const tag = `${vpName}/${theme}`;
  p.on("console", (m) => m.type() === "error" && errors.push(`${tag}: ${m.text()}`));
  p.on("pageerror", (e) => errors.push(`${tag}: ${e.message}`));
  p.on("requestfailed", (r) => errors.push(`${tag}: request failed ${r.url()}`));
  return p;
}

for (const vp of Object.keys(VIEWPORTS)) {
  for (const theme of ["dark", "light"]) {
    const p = await page(vp, theme);
    const shot = async (name) => {
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) errors.push(`${vp}/${theme}/${name}: page overflows horizontally by ${overflow}px`);
      await p.screenshot({ path: join(outDir, `${vp}-${theme}-${name}.png`) });
    };

    await p.goto(`${base}#/explore`);
    await p.getByRole("region", { name: "Screenshot" }).waitFor();
    await p.waitForTimeout(600);
    await shot("explore");
    await p.getByRole("button", { name: "Near-misses < 15 pt" }).click().catch(() => {});
    await p.getByRole("button", { name: /^Target/ }).first().click();
    await p.waitForTimeout(400);
    await shot("explore-zoom");

    await p.goto(`${base}#/leaderboard`);
    await p.getByRole("table").waitFor();
    await p.getByRole("button", { name: /^micro-target/ }).click();
    await shot("leaderboard");

    await p.goto(`${base}#/frontier`);
    await p.getByRole("heading", { name: /frontier/ }).waitFor();
    await shot("frontier");
    if (vp === "desktop") await p.screenshot({ path: join(outDir, `${vp}-${theme}-frontier-full.png`), fullPage: true });

    await p.goto(`${base}#/arena?seed=42`);
    await p.getByRole("button", { name: "Start" }).click();
    for (let k = 0; k < 10; k++) {
      const img = p.getByRole("img", { name: /Screenshot: find/ });
      await img.waitFor();
      await p.waitForFunction(() => document.querySelector("img[alt^='Screenshot']")?.complete);
      const box = await img.boundingBox();
      await img.click({ position: { x: box.width / 2, y: box.height / 2 } });
      if (k === 0) await shot("arena-feedback");
      await p.waitForTimeout(700);
    }
    await p.getByText("Share card", { exact: true }).waitFor();
    await shot("arena-result");
    await p.context().close();
    console.log(`ok ${vp}/${theme}`);
  }
}

await browser.close();
server.close();
if (errors.length) {
  console.error(`\n${errors.length} browser error(s):\n${errors.join("\n")}`);
  process.exit(1);
}
console.log(`smoke passed; screenshots in ${outDir}`);
