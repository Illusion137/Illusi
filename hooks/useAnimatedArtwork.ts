import { peek_track_animated_artwork, subscribe_track_animated_artwork, type ResolvedAnimatedArtwork } from '@illusive/animated_artwork';
import type { Track } from '@illusive/types';
import { useEffect, useState } from 'react';

export default function useAnimatedArtwork(track: Track | undefined, enabled = true): ResolvedAnimatedArtwork | null {
	const [artwork, set_artwork] = useState<ResolvedAnimatedArtwork | null>(() => (
		enabled && track !== undefined ? (peek_track_animated_artwork(track) ?? null) : null
	));

	useEffect(() => {
		if (!enabled || track === undefined) {
			set_artwork(null);
			return;
		}
		set_artwork(peek_track_animated_artwork(track) ?? null);
		return subscribe_track_animated_artwork(track, (next) => {
			set_artwork(next);
		});
	}, [enabled, track?.uid, track?.illusi_id, track?.album?.uri]);

	return artwork;
}
