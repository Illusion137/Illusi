import { catch_log } from '@common/utils/error_util';
import type { Track } from '@illusive/types';
import type { Lyrics } from '@illusive/lyrics';
import type { ParsedLyrics } from '@origin/illusi/types';
import { get_cached_lyrics, get_cached_translation, load_lyrics, load_translation, subscribe_lyrics_invalidated } from '@utils/lyrics_cache';
import { useEffect, useState } from 'react';
import useWordSyncedLyrics from '@hooks/useWordSyncedLyrics';

function cached_display(track: Track): Lyrics.TranslatedLyrics | null | undefined {
	return get_cached_translation(track) ?? get_cached_lyrics(track);
}

/** undefined while loading, null when the track has none; translated lines arrive in a second update */
export default function useTrackLyrics(track: Track | undefined, enabled = true): Lyrics.TranslatedLyrics | null | undefined {
	const [lyrics, set_lyrics] = useState<Lyrics.TranslatedLyrics | null | undefined>(() => (enabled && track !== undefined ? cached_display(track) : null));
	const [revision, set_revision] = useState(0);

	useEffect(() => subscribe_lyrics_invalidated((uid) => {
		if (uid === track?.uid) set_revision(r => r + 1);
	}), [track?.uid]);

	useEffect(() => {
		if (!enabled || track === undefined) {
			set_lyrics(null);
			return;
		}
		let cancelled = false;
		const show = (loaded: ParsedLyrics | null) => {
			set_lyrics(get_cached_translation(track) ?? loaded);
			if (loaded === null || get_cached_translation(track) !== undefined) return;
			load_translation(track, loaded)
				.then((translated) => {
					if (!cancelled && translated !== null) set_lyrics(translated);
				})
				.catch(catch_log);
		};
		const cached = get_cached_lyrics(track);
		if (cached !== undefined) {
			show(cached);
		} else {
			set_lyrics(undefined);
			load_lyrics(track)
				.then((loaded) => {
					if (!cancelled) show(loaded);
				})
				.catch((error: unknown) => {
					if (!cancelled) set_lyrics(null);
					catch_log(error);
				});
		}
		return () => {
			cancelled = true;
		};
	}, [enabled, track?.uid, track?.lyrics_uri, track?.sync_status, revision]);

	return useWordSyncedLyrics(track, lyrics);
}
