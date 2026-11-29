// Большой бесплатный каталог музыки — Audius (audius.co).
// Музыканты сами выкладывают туда песни и разрешают слушать их целиком.
// Скачать можно те песни, где автор включил скачивание.
// Ключ не нужен. Если Audius недоступен — сайт работает на своей библиотеке.

const APP = "SER_MUSIC";
let hostPromise = null;

async function getJSON(url, ms = 8000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

// Audius — сеть серверов; сначала узнаём адрес рабочего сервера.
function host() {
  if (!hostPromise) {
    hostPromise = getJSON("https://api.audius.co")
      .then((j) => {
        const list = j.data || [];
        if (!list.length) throw new Error("нет серверов");
        return list[Math.floor(Math.random() * list.length)];
      })
      .catch((e) => {
        hostPromise = null;
        throw e;
      });
  }
  return hostPromise;
}

export function toSong(t, base) {
  const art = t.artwork || {};
  const downloadable = Boolean(t.is_downloadable || t.downloadable || (t.download && t.download.is_downloadable));
  return {
    key: "a" + t.id,
    source: "audius",
    id: t.id,
    title: t.title || "Без названия",
    artist: (t.user && (t.user.name || t.user.handle)) || "Неизвестный автор",
    cover: art["480x480"] || art["1000x1000"] || art["150x150"] || "",
    coverSmall: art["150x150"] || art["480x480"] || "",
    duration: Number(t.duration) || 0,
    genre: t.genre || "",
    plays: t.play_count || 0,
    stream: `${base}/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=${APP}`,
    download: downloadable ? `${base}/v1/tracks/${encodeURIComponent(t.id)}/download?app_name=${APP}` : "",
    page: t.permalink ? "https://audius.co" + t.permalink : "",
  };
}

async function list(path) {
  const base = await host();
  const j = await getJSON(`${base}/v1${path}${path.includes("?") ? "&" : "?"}app_name=${APP}`);
  const data = Array.isArray(j.data) ? j.data : j.data ? [j.data] : [];
  return data.filter((t) => t && t.id && t.is_streamable !== false).map((t) => toSong(t, base));
}

export const audius = {
  trending: (genre) => list(`/tracks/trending?limit=24${genre ? "&genre=" + encodeURIComponent(genre) : ""}`),
  search: (q) => list(`/tracks/search?limit=30&query=${encodeURIComponent(q)}`),
  track: async (id) => (await list(`/tracks/${encodeURIComponent(id)}`))[0] || null,
};
