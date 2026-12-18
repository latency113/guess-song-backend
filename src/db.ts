import { PrismaClient, CategoryType } from "@prisma/client";
import { isGenuineThaiSong } from "./utils/thaiSongFilter";

const prisma = new PrismaClient();

export interface UserRecord {
  id: string;
  username: string;
  passwordHash: string;
  displayName: string;
  avatarUrl?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface GameScoreRecord {
  id: string;
  userId?: string | null;
  username?: string | null;
  displayName?: string | null;
  guestName?: string | null;
  category: CategoryType;
  mode?: string | null;
  score: number;
  correctCount: number;
  totalRounds: number;
  timeTakenSec: number;
  createdAt: Date | string;
}

export const db = {
  prisma,

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    try {
      return await prisma.user.findFirst({
        where: {
          username: {
            equals: username.trim(),
            mode: "insensitive"
          }
        }
      });
    } catch (e) {
      console.error("findUserByUsername error:", e);
      return null;
    }
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    try {
      return await prisma.user.findUnique({
        where: { id }
      });
    } catch (e) {
      console.error("findUserById error:", e);
      return null;
    }
  },

  async createUser(data: {
    username: string;
    passwordHash: string;
    displayName: string;
    avatarUrl?: string;
  }): Promise<UserRecord> {
    const avatar = data.avatarUrl || `https://api.dicebear.com/7.x/bottts/svg?seed=${data.username}`;
    return await prisma.user.create({
      data: {
        username: data.username.trim(),
        passwordHash: data.passwordHash,
        displayName: data.displayName?.trim() || data.username.trim(),
        avatarUrl: avatar
      }
    });
  },

  async saveGameRecord(record: {
    userId?: string;
    guestName?: string;
    category: GameScoreRecord["category"];
    mode?: string;
    score: number;
    correctCount: number;
    totalRounds: number;
    timeTakenSec: number;
  }): Promise<GameScoreRecord> {
    let user = null;
    if (record.userId) {
      user = await prisma.user.findUnique({ where: { id: record.userId } });
    }

    const saved = await prisma.gameRecord.create({
      data: {
        userId: record.userId || null,
        guestName: record.userId ? null : (record.guestName || "Player"),
        category: record.category as CategoryType,
        mode: record.mode || "disguised",
        score: record.score,
        correctCount: record.correctCount,
        totalRounds: record.totalRounds,
        timeTakenSec: record.timeTakenSec
      },
      include: {
        user: true
      }
    });

    return {
      id: saved.id,
      userId: saved.userId,
      username: saved.user?.username || null,
      displayName: saved.user?.displayName || saved.guestName || "Player",
      guestName: saved.guestName,
      category: saved.category as GameScoreRecord["category"],
      mode: saved.mode || "disguised",
      score: saved.score,
      correctCount: saved.correctCount,
      totalRounds: saved.totalRounds,
      timeTakenSec: saved.timeTakenSec,
      createdAt: saved.createdAt
    };
  },

  async getLeaderboard(category?: string, limit: number = 25, mode?: string): Promise<GameScoreRecord[]> {
    try {
      const whereClause: any = {};
      if (category && category !== "ALL") {
        whereClause.category = category as CategoryType;
      }
      if (mode && mode !== "ALL") {
        whereClause.mode = mode;
      }

      const records = await prisma.gameRecord.findMany({
        where: whereClause,
        orderBy: [
          { score: "desc" },
          { timeTakenSec: "asc" },
          { createdAt: "asc" }
        ],
        include: {
          user: true
        }
      });

      // Deduplicate so each player appears only ONCE with their highest score
      const seenPlayers = new Set<string>();
      const deduplicated: GameScoreRecord[] = [];

      for (const r of records) {
        // Group by player (and mode if viewing ALL modes, or by player)
        const playerKey = r.userId
          ? `user_${r.userId}`
          : `guest_${(r.guestName || "Player").trim().toLowerCase()}`;

        if (!seenPlayers.has(playerKey)) {
          seenPlayers.add(playerKey);
          deduplicated.push({
            id: r.id,
            userId: r.userId,
            username: r.user?.username || null,
            displayName: r.user?.displayName || r.guestName || "Player",
            guestName: r.guestName,
            category: r.category as GameScoreRecord["category"],
            mode: r.mode || "disguised",
            score: r.score,
            correctCount: r.correctCount,
            totalRounds: r.totalRounds,
            timeTakenSec: r.timeTakenSec,
            createdAt: r.createdAt
          });
          if (deduplicated.length >= limit) break;
        }
      }

      return deduplicated;
    } catch (e) {
      console.error("getLeaderboard error:", e);
      return [];
    }
  },

  async getTotalScoreLeaderboard(limit: number = 25, mode?: string) {
    try {
      const whereClause: any = {};
      if (mode && mode !== "ALL") whereClause.mode = mode;

      const records = await prisma.gameRecord.findMany({
        where: whereClause,
        include: { user: true }
      });

      // Aggregate per player: best score in each category, summed across all categories played
      const players = new Map<
        string,
        {
          id: string;
          userId: string | null;
          username: string | null;
          displayName: string;
          bestByCategory: Map<string, { score: number; correct: number; rounds: number; time: number }>;
          latestAt: Date;
        }
      >();

      for (const r of records) {
        const playerKey = r.userId
          ? `user_${r.userId}`
          : `guest_${(r.guestName || "Player").trim().toLowerCase()}`;

        let entry = players.get(playerKey);
        if (!entry) {
          entry = {
            id: r.id,
            userId: r.userId,
            username: r.user?.username || null,
            displayName: r.user?.displayName || r.guestName || "Player",
            bestByCategory: new Map(),
            latestAt: r.createdAt
          };
          players.set(playerKey, entry);
        }

        const prev = entry.bestByCategory.get(r.category);
        if (!prev || r.score > prev.score) {
          entry.bestByCategory.set(r.category, {
            score: r.score,
            correct: r.correctCount,
            rounds: r.totalRounds,
            time: r.timeTakenSec
          });
        }
        if (r.createdAt > entry.latestAt) entry.latestAt = r.createdAt;
      }

      const aggregated = Array.from(players.values()).map((p) => {
        let totalScore = 0;
        let correctCount = 0;
        let totalRounds = 0;
        let timeTakenSec = 0;
        for (const v of p.bestByCategory.values()) {
          totalScore += v.score;
          correctCount += v.correct;
          totalRounds += v.rounds;
          timeTakenSec += v.time;
        }
        return {
          id: p.id,
          userId: p.userId,
          username: p.username,
          displayName: p.displayName,
          category: "TOTAL",
          categoriesCount: p.bestByCategory.size,
          mode: mode && mode !== "ALL" ? mode : "ALL",
          score: totalScore,
          correctCount,
          totalRounds,
          timeTakenSec,
          createdAt: p.latestAt
        };
      });

      aggregated.sort((a, b) => b.score - a.score || a.timeTakenSec - b.timeTakenSec);
      return aggregated.slice(0, limit);
    } catch (e) {
      console.error("getTotalScoreLeaderboard error:", e);
      return [];
    }
  },

  async getUserStats(userId: string) {
    try {
      const userRecords = await prisma.gameRecord.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" }
      });

      const totalGames = userRecords.length;
      const totalScore = userRecords.reduce((sum, r) => sum + r.score, 0);
      const highestScore = userRecords.reduce((max, r) => Math.max(max, r.score), 0);
      const totalCorrect = userRecords.reduce((sum, r) => sum + r.correctCount, 0);
      const totalRounds = userRecords.reduce((sum, r) => sum + r.totalRounds, 0);
      const accuracy = totalRounds > 0 ? Math.round((totalCorrect / totalRounds) * 100) : 0;

      // Best score per category and sum across all played categories
      const categoryBestMap = new Map<string, number>();
      for (const r of userRecords) {
        const prev = categoryBestMap.get(r.category) ?? 0;
        if (r.score > prev) categoryBestMap.set(r.category, r.score);
      }
      const categoryScores = Array.from(categoryBestMap.entries()).map(([category, bestScore]) => ({
        category,
        bestScore
      }));
      const combinedCategoryScore = categoryScores.reduce((sum, c) => sum + c.bestScore, 0);

      return {
        totalGames,
        totalScore,
        highestScore,
        combinedCategoryScore,
        categoryScores,
        accuracy,
        recentGames: userRecords.slice(0, 5)
      };
    } catch (e) {
      console.error("getUserStats error:", e);
      return {
        totalGames: 0,
        totalScore: 0,
        highestScore: 0,
        accuracy: 0,
        recentGames: []
      };
    }
  },

  async getGlobalStats() {
    try {
      const [totalGames, totalUsers, maxScoreResult] = await Promise.all([
        prisma.gameRecord.count(),
        prisma.user.count(),
        prisma.gameRecord.aggregate({
          _max: { score: true }
        })
      ]);

      return {
        totalGames,
        highestScore: maxScoreResult._max.score || 0,
        totalUsers
      };
    } catch (e) {
      console.error("getGlobalStats error:", e);
      return {
        totalGames: 0,
        highestScore: 0,
        totalUsers: 0
      };
    }
  },

  async saveSongs(
    songs: Array<{
      title: string;
      artist: string;
      category: CategoryType;
      previewUrl: string;
      artworkUrl?: string;
      releaseYear?: number;
      popularity?: number;
    }>
  ): Promise<number> {
    if (!songs || songs.length === 0) return 0;

    try {
      const uniqueIncoming = new Map<string, (typeof songs)[0]>();
      for (const s of songs) {
        if (!s.previewUrl || !s.title || !s.artist) continue;
        const key = `${s.title.toLowerCase().trim()}:::${s.artist.toLowerCase().trim()}`;
        if (!uniqueIncoming.has(key)) {
          uniqueIncoming.set(key, s);
        }
      }

      const candidateList = Array.from(uniqueIncoming.values()).filter((s) =>
        s.category.startsWith("THAI") ? isGenuineThaiSong(s.title, s.artist) : true
      );
      if (candidateList.length === 0) return 0;

      const existingSongs = await prisma.song.findMany({
        where: { previewUrl: { in: candidateList.map((s) => s.previewUrl) } },
        select: { id: true, previewUrl: true, categories: true, popularity: true }
      });
      const existingByUrl = new Map(existingSongs.map((s) => [s.previewUrl, s]));

      // Append new category tag to existing songs if missing
      const updates: Promise<any>[] = [];
      const toInsert: Array<{
        title: string;
        artist: string;
        categories: CategoryType[];
        previewUrl: string;
        artworkUrl: string | null;
        releaseYear: number | null;
        popularity: number;
      }> = [];

      for (const s of candidateList) {
        const existing = existingByUrl.get(s.previewUrl);
        if (existing) {
          const needsCat = !existing.categories.includes(s.category);
          const higherPop = (s.popularity || 0) > (existing.popularity || 0);
          if (needsCat || higherPop) {
            updates.push(
              prisma.song.update({
                where: { id: existing.id },
                data: {
                  ...(needsCat ? { categories: { push: s.category } } : {}),
                  ...(higherPop ? { popularity: s.popularity } : {})
                }
              })
            );
          }
        } else {
          toInsert.push({
            title: s.title.trim(),
            artist: s.artist.trim(),
            categories: [s.category],
            previewUrl: s.previewUrl,
            artworkUrl: s.artworkUrl || null,
            releaseYear: s.releaseYear || null,
            popularity: s.popularity || 0
          });
        }
      }

      if (updates.length > 0) await Promise.all(updates);
      if (toInsert.length === 0) return 0;

      const result = await prisma.song.createMany({ data: toInsert });
      return result.count;
    } catch (e) {
      console.error("saveSongs error:", e);
      return 0;
    }
  },

  async getRandomSongs(category: CategoryType, count: number = 30): Promise<any[]> {
    try {
      return await prisma.$queryRaw<any[]>`
        SELECT id, title, artist, categories, "previewUrl", "artworkUrl", "releaseYear", popularity, "youtubeId"
        FROM "Song"
        WHERE ${category}::"CategoryType" = ANY(categories)
        ORDER BY (COALESCE(popularity, 0) >= 40) DESC, RANDOM()
        LIMIT ${count}
      `;
    } catch (e) {
      console.error("getRandomSongs raw query error, falling back:", e);
      try {
        const allCategorySongs = await prisma.song.findMany({
          where: { categories: { has: category } },
          take: Math.max(count * 3, 60)
        });
        return allCategorySongs.sort(() => 0.5 - Math.random()).slice(0, count);
      } catch (err2) {
        console.error("getRandomSongs fallback error:", err2);
        return [];
      }
    }
  },

  async getArtistGroupedSongsForGame(category: CategoryType, artistsCount: number = 40): Promise<any[]> {
    try {
      const targetCount = Math.max(artistsCount, 30);
      return await prisma.$queryRaw<any[]>`
        WITH parsed AS (
          SELECT 
            id, title, artist, categories, "previewUrl", "artworkUrl", "releaseYear", popularity, "youtubeId",
            LOWER(TRIM(REGEXP_REPLACE(artist, E'\\s*(feat\\.|ft\\.|featuring|&|\\bwith\\b|\\bx\\b|\\bX\\b|และ|,|/).*$', '', 'i'))) as primary_artist
          FROM "Song"
          WHERE ${category}::"CategoryType" = ANY(categories)
        ),
        eligible AS (
          SELECT primary_artist
          FROM parsed
          GROUP BY primary_artist
          HAVING COUNT(DISTINCT title) >= 4
          ORDER BY MAX(COALESCE(popularity, 0)) DESC, RANDOM()
          LIMIT ${targetCount}
        )
        SELECT p.id, p.title, p.artist, p.categories, p."previewUrl", p."artworkUrl", p."releaseYear", p.popularity, p."youtubeId"
        FROM parsed p
        JOIN eligible e ON p.primary_artist = e.primary_artist
        ORDER BY COALESCE(p.popularity, 0) DESC, RANDOM()
      `;
    } catch (e) {
      console.error("getArtistGroupedSongsForGame error:", e);
      return [];
    }
  },

  async getEligibleArtists(query?: string, limit: number = 60): Promise<Array<{ name: string; songCount: number; artworkUrl?: string; category: string }>> {
    try {
      const qFilter = query?.trim() ? `%${query.trim()}%` : null;
      const rows = await prisma.$queryRaw<Array<{ name: string; songCount: number; artworkUrl: string | null; category: string }>>`
        WITH parsed AS (
          SELECT
            TRIM(REGEXP_REPLACE(artist, E'\\s*(feat\\.|ft\\.|featuring|&|\\bwith\\b|\\bx\\b|\\bX\\b|และ|,|/).*$', '', 'i')) as clean_artist,
            title,
            "artworkUrl",
            categories[1]::text as primary_cat,
            COALESCE(popularity, 0) as pop
          FROM "Song"
        )
        SELECT
          MIN(clean_artist) as name,
          COUNT(DISTINCT title)::int as "songCount",
          MAX("artworkUrl") as "artworkUrl",
          MAX(primary_cat) as category
        FROM parsed
        WHERE LENGTH(clean_artist) >= 2
          AND (${qFilter}::text IS NULL OR clean_artist ILIKE ${qFilter})
        GROUP BY LOWER(clean_artist)
        HAVING COUNT(DISTINCT title) >= 4
        ORDER BY MAX(pop) DESC, COUNT(DISTINCT title) DESC
        LIMIT ${limit}
      `;
      return rows.map((r) => ({
        name: r.name,
        songCount: Number(r.songCount),
        artworkUrl: r.artworkUrl || undefined,
        category: r.category || "THAI_HITS"
      }));
    } catch (e) {
      console.error("getEligibleArtists error:", e);
      return [];
    }
  },

  async getSongsByArtist(artistName: string, limit: number = 40): Promise<any[]> {
    try {
      const trimmed = artistName.trim().toLowerCase();
      return await prisma.$queryRaw<any[]>`
        SELECT id, title, artist, categories, "previewUrl", "artworkUrl", "releaseYear", popularity, "youtubeId"
        FROM "Song"
        WHERE LOWER(TRIM(REGEXP_REPLACE(artist, E'\\s*(feat\\.|ft\\.|featuring|&|\\bwith\\b|\\bx\\b|\\bX\\b|และ|,|/).*$', '', 'i'))) = ${trimmed}
        ORDER BY COALESCE(popularity, 0) DESC, RANDOM()
        LIMIT ${limit}
      `;
    } catch (e) {
      console.error("getSongsByArtist error:", e);
      return [];
    }
  },

  async getSongStats(): Promise<Record<string, number>> {
    try {
      const counts = await prisma.$queryRaw<Array<{ category: string; count: number }>>`
        SELECT unnest(categories)::text as category, COUNT(*)::int as count
        FROM "Song"
        GROUP BY 1
      `;
      const result: Record<string, number> = {};
      for (const c of counts) {
        result[c.category] = Number(c.count);
      }
      return result;
    } catch (e) {
      console.error("getSongStats error:", e);
      return {};
    }
  }
};
