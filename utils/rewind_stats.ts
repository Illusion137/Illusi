import { GLOBALS } from '@illusive/globals';
import { SQLArtists } from '@illusive/sql/sql_artists';
import { SQLTrackPlays } from '@illusive/sql/sql_track_plays';
import type { Artwork, NamedUUID, Track, TrackAnalysisData } from '@illusive/types';
import { remove_topic } from '@common/utils/clean_util';
import { VIBES_AXES } from '@components/VibesRadar';

const DAY_MS = 86_400_000;

const REWIND_START_OVERRIDES: Record<number, Date> = {
	2026: new Date(2026, 0, 26)
};

export const month_labels = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const weekday_labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface RankedTrack {
	track: Track;
	plays: number;
	minutes: number;
	first_played: Date;
}

export interface RankedArtist {
	name: string;
	plays: number;
	minutes: number;
	artwork?: Artwork;
	top_track: Track;
}

export interface RankedAlbum {
	name: string;
	artist: string;
	plays: number;
	minutes: number;
	artwork?: Artwork;
}

export interface RankedLabel {
	label: string;
	plays: number;
	share: number;
}

export interface DatedPlay {
	track: Track;
	date: Date;
}

export interface Obsession {
	track: Track;
	date: Date;
	plays: number;
}

export interface BusiestDay {
	date: Date;
	plays: number;
	minutes: number;
}

export interface SoundProfile {
	coverage: number;
	genres: RankedLabel[];
	moods: RankedLabel[];
	tempo?: number;
	/** Play-weighted averages of each vibe score */
	vibes: TrackAnalysisData;
	most_energetic?: RankedTrack;
}

export interface Personality {
	title: string;
	description: string;
	traits: string[];
}

export interface RewindStats {
	year: number;
	total_plays: number;
	total_minutes: number;
	unique_tracks: number;
	unique_artists: number;
	unique_albums: number;
	new_tracks: number;
	top_tracks: RankedTrack[];
	top_artists: RankedArtist[];
	top_albums: RankedAlbum[];
	month_minutes: number[];
	hour_plays: number[];
	weekday_plays: number[];
	/** Plays per day of the year, index 0 = Jan 1 */
	day_plays: number[];
	days_elapsed: number;
	days_active: number;
	longest_streak: { days: number; start?: Date; end?: Date };
	busiest_day?: BusiestDay;
	obsession?: Obsession;
	first_play?: DatedPlay;
	latest_play?: DatedPlay;
	top_artist_share: number;
	top_ten_share: number;
	weekend_share: number;
	night_share: number;
	morning_share: number;
	sound?: SoundProfile;
	personality: Personality;
	artworks: Artwork[];
}

function is_artwork(artwork: Artwork | null | undefined): artwork is Artwork {
	return artwork !== undefined && artwork !== null && artwork !== '';
}

function day_of_year(date: Date, year_start: Date) {
	const local_midnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
	return Math.round((local_midnight.getTime() - year_start.getTime()) / DAY_MS);
}

function artist_key(artist: NamedUUID) {
	return remove_topic(artist.name ?? '').trim().toLowerCase();
}

function rank_labels(counts: Map<string, number>, total: number, limit: number): RankedLabel[] {
	return Array.from(counts.entries())
		.sort((a, b) => b[1] - a[1])
		.slice(0, limit)
		.map(([label, plays]) => ({ label, plays, share: total > 0 ? plays / total : 0 }));
}

function title_case(value: string) {
	return value.replace(/\b\w/g, c => c.toUpperCase());
}

function build_sound_profile(ranked_tracks: RankedTrack[], total_plays: number): SoundProfile | undefined {
	const genre_counts = new Map<string, number>();
	const mood_counts = new Map<string, number>();
	const vibe_sums = new Map(VIBES_AXES.map(({ key }) => [key, { sum: 0, weight: 0 }]));
	let tempo_sum = 0;
	let tempo_weight = 0;
	let analysed_plays = 0;
	let genre_plays = 0;
	let mood_plays = 0;
	let most_energetic: RankedTrack | undefined;

	for (const ranked of ranked_tracks) {
		const analysis: TrackAnalysisData | undefined = ranked.track.analysis;
		if (!analysis) continue;
		analysed_plays += ranked.plays;
		const genre = analysis.genre?.trim();
		if (genre) {
			const key = title_case(genre.toLowerCase());
			genre_counts.set(key, (genre_counts.get(key) ?? 0) + ranked.plays);
			genre_plays += ranked.plays;
		}
		const mood = analysis.mood?.trim();
		if (mood) {
			const key = title_case(mood.toLowerCase());
			mood_counts.set(key, (mood_counts.get(key) ?? 0) + ranked.plays);
			mood_plays += ranked.plays;
		}
		if (analysis.tempo !== undefined && analysis.tempo > 0) {
			tempo_sum += analysis.tempo * ranked.plays;
			tempo_weight += ranked.plays;
		}
		for (const [key, entry] of vibe_sums) {
			const value = analysis[key];
			if (value === undefined || !Number.isFinite(value)) continue;
			entry.sum += value * ranked.plays;
			entry.weight += ranked.plays;
		}
		if (ranked.plays >= 3 && analysis.energy !== undefined && (!most_energetic || analysis.energy > (most_energetic.track.analysis?.energy ?? 0))) most_energetic = ranked;
	}

	const coverage = total_plays > 0 ? analysed_plays / total_plays : 0;
	if (analysed_plays < 20 || coverage < 0.15) return undefined;

	const vibes: TrackAnalysisData = {};
	for (const [key, entry] of vibe_sums) {
		if (entry.weight > 0) vibes[key] = entry.sum / entry.weight;
	}
	return {
		coverage,
		genres: rank_labels(genre_counts, genre_plays, 5),
		moods: rank_labels(mood_counts, mood_plays, 3),
		tempo: tempo_weight > 0 ? tempo_sum / tempo_weight : undefined,
		vibes,
		most_energetic
	};
}

function build_personality(stats: Omit<RewindStats, 'personality'>): Personality {
	const plays_per_track = stats.total_plays / Math.max(1, stats.unique_tracks);
	const daily_rate = stats.days_active / Math.max(1, stats.days_elapsed);
	const pct = (value: number) => `${Math.round(value * 100)}%`;
	const top_artist = stats.top_artists[0]?.name ?? 'One artist';
	const candidates: (Personality & { score: number; trait: string })[] = [
		{
			title: 'Devotee',
			trait: 'Repeat listener',
			description: `Your top 10 songs made up ${pct(stats.top_ten_share)} of your plays.`,
			traits: [],
			score: Math.min(1, stats.top_ten_share / 0.45) * 0.9 + Math.min(1, plays_per_track / 12) * 0.3
		},
		{
			title: 'Explorer',
			trait: 'Wide variety',
			description: `You played ${format_count(stats.unique_tracks)} different songs this year.`,
			traits: [],
			score: Math.min(1, stats.unique_tracks / Math.max(1, stats.total_plays) / 0.55) * 0.85 + Math.min(1, stats.new_tracks / 150) * 0.35
		},
		{
			title: 'Night Owl',
			trait: 'Late nights',
			description: `${pct(stats.night_share)} of your plays were between 10 PM and 4 AM.`,
			traits: [],
			score: Math.min(1, stats.night_share / 0.32) * 0.95
		},
		{
			title: 'Early Riser',
			trait: 'Mornings',
			description: `${pct(stats.morning_share)} of your plays were between 5 and 10 AM.`,
			traits: [],
			score: Math.min(1, stats.morning_share / 0.3) * 0.9
		},
		{
			title: 'Everyday Listener',
			trait: 'Daily listener',
			description: `You listened on ${format_count(stats.days_active)} of ${format_count(stats.days_elapsed)} days this year.`,
			traits: [],
			score: Math.min(1, daily_rate / 0.85) * 0.75 + Math.min(1, stats.longest_streak.days / 60) * 0.3
		},
		{
			title: 'Weekender',
			trait: 'Weekends',
			description: `${pct(stats.weekend_share)} of your plays were on weekends.`,
			traits: [],
			score: Math.min(1, stats.weekend_share / 0.42) * 0.85
		},
		{
			title: 'Superfan',
			trait: `${top_artist} fan`,
			description: `${top_artist} made up ${pct(stats.top_artist_share)} of your listening time.`,
			traits: [],
			score: Math.min(1, stats.top_artist_share / 0.3) * 0.95
		}
	];
	candidates.sort((a, b) => b.score - a.score);
	const [winner, ...rest] = candidates;
	return { title: winner.title, description: winner.description, traits: [winner.trait, ...rest.slice(0, 2).map(c => c.trait)] };
}

export function get_rewind_stats(year: number): RewindStats {
	const year_start = new Date(year, 0, 1);
	const year_end = new Date(year + 1, 0, 1);
	const rewind_start = REWIND_START_OVERRIDES[year] ?? year_start;
	const start_day = day_of_year(rewind_start, year_start);
	const days_in_year = Math.round((year_end.getTime() - year_start.getTime()) / DAY_MS);
	const now = new Date();
	const days_elapsed = Math.max(0, (now < year_end ? Math.min(days_in_year, day_of_year(now, year_start) + 1) : days_in_year) - start_day);

	const tracks_by_uid = new Map(GLOBALS.global_var.sql_tracks.map(track => [track.uid, track]));
	const plays = SQLTrackPlays.all_track_plays_sync({ date_start: rewind_start, date_end: year_end });

	const track_plays = new Map<string, { plays: number; first_played: number }>();
	const month_minutes = new Array<number>(12).fill(0);
	const hour_plays = new Array<number>(24).fill(0);
	const weekday_plays = new Array<number>(7).fill(0);
	const day_plays = new Array<number>(days_in_year).fill(0);
	const day_minutes = new Array<number>(days_in_year).fill(0);
	const track_day_plays = new Map<string, number>();
	let first_play: DatedPlay | undefined;
	let latest_play: DatedPlay | undefined;
	let total_plays = 0;

	for (const play of plays) {
		const track = tracks_by_uid.get(play.track_uid);
		if (!track) continue;
		const date = new Date(play.created_at);
		const time = date.getTime();
		if (Number.isNaN(time)) continue;
		const day = day_of_year(date, year_start);
		if (day < start_day || day >= days_in_year) continue;

		const minutes = (track.duration || 0) / 60;
		total_plays++;
		const entry = track_plays.get(track.uid);
		if (entry) {
			entry.plays++;
			if (time < entry.first_played) entry.first_played = time;
		} else track_plays.set(track.uid, { plays: 1, first_played: time });

		month_minutes[date.getMonth()] += minutes;
		hour_plays[date.getHours()]++;
		weekday_plays[date.getDay()]++;
		day_plays[day]++;
		day_minutes[day] += minutes;
		const track_day_key = `${track.uid}|${day}`;
		track_day_plays.set(track_day_key, (track_day_plays.get(track_day_key) ?? 0) + 1);

		if (!first_play || time < first_play.date.getTime()) first_play = { track, date };
		if (!latest_play || time > latest_play.date.getTime()) latest_play = { track, date };
	}

	const ranked_tracks: RankedTrack[] = Array.from(track_plays.entries())
		.map(([uid, entry]) => {
			const track = tracks_by_uid.get(uid)!;
			return { track, plays: entry.plays, minutes: ((track.duration || 0) * entry.plays) / 60, first_played: new Date(entry.first_played) };
		})
		.sort((a, b) => b.plays - a.plays || b.minutes - a.minutes);

	const artist_map = new Map<string, RankedArtist & { artist: NamedUUID }>();
	const album_map = new Map<string, RankedAlbum>();
	let total_minutes = 0;
	let new_tracks = 0;
	for (const ranked of ranked_tracks) {
		total_minutes += ranked.minutes;
		const added = ranked.track.meta?.added_date ? new Date(ranked.track.meta.added_date) : undefined;
		if (added && added >= rewind_start && added < year_end) new_tracks++;

		const seen_artists = new Set<string>();
		for (const artist of ranked.track.artists ?? []) {
			const key = artist_key(artist);
			if (key === '' || seen_artists.has(key)) continue;
			seen_artists.add(key);
			const previous = artist_map.get(key);
			if (previous) {
				previous.plays += ranked.plays;
				previous.minutes += ranked.minutes;
			} else artist_map.set(key, { name: remove_topic(artist.name).trim(), artist, plays: ranked.plays, minutes: ranked.minutes, top_track: ranked.track });
		}

		const album_name = ranked.track.album?.name?.trim();
		if (album_name) {
			const primary_artist = remove_topic(ranked.track.artists?.[0]?.name ?? '').trim();
			const key = `${album_name.toLowerCase()}|${primary_artist.toLowerCase()}`;
			const previous = album_map.get(key);
			if (previous) {
				previous.plays += ranked.plays;
				previous.minutes += ranked.minutes;
				if (!is_artwork(previous.artwork)) previous.artwork = ranked.track.playback?.artwork;
			} else album_map.set(key, { name: album_name, artist: primary_artist, plays: ranked.plays, minutes: ranked.minutes, artwork: ranked.track.playback?.artwork });
		}
	}

	const top_artists: RankedArtist[] = Array.from(artist_map.values())
		.sort((a, b) => b.minutes - a.minutes || b.plays - a.plays)
		.slice(0, 10)
		.map(({ artist, ...ranked }) => {
			const artist_artwork = SQLArtists.artwork_for(artist);
			return { ...ranked, artwork: is_artwork(artist_artwork) ? artist_artwork : ranked.top_track.playback?.artwork };
		});
	const top_albums = Array.from(album_map.values())
		.filter(album => album.plays > 1)
		.sort((a, b) => b.minutes - a.minutes || b.plays - a.plays)
		.slice(0, 6);

	let days_active = 0;
	let longest_streak: RewindStats['longest_streak'] = { days: 0 };
	let streak_start = -1;
	for (let day = 0; day <= days_in_year; day++) {
		const listened = day < days_in_year && day_plays[day] > 0;
		if (listened) {
			days_active++;
			if (streak_start === -1) streak_start = day;
			continue;
		}
		if (streak_start === -1) continue;
		const length = day - streak_start;
		if (length > longest_streak.days) {
			longest_streak = { days: length, start: new Date(year, 0, 1 + streak_start), end: new Date(year, 0, day) };
		}
		streak_start = -1;
	}

	let busiest_day: BusiestDay | undefined;
	for (let day = 0; day < days_in_year; day++) {
		if (day_plays[day] === 0) continue;
		if (!busiest_day || day_minutes[day] > busiest_day.minutes) busiest_day = { date: new Date(year, 0, 1 + day), plays: day_plays[day], minutes: day_minutes[day] };
	}

	let obsession: Obsession | undefined;
	for (const [key, count] of track_day_plays) {
		if (obsession && count <= obsession.plays) continue;
		const [uid, day] = key.split('|');
		obsession = { track: tracks_by_uid.get(uid)!, date: new Date(year, 0, 1 + Number(day)), plays: count };
	}
	if (obsession && obsession.plays < 3) obsession = undefined;

	const safe_total = Math.max(1, total_plays);
	const top_ten_share = ranked_tracks.slice(0, 10).reduce((sum, r) => sum + r.plays, 0) / safe_total;
	const weekend_share = (weekday_plays[0] + weekday_plays[6]) / safe_total;
	const night_share = [22, 23, 0, 1, 2, 3].reduce((sum, h) => sum + hour_plays[h], 0) / safe_total;
	const morning_share = [5, 6, 7, 8, 9].reduce((sum, h) => sum + hour_plays[h], 0) / safe_total;

	const artworks = ranked_tracks
		.map(ranked => ranked.track.playback?.artwork)
		.filter(is_artwork)
		.filter(artwork => typeof artwork !== 'number')
		.slice(0, 30);

	const partial: Omit<RewindStats, 'personality'> = {
		year,
		total_plays,
		total_minutes,
		unique_tracks: ranked_tracks.length,
		unique_artists: artist_map.size,
		unique_albums: album_map.size,
		new_tracks,
		top_tracks: ranked_tracks.slice(0, 10),
		top_artists,
		top_albums,
		month_minutes,
		hour_plays,
		weekday_plays,
		day_plays,
		days_elapsed,
		days_active,
		longest_streak,
		busiest_day,
		obsession,
		first_play,
		latest_play,
		top_artist_share: top_artists[0] ? top_artists[0].minutes / Math.max(1, total_minutes) : 0,
		top_ten_share,
		weekend_share,
		night_share,
		morning_share,
		sound: build_sound_profile(ranked_tracks, total_plays),
		artworks
	};
	return { ...partial, personality: build_personality(partial) };
}

const stats_cache = new Map<number, { stats: RewindStats; computed_at: number }>();
const STATS_CACHE_MS = 5 * 60_000;

export function cached_rewind_stats(year: number): RewindStats {
	const cached = stats_cache.get(year);
	if (cached && Date.now() - cached.computed_at < STATS_CACHE_MS) return cached.stats;
	const stats = get_rewind_stats(year);
	stats_cache.set(year, { stats, computed_at: Date.now() });
	return stats;
}

export function peek_rewind_stats(year: number): RewindStats | undefined {
	return stats_cache.get(year)?.stats;
}

/** Rewind opens Nov 28 and stays available for a month */
export function rewind_window_open(now = new Date()) {
	const opens = new Date(now.getFullYear(), 10, 28);
	const closes = new Date(now.getFullYear(), 11, 28, 23, 59, 59);
	return now >= opens && now <= closes;
}

export function format_count(value: number) {
	return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(Math.round(value));
}

export function format_hour(hour: number) {
	const suffix = hour < 12 ? 'AM' : 'PM';
	const display = hour % 12 === 0 ? 12 : hour % 12;
	return `${display} ${suffix}`;
}

export function format_short_date(date: Date) {
	return date.toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
}
