import IImage from '@components/IImage';
import usePTheme from '@hooks/usePTheme';
import { Constants } from '@illusive/constants';
import { artist_string } from '@illusive/illusive_utils';
import type { Prefs } from '@illusive/prefs';
import type { Artwork } from '@illusive/types';
import { format_count, type RewindStats } from '@utils/rewind_stats';
import { LinearGradient } from 'expo-linear-gradient';
import type { Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { artwork_color_uri, type RewindPalette } from './palette';
import { Reveal } from './RewindPrimitives';

interface RewindShareCardProps {
	stats: RewindStats;
	palette: RewindPalette;
	width: number;
	ref?: Ref<View>;
}

/** Width / height of the card */
export const SHARE_CARD_RATIO = 0.6;

const FAN = [
	{ x: -0.36, y: 0.1, rotate: -14, scale: 0.78 },
	{ x: 0.36, y: 0.1, rotate: 14, scale: 0.78 },
	{ x: -0.2, y: -0.04, rotate: -7, scale: 0.9 },
	{ x: 0.2, y: -0.04, rotate: 7, scale: 0.9 }
];

function unique_artworks(artworks: (Artwork | undefined | null)[], limit: number) {
	const seen = new Set<string>();
	const result: Artwork[] = [];
	for (const artwork of artworks) {
		const key = artwork_color_uri(artwork);
		if (!artwork || !key || seen.has(key)) continue;
		seen.add(key);
		result.push(artwork);
		if (result.length === limit) break;
	}
	return result;
}

function ArtworkBackdrop(props: { artworks: Artwork[]; width: number }) {
	const columns = 4;
	const size = props.width / columns;
	const tiles = props.artworks.length > 0 ? Array.from({ length: columns * 7 }, (_, index) => props.artworks[index % props.artworks.length]) : [];
	return (
		<View style={[StyleSheet.absoluteFill, { flexDirection: 'row', flexWrap: 'wrap', opacity: 0.22, transform: [{ rotate: '-8deg' }, { scale: 1.35 }] }]}>
			{tiles.map((artwork, index) => (
				<IImage key={index} source={artwork} style={{ width: size, height: size }} resizeMode="cover" />
			))}
		</View>
	);
}

function Collage(props: { stats: RewindStats; width: number; ring: string }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const top_artist = props.stats.top_artists[0];
	const covers = unique_artworks(props.stats.top_tracks.map(ranked => ranked.track.playback?.artwork), FAN.length);
	const height = props.width * 0.52;
	const hero = height * 0.78;
	const cover = height * 0.56;

	return (
		<View style={{ height, alignItems: 'center', justifyContent: 'center' }}>
			{covers.map((artwork, index) => {
				const fan = FAN[index];
				const size = cover * fan.scale;
				return (
					<View
						key={index}
						style={[
							styles.cover,
							{
								position: 'absolute',
								width: size,
								height: size,
								left: props.width / 2 + fan.x * props.width - size / 2,
								top: height / 2 + fan.y * height - size / 2,
								transform: [{ rotate: `${fan.rotate}deg` }]
							}
						]}
					>
						<IImage source={artwork} style={{ width: size, height: size, borderRadius: 8 }} resizeMode="cover" />
					</View>
				);
			})}
			{top_artist ? (
				<View style={[styles.hero_ring, { width: hero + 8, height: hero + 8, borderRadius: (hero + 8) / 2, borderColor: props.ring }]}>
					<IImage source={top_artist.artwork ?? top_artist.top_track.playback?.artwork} style={{ width: hero, height: hero, borderRadius: hero / 2 }} resizeMode="cover" />
					<View style={[styles.hero_badge, { backgroundColor: props.ring }]}>
						<Text style={styles.hero_badge_text}>#1</Text>
					</View>
				</View>
			) : null}
		</View>
	);
}

function RankList(props: { label: string; items: { key: string; artwork?: Artwork | null; title: string; subtitle: string }[]; round?: boolean; size: number }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	return (
		<View style={styles.column}>
			<Text style={styles.label}>{props.label}</Text>
			{props.items.map((item, index) => (
				<View key={item.key} style={styles.rank_row}>
					<Text style={[styles.rank, index === 0 && { color: colors.text }]}>{index + 1}</Text>
					<IImage source={item.artwork} style={{ width: props.size, height: props.size, borderRadius: props.round ? props.size / 2 : 5 }} resizeMode="cover" />
					<View style={{ flex: 1, minWidth: 0 }}>
						<Text style={styles.rank_title} numberOfLines={1}>
							{item.title}
						</Text>
						<Text style={styles.rank_sub} numberOfLines={1}>
							{item.subtitle}
						</Text>
					</View>
				</View>
			))}
		</View>
	);
}

function Chip(props: { label: string; value: string }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	return (
		<View style={styles.chip}>
			<Text style={styles.chip_value} numberOfLines={1} adjustsFontSizeToFit>
				{props.value}
			</Text>
			<Text style={styles.chip_label} numberOfLines={1}>
				{props.label}
			</Text>
		</View>
	);
}

export default function RewindShareCard(props: RewindShareCardProps) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const { stats, palette } = props;
	const top_artist = stats.top_artists[0];
	const inner_width = props.width - 32;
	const thumb = Math.round(props.width * 0.085);

	return (
		<View ref={props.ref} collapsable={false} style={[styles.card, { width: props.width, height: props.width / SHARE_CARD_RATIO }]}>
			<ArtworkBackdrop artworks={stats.artworks} width={props.width} />
			<LinearGradient colors={[palette.primary + 'aa', palette.background + 'dd', colors.background]} locations={[0, 0.45, 0.85]} style={StyleSheet.absoluteFill} />

			<View style={styles.brand_row}>
				<IImage source={Constants.icon_transparent_index} style={{ width: 22, height: 22 }} resizeMode="contain" />
				<Text style={styles.brand_text}>Illusi Rewind</Text>
				<Text style={[styles.year, { color: palette.primary }]}>{stats.year}</Text>
			</View>

			<Reveal delay={200} from="scale">
				<Collage stats={stats} width={inner_width} ring={palette.primary} />
			</Reveal>

			<Reveal delay={320} style={{ alignItems: 'center' }}>
				<Text style={styles.label}>Top artist</Text>
				<Text style={styles.artist_name} numberOfLines={1} adjustsFontSizeToFit>
					{top_artist?.name ?? '—'}
				</Text>
			</Reveal>

			<Reveal delay={420} style={styles.columns}>
				<RankList
					label="Top artists"
					round
					size={thumb}
					items={stats.top_artists.slice(0, 5).map(artist => ({ key: artist.name, artwork: artist.artwork ?? artist.top_track.playback?.artwork, title: artist.name, subtitle: `${format_count(artist.minutes)} min` }))}
				/>
				<RankList
					label="Top songs"
					size={thumb}
					items={stats.top_tracks.slice(0, 5).map(ranked => ({ key: ranked.track.uid, artwork: ranked.track.playback?.artwork, title: ranked.track.title, subtitle: artist_string(ranked.track) }))}
				/>
			</Reveal>

			<Reveal delay={520} style={styles.chips}>
				<Chip label="minutes" value={format_count(stats.total_minutes)} />
				<Chip label={stats.sound?.genres[0] ? 'top genre' : 'day streak'} value={stats.sound?.genres[0]?.label ?? String(stats.longest_streak.days)} />
				<Chip label="style" value={stats.personality.title} />
			</Reveal>
		</View>
	);
}

const theme_styles = (colors: Prefs.Theme['colors']) =>
	StyleSheet.create({
		card: { backgroundColor: colors.background, borderRadius: 20, borderWidth: 0.5, borderColor: colors.line, padding: 16, overflow: 'hidden', justifyContent: 'space-between' },
		brand_row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
		brand_text: { color: colors.text, fontSize: 17, fontWeight: 'bold', flex: 1 },
		year: { fontSize: 17, fontWeight: '900', fontVariant: ['tabular-nums'] },
		cover: { borderRadius: 8, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
		hero_ring: { borderWidth: 3, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 12 },
		hero_badge: { position: 'absolute', bottom: 2, right: 6, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
		hero_badge_text: { color: '#fff', fontSize: 13, fontWeight: '900' },
		label: { color: colors.subtext, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 4 },
		artist_name: { color: colors.text, fontSize: 26, fontWeight: '900', textAlign: 'center' },
		columns: { flexDirection: 'row', gap: 12 },
		column: { flex: 1, minWidth: 0, gap: 6 },
		rank_row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
		rank: { color: colors.subtext, fontSize: 13, fontWeight: '800', width: 10, fontVariant: ['tabular-nums'] },
		rank_title: { color: colors.text, fontSize: 13, fontWeight: '700' },
		rank_sub: { color: colors.subtext, fontSize: 11 },
		chips: { flexDirection: 'row', gap: 8 },
		chip: { flex: 1, backgroundColor: colors.text + '12', borderRadius: 12, borderWidth: 0.5, borderColor: colors.text + '1a', paddingVertical: 8, paddingHorizontal: 6, alignItems: 'center' },
		chip_value: { color: colors.text, fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] },
		chip_label: { color: colors.subtext, fontSize: 11, marginTop: 1 }
	});
