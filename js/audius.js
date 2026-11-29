// Большой бесплатный каталог музыки — Audius (audius.co).
// Музыканты сами выкладывают туда песни и разрешают слушать их целиком.
// Скачать можно те песни, где автор открыл скачивание для всех (access.download).
// Ключ не нужен. Если Audius недоступен — сайт работает на своей медиатеке.

const API = "https://api.audius.co/v1";
const APP = "SER_MUSIC";

async function getJSON(url, ms = 9000) {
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

const q = (path) => `${API}${path}${path.includes("?") ? "&" : "?"}app_name=${APP}`;

// Скачивать можно, только если Audius сам открыл скачивание и дал ссылку на файл.
// Признак is_downloadable бывает у песен, скачивание которых закрыто условиями, — на него не полагаемся.
export const canDownload = (t) => Boolean(t && t.access && t.access.download && t.download && t.download.url);

export function toSong(t) {
  const art = t.artwork || {};
  const ext = ((t.orig_filename || "").match(/\.(mp3|wav|flac|aiff?|m4a|ogg)$/i) || [".mp3"])[0].toLowerCase();
  return {
    key: "a" + t.id,
    source: "audius",
    id: t.id,
    title: t.title || "Без названия",
    artist: (t.user && (t.user.name || t.user.handle)) || "Неизвестный автор",
    cover: art["480x480"] || art["1000x1000"] || art["150x150"] || "",
    coverSmall: art["150x150"] || art["480x480"] || "",
    mirrors: Array.isArray(art.mirrors) ? art.mirrors : [], // запасные серверы обложки
    duration: Number(t.duration) || 0,
    genre: t.genre || "",
    plays: t.play_count || 0,
    stream: q(`/tracks/${encodeURIComponent(t.id)}/stream`),
    download: canDownload(t) ? "audius" : "",
    ext,
    page: t.permalink ? "https://audius.co" + t.permalink : "",
  };
}

const playable = (t) => t && t.id && t.is_streamable !== false && !t.is_delete && !(t.access && t.access.stream === false);

async function list(path) {
  const j = await getJSON(q(path));
  const data = Array.isArray(j.data) ? j.data : j.data ? [j.data] : [];
  return data.filter(playable).map(toSong);
}

export const audius = {
  trending: (genre) => list(`/tracks/trending?limit=30${genre ? "&genre=" + encodeURIComponent(genre) : ""}`),
  search: (text) => list(`/tracks/search?limit=30&query=${encodeURIComponent(text)}`),
  track: async (id) => (await list(`/tracks/${encodeURIComponent(id)}`))[0] || null,
  // Ссылка на файл подписана и со временем устаревает — берём свежую в момент нажатия «Скачать».
  // Параметр filename заставляет сервер отдать файл на скачивание с понятным именем.
  async downloadUrl(id, filename) {
    const j = await getJSON(q(`/tracks/${encodeURIComponent(id)}`));
    if (!canDownload(j.data)) throw new Error("скачивание закрыто");
    const url = j.data.download.url;
    return url + (url.includes("?") ? "&" : "?") + "filename=" + encodeURIComponent(filename);
  },
};
