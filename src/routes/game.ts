import { Elysia, t } from "elysia";
import { db } from "../db";
import type { GameScoreRecord } from "../db";
import type { SongItem, GameCategory } from "../services/itunes";
import { getSongsForCategory, fetchSongsByQuery, CATEGORY_QUERIES } from "../services/itunes";

export interface GameRoundQuestion {
  roundIndex: number;
  previewUrl: string;
  youtubeId?: string;
  correctSongId: string;
  artistName?: string;
  choices: {
    id: string;
    title: string;
    artist: string;
    artworkUrl?: string;
  }[];
}

export function extractPrimaryArtist(artist: string): string {
  if (!artist) return "";
  return artist.split(/\s*(?:feat\.|ft\.|featuring|&|\bwith\b|\bx\b|\bX\b|และ|,|\/)\s*/i)[0]?.trim() || artist.trim();
}

export function cleanVersionNoise(s: string): string {
  if (!s) return "";
  return s
    .replace(/\s*[\(\[](?:feat\.|ft\.|featuring)[^\)\]]*[\)\]]/gi, "")
    .replace(/\s*[\(\[](?:live|acoustic|piano|strings|demo|remix|instrumental|special|version|single|ost|เพลงประกอบ|ซนซน|cover)[^\)\]]*[\)\]]/gi, "")
    .replace(/\s*-\s*(?:live|acoustic|piano|strings|demo|remix|instrumental|special|single|version).*$/gi, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
}

export function parseTitleParts(raw: string): string[] {
  const cleaned = cleanVersionNoise(raw);
  const norm = (str: string) =>
    str.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const parts = new Set<string>();
  const base = norm(cleaned);
  if (base) parts.add(base);

  const parenMatch = cleaned.match(/^([^\(\[\{\-]+)[\(\[\{]([^\)\]\}]+)[\)\]\}]/);
  if (parenMatch?.[1] && parenMatch?.[2]) {
    if (norm(parenMatch[1])) parts.add(norm(parenMatch[1]));
    if (norm(parenMatch[2])) parts.add(norm(parenMatch[2]));
  }

  const slashMatch = cleaned.match(/^([^\/\-]+)[\/\-]([^\/\-]+)$/);
  if (slashMatch?.[1] && slashMatch?.[2]) {
    if (norm(slashMatch[1])) parts.add(norm(slashMatch[1]));
    if (norm(slashMatch[2])) parts.add(norm(slashMatch[2]));
  }

  return Array.from(parts);
}

export function areTitlesSameSong(t1: string, t2: string): boolean {
  if (!t1 || !t2) return false;
  const parts1 = parseTitleParts(t1);
  const parts2 = parseTitleParts(t2);

  for (const p1 of parts1) {
    for (const p2 of parts2) {
      if (p1 === p2) return true;
      if (p1.length >= 6 && p2.length >= 6 && (p1.includes(p2) || p2.includes(p1))) {
        if (Math.min(p1.length, p2.length) / Math.max(p1.length, p2.length) >= 0.85) return true;
      }
    }
  }
  return false;
}

export const CATEGORIES = [
  { id: "THAI_HITS", title: "Thai Hits", subtitle: "เพลงไทยฮิตติดชาร์ต", group: "THAI" },
  { id: "THAI_POP", title: "Thai Pop", subtitle: "ป๊อปฟังสบาย ร้องตามได้", group: "THAI" },
  { id: "THAI_ROCK", title: "Thai Rock", subtitle: "ร็อกไทยระดับตำนาน", group: "THAI" },
  { id: "THAI_INDIE", title: "Thai Indie", subtitle: "อินดี้ป๊อป เอกลักษณ์เฉพาะตัว", group: "THAI" },
  { id: "GLOBAL_POP", title: "Global Pop", subtitle: "เพลงสากลฮิตติด Billboard", group: "GLOBAL" },
  { id: "GLOBAL_ROCK", title: "Global Rock", subtitle: "ร็อกและอัลเทอร์เนทีฟระดับโลก", group: "GLOBAL" },
  { id: "GLOBAL_CLASSIC", title: "Global Classics", subtitle: "ตำนานยุค 80s–2000s", group: "GLOBAL" }
];

const shuffle = <T,>(arr: T[]): T[] => {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
};

export const gameRoutes = new Elysia({ prefix: "/api/game" })
  .get("/categories", () => ({ categories: CATEGORIES }))
  .get(
    "/artists",
    async ({ query }) => {
      const q = (query?.q as string | undefined) || undefined;
      const artists = await db.getEligibleArtists(q, 80);
      return { artists };
    },
    {
      query: t.Optional(t.Object({ q: t.Optional(t.String()) }))
    }
  )
  .post(
    "/create-session",
    async ({ body, set }: any) => {
      const validCategory = (body.category as GameCategory) || "THAI_HITS";
      const targetArtist = (body.artist as string | undefined)?.trim();
      const roundsToCreate = Math.min(body.roundsCount || 10, 30);

      let songs: SongItem[] = [];
      if (targetArtist) {
        songs = await db.getSongsByArtist(targetArtist, 50);
        if (songs.length < 4) {
          songs = await fetchSongsByQuery(targetArtist, validCategory, validCategory.startsWith("THAI") ? "th" : "us", 15);
        }
      } else {
        songs = await db.getArtistGroupedSongsForGame(validCategory as any, Math.max(roundsToCreate * 2, 30));
        if (!songs || songs.length < 4) {
          songs = await getSongsForCategory(validCategory);
        }
      }

      if (!songs || songs.length < 4) {
        set.status = 500;
        return { error: "ไม่สามารถดึงข้อมูลเพลงได้เพียงพอสำหรับการเล่นเกม" };
      }

      // Group songs by primary artist & deduplicate titles
      const artistGroups = new Map<string, SongItem[]>();
      for (const s of songs) {
        if (!s.previewUrl || !s.title || !s.artist) continue;
        const key = extractPrimaryArtist(s.artist).toLowerCase();
        if (!artistGroups.has(key)) artistGroups.set(key, []);
        const group = artistGroups.get(key)!;
        if (!group.some((existing) => areTitlesSameSong(existing.title, s.title))) {
          group.push(s);
        }
      }

      const eligibleArtists = new Map<string, SongItem[]>();
      for (const [key, list] of artistGroups.entries()) {
        if (list.length >= 4) eligibleArtists.set(key, list);
      }

      const rounds: GameRoundQuestion[] = [];

      if (eligibleArtists.size > 0) {
        const curatedSet = new Set(
          (CATEGORY_QUERIES[validCategory] || []).map((q) => extractPrimaryArtist(q).toLowerCase())
        );

        const curatedKeys: string[] = [];
        const otherKeys: string[] = [];
        for (const k of eligibleArtists.keys()) {
          if (curatedSet.has(k) || Array.from(curatedSet).some((ck) => k.includes(ck) || ck.includes(k))) {
            curatedKeys.push(k);
          } else {
            otherKeys.push(k);
          }
        }

        // Strongly prioritize curated hit artists; only backfill from otherKeys if needed
        const selectedKeys = [
          ...shuffle(curatedKeys),
          ...shuffle(otherKeys)
        ].slice(0, roundsToCreate);

        const usedSongIds = new Set<string>();

        for (let i = 0; i < roundsToCreate; i++) {
          const artistKey = selectedKeys[i % selectedKeys.length];
          if (!artistKey) continue;
          const pool = eligibleArtists.get(artistKey);
          if (!pool || pool.length === 0) continue;

          // Sort by popularity DESC and pick from top 5 hits not yet used
          const available = pool
            .filter((s) => !usedSongIds.has(s.id))
            .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
          const topCandidates = (available.length > 0 ? available : pool).slice(0, 5);
          const correctSong = shuffle(topCandidates)[0];
          if (!correctSong) continue;
          usedSongIds.add(correctSong.id);

          const distractors = shuffle(
            pool.filter((s) => s.id !== correctSong.id && !areTitlesSameSong(s.title, correctSong.title))
          ).slice(0, 3);

          const choices = shuffle([correctSong, ...distractors]).map((c) => ({
            id: c.id,
            title: c.title,
            artist: c.artist,
            artworkUrl: c.artworkUrl
          }));

          rounds.push({
            roundIndex: i + 1,
            previewUrl: correctSong.previewUrl,
            youtubeId: correctSong.youtubeId,
            correctSongId: correctSong.id,
            artistName: extractPrimaryArtist(correctSong.artist),
            choices
          });
        }
      } else {
        const selected = shuffle(songs).slice(0, roundsToCreate);
        for (let i = 0; i < selected.length; i++) {
          const correctSong = selected[i];
          if (!correctSong) continue;
          const distractors = shuffle(
            songs.filter((s) => s.id !== correctSong.id && !areTitlesSameSong(s.title, correctSong.title))
          ).slice(0, 3);

          rounds.push({
            roundIndex: i + 1,
            previewUrl: correctSong.previewUrl,
            youtubeId: correctSong.youtubeId,
            correctSongId: correctSong.id,
            choices: shuffle([correctSong, ...distractors]).map((c) => ({
              id: c.id,
              title: c.title,
              artist: c.artist,
              artworkUrl: c.artworkUrl
            }))
          });
        }
      }

      return {
        sessionId: `sess_${Date.now()}`,
        category: validCategory,
        totalRounds: rounds.length,
        timePerRoundSec: 15,
        rounds
      };
    },
    {
      body: t.Object({
        category: t.String(),
        roundsCount: t.Optional(t.Number()),
        artist: t.Optional(t.String())
      })
    }
  )
  .post(
    "/finish",
    async ({ body, headers, jwt }: any) => {
      const { category, mode = "disguised", score, correctCount, totalRounds, timeTakenSec, guestName } = body;

      let userId: string | undefined;
      const authHeader = headers["authorization"];
      if (authHeader?.startsWith("Bearer ")) {
        try {
          const payload = await jwt.verify(authHeader.slice(7).trim());
          if (payload?.id) userId = payload.id;
        } catch {}
      }

      const savedRecord = await db.saveGameRecord({
        userId,
        guestName: userId ? undefined : guestName?.trim() || "Guest Player",
        category: category as GameScoreRecord["category"],
        mode,
        score,
        correctCount,
        totalRounds,
        timeTakenSec
      });

      const leaderboard = await db.getLeaderboard(category, 100, mode);
      const rank = leaderboard.findIndex((r) => r.id === savedRecord.id) + 1;

      return {
        message: "บันทึกคะแนนเรียบร้อยแล้ว",
        record: savedRecord,
        rank: rank > 0 ? rank : undefined
      };
    },
    {
      body: t.Object({
        category: t.String(),
        mode: t.Optional(t.String()),
        score: t.Number(),
        correctCount: t.Number(),
        totalRounds: t.Number(),
        timeTakenSec: t.Number(),
        guestName: t.Optional(t.String())
      })
    }
  );
