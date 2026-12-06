import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
const root = process.cwd(), out = "out/playtest/desktop", port = 8231;
await mkdir(out, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".ts": "text/plain" };
const server = createServer(async (q, r) => { try { let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p === "/") p = "/index.html"; const d = await readFile(join(root, normalize(p).replace(/^[/\\]+/, ""))); r.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" }); r.end(d); } catch { r.writeHead(404); r.end(); } });
await new Promise(r => server.listen(port, "127.0.0.1", r));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
let n = 0; const shot = async () => page.screenshot({ path: `${out}/${String(n++).padStart(2, "0")}.png` });
await page.goto(`http://127.0.0.1:${port}/?webgl2=1`, { waitUntil: "load", timeout: 90000 });
await page.waitForTimeout(12000); await shot();
for (let tries = 0; tries < 3; tries++) {
  await page.mouse.move(280 + tries, 660, { steps: 4 }); await page.waitForTimeout(1500);
  await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up();
  await page.waitForTimeout(6000); await shot();
}
const t0 = Date.now(); let i = 0;
await page.mouse.move(900, 300); await page.mouse.down();
const keys = ["KeyW", "KeyA", "KeyD", "KeyW", "KeyS"];
while (Date.now() - t0 < 180000) {
  const k = keys[i % keys.length];
  await page.mouse.move(720 + 300 * Math.cos(i), 450 + 250 * Math.sin(i), { steps: 5 });
  await page.keyboard.down(k); if (i % 3 === 0) await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("Space");
  await page.waitForTimeout(1500);
  await page.keyboard.up(k); await page.keyboard.up("ShiftLeft"); await page.keyboard.up("Space");
  await shot();
  i++;
}
await shot(); console.log("errors:", errs.slice(0, 10));
await browser.close(); server.close();
