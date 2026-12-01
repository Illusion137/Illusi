import { catch_log } from '@common/utils/error_util';
import type { Artwork } from '@illusive/types';
import { useEffect, useState } from 'react';
import ImageColors from 'react-native-image-colors';

export interface RewindPalette {
	primary: string;
	background: string;
}

const palette_cache = new Map<string, RewindPalette>();

export function artwork_color_uri(artwork: Artwork | undefined | null): string | undefined {
	if (typeof artwork === 'string') return artwork.startsWith('//') ? `https:${artwork}` : artwork;
	if (artwork && typeof artwork === 'object') return artwork.uri;
	return undefined;
}

async function extract_palette(uri: string): Promise<RewindPalette | undefined> {
	const cached = palette_cache.get(uri);
	if (cached) return cached;
	try {
		const result = await ImageColors.getColors(uri, { cache: true, key: uri, quality: 'low' });
		const palette = result.platform === 'ios'
			? { primary: result.primary, background: result.background }
			: result.platform === 'android'
				? { primary: result.vibrant ?? result.dominant, background: result.darkMuted ?? result.average }
				: undefined;
		if (palette) palette_cache.set(uri, palette);
		return palette;
	} catch {
		return undefined;
	}
}

/** One palette per source; missing or failed sources use the fallback */
export function useRewindPalettes(sources: (string | undefined)[], fallback: RewindPalette): RewindPalette[] {
	const key = sources.join('\n');
	const [palettes, set_palettes] = useState<(RewindPalette | undefined)[]>(() => sources.map(source => (source ? palette_cache.get(source) : undefined)));

	useEffect(() => {
		let cancelled = false;
		Promise.all(sources.map(source => (source ? extract_palette(source) : Promise.resolve(undefined))))
			.then((resolved) => {
				if (!cancelled) set_palettes(resolved);
			})
			.catch(catch_log);
		return () => {
			cancelled = true;
		};
	}, [key]);

	return sources.map((_, index) => palettes[index] ?? fallback);
}
