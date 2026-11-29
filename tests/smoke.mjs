// Проверка сайта в настоящем браузере (Chromium через Playwright).
// Каталог Audius подменяется пробными ответами, поэтому интернет не нужен.
// Запуск: npm test
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".wav": "audio/wav", ".mp3": "audio/mpeg" };

const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  const file = p.endsWith(path.sep) ? path.join(p, "index.html") : p;
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;

const API = "https://api.audius.co/v1";
const FILES = "https://files.test";
const wav = fs.readFileSync(path.join(root, "files/utro.wav"));
const fake = (id, title, extra = {}) => ({
  id, title, duration: 200, genre: "Electronic", play_count: 1234, is_streamable: true,
  user: { name: "Тестовый артист", handle: "test" }, artwork: {}, permalink: "/test/" + id,
  access: { stream: true, download: false }, download: null, orig_filename: title + ".wav", ...extra,
});
// как у настоящего Audius: скачать можно, только если access.download и есть ссылка download.url
const TRACKS = [
  fake("A1", "Можно скачать", { is_downloadable: true, access: { stream: true, download: true }, download: { url: FILES + "/tracks/cidstream/A1?signature=x" } }),
  fake("B2", "Только слушать"),
  fake("C3", "Закрыто условием", { is_downloadable: true, access: { stream: true, download: false } }),
];

let catalogDown = false;
async function mock(page) {
  const cors = { "access-control-allow-origin": "*" };
  await page.route(API + "/**", (r) => {
    if (catalogDown) return r.abort();
    const u = new URL(r.request().url());
    if (u.pathname.endsWith("/stream")) return r.fulfill({ body: wav, contentType: "audio/wav", headers: cors });
    if (u.pathname.endsWith("/tracks/search")) {
      const text = u.searchParams.get("query").toLowerCase();
      return r.fulfill({ json: { data: TRACKS.filter((t) => text === "все" || t.title.toLowerCase().includes(text)) }, headers: cors });
    }
    if (u.pathname.endsWith("/tracks/trending")) return r.fulfill({ json: { data: TRACKS.slice(0, 2) }, headers: cors });
    const one = u.pathname.match(/\/tracks\/(\w+)$/);
    if (one) return r.fulfill({ json: { data: TRACKS.find((t) => t.id === one[1]) }, headers: cors });
    r.fulfill({ status: 404 });
  });
  // сервер файлов: с filename отдаёт «на скачивание», как настоящий
  await page.route(FILES + "/**", (r) => {
    const name = new URL(r.request().url()).searchParams.get("filename");
    r.fulfill({ body: wav, contentType: "audio/wav", headers: { ...cors, ...(name ? { "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } : {}) } });
  });
}

let failed = 0;
async function check(name, fn) {
  try { await fn(); console.log("  ✓ " + name); }
  catch (e) { failed++; console.log("  ✗ " + name + "\n      " + e.message.split("\n")[0]); }
}
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await mock(page);

console.log("Ser Music: проверка в браузере");

await check("главная: тренды из каталога, жанры и медиатека", async () => {
  await page.goto(base);
  await page.waitForSelector("#trend .row .txt");
  assert((await page.locator("#trend .row").count()) === 2, "в трендах не 2 песни");
  assert((await page.locator(".tile").count()) === 10, "нет 10 жанров");
  assert(await page.isVisible(".tabbar"), "на телефоне нет нижней панели разделов");
});

await check("вкладка «Медиатека» — все 10 песен", async () => {
  await page.click('.tabbar a[data-tab="lib"]');
  await page.waitForFunction(() => document.querySelector("h1.large")?.textContent === "Медиатека");
  assert((await page.locator(".rows .row").count()) === 10, "в медиатеке не 10 песен");
  assert((await page.getAttribute('.tabbar a[data-tab="lib"]', "aria-current")) === "page", "вкладка не отмечена");
});

await check("поиск: находит в медиатеке и в каталоге, запоминает запрос", async () => {
  await page.click('.tabbar a[data-tab="search"]');
  await page.fill("#bigq", "мира");
  await page.press("#bigq", "Enter");
  await page.waitForSelector("#found .row, #found .empty");
  assert((await page.locator(".rows").first().locator(".row").count()) === 3, "у «Мира» не 3 песни");
  await page.fill("#bigq", "");
  await page.waitForSelector(".recent");
  assert((await page.textContent(".recent")).includes("мира"), "запрос не запомнился");
  await page.click("[data-clear-recent]");
  assert((await page.locator(".recent").count()) === 0, "«Очистить» не сработало");
});

await check("переключатель «Можно скачать» прячет песни без разрешения", async () => {
  // ждём, пока на месте заглушек загрузки появится столько настоящих строк
  const rowsAre = (n) => page.waitForFunction((n) => document.querySelectorAll("#found .row:not(.skel)").length === n && !document.querySelector("#found .skel"), n, { timeout: 5000 });
  await page.fill("#bigq", "все");
  await rowsAre(3);
  await page.click('[data-seg="dl"]');
  await rowsAre(1);
  await page.click('[data-seg="all"]');
  await rowsAre(3);
});

await check("нажал на песню → страница песни с кнопкой «Скачать»", async () => {
  await page.fill("#bigq", "скачать");
  await page.press("#bigq", "Enter");
  await page.waitForSelector("#found .row:not(.skel)");
  await page.click("#found .rlink");
  await page.waitForSelector(".song h1");
  assert((await page.textContent(".song h1")) === "Можно скачать", "не та песня");
  assert(await page.isVisible("[data-download]"), "нет кнопки «Скачать»");
});

await check("«Слушать» включает песню, внизу появляется плеер", async () => {
  await page.click('.btn[data-play]');
  await page.waitForFunction(() => !document.querySelector("#player").hidden);
  assert((await page.textContent("#pTitle")) === "Можно скачать", "в плеере не та песня");
  assert((await page.getAttribute('.btn[data-play]', "aria-pressed")) === "true", "кнопка не показывает, что играет");
});

await check("«Скачать» у песни из каталога сохраняет файл", async () => {
  const [d] = await Promise.all([page.waitForEvent("download"), page.click("[data-download]")]);
  const out = path.join(root, "tests", ".got");
  await d.saveAs(out);
  assert(fs.statSync(out).size === wav.length, "файл скачался не целиком");
  // Безоконный Chromium для проверок показывает русское имя как «download»; само имя передаётся серверу в filename=.
  assert(["Тестовый артист - Можно скачать.wav", "download"].includes(d.suggestedFilename()), "имя файла: " + d.suggestedFilename());
  assert(decodeURIComponent(d.url()).includes("filename=Тестовый артист - Можно скачать.wav"), "ссылка без имени файла");
  assert(page.url().includes("#t-aA1"), "страница ушла со страницы песни");
  fs.unlinkSync(out);
});

await check("плеер не останавливается при переходе на другую страницу", async () => {
  await page.click('.tabbar a[data-tab="home"]');
  await page.waitForSelector(".intro");
  assert(!(await page.isHidden("#player")), "плеер пропал");
  assert(await page.evaluate(() => document.body.classList.contains("is-playing")), "музыка остановилась");
});

await check("песня, где автор запретил скачивание: слушать можно, вместо кнопки — объяснение", async () => {
  await page.goto(base + "#t-aB2");
  await page.waitForSelector(".song h1");
  assert((await page.locator("[data-download]").count()) === 0, "кнопка «Скачать» есть, хотя нельзя");
  assert(await page.isVisible(".nodl"), "нет объяснения");
  assert(await page.isVisible(".btn[data-play]"), "нет кнопки «Слушать»");
});

await check("песня с is_downloadable, но закрытым скачиванием — кнопки «Скачать» нет", async () => {
  await page.goto(base + "#t-aC3");
  await page.waitForSelector(".song h1");
  assert((await page.locator("[data-download]").count()) === 0, "кнопка есть, а Audius скачать не даст");
});

await check("песня из медиатеки скачивается", async () => {
  await page.goto(base + "#t-lutro");
  await page.waitForSelector("[data-download]");
  const [d] = await Promise.all([page.waitForEvent("download"), page.click("[data-download]")]);
  assert(d.url().endsWith("/files/utro.wav"), "скачался не тот файл");
});

await check("каталог не отвечает → понятное сообщение, медиатека работает", async () => {
  catalogDown = true;
  const p2 = await ctx.newPage();
  await mock(p2);
  await p2.goto(base);
  await p2.waitForSelector("#trend .empty");
  assert((await p2.locator(".rows .row").count()) === 5, "медиатека на главной не показалась");
  await p2.close();
  catalogDown = false;
});

await check("кнопки на телефоне не меньше 44 пикселей", async () => {
  await page.goto(base);
  await page.waitForSelector("#trend .row .txt");
  const small = await page.evaluate(() =>
    [...document.querySelectorAll(".pbtn, .tabbar a, .more, .back")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width && (r.width < 44 || r.height < 44);
    }).length);
  assert(small === 0, small + " кнопок меньше 44 пикселей");
});

await check("на компьютере разделы в шапке, нижней панели нет", async () => {
  const p3 = await ctx.newPage();
  await p3.setViewportSize({ width: 1280, height: 800 });
  await mock(p3);
  await p3.goto(base);
  assert(await p3.isVisible(".topnav"), "нет разделов в шапке");
  assert(!(await p3.isVisible(".tabbar")), "нижняя панель видна на компьютере");
  await p3.fill(".topsearch input", "мира");
  await p3.press(".topsearch input", "Enter");
  await p3.waitForSelector("#results .row");
  await p3.close();
});

await check("в консоли нет ошибок", async () => assert(!errors.length, errors.join("; ")));

await browser.close();
server.close();
console.log(failed ? `\nНе прошло: ${failed}` : "\nВсё прошло");
process.exit(failed ? 1 : 0);
