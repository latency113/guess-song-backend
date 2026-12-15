import { db } from "../db";
import {
  CATEGORY_QUERIES,
  fetchAppleTopSongsRSS,
  fetchSongsByQuery,
  type GameCategory,
  type SongItem
} from "../services/itunes";
import { isGenuineThaiSong } from "../utils/thaiSongFilter";

async function seedCategory(category: GameCategory) {
  console.log(`\n[Seeding] ${category}...`);
  const country = category.startsWith("THAI") ? "th" : "us";
  const queries = CATEGORY_QUERIES[category] || [];
  const songs: SongItem[] = [];
  const seenUrls = new Set<string>();

  const addSong = (s: SongItem) => {
    if (seenUrls.has(s.previewUrl)) return;
    if (category.startsWith("THAI") && !isGenuineThaiSong(s.title, s.artist)) return;
    seenUrls.add(s.previewUrl);
    songs.push(s);
  };

  if (category === "THAI_HITS" || category === "GLOBAL_POP") {
    try {
      const rssSongs = await fetchAppleTopSongsRSS(category, country, 100);
      rssSongs.forEach(addSong);
      console.log(`  RSS Top 100: ${songs.length} tracks`);
    } catch (e) {
      console.error(`  RSS failed for ${category}:`, e);
    }
  }

  const batchSize = 4;
  for (let i = 0; i < queries.length; i += batchSize) {
    const batch = queries.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map((q) => fetchSongsByQuery(q, category, country, 10).catch(() => []))
    );
    results.flat().forEach(addSong);
    await new Promise((r) => setTimeout(r, 350));
  }

  const inserted = await db.saveSongs(songs as any);
  console.log(`  Saved ${inserted} new songs (fetched ${songs.length} total).`);
}

async function main() {
  const categories: GameCategory[] = [
    "THAI_HITS",
    "THAI_POP",
    "THAI_ROCK",
    "THAI_INDIE",
    "GLOBAL_POP",
    "GLOBAL_ROCK",
    "GLOBAL_CLASSIC"
  ];

  for (const cat of categories) {
    await seedCategory(cat);
  }

  const stats = await db.getSongStats();
  console.log("\nDB Song Summary:", stats);
  process.exit(0);
}

main().catch((err) => {
  console.error("Fatal seed error:", err);
  process.exit(1);
});
