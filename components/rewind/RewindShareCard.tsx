import IImage from '@components/IImage';
import usePTheme from '@hooks/usePTheme';
import { Constants } from '@illusive/constants';
import { artist_string } from '@illusive/illusive_utils';
import type { Prefs } from '@illusive/prefs';
import { format_count, type RewindStats } from '@utils/rewind_stats';
import { LinearGradient } from 'expo-linear-gradient';
import type { Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { RewindPalette } from './palette';

interface RewindShareCardProps {
	stats: RewindStats;
	palette: RewindPalette;
	width: number;
	ref?: Ref<View>;
}

export default function RewindShareCard(props: RewindShareCardProps) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const { stats } = props;
	const top_artist = stats.top_artists[0];
	const top_track = stats.top_tracks[0];
	const hero_size = props.width * 0.32;

	return (
		<View ref={props.ref} collapsable={false} style={[styles.card, { width: props.width }]}>
			<LinearGradient colors={[props.palette.primary, props.palette.background, colors.background]} locations={[0, 0.4, 0.8]} style={[StyleSheet.absoluteFill, { opacity: 0.6 }]} />

			<View style={styles.brand_row}>
				<IImage source={Constants.icon_transparent_index} style={{ width: 22, height: 22 }} resizeMode="contain" />
				<Text style={styles.brand_text}>{`Illusi Rewind ${stats.year}`}</Text>
			</View>

			<View style={styles.hero_row}>
				{top_artist ? <IImage source={top_artist.artwork} style={{ width: hero_size, height: hero_size, borderRadius: hero_size / 2 }} resizeMode="cover" /> : null}
				<View style={{ flex: 1, minWidth: 0 }}>
					<Text style={styles.label}>Minutes listened</Text>
					<Text style={styles.hero_value} numberOfLines={1} adjustsFontSizeToFit>
						{format_count(stats.total_minutes)}
					</Text>
					<Text style={styles.label}>Listening style</Text>
					<Text style={styles.value} numberOfLines={1}>
						{stats.personality.title}
					</Text>
				</View>
			</View>

			<View style={styles.columns}>
				<View style={styles.column}>
					<Text style={styles.label}>Top artists</Text>
					{stats.top_artists.slice(0, 5).map((artist, index) => (
						<Text key={artist.name} style={styles.list_item} numberOfLines={1}>
							<Text style={styles.list_rank}>{`${index + 1}  `}</Text>
							{artist.name}
						</Text>
					))}
				</View>
				<View style={styles.column}>
					<Text style={styles.label}>Top songs</Text>
					{stats.top_tracks.slice(0, 5).map((ranked, index) => (
						<Text key={ranked.track.uid} style={styles.list_item} numberOfLines={1}>
							<Text style={styles.list_rank}>{`${index + 1}  `}</Text>
							{ranked.track.title}
						</Text>
					))}
				</View>
			</View>

			<View style={styles.footer}>
				<View style={styles.column}>
					<Text style={styles.label}>Top song</Text>
					<Text style={styles.value} numberOfLines={1}>
						{top_track?.track.title ?? '—'}
					</Text>
					<Text style={styles.sub} numberOfLines={1}>
						{top_track ? artist_string(top_track.track) : ''}
					</Text>
				</View>
				<View style={styles.column}>
					<Text style={styles.label}>{stats.sound?.genres[0] ? 'Top genre' : 'Longest streak'}</Text>
					<Text style={styles.value} numberOfLines={1}>
						{stats.sound?.genres[0]?.label ?? `${stats.longest_streak.days} days`}
					</Text>
					<Text style={styles.sub} numberOfLines={1}>
						{`${format_count(stats.total_plays)} plays`}
					</Text>
				</View>
			</View>
		</View>
	);
}

const theme_styles = (colors: Prefs.Theme['colors']) =>
	StyleSheet.create({
		card: { backgroundColor: colors.background, borderRadius: 16, borderWidth: 0.5, borderColor: colors.line, padding: 18, overflow: 'hidden', gap: 16 },
		brand_row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
		brand_text: { color: colors.text, fontSize: 17, fontWeight: 'bold' },
		hero_row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
		label: { color: colors.subtext, fontSize: 13, marginBottom: 2 },
		hero_value: { color: colors.text, fontSize: 36, fontWeight: 'bold', marginBottom: 6, fontVariant: ['tabular-nums'] },
		value: { color: colors.text, fontSize: 16, fontWeight: 'bold' },
		sub: { color: colors.subtext, fontSize: 13 },
		columns: { flexDirection: 'row', gap: 14 },
		column: { flex: 1, minWidth: 0, gap: 3 },
		list_item: { color: colors.text, fontSize: 14, fontWeight: '600' },
		list_rank: { color: colors.subtext },
		footer: { flexDirection: 'row', gap: 14, borderTopWidth: 0.5, borderTopColor: colors.line, paddingTop: 14 }
	});
