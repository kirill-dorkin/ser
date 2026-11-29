// НАША БИБЛИОТЕКА — песни, которые лежат на самом сайте (папка files/).
// Их всегда можно и послушать, и скачать.
//
// Как добавить песню:
//   1) положи файл в files/  (например files/moya-pesnya.mp3)
//   2) скопируй строку ниже и поменяй поля:
//      id — латиницей без пробелов, title — название, artist — исполнитель,
//      file — путь к файлу, duration — длительность в секундах, genre — жанр.
//      cover — картинка обложки (необязательно), например "covers/moya.jpg".
//
// Сейчас тут пробные звуки по 8 секунд — замени их своими песнями.

export const LIBRARY = [
  { id: "nochnoy-gorod",     title: "Ночной город",      artist: "Северный", file: "files/nochnoy-gorod.wav",     duration: 8, genre: "Электроника", hue: 280 },
  { id: "veter-s-gor",       title: "Ветер с гор",       artist: "Ала-Тоо",  file: "files/veter-s-gor.wav",       duration: 8, genre: "Эмбиент",     hue: 200 },
  { id: "issyk-kul",         title: "Иссык-Куль",        artist: "Мира",     file: "files/issyk-kul.wav",         duration: 8, genre: "Поп",         hue: 190 },
  { id: "ne-spi",            title: "Не спи",            artist: "Северный", file: "files/ne-spi.wav",            duration: 8, genre: "Электроника", hue: 310 },
  { id: "dom-na-krayu",      title: "Дом на краю",       artist: "Кочевник", file: "files/dom-na-krayu.wav",      duration: 8, genre: "Рок",         hue: 130 },
  { id: "bystree-sveta",     title: "Быстрее света",     artist: "Мира",     file: "files/bystree-sveta.wav",     duration: 8, genre: "Поп",         hue: 30 },
  { id: "tishina",           title: "Тишина",            artist: "Ала-Тоо",  file: "files/tishina.wav",           duration: 8, genre: "Эмбиент",     hue: 220 },
  { id: "posledniy-avtobus", title: "Последний автобус", artist: "Кочевник", file: "files/posledniy-avtobus.wav", duration: 8, genre: "Рок",         hue: 150 },
  { id: "zvezdy",            title: "Звёзды",            artist: "Северный", file: "files/zvezdy.wav",            duration: 8, genre: "Электроника", hue: 260 },
  { id: "utro",              title: "Утро",              artist: "Мира",     file: "files/utro.wav",              duration: 8, genre: "Поп",         hue: 10 },
];
