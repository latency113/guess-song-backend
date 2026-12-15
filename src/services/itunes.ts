import { db } from "../db";
import type { CategoryType } from "@prisma/client";
import { isGenuineThaiSong } from "../utils/thaiSongFilter";

export type GameCategory =
  | "THAI_HITS"
  | "THAI_POP"
  | "THAI_ROCK"
  | "THAI_INDIE"
  | "GLOBAL_POP"
  | "GLOBAL_ROCK"
  | "GLOBAL_CLASSIC";

export interface SongItem {
  id: string;
  title: string;
  artist: string;
  category: GameCategory | "THAI_INDIE_ROCK";
  previewUrl: string;
  artworkUrl?: string;
  releaseYear?: number;
  popularity?: number;
  youtubeId?: string;
}

export const CATEGORY_QUERIES: Record<GameCategory, string[]> = {
  THAI_HITS: [
    "Three Man Down", "Tilly Birds", "Bowkylion", "NONT TANONT", "Jeff Satur",
    "Ink Waruntorn", "Billkin", "PP Krit", "URBOYTJ", "MILLI", "THE TOYS",
    "Paper Planes", "Fellow Fellow", "Proxie", "4EVE", "BUS", "Pixxie",
    "PUN", "YOUNGOHM", "TIMETHAI", "โจอี้ ภูวศิษฐ์", "getsunova", "Da Endorphine",
    "Cocktail", "Tattoo Colour", "Lipta", "Pop Pongkool", "Oat Pramote",
    "Violette Wautier", "เบิร์ด ธงไชย", "Palmy", "D GERRARD", "MEYOU",
    "SPRITE", "LAZYLOXY", "SARAN", "ILLSLICK", "มนต์แคน แก่นคูน", "ลำไย ไหทองคำ"
  ],
  THAI_POP: [
    "Lipta", "Stamp", "Singto Numchok", "Two Popetorn", "Oat Pramote",
    "Pop Pongkool", "Wan Thanakrit", "Zom Marie", "Lula", "New Jiew",
    "Aof Pongsak", "Ice Sarunyu", "Season Five", "ETC.", "วง Mild",
    "Serious Bacon", "No One Else", "MEAN", "Bell Warisara", "Earth Patravee",
    "4EVE", "Pixxie", "ATLAS", "BUS", "Proxie", "ALLY", "NuNew",
    "Sarah Salola", "Room 39", "Boy Peacemaker", "Wanyai", "Mon Monik",
    "เบิร์ด ธงไชย", "พลพล", "ก้อง ห้วยไร่", "ต่าย อรทัย"
  ],
  THAI_ROCK: [
    "Bodyslam", "Big Ass", "Potato", "Silly Fools", "Clash",
    "Loso", "Sek Loso", "Labanoon", "Paradox", "Slot Machine",
    "Klear", "Zeal", "RETROSPECT", "Sweet Mullet", "TaitosmitH",
    "Ebola", "Lomosonic", "Cocktail", "Hangman", "AB Normal",
    "NUM KALA", "Blackhead", "Y Not 7", "หิน เหล็ก ไฟ", "ไมโคร",
    "อัสนี & วสันต์", "คาราบาว", "พงษ์สิทธิ์ คำภีร์", "Only Monday",
    "The Yers", "Yes'sir days", "นูโว", "วง ฟลาย", "The Sun", "เสือ ธนพล"
  ],
  THAI_INDIE: [
    "Scrubb", "Polycat", "Safeplanet", "Anatomy Rabbit", "Dept",
    "Whal & Dolph", "Mirrr", "Loserpop", "PURPEECH", "Landokmai",
    "Television off", "The Parkinson", "Moderndog", "Flure", "Pause",
    "Musketeers", "25 hours", "Greasy Cafe", "Zweed n' Roll", "Phum Viphurit",
    "H 3 F", "Telex Telexs", "Somkiat", "Slur", "The Mousses",
    "FREEHAND", "Moving and Cut", "Desktop Error", "Solitude Is Bliss",
    "Yented", "เขียนไขและวานิช", "cornboi", "T_047", "Stoondio"
  ],
  GLOBAL_POP: [
    "Taylor Swift", "Ed Sheeran", "Bruno Mars", "The Weeknd", "Dua Lipa",
    "Billie Eilish", "Ariana Grande", "Justin Bieber", "Harry Styles", "Olivia Rodrigo",
    "Post Malone", "Katy Perry", "Maroon 5", "Adele", "Sabrina Carpenter",
    "Lady Gaga", "Rihanna", "Shawn Mendes", "Charlie Puth", "Sam Smith",
    "Beyoncé", "Doja Cat", "SZA", "Benson Boone", "Chappell Roan",
    "Miley Cyrus", "Sia", "Selena Gomez", "Camila Cabello", "Justin Timberlake",
    "One Direction", "Calvin Harris", "Avicii", "The Chainsmokers", "Zedd",
    "Kygo", "Lauv", "Conan Gray", "Troye Sivan", "Lana Del Rey",
    "Charli xcx", "Teddy Swims", "Gracie Abrams", "Tate McRae", "OneRepublic",
    "Drake", "Kendrick Lamar", "Eminem", "Carly Rae Jepsen", "Shakira"
  ],
  GLOBAL_ROCK: [
    "Coldplay", "Imagine Dragons", "Linkin Park", "Green Day", "Queen",
    "Oasis", "Nirvana", "Red Hot Chili Peppers", "Radiohead", "Foo Fighters",
    "Arctic Monkeys", "Muse", "The Killers", "Fall Out Boy", "My Chemical Romance",
    "Paramore", "Twenty One Pilots", "Guns N' Roses", "Bon Jovi", "Aerosmith",
    "AC/DC", "Metallica", "Scorpions", "U2", "Pink Floyd",
    "Led Zeppelin", "The Rolling Stones", "The Beatles", "Eagles", "Fleetwood Mac",
    "Blink-182", "Evanescence", "System of a Down", "Pearl Jam", "Kings of Leon",
    "The Strokes", "Weezer", "Deep Purple", "Van Halen", "Journey"
  ],
  GLOBAL_CLASSIC: [
    "Michael Jackson", "ABBA", "Whitney Houston", "Madonna", "Elton John",
    "Billy Joel", "Backstreet Boys", "Britney Spears", "Avril Lavigne", "Westlife",
    "Spice Girls", "Bryan Adams", "Phil Collins", "Stevie Wonder", "Bee Gees",
    "The Police", "Cyndi Lauper", "George Michael", "Wham!", "Celine Dion",
    "Mariah Carey", "Boyz II Men", "R.E.M.", "Goo Goo Dolls", "The Cranberries",
    "Savage Garden", "Air Supply", "Chicago", "Toto", "Rick Astley",
    "a-ha", "Tears for Fears", "Eric Clapton", "Dire Straits", "The Carpenters",
    "Elvis Presley", "David Bowie", "Prince", "Duran Duran", "Bob Marley"
  ]
};

const KNOWN_METADATA_CORRECTIONS: Record<string, string> = {
  "ไกลแค่ไหน คือ ใกล้": "getsunova",
  "คำถามซึ่งไร้คนตอบ": "getsunova",
  "ความเงียบดังที่สุด": "getsunova",
  "คนไม่จำเป็น": "getsunova",
  "แตกต่างเหมือนกัน": "getsunova",
  "อยู่ตรงนี้ นานกว่านี้": "getsunova",
  "พระเอกจำลอง": "getsunova",
  "โดดเดี่ยวด้วยกัน": "getsunova",
  "เหตุผลที่ไม่มีเหตุผล": "getsunova",
  "พัง..(ลำพัง)": "getsunova",
  "กาลครั้งหนึ่ง ตลอดกาล": "getsunova",
  "สิ่งที่ตามหา": "getsunova",
  "ความมืดสีขาว": "getsunova",
  "ถามใจ": "getsunova"
};

const NOISE_PATTERN =
  /\b(karaoke|tribute|instrumental|backing track|cover version|audiobook|sermon|sped up|slowed|8-bit|lullaby|music box|piano version|acoustic version|live at|live from|demo version|remix)\b/i;

export function correctArtistMetadata(title: string, artist: string): string {
  const norm = title.toLowerCase().trim();
  for (const [key, correctArtist] of Object.entries(KNOWN_METADATA_CORRECTIONS)) {
    if (norm.includes(key.toLowerCase())) return correctArtist;
  }
  return artist;
}

function cleanTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\s*[\(\[](?:feat\.|ft\.)[^\)\]]*[\)\]]/gi, "")
    .trim();
}

function isCleanTrack(title: string, artist: string, category: SongItem["category"]): boolean {
  if (!title || !artist) return false;
  if (NOISE_PATTERN.test(title) || NOISE_PATTERN.test(artist)) return false;
  if (artist.toLowerCase().includes("spicydisc light") || artist.toLowerCase().includes("peppa pig")) return false;
  if (category.startsWith("THAI") && !isGenuineThaiSong(title, artist)) return false;
  return true;
}

export async function fetchAppleTopSongsRSS(
  category: SongItem["category"],
  country: "th" | "us" = "th",
  limit: number = 100
): Promise<SongItem[]> {
  try {
    const res = await fetch(`https://itunes.apple.com/${country}/rss/topsongs/limit=${limit}/json`, {
      headers: { "User-Agent": "MusicQuizApp/1.0" }
    });
    if (!res.ok) return [];
    const data = (await res.json()) as any;
    const entries = data?.feed?.entry;
    if (!Array.isArray(entries)) return [];

    const songs: SongItem[] = [];
    for (let i = 0; i < entries.length; i++) {
      const item = entries[i];
      const title = item["im:name"]?.label;
      const artist = item["im:artist"]?.label;
      const id = item.id?.attributes?.["im:id"] || String(Math.random());
      const links = Array.isArray(item.link) ? item.link : item.link ? [item.link] : [];
      const previewUrl = links.find(
        (l: any) => l?.attributes?.["im:assetType"] === "preview" || l?.attributes?.type?.includes("audio")
      )?.attributes?.href;

      if (!previewUrl || !isCleanTrack(title, artist, category)) continue;

      const largestImg = Array.isArray(item["im:image"]) ? item["im:image"].at(-1)?.label : undefined;
      songs.push({
        id: `apple_${id}`,
        title: cleanTitle(title),
        artist: correctArtistMetadata(title, artist),
        category,
        previewUrl,
        artworkUrl: largestImg ? largestImg.replace(/\/\d+x\d+bb/, "/600x600bb") : undefined,
        releaseYear: item["im:releaseDate"]?.label ? new Date(item["im:releaseDate"].label).getFullYear() : undefined,
        popularity: Math.max(20, 100 - i)
      });
    }
    return songs;
  } catch (error) {
    console.error(`Error fetching Apple RSS for ${country}:`, error);
    return [];
  }
}

export async function fetchSongsByQuery(
  query: string,
  category: SongItem["category"],
  country: "th" | "us" = "th",
  limit: number = 10
): Promise<SongItem[]> {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=${country}&media=music&entity=song&limit=${limit}`;
    let res = await fetch(url, { headers: { "User-Agent": "MusicQuizApp/1.0" } });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 1200));
      res = await fetch(url, { headers: { "User-Agent": "MusicQuizApp/1.0" } });
    }
    if (!res.ok) return [];

    const data = (await res.json()) as { results?: any[] };
    if (!Array.isArray(data.results)) return [];

    const normQuery = query.toLowerCase().trim();
    const queryWords = normQuery.split(/\s+/).filter((w) => w.length >= 3);
    const songs: SongItem[] = [];

    for (let i = 0; i < data.results.length; i++) {
      const item = data.results[i];
      if (!item.previewUrl || !isCleanTrack(item.trackName, item.artistName, category)) continue;

      const lowerArtist = item.artistName.toLowerCase();
      if (normQuery.length >= 3) {
        const matchesArtist =
          lowerArtist.includes(normQuery) ||
          (queryWords.length > 0 && queryWords.some((w) => lowerArtist.includes(w)));
        if (!matchesArtist) continue;
      }

      songs.push({
        id: String(item.trackId),
        title: cleanTitle(item.trackName),
        artist: correctArtistMetadata(item.trackName, item.artistName),
        category,
        previewUrl: item.previewUrl,
        artworkUrl: item.artworkUrl100 ? item.artworkUrl100.replace(/\/\d+x\d+bb/, "/600x600bb") : undefined,
        releaseYear: item.releaseDate ? new Date(item.releaseDate).getFullYear() : undefined,
        popularity: Math.max(15, 85 - i * 7)
      });
    }
    return songs;
  } catch (error) {
    console.error(`Error fetching iTunes for ${query}:`, error);
    return [];
  }
}

export async function fetchFreshBatchFromItunes(category: SongItem["category"]): Promise<SongItem[]> {
  const queries = CATEGORY_QUERIES[category as GameCategory] || CATEGORY_QUERIES.THAI_HITS;
  const country = category.startsWith("THAI") ? "th" : "us";
  const allSongs: SongItem[] = [];
  const seenUrls = new Set<string>();

  if (category === "THAI_HITS" || category === "GLOBAL_POP") {
    for (const s of await fetchAppleTopSongsRSS(category, country, 100)) {
      if (!seenUrls.has(s.previewUrl)) {
        seenUrls.add(s.previewUrl);
        allSongs.push(s);
      }
    }
  }

  const picked = [...queries].sort(() => 0.5 - Math.random()).slice(0, 6);
  const batches = await Promise.all(picked.map((q) => fetchSongsByQuery(q, category, country, 10)));
  for (const results of batches) {
    for (const s of results) {
      if (!seenUrls.has(s.previewUrl)) {
        seenUrls.add(s.previewUrl);
        allSongs.push(s);
      }
    }
  }
  return allSongs;
}

export async function getSongsForCategory(category: SongItem["category"]): Promise<SongItem[]> {
  const dbSongs = await db.getRandomSongs(category as CategoryType, 40);
  if (dbSongs && dbSongs.length >= 10) {
    return dbSongs.map((s) => ({
      id: s.id,
      title: s.title,
      artist: s.artist,
      category: (s.categories?.[0] || category) as SongItem["category"],
      previewUrl: s.previewUrl,
      artworkUrl: s.artworkUrl || undefined,
      releaseYear: s.releaseYear || undefined,
      popularity: s.popularity || 0,
      youtubeId: s.youtubeId || undefined
    }));
  }

  const freshSongs = await fetchFreshBatchFromItunes(category);
  if (freshSongs.length > 0) {
    db.saveSongs(freshSongs as any).catch((err) => console.error("Auto-save songs error:", err));
    return freshSongs;
  }

  return getFallbackSongs(category);
}

export function getFallbackSongs(category: SongItem["category"]): SongItem[] {
  if (category.startsWith("THAI")) {
    return [
      {
        id: "th-1",
        title: "ถ้าเราเจอกันอีก (Until Then)",
        artist: "Tilly Birds",
        category: "THAI_HITS",
        previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview122/v4/bf/16/d2/bf16d2f3-f5b2-3fc4-ca8b-d58671bcf5f7/mzaf_10022370779774648174.plus.aac.p.m4a",
        releaseYear: 2021
      },
      {
        id: "th-2",
        title: "ฝนตกไหม",
        artist: "Three Man Down",
        category: "THAI_HITS",
        previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview125/v4/ee/12/35/ee1235b2-65a8-4ce6-5591-231a47321e25/mzaf_10526938222956276228.plus.aac.p.m4a",
        releaseYear: 2019
      },
      {
        id: "th-3",
        title: "บานปลาย (Best Regards)",
        artist: "BOWKYLION",
        category: "THAI_HITS",
        previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview122/v4/91/79/11/9179116e-48a6-8ea8-ea87-21a4fa0c5c36/mzaf_11306354898129704207.plus.aac.p.m4a",
        releaseYear: 2022
      },
      {
        id: "th-4",
        title: "โต๊ะริม (Melt)",
        artist: "NONT TANONT",
        category: "THAI_HITS",
        previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview122/v4/fa/10/7c/fa107cfa-e5b4-d539-7561-c85265532087/mzaf_7195826629853903102.plus.aac.p.m4a",
        releaseYear: 2022
      }
    ];
  }
  return [
    {
      id: "gl-1",
      title: "Cruel Summer",
      artist: "Taylor Swift",
      category: "GLOBAL_POP",
      previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview126/v4/ef/a9/a2/efa9a2d6-0c67-d615-581d-e59392e21b7b/mzaf_7824169724103130325.plus.aac.p.m4a",
      releaseYear: 2019
    },
    {
      id: "gl-2",
      title: "Blinding Lights",
      artist: "The Weeknd",
      category: "GLOBAL_POP",
      previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview125/v4/6a/5a/82/6a5a82fa-25f0-6c98-c17a-5ae008f515d9/mzaf_1507963364956321262.plus.aac.p.m4a",
      releaseYear: 2019
    },
    {
      id: "gl-3",
      title: "Shape of You",
      artist: "Ed Sheeran",
      category: "GLOBAL_POP",
      previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview125/v4/74/d3/ca/74d3caef-b924-ce44-24ce-90696a4a1599/mzaf_3990868846399159976.plus.aac.p.m4a",
      releaseYear: 2017
    },
    {
      id: "gl-4",
      title: "Bohemian Rhapsody",
      artist: "Queen",
      category: "GLOBAL_CLASSIC",
      previewUrl: "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/7b/03/79/7b03798a-2115-4fa8-3011-2e66699ec76f/mzaf_10332822839958744211.plus.aac.p.m4a",
      releaseYear: 1975
    }
  ];
}
