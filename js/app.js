import { LIBRARY } from "./library.js";
import { audius } from "./audius.js";

// ---------- данные ----------
const songs = new Map(); // key -> песня (страница песни открывается мгновенно)
const remember = (s) => (songs.set(s.key, s), s);

const local = LIBRARY.map((t) =>
  remember({
    key: "l" + t.id,
    source: "local",
    id: t.id,
    title: t.title,
    artist: t.artist,
    cover: t.cover || "",
    coverSmall: t.cover || "",
    hue: t.hue ?? 260,
    duration: t.duration || 0,
    genre: t.genre || "",
    stream: t.file,
    download: t.file,
  })
);

const GENRES = [
  ["Electronic", "Электроника", 265],
  ["Hip-Hop/Rap", "Хип-хоп", 20],
  ["Pop", "Поп", 330],
  ["Rock", "Рок", 0],
  ["Lo-Fi", "Lo-Fi", 190],
  ["R&B/Soul", "R&B", 290],
  ["Alternative", "Альтернатива", 150],
  ["Ambient", "Эмбиент", 210],
  ["Jazz", "Джаз", 40],
  ["Classical", "Классика", 50],
];

// ---------- мелочи ----------
const $ = (s, el = document) => el.querySelector(s);
const app = $("#app");
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const norm = (s) => String(s).toLowerCase().replace(/ё/g, "е").trim();
const time = (sec) => {
  sec = Math.max(0, Math.round(sec || 0));
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
};
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v9h14v-9h-1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function cover(s, cls = "cv") {
  const small = cls.includes("sm");
  if (s.cover)
    return `<div class="${cls}"><img src="${esc(small && s.coverSmall ? s.coverSmall : s.cover)}" alt="" loading="lazy" decoding="async"${
      s.mirrors && s.mirrors.length ? ` data-mirrors="${esc(s.mirrors.join(" "))}"` : ""
    }></div>`;
  return `<div class="${cls} gen" style="--h:${hueOf(s)}"><span>${esc((s.title || "?")[0])}</span></div>`;
}
function hueOf(s) {
  if (s.hue != null) return s.hue;
  let h = 0;
  for (const c of String(s.id)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

// Цвет обложки — им подкрашивается страница песни и плеер.
const tintCache = new Map();
function tint(s) {
  if (tintCache.has(s.key)) return Promise.resolve(tintCache.get(s.key));
  const fallback = `hsl(${hueOf(s)} 70% 50%)`;
  if (!s.cover) return Promise.resolve(fallback);
  return new Promise((done) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 12;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.drawImage(img, 0, 0, 12, 12);
        const d = x.getImageData(0, 0, 12, 12).data;
        let best = null, bestScore = -1;
        for (let i = 0; i < d.length; i += 4) {
          const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          const score = (max - min) * (1 - Math.abs(max - 150) / 255); // насыщенный и не слишком тёмный/светлый
          if (score > bestScore) { bestScore = score; best = [r, g, b]; }
        }
        const col = bestScore > 20 ? `rgb(${best.join(" ")})` : fallback;
        tintCache.set(s.key, col);
        done(col);
      } catch { done(fallback); }
    };
    img.onerror = () => done(fallback);
    img.src = s.cover;
  });
}

// Обложка не загрузилась — берём её с запасного сервера Audius; кончились запасные — показываем букву.
document.addEventListener(
  "error",
  (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.closest(".cv")) return;
    const left = (img.dataset.mirrors || "").split(" ").filter(Boolean);
    if (left.length) {
      const u = new URL(img.src);
      img.dataset.mirrors = left.slice(1).join(" ");
      img.src = left[0].replace(/\/$/, "") + u.pathname + u.search;
    } else {
      img.remove();
    }
  },
  true
);

// ---------- плеер ----------
const audio = new Audio();
audio.preload = "none";
const player = { queue: [], index: -1 };
const bar = $("#player");
const current = () => player.queue[player.index] || null;

function start() {
  const s = current();
  if (!s) return;
  audio.src = s.stream;
  audio.play().catch(() => {});
  bar.hidden = false;
  document.body.classList.add("has-player");
  renderBar();
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: s.title,
      artist: s.artist,
      album: "Ser Music",
      artwork: s.cover ? [{ src: s.cover, sizes: "480x480" }] : [],
    });
  }
}

function toggle(s, list) {
  const cur = current();
  if (cur && cur.key === s.key) {
    audio.paused ? audio.play().catch(() => {}) : audio.pause();
    return;
  }
  const i = list.findIndex((x) => x.key === s.key);
  player.queue = i >= 0 ? list : [s];
  player.index = Math.max(0, i);
  start();
}

function step(d) {
  if (!player.queue.length) return;
  player.index = (player.index + d + player.queue.length) % player.queue.length;
  start();
}

function renderBar() {
  const s = current();
  if (!s) return;
  $("#pCover").innerHTML = cover(s, "cv sm");
  $("#pTitle").textContent = s.title;
  $("#pArtist").textContent = s.artist;
  $("#pInfo").href = "#t-" + s.key;
  $("#pInfo").setAttribute("aria-label", `Сейчас играет: ${s.title}, ${s.artist}. Открыть страницу песни`);
  tint(s).then((c) => current()?.key === s.key && bar.style.setProperty("--tint", c));
  syncPlayState();
}

function syncPlayState() {
  const playing = !audio.paused;
  document.body.classList.toggle("is-playing", playing);
  $("#pPlay").innerHTML = playing ? ICON.pause : ICON.play;
  $("#pPlay").setAttribute("aria-label", playing ? "Пауза" : "Играть");
  const key = current()?.key;
  document.querySelectorAll("[data-play]").forEach((b) => {
    const on = playing && b.dataset.play === key;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.innerHTML = (on ? ICON.pause : ICON.play) + (b.dataset.label ? `<span>${on ? "Пауза" : b.dataset.label}</span>` : "");
  });
  document.querySelectorAll(".row").forEach((r) => r.classList.toggle("now", r.dataset.key === key));
}

audio.addEventListener("play", syncPlayState);
audio.addEventListener("pause", syncPlayState);
audio.addEventListener("ended", () => step(1));
audio.addEventListener("error", () => {
  if (!current() || !audio.src) return;
  toast("Эта песня сейчас не загружается — включаю следующую");
  setTimeout(() => step(1), 1500);
});
audio.addEventListener("timeupdate", () => {
  const d = audio.duration || current()?.duration || 0;
  const p = d ? audio.currentTime / d : 0;
  $("#pSeek").value = p * 1000;
  $("#pSeek").style.setProperty("--p", (p * 100).toFixed(1) + "%");
  $("#pLine").style.width = (p * 100).toFixed(1) + "%";
  $("#pCur").textContent = time(audio.currentTime);
  $("#pDur").textContent = time(d);
});
$("#pSeek").addEventListener("input", (e) => {
  const d = audio.duration || 0;
  if (d) audio.currentTime = (e.target.value / 1000) * d;
});
$("#pPlay").addEventListener("click", () => (audio.paused ? audio.play().catch(() => {}) : audio.pause()));
$("#pPrev").addEventListener("click", () => step(-1));
$("#pNext").addEventListener("click", () => step(1));
if ("mediaSession" in navigator) {
  navigator.mediaSession.setActionHandler("play", () => audio.play());
  navigator.mediaSession.setActionHandler("pause", () => audio.pause());
  navigator.mediaSession.setActionHandler("previoustrack", () => step(-1));
  navigator.mediaSession.setActionHandler("nexttrack", () => step(1));
}

// ---------- скачивание ----------
function save(href, name) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

async function download(s, btn) {
  const name = `${s.artist} - ${s.title}`.replace(/[\\/:*?"<>|]/g, "");
  if (s.source === "local") {
    save(s.download, name + ((s.download.match(/\.\w+$/) || [".mp3"])[0]));
    toast("Скачано — файл в «Загрузках»");
    return;
  }
  const label = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spin" aria-hidden="true"></span><span>Готовлю файл…</span>`;
  try {
    const url = await audius.downloadUrl(s.id, name + (s.ext || ".mp3"));
    // сервер отдаёт файл «на скачивание» — страница остаётся на месте
    save(url, name + (s.ext || ".mp3"));
    toast("Скачивание началось — файл появится в «Загрузках»");
  } catch {
    toast("Не получилось скачать. Проверьте интернет и нажмите «Скачать» ещё раз");
  } finally {
    btn.disabled = false;
    btn.innerHTML = label;
  }
}

async function share(s) {
  const url = location.href;
  const data = { title: `${s.title} — ${s.artist}`, text: `${s.title} — ${s.artist} на Ser Music`, url };
  try {
    if (navigator.share) return await navigator.share(data);
    await navigator.clipboard.writeText(url);
    toast("Ссылка скопирована");
  } catch {}
}

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2800);
}

// ---------- списки ----------
const lists = new Map(); // id списка -> песни (очередь плеера)
let listSeq = 0;

function rows(list, { numbered = false, empty } = {}) {
  if (!list.length) return `<p class="empty">${empty || "Ничего не нашлось. Попробуйте написать короче — например, только имя исполнителя."}</p>`;
  const id = "L" + ++listSeq;
  lists.set(id, list);
  list.forEach(remember);
  return `<ol class="rows" data-list="${id}">${list
    .map(
      (s, i) => `<li class="row" data-key="${esc(s.key)}">
      <button class="pbtn" data-play="${esc(s.key)}" aria-pressed="false" aria-label="Слушать «${esc(s.title)}»">${ICON.play}</button>
      <a class="rlink" href="#t-${esc(s.key)}">
        ${numbered ? `<span class="num">${i + 1}</span>` : ""}
        ${cover(s, "cv sm")}
        <span class="txt"><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span>
        <span class="dur">${time(s.duration)}</span>
        ${s.download ? `<span class="can-dl">${ICON.down}<span class="sr">можно скачать</span></span>` : `<span class="can-dl off"></span>`}
      </a></li>`
    )
    .join("")}</ol>`;
}

const skeleton = (n = 6) =>
  `<ol class="rows" aria-busy="true" aria-label="Загрузка">${Array.from({ length: n }, () => `<li class="row skel"><span></span><span></span><span></span></li>`).join("")}</ol>`;

const failBox = () =>
  `<p class="empty">Большой каталог сейчас не отвечает. Проверьте интернет и обновите страницу. Песни из медиатеки работают и без него.</p>`;

async function fill(sel, loader, opts) {
  const my = renderId;
  let html;
  try {
    html = rows(await loader(), opts);
  } catch {
    html = failBox();
  }
  const el = $(sel);
  if (el && my === renderId) el.innerHTML = html;
  syncPlayState();
}

function genreTiles() {
  return `<div class="tiles">${GENRES.map(
    ([g, ru, h]) => `<a class="tile" href="#g-${encodeURIComponent(g)}" style="--h:${h}"><span>${ru}</span></a>`
  ).join("")}</div>`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
}

function eqBars() {
  let out = "";
  for (let i = 0; i < 24; i++) {
    const h = 25 + Math.round(Math.abs(Math.sin(i * 1.7) * 60 + Math.cos(i * 0.6) * 15));
    out += `<i style="--hgt:${h}%;--spd:${(0.35 + ((i * 37) % 50) / 100).toFixed(2)}s"></i>`;
  }
  return out;
}

const backBtn = () => `<button class="back" data-back>${ICON.back}<span>Назад</span></button>`;

// ---------- страницы ----------
let renderId = 0;

function home() {
  app.innerHTML = `
  <section class="intro">
    <div class="eq" aria-hidden="true">${eqBars()}</div>
    <p class="eyebrow">Ser Music</p>
    <h1 class="large">${greeting()}</h1>
    <p class="lead">Слушайте песни целиком. Скачивайте, если автор разрешил.</p>
    <a class="fakesearch" href="#search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
      <span>Песни и исполнители</span>
    </a>
  </section>
  <section><div class="head"><h2>В тренде</h2><a class="more" href="#g-all">Все ${ICON.chev}</a></div><div id="trend">${skeleton()}</div></section>
  <section><div class="head"><h2>Жанры</h2></div>${genreTiles()}</section>
  <section><div class="head"><h2>Медиатека</h2><a class="more" href="#lib">Все ${ICON.chev}</a></div>${rows(local.slice(0, 5))}</section>`;
  fill("#trend", async () => (await audius.trending()).slice(0, 8), { numbered: true });
}

function library() {
  app.innerHTML = `
    <h1 class="large">Медиатека</h1>
    <p class="lead">Песни, которые лежат на сайте. Каждую можно скачать.</p>
    <section>${rows(local)}</section>`;
}

function genre(g) {
  const all = g === "all";
  const ru = all ? "В тренде" : (GENRES.find((x) => x[0] === g) || [g, g])[1];
  app.innerHTML = `${backBtn()}<h1 class="large">${esc(ru)}</h1>${all ? "" : `<p class="lead">Популярное в жанре сейчас</p>`}
    <section><div id="glist">${skeleton(10)}</div></section>`;
  fill("#glist", () => audius.trending(all ? undefined : g), { numbered: true });
}

// поиск: вкладка «Поиск» с полем, недавними запросами и фильтром
let onlyDl = store.get("ser.onlyDl", false);
const recent = () => store.get("ser.recent", []);
function addRecent(q) {
  store.set("ser.recent", [q, ...recent().filter((x) => norm(x) !== norm(q))].slice(0, 8));
}

function searchPage(q = "") {
  app.innerHTML = `
    <h1 class="large">Поиск</h1>
    <form class="field big" data-search role="search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
      <input id="bigq" name="q" type="search" enterkeyhint="search" placeholder="Песни и исполнители" autocomplete="off" aria-label="Поиск песен и исполнителей" value="${esc(q)}">
    </form>
    <div class="seg" role="radiogroup" aria-label="Что показывать">
      <button role="radio" data-seg="all" aria-checked="${!onlyDl}">Все песни</button>
      <button role="radio" data-seg="dl" aria-checked="${onlyDl}">Можно скачать</button>
    </div>
    <div id="results"></div>`;
  const input = $("#bigq");
  input.addEventListener("input", () => {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      const v = input.value.trim();
      history.replaceState(history.state, "", v ? "#q-" + encodeURIComponent(v) : "#search");
      results(v);
    }, 350);
  });
  if (!q && matchMedia("(hover: hover)").matches) input.focus();
  results(q);
}
let liveTimer;

function results(q) {
  const box = $("#results");
  if (!box) return;
  renderId++;
  const n = norm(q);
  if (!n) {
    const r = recent();
    box.innerHTML = `
      ${r.length ? `<section><div class="head"><h2>Недавние</h2><button class="more" data-clear-recent>Очистить</button></div>
        <ul class="recent">${r.map((x) => `<li><a href="#q-${encodeURIComponent(x)}">${esc(x)}</a></li>`).join("")}</ul></section>` : ""}
      <section><div class="head"><h2>Жанры</h2></div>${genreTiles()}</section>`;
    return;
  }
  const keep = (list) => (onlyDl ? list.filter((s) => s.download) : list);
  const mine = keep(local.filter((s) => norm(s.title + " " + s.artist + " " + s.genre).includes(n)));
  box.innerHTML = `
    ${mine.length ? `<section><div class="head"><h2>В медиатеке</h2></div>${rows(mine)}</section>` : ""}
    <section><div class="head"><h2>В каталоге</h2></div><div id="found">${skeleton(8)}</div></section>`;
  fill("#found", async () => keep(await audius.search(q)), {
    empty: onlyDl
      ? "Среди найденных нет песен с разрешением на скачивание. Выберите «Все песни» — их можно послушать."
      : undefined,
  });
}

async function track(key) {
  const my = renderId;
  let s = songs.get(key);
  if (!s && key.startsWith("a")) {
    app.innerHTML = `${backBtn()}<div class="song"><div class="cv big skelbox"></div><div class="meta"><div class="skelbox line"></div><div class="skelbox line short"></div></div></div>`;
    try {
      s = await audius.track(key.slice(1));
      if (s) remember(s);
    } catch {}
    if (my !== renderId) return;
  }
  if (!s) {
    app.innerHTML = `${backBtn()}<p class="empty">Такой песни нет, или каталог сейчас не отвечает. Попробуйте найти её через поиск.</p>`;
    return;
  }
  app.innerHTML = `${backBtn()}
  <article class="song" style="--h:${hueOf(s)}">
    ${cover(s, "cv big")}
    <div class="meta">
      <p class="eyebrow">${esc(s.genre || "Песня")}${s.source === "local" ? " · медиатека" : ""}</p>
      <h1>${esc(s.title)}</h1>
      <p class="who">${esc(s.artist)}</p>
      <p class="facts"><span>${time(s.duration)}</span>${s.plays ? `<span>${s.plays.toLocaleString("ru-RU")} прослушиваний</span>` : ""}</p>
      <div class="actions">
        ${
          s.download
            ? `<button class="btn primary" data-download="${esc(s.key)}">${ICON.down}<span>Скачать</span></button>`
            : ""
        }
        <button class="btn ${s.download ? "secondary" : "primary"}" data-play="${esc(s.key)}" data-label="Слушать" aria-pressed="false">${ICON.play}<span>Слушать</span></button>
        <button class="btn icon" data-share="${esc(s.key)}" aria-label="Поделиться">${ICON.share}</button>
      </div>
      ${s.download ? "" : `<p class="nodl">Автор разрешил только слушать, поэтому скачать эту песню нельзя.${s.page ? ` <a href="${esc(s.page)}" target="_blank" rel="noopener">Страница автора</a>` : ""}</p>`}
    </div>
  </article>
  <section><div class="head"><h2>Похожие</h2></div><div id="more">${skeleton(5)}</div></section>`;
  lists.set("solo", [s]);
  syncPlayState();
  tint(s).then((c) => my === renderId && $(".song")?.style.setProperty("--tint", c));
  fill("#more", async () => {
    const pool = s.source === "local" ? local : await audius.trending(s.genre || undefined).catch(() => local);
    return pool.filter((x) => x.key !== s.key).slice(0, 8);
  });
}

// ---------- навигация ----------
function route() {
  renderId++;
  listSeq = 0;
  lists.clear();
  const h = location.hash.slice(1);
  let v = "";
  try { v = decodeURIComponent(h.slice(2)); } catch {}
  let tab = "home";
  if (h.startsWith("t-")) track(v), (tab = "");
  else if (h.startsWith("q-") && v.trim()) addRecent(v.trim()), searchPage(v), (tab = "search");
  else if (h === "search") searchPage(), (tab = "search");
  else if (h === "lib") library(), (tab = "lib");
  else if (h.startsWith("g-")) genre(v), (tab = v === "all" ? "home" : "search");
  else home();
  document.querySelectorAll("[data-tab]").forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  const top = $(".topsearch input");
  if (top && document.activeElement !== top) top.value = h.startsWith("q-") ? v : "";
  window.scrollTo(0, 0);
  syncPlayState();
}

document.addEventListener("submit", (e) => {
  const f = e.target.closest("[data-search]");
  if (!f) return;
  e.preventDefault();
  const q = f.q.value.trim();
  if (!q) return;
  f.q.blur();
  clearTimeout(liveTimer);
  const target = "#q-" + encodeURIComponent(q);
  if (location.hash === target) addRecent(q);
  else location.hash = target;
});

document.addEventListener("click", (e) => {
  const p = e.target.closest("[data-play]");
  if (p) {
    e.preventDefault();
    const s = songs.get(p.dataset.play);
    const ol = p.closest("[data-list]");
    if (s) toggle(s, (ol && lists.get(ol.dataset.list)) || [s]);
    return;
  }
  const d = e.target.closest("[data-download]");
  if (d) return void (songs.get(d.dataset.download) && download(songs.get(d.dataset.download), d));
  const sh = e.target.closest("[data-share]");
  if (sh) return void (songs.get(sh.dataset.share) && share(songs.get(sh.dataset.share)));
  const seg = e.target.closest("[data-seg]");
  if (seg) {
    onlyDl = seg.dataset.seg === "dl";
    store.set("ser.onlyDl", onlyDl);
    document.querySelectorAll("[data-seg]").forEach((b) => b.setAttribute("aria-checked", String(b === seg)));
    results($("#bigq")?.value.trim() || "");
    return;
  }
  if (e.target.closest("[data-clear-recent]")) {
    store.set("ser.recent", []);
    results("");
    return;
  }
  if (e.target.closest("[data-back]")) {
    if (history.state?.inside) history.back();
    else location.hash = "";
  }
});

window.addEventListener("hashchange", () => {
  history.replaceState({ inside: true }, "");
  route();
});
route();
