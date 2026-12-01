import IImage from '@components/IImage';
import VibesRadar, { vibe_axes } from '@components/VibesRadar';
import { Ionicons } from '@expo/vector-icons';
import usePTheme from '@hooks/usePTheme';
import { Constants } from '@illusive/constants';
import { artist_string } from '@illusive/illusive_utils';
import type { Prefs } from '@illusive/prefs';
import type { Artwork } from '@illusive/types';
import { format_count, format_hour, format_short_date, month_labels, weekday_labels, type RewindStats } from '@utils/rewind_stats';
import { useEffect, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { HourClock, MonthChart, ProgressRing, ShareBars, WeekdayBars, YearHeatmap } from './RewindCharts';
import { Body, CountUp, Heading, Highlight, Reveal, StatTile, TextTile, theme_styles as primitive_styles, useEntrance, useSlide, useSpringEntrance } from './RewindPrimitives';

export interface SlideLayout {
	width: number;
	height: number;
	top_inset: number;
	bottom_inset: number;
}

interface SlideProps {
	stats: RewindStats;
	layout: SlideLayout;
}

export const SLIDE_PADDING = 20;

export function SlideBody(props: { children: ReactNode; layout: SlideLayout; center?: boolean; gap?: number }) {
	return (
		<View
			style={{
				width: props.layout.width,
				height: props.layout.height,
				paddingTop: props.layout.top_inset + 56,
				paddingBottom: props.layout.bottom_inset + 28,
				paddingHorizontal: SLIDE_PADDING,
				justifyContent: 'center',
				alignItems: props.center ? 'center' : 'stretch',
				gap: props.gap ?? 14
			}}
		>
			{props.children}
		</View>
	);
}

function MosaicColumn(props: { artworks: Artwork[]; size: number; direction: 1 | -1; duration: number; left: number }) {
	const { armed } = useSlide();
	const offset = useSharedValue(0);
	const column_height = props.artworks.length * (props.size + 10);

	useEffect(() => {
		if (armed) offset.value = withRepeat(withTiming(1, { duration: props.duration, easing: Easing.linear }), -1, false);
		else {
			cancelAnimation(offset);
			offset.value = 0;
		}
	}, [armed]);

	const animated_style = useAnimatedStyle(() => ({
		transform: [{ translateY: props.direction === 1 ? -offset.value * column_height : (offset.value - 1) * column_height }]
	}));

	return (
		<Animated.View style={[{ position: 'absolute', left: props.left, top: 0, gap: 10 }, animated_style]}>
			{[...props.artworks, ...props.artworks].map((artwork, index) => (
				<IImage key={index} source={artwork} style={{ width: props.size, height: props.size, borderRadius: 10 }} resizeMode="cover" />
			))}
		</Animated.View>
	);
}

function ArtworkMosaic(props: { artworks: Artwork[]; width: number; height: number }) {
	const { colors } = usePTheme();
	const source = props.artworks.length > 0 ? props.artworks : [Constants.icon_transparent_index];
	const size = (props.width - 40) / 3;
	const per_column = Math.max(4, Math.ceil(props.height / (size + 10)) + 1);
	const columns = [0, 1, 2].map(column => Array.from({ length: per_column }, (_, i) => source[(column * 5 + i * 3) % source.length]));
	const fade = useEntrance(0, 1000);
	const fade_style = useAnimatedStyle(() => ({ opacity: fade.value * 0.4 }));

	return (
		<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fade_style]}>
			{columns.map((artworks, column) => (
				<MosaicColumn key={column} artworks={artworks} size={size} direction={column % 2 === 0 ? 1 : -1} duration={42000 + column * 6000} left={10 + column * (size + 10)} />
			))}
			<View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background + '99' }]} />
		</Animated.View>
	);
}

function SwipeHint() {
	const { colors } = usePTheme();
	const bounce = useSharedValue(0);
	useEffect(() => {
		bounce.value = withRepeat(withSequence(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 800, easing: Easing.inOut(Easing.quad) })), -1, false);
	}, []);
	const animated_style = useAnimatedStyle(() => ({ transform: [{ translateY: -bounce.value * 6 }] }));
	return (
		<Animated.View style={[{ alignItems: 'center' }, animated_style]}>
			<Ionicons name="chevron-up" size={24} color={colors.primary} />
			<Text style={{ color: colors.subtext, fontSize: 14 }}>Swipe up</Text>
		</Animated.View>
	);
}

export function IntroSlide(props: SlideProps) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	return (
		<View style={{ width: props.layout.width, height: props.layout.height }}>
			<ArtworkMosaic artworks={props.stats.artworks} width={props.layout.width} height={props.layout.height} />
			<SlideBody layout={props.layout} center gap={6}>
				<Reveal from="scale">
					<IImage source={Constants.icon_transparent_index} style={{ width: 64, height: 64 }} resizeMode="contain" />
				</Reveal>
				<Reveal delay={120}>
					<Text style={styles.intro_title}>{`Rewind ${props.stats.year}`}</Text>
				</Reveal>
				<Body delay={300} align="center">
					{`${format_count(props.stats.total_plays)} plays this year`}
				</Body>
			</SlideBody>
			<View style={[styles.hint_wrap, { bottom: props.layout.bottom_inset + 24 }]}>
				<SwipeHint />
			</View>
		</View>
	);
}

export function MinutesSlide(props: SlideProps) {
	const { colors } = usePTheme();
	const base = primitive_styles(colors);
	const { stats } = props;
	const days = stats.total_minutes / 60 / 24;
	return (
		<SlideBody layout={props.layout}>
			<Heading>Minutes Listened</Heading>
			<Reveal delay={100}>
				<CountUp value={stats.total_minutes} delay={150} duration={1600} style={[base.hero_number, { textAlign: 'left' }]} />
			</Reveal>
			<Body delay={300}>
				{days >= 1 ? `That's about ${days.toFixed(1)} days of music.` : `That's about ${Math.round(stats.total_minutes / 60)} hours of music.`}
			</Body>
			<View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
				<StatTile label="Plays" value={stats.total_plays} delay={500} />
				<StatTile label="Songs" value={stats.unique_tracks} delay={580} />
				<StatTile label="Artists" value={stats.unique_artists} delay={660} />
			</View>
			{stats.new_tracks > 0 ? (
				<Body delay={800}>
					<Highlight>{format_count(stats.new_tracks)}</Highlight>
					{' songs were added to your library this year.'}
				</Body>
			) : null}
		</SlideBody>
	);
}

export function JourneySlide(props: SlideProps) {
	const { colors } = usePTheme();
	const base = primitive_styles(colors);
	const { stats } = props;
	const peak = stats.month_minutes.indexOf(Math.max(...stats.month_minutes));
	return (
		<SlideBody layout={props.layout}>
			<Heading>Listening by Month</Heading>
			<Body>
				<Highlight>{month_labels[peak]}</Highlight>
				{` was your biggest month with ${format_count(stats.month_minutes[peak])} minutes.`}
			</Body>
			<Reveal delay={150} from="fade">
				<MonthChart values={stats.month_minutes} width={props.layout.width - SLIDE_PADDING * 2} height={200} />
			</Reveal>
			{stats.busiest_day ? (
				<Reveal delay={900} style={base.section_card}>
					<Text style={base.card_label}>Biggest day</Text>
					<Text style={base.card_title}>{stats.busiest_day.date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</Text>
					<Text style={base.card_sub}>{`${format_count(stats.busiest_day.minutes)} minutes · ${format_count(stats.busiest_day.plays)} plays`}</Text>
				</Reveal>
			) : null}
		</SlideBody>
	);
}

export function ClockSlide(props: SlideProps) {
	const { stats } = props;
	const peak_hour = stats.hour_plays.indexOf(Math.max(...stats.hour_plays));
	const peak_weekday = stats.weekday_plays.indexOf(Math.max(...stats.weekday_plays));
	const clock_size = Math.min(props.layout.width - 80, props.layout.height * 0.34);
	return (
		<SlideBody layout={props.layout}>
			<Heading>Listening by Hour</Heading>
			<Body>
				{'You listened most around '}
				<Highlight>{format_hour(peak_hour)}</Highlight>
				{', and '}
				<Highlight>{new Date(2024, 0, 7 + peak_weekday).toLocaleDateString(undefined, { weekday: 'long' })}</Highlight>
				{' was your most active day.'}
			</Body>
			<Reveal delay={150} from="scale" style={{ alignItems: 'center', marginVertical: 6 }}>
				<HourClock values={stats.hour_plays} size={clock_size} />
			</Reveal>
			<Reveal delay={250} from="fade">
				<WeekdayBars values={stats.weekday_plays} labels={weekday_labels} height={60} />
			</Reveal>
		</SlideBody>
	);
}

export function StreakSlide(props: SlideProps) {
	const { colors } = usePTheme();
	const base = primitive_styles(colors);
	const { stats } = props;
	const streak = stats.longest_streak;
	return (
		<SlideBody layout={props.layout}>
			<Heading>Longest Streak</Heading>
			<Reveal delay={100} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
				<CountUp value={streak.days} delay={150} duration={1200} style={[base.hero_number, { textAlign: 'left' }]} />
				<Text style={base.hero_unit}>{streak.days === 1 ? 'day' : 'days'}</Text>
			</Reveal>
			{streak.start && streak.end ? <Body delay={300}>{`${format_short_date(streak.start)} to ${format_short_date(streak.end)}, listening every day.`}</Body> : null}
			<Reveal delay={200} from="fade" style={{ alignItems: 'center', marginVertical: 6 }}>
				<YearHeatmap day_plays={stats.day_plays} year={stats.year} width={props.layout.width - SLIDE_PADDING * 2} />
			</Reveal>
			<View style={{ flexDirection: 'row', gap: 10 }}>
				<StatTile label="Days listened" value={stats.days_active} delay={700} />
				<StatTile label="Of the year" value={Math.round((stats.days_active / Math.max(1, stats.days_elapsed)) * 100)} suffix="%" delay={780} />
			</View>
		</SlideBody>
	);
}

export function TopArtistSlide(props: SlideProps) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const artist = props.stats.top_artists[0];
	const ring_progress = useEntrance(400, 1400);
	const pop = useSpringEntrance(100);
	const pop_style = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value * 1.5), transform: [{ scale: interpolate(pop.value, [0, 1], [0.85, 1]) }] }));
	if (!artist) return null;
	const size = Math.min(props.layout.width * 0.56, props.layout.height * 0.28);
	const ring_size = size + 20;
	const share = props.stats.top_artist_share;

	return (
		<SlideBody layout={props.layout} center gap={12}>
			<Heading align="center">Top Artist</Heading>
			<View style={{ width: ring_size, height: ring_size, alignItems: 'center', justifyContent: 'center', marginVertical: 8 }}>
				<ProgressRing progress={ring_progress} scale={Math.max(0.03, Math.min(1, share))} size={ring_size} stroke={3} />
				<Animated.View style={pop_style}>
					<IImage source={artist.artwork} style={{ width: size, height: size, borderRadius: size / 2 }} resizeMode="cover" />
				</Animated.View>
			</View>
			<Reveal delay={250}>
				<Text style={styles.spotlight_title} numberOfLines={2} adjustsFontSizeToFit>
					{artist.name}
				</Text>
			</Reveal>
			<View style={{ flexDirection: 'row', gap: 10 }}>
				<StatTile label="Minutes" value={artist.minutes} delay={450} />
				<StatTile label="Plays" value={artist.plays} delay={530} />
				<StatTile label="Of your time" value={Math.max(1, Math.round(share * 100))} suffix="%" delay={610} />
			</View>
			<Body delay={750} align="center">
				{'Most played: '}
				<Highlight>{artist.top_track.title}</Highlight>
			</Body>
		</SlideBody>
	);
}

function RankRow(props: { rank: number; artwork?: Artwork; title: string; subtitle: string; value: string; delay: number; round?: boolean; compact?: boolean }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const art = props.compact ? 44 : 52;
	return (
		<Reveal delay={props.delay} from="right" style={styles.rank_row}>
			<Text style={[styles.rank_number, props.rank === 1 && { color: colors.primary }]}>{props.rank}</Text>
			<IImage source={props.artwork} style={{ width: art, height: art, borderRadius: props.round ? art / 2 : 5 }} resizeMode="cover" />
			<View style={{ flex: 1, minWidth: 0 }}>
				<Text style={styles.rank_title} numberOfLines={1}>
					{props.title}
				</Text>
				<Text style={styles.rank_subtitle} numberOfLines={1}>
					{props.subtitle}
				</Text>
			</View>
			<Text style={styles.rank_value}>{props.value}</Text>
		</Reveal>
	);
}

export function TopArtistsSlide(props: SlideProps) {
	return (
		<SlideBody layout={props.layout} gap={12}>
			<Heading>Top Artists</Heading>
			<View style={{ gap: 12, marginTop: 4 }}>
				{props.stats.top_artists.slice(0, 6).map((artist, index) => (
					<RankRow key={artist.name} rank={index + 1} artwork={artist.artwork} title={artist.name} subtitle={`${format_count(artist.plays)} plays`} value={`${format_count(artist.minutes)} min`} delay={150 + index * 80} round />
				))}
			</View>
		</SlideBody>
	);
}

export function TopSongSlide(props: SlideProps) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const base = primitive_styles(colors);
	const top = props.stats.top_tracks[0];
	const pop = useSpringEntrance(100);
	const pop_style = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value * 1.5), transform: [{ scale: interpolate(pop.value, [0, 1], [0.88, 1]) }] }));
	if (!top) return null;
	const size = Math.min(props.layout.width * 0.66, props.layout.height * 0.34);

	return (
		<SlideBody layout={props.layout} center gap={10}>
			<Heading align="center">Top Song</Heading>
			<Animated.View style={[styles.cover_shadow, { marginVertical: 10 }, pop_style]}>
				<IImage source={top.track.playback?.artwork} style={{ width: size, height: size, borderRadius: 10 }} resizeMode="cover" />
			</Animated.View>
			<Reveal delay={250} style={{ alignItems: 'center' }}>
				<Text style={styles.spotlight_title} numberOfLines={2} adjustsFontSizeToFit>
					{top.track.title}
				</Text>
				<Text style={styles.spotlight_subtitle} numberOfLines={1}>
					{artist_string(top.track)}
				</Text>
			</Reveal>
			<Reveal delay={400} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
				<CountUp value={top.plays} delay={450} duration={1200} style={[base.hero_number, { fontSize: 44 }]} />
				<Text style={base.hero_unit}>plays</Text>
			</Reveal>
			<Body delay={600} align="center">
				{`First played on ${format_short_date(top.first_played)}.`}
			</Body>
		</SlideBody>
	);
}

export function TopSongsSlide(props: SlideProps) {
	const available = props.layout.height - props.layout.top_inset - props.layout.bottom_inset - 180;
	const compact = available / 10 < 62;
	const count = Math.max(5, Math.min(10, Math.floor(available / (compact ? 54 : 64))));
	return (
		<SlideBody layout={props.layout} gap={10}>
			<Heading>Top Songs</Heading>
			<View style={{ gap: compact ? 8 : 12, marginTop: 4 }}>
				{props.stats.top_tracks.slice(0, count).map((ranked, index) => (
					<RankRow key={ranked.track.uid} rank={index + 1} artwork={ranked.track.playback?.artwork} title={ranked.track.title} subtitle={artist_string(ranked.track)} value={format_count(ranked.plays)} delay={120 + index * 60} compact={compact} />
				))}
			</View>
		</SlideBody>
	);
}

export function TopAlbumsSlide(props: SlideProps) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const size = (props.layout.width - SLIDE_PADDING * 2 - 14) / 2;
	return (
		<SlideBody layout={props.layout} gap={14}>
			<Heading>Top Albums</Heading>
			<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
				{props.stats.top_albums.slice(0, 4).map((album, index) => (
					<Reveal key={`${album.name}${album.artist}`} delay={150 + index * 100} from="scale" style={{ width: size }}>
						<IImage source={album.artwork} style={{ width: size, height: size, borderRadius: 10 }} resizeMode="cover" />
						<Text style={[styles.rank_title, { marginTop: 6 }]} numberOfLines={1}>
							{`${index + 1}. ${album.name}`}
						</Text>
						<Text style={styles.rank_subtitle} numberOfLines={1}>
							{`${album.artist} · ${format_count(album.minutes)} min`}
						</Text>
					</Reveal>
				))}
			</View>
		</SlideBody>
	);
}

export function GenresSlide(props: SlideProps) {
	const sound = props.stats.sound;
	if (!sound) return null;
	const top_genre = sound.genres[0];
	return (
		<SlideBody layout={props.layout}>
			<Heading>Top Genres</Heading>
			{top_genre ? (
				<Body>
					<Highlight>{top_genre.label}</Highlight>
					{` made up ${Math.round(top_genre.share * 100)}% of your analyzed plays.`}
				</Body>
			) : null}
			{sound.genres.length > 0 ? (
				<Reveal delay={100} from="fade" style={{ marginTop: 6 }}>
					<ShareBars items={sound.genres.map(g => ({ label: g.label, share: g.share }))} />
				</Reveal>
			) : null}
			<View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
				{sound.tempo !== undefined ? <StatTile label="Average BPM" value={sound.tempo} delay={700} /> : null}
				{sound.moods[0] ? <TextTile label="Top mood" value={sound.moods[0].label} delay={780} /> : null}
			</View>
		</SlideBody>
	);
}

export function VibesSlide(props: SlideProps) {
	const { colors } = usePTheme();
	const base = primitive_styles(colors);
	const sound = props.stats.sound;
	if (!sound) return null;
	const size = Math.min(props.layout.width - SLIDE_PADDING * 2, 320);
	return (
		<SlideBody layout={props.layout} gap={12}>
			<Heading>Vibes</Heading>
			<Body>{`Averaged across the ${Math.round(sound.coverage * 100)}% of your plays that have been analyzed.`}</Body>
			{vibe_axes(sound.vibes).length >= 3 ? (
				<Reveal delay={150} from="scale" style={{ alignItems: 'center' }}>
					<VibesRadar analysis={sound.vibes} color={colors.primary} line_color={colors.text + '1a'} label_color={colors.subtext} value_color={colors.text} size={size} />
				</Reveal>
			) : null}
			{sound.most_energetic ? (
				<Reveal delay={500} style={[base.section_card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
					<IImage source={sound.most_energetic.track.playback?.artwork} style={{ width: 48, height: 48, borderRadius: 5 }} resizeMode="cover" />
					<View style={{ flex: 1, minWidth: 0 }}>
						<Text style={base.card_label}>Highest energy favorite</Text>
						<Text style={base.card_title} numberOfLines={1}>
							{sound.most_energetic.track.title}
						</Text>
					</View>
				</Reveal>
			) : null}
		</SlideBody>
	);
}

function HighlightCard(props: { label: string; artwork?: Artwork; title: string; subtitle: string; delay: number }) {
	const { colors } = usePTheme();
	const base = primitive_styles(colors);
	return (
		<Reveal delay={props.delay} style={[base.section_card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
			<IImage source={props.artwork} style={{ width: 56, height: 56, borderRadius: 5 }} resizeMode="cover" />
			<View style={{ flex: 1, minWidth: 0 }}>
				<Text style={base.card_label}>{props.label}</Text>
				<Text style={base.card_title} numberOfLines={1}>
					{props.title}
				</Text>
				<Text style={base.card_sub} numberOfLines={1}>
					{props.subtitle}
				</Text>
			</View>
		</Reveal>
	);
}

export function HighlightsSlide(props: SlideProps) {
	const { stats } = props;
	return (
		<SlideBody layout={props.layout} gap={12}>
			<Heading>Highlights</Heading>
			<View style={{ gap: 10, marginTop: 4 }}>
				{stats.first_play ? (
					<HighlightCard
						label="First song of the year"
						artwork={stats.first_play.track.playback?.artwork}
						title={stats.first_play.track.title}
						subtitle={`${artist_string(stats.first_play.track)} · ${stats.first_play.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
						delay={150}
					/>
				) : null}
				{stats.obsession ? (
					<HighlightCard label="Most plays in one day" artwork={stats.obsession.track.playback?.artwork} title={stats.obsession.track.title} subtitle={`${stats.obsession.plays} plays on ${format_short_date(stats.obsession.date)}`} delay={250} />
				) : null}
				{stats.top_tracks[1] ? (
					<HighlightCard label="Runner-up song" artwork={stats.top_tracks[1].track.playback?.artwork} title={stats.top_tracks[1].track.title} subtitle={`${artist_string(stats.top_tracks[1].track)} · ${format_count(stats.top_tracks[1].plays)} plays`} delay={350} />
				) : null}
				{stats.latest_play ? (
					<HighlightCard
						label="Most recent play"
						artwork={stats.latest_play.track.playback?.artwork}
						title={stats.latest_play.track.title}
						subtitle={`${artist_string(stats.latest_play.track)} · ${stats.latest_play.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`}
						delay={450}
					/>
				) : null}
			</View>
		</SlideBody>
	);
}

const personality_icons: Record<string, ComponentProps<typeof Ionicons>['name']> = {
	'Devotee': 'heart',
	'Explorer': 'compass',
	'Night Owl': 'moon',
	'Early Riser': 'sunny',
	'Everyday Listener': 'calendar',
	'Weekender': 'cafe',
	'Superfan': 'star'
};

export function PersonalitySlide(props: SlideProps) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const base = primitive_styles(colors);
	const { personality } = props.stats;
	return (
		<SlideBody layout={props.layout} center gap={12}>
			<Heading align="center">Listening Style</Heading>
			<Reveal delay={150} from="scale" style={{ marginVertical: 12 }}>
				<Ionicons name={personality_icons[personality.title] ?? 'musical-notes'} size={72} color={colors.primary} />
			</Reveal>
			<Reveal delay={250}>
				<Text style={styles.spotlight_title}>{personality.title}</Text>
			</Reveal>
			<Body delay={350} align="center">
				{personality.description}
			</Body>
			<View style={styles.trait_row}>
				{personality.traits.map((trait, index) => (
					<Reveal key={trait} delay={500 + index * 80} style={base.button}>
						<Text style={base.button_text} numberOfLines={1}>
							{trait}
						</Text>
					</Reveal>
				))}
			</View>
		</SlideBody>
	);
}

const theme_styles = (colors: Prefs.Theme['colors']) =>
	StyleSheet.create({
		intro_title: { color: colors.text, fontSize: 40, fontWeight: 'bold', textAlign: 'center' },
		hint_wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
		spotlight_title: { color: colors.text, fontSize: 28, fontWeight: 'bold', textAlign: 'center' },
		spotlight_subtitle: { color: colors.subtext, fontSize: 16, textAlign: 'center', marginTop: 2 },
		cover_shadow: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
		rank_row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
		rank_number: { width: 24, color: colors.subtext, fontSize: 16, fontWeight: 'bold', textAlign: 'center' },
		rank_title: { color: colors.text, fontSize: 16, fontWeight: 'bold' },
		rank_subtitle: { color: colors.subtext, fontSize: 14, marginTop: 1 },
		rank_value: { color: colors.subtext, fontSize: 14 },
		trait_row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 }
	});
