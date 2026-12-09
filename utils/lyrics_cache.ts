import { is_empty } from '@common/utils/util';
import type { Track } from '@illusive/types';
import type { ParsedLyrics } from '@origin/illusi/types';
import { Lyrics } from '@illusive/lyrics';
import { queue_tracks } from '@illusive/track_player_service';
import { SQLTracks } from '@illusive/sql/sql_tracks';
import { read_parsed_lyrics } from '@utils/track_lyrics';

// null = confirmed no lyrics for this track; ParsedLyrics = loaded; absent = not loaded yet.
type CacheEntry = ParsedLyrics | null;

const MAX_CACHE_ENTRIES = 50;
const cache = new Map<string, CacheEntry>();
const in_flight = new Map<string, Promise<CacheEntry>>();
const translations = new Map<string, Lyrics.TranslatedLyrics>();
const translating = new Map<string, Promise<Lyrics.TranslatedLyrics | null>>();
const refreshing = new Map<string, Promise<Pick<Track, 'lyrics_uri' | 'sync_status'> | null>>();
const invalidated_listeners = new Set<(uid: string) => void>();

// Key on the lyrics uri too so a track that gets lyrics added later isn't
// permanently cached as "none".
function cache_key(track: Track): string {
	return `${track.uid}|${track.lyrics_uri ?? ''}|${track.sync_status ?? ''}`;
}

function has_lyrics(track: Track): boolean {
	return !is_empty(track.lyrics_uri);
}

function remember<T>(map: Map<string, T>, key: string, entry: T) {
	if (map.size >= MAX_CACHE_ENTRIES) {
		const oldest = map.keys().next().value;
		if (oldest !== undefined) map.delete(oldest);
	}
	map.set(key, entry);
}

// Returns the cached entry, or undefined when nothing has been loaded for this track yet.
export function get_cached_lyrics(track: Track): CacheEntry | undefined {
	if (!has_lyrics(track)) return null;
	return cache.get(cache_key(track));
}

export async function load_lyrics(track: Track): Promise<CacheEntry> {
	if (!has_lyrics(track)) return null;
	const key = cache_key(track);
	const cached = cache.get(key);
	if (cached !== undefined) return cached;
	const existing = in_flight.get(key);
	if (existing) return existing;

	const promise = (async (): Promise<CacheEntry> => (await read_parsed_lyrics(track)) ?? null)();
	in_flight.set(key, promise);
	try {
		const result = await promise;
		remember(cache, key, result);
		return result;
	} finally {
		in_flight.delete(key);
	}
}

// Drop every cached entry for this track so the next load re-reads from disk. Run after the
// user edits/saves lyrics — the lyrics_uri may stay the same but the file contents change.
export function invalidate_lyrics(track: Track) {
	const prefix = `${track.uid}|`;
	for (const key of Array.from(cache.keys())) {
		if (key.startsWith(prefix)) cache.delete(key);
	}
	for (const key of Array.from(translations.keys())) {
		if (key.startsWith(prefix)) translations.delete(key);
	}
	for (const listener of invalidated_listeners) listener(track.uid);
}

export function subscribe_lyrics_invalidated(listener: (uid: string) => void) {
	invalidated_listeners.add(listener);
	return () => {
		invalidated_listeners.delete(listener);
	};
}

const SYNC_RANK: Record<Lyrics.TrackLyrics['sync_status'], number> = { NONE: 0, LINE: 1, WORD: 2, SYLLABLE: 3 };

function lyrics_body(lyrics: Lyrics.TrackLyrics): string {
	return lyrics.sync_status === 'NONE' ? lyrics.plain : JSON.stringify(lyrics.lyrics);
}

export async function refresh_server_lyrics(track: Track): Promise<Pick<Track, 'lyrics_uri' | 'sync_status'> | null> {
	const existing = refreshing.get(track.uid);
	if (existing) return existing;
	const promise = (async () => {
		const server = await Lyrics.server_only_lyrics(track);
		if ('error' in server || (server.sync_status === 'NONE' && server.plain.trim() === '')) return null;
		const local = await SQLTracks.read_track_lyrics(track);
		if (local !== undefined && (SYNC_RANK[server.sync_status] < SYNC_RANK[local.sync_status] || lyrics_body(server) === lyrics_body(local))) return null;
		const lyrics_uri = await SQLTracks.save_track_lyrics(track, server);
		invalidate_lyrics(track);
		return { lyrics_uri, sync_status: server.sync_status };
	})();
	refreshing.set(track.uid, promise);
	try {
		return await promise;
	} finally {
		refreshing.delete(track.uid);
	}
}

export function get_cached_translation(track: Track): Lyrics.TranslatedLyrics | undefined {
	return translations.get(cache_key(track));
}

// English under each line for Japanese, Korean and Chinese lyrics; null when they don't need it or translating failed.
export async function load_translation(track: Track, lyrics: ParsedLyrics): Promise<Lyrics.TranslatedLyrics | null> {
	if (!Lyrics.should_translate(Lyrics.to_plain(lyrics))) return null;
	const key = cache_key(track);
	const cached = translations.get(key);
	if (cached !== undefined) return cached;
	const existing = translating.get(key);
	if (existing) return existing;

	const promise = Lyrics.translate_parsed_lyrics(lyrics).then(result => ('error' in result ? null : result));
	translating.set(key, promise);
	try {
		const result = await promise;
		if (result !== null) remember(translations, key, result);
		return result;
	} finally {
		translating.delete(key);
	}
}

// Warm the cache for a track without blocking; safe to call repeatedly.
export function preload_lyrics(track: Track | undefined) {
	if (!track || !has_lyrics(track)) return;
	const key = cache_key(track);
	if (cache.has(key) || in_flight.has(key)) return;
	load_lyrics(track).catch(() => {});
}

// Preload the lyrics for the tracks immediately before/after the given one in the
// active queue so switching to them is instant. The queue can change underneath us,
// so this reads the current neighbours each time it's called.
export function preload_neighbor_lyrics(current_track: Track | undefined) {
	if (!current_track) return;
	const tracks = queue_tracks();
	const idx = tracks.findIndex(track => track.uid === current_track.uid);
	if (idx === -1) return;
	preload_lyrics(tracks[idx - 1]);
	preload_lyrics(tracks[idx + 1]);
}
