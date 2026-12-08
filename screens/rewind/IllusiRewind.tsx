import IImage from '@components/IImage';
import { artwork_color_uri, useRewindPalettes, type RewindPalette } from '@components/rewind/palette';
import RewindBackground from '@components/rewind/RewindBackground';
import { Body, Heading, Reveal, SlideContext, theme_styles as primitive_styles } from '@components/rewind/RewindPrimitives';
import RewindShareCard, { SHARE_CARD_RATIO } from '@components/rewind/RewindShareCard';
import { ClockSlide, GenresSlide, HighlightsSlide, IntroSlide, JourneySlide, MinutesSlide, PersonalitySlide, SlideBody, StreakSlide, TopAlbumsSlide, TopArtistSlide, TopArtistsSlide, TopSongSlide, TopSongsSlide, VibesSlide, type SlideLayout } from '@components/rewind/RewindSlides';
import { IoniconsTouchableOpacity } from '@components/TouchableIconOpacity';
import { catch_log } from '@common/utils/error_util';
import { Ionicons } from '@expo/vector-icons';
import useDimensions from '@hooks/useDimensions';
import usePTheme from '@hooks/usePTheme';
import { track_color_source } from '@hooks/useTrackColors';
import { Constants } from '@illusive/constants';
import type { Prefs } from '@illusive/prefs';
import { fs } from '@native/fs/fs';
import { makeImageFromView } from '@shopify/react-native-skia';
import { cached_rewind_stats, peek_rewind_stats, type RewindStats } from '@utils/rewind_stats';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { interpolate, scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

interface SlideDefinition {
	key: string;
	color_source?: string;
	render: (layout: SlideLayout, palette: RewindPalette) => ReactNode;
}

function build_slides(stats: RewindStats, recap: SlideDefinition['render']): SlideDefinition[] {
	const top_track = stats.top_tracks[0]?.track;
	const top_artist = stats.top_artists[0];
	const slides: (SlideDefinition | false)[] = [
		{ key: 'intro', color_source: track_color_source(top_track), render: layout => <IntroSlide stats={stats} layout={layout} /> },
		{ key: 'minutes', color_source: track_color_source(stats.top_tracks[2]?.track), render: layout => <MinutesSlide stats={stats} layout={layout} /> },
		{ key: 'journey', color_source: track_color_source(stats.top_tracks[3]?.track), render: layout => <JourneySlide stats={stats} layout={layout} /> },
		{ key: 'clock', color_source: track_color_source(stats.top_tracks[4]?.track), render: layout => <ClockSlide stats={stats} layout={layout} /> },
		stats.days_active > 1 && { key: 'streak', color_source: track_color_source(stats.top_tracks[5]?.track), render: layout => <StreakSlide stats={stats} layout={layout} /> },
		top_artist !== undefined && { key: 'top-artist', color_source: artwork_color_uri(top_artist.artwork) ?? track_color_source(top_artist.top_track), render: layout => <TopArtistSlide stats={stats} layout={layout} /> },
		stats.top_artists.length > 2 && { key: 'top-artists', color_source: artwork_color_uri(stats.top_artists[1]?.artwork), render: layout => <TopArtistsSlide stats={stats} layout={layout} /> },
		top_track !== undefined && { key: 'top-song', color_source: track_color_source(top_track), render: layout => <TopSongSlide stats={stats} layout={layout} /> },
		stats.top_tracks.length > 2 && { key: 'top-songs', color_source: track_color_source(stats.top_tracks[1]?.track), render: layout => <TopSongsSlide stats={stats} layout={layout} /> },
		stats.top_albums.length >= 2 && { key: 'top-albums', color_source: artwork_color_uri(stats.top_albums[0]?.artwork), render: layout => <TopAlbumsSlide stats={stats} layout={layout} /> },
		stats.sound !== undefined && { key: 'genres', color_source: track_color_source(stats.top_tracks[6]?.track), render: layout => <GenresSlide stats={stats} layout={layout} /> },
		stats.sound !== undefined && { key: 'vibes', color_source: track_color_source(stats.sound.most_energetic?.track ?? stats.top_tracks[7]?.track), render: layout => <VibesSlide stats={stats} layout={layout} /> },
		{ key: 'highlights', color_source: track_color_source(stats.obsession?.track ?? stats.first_play?.track), render: layout => <HighlightsSlide stats={stats} layout={layout} /> },
		{ key: 'personality', color_source: track_color_source(stats.top_tracks[8]?.track), render: layout => <PersonalitySlide stats={stats} layout={layout} /> },
		{ key: 'recap', color_source: artwork_color_uri(top_artist?.artwork) ?? track_color_source(top_track), render: recap }
	];
	return slides.filter((slide): slide is SlideDefinition => slide !== false);
}

function SlideShell(props: { index: number; active_index: number; scroll_y: SharedValue<number>; layout: SlideLayout; children: ReactNode }) {
	const page = props.layout.height;
	const animated_style = useAnimatedStyle(() => {
		const offset = props.scroll_y.value - props.index * page;
		return {
			opacity: interpolate(offset, [-page, -page * 0.4, 0, page * 0.5, page], [0, 1, 1, 0.4, 0], 'clamp'),
			transform: [{ translateY: interpolate(offset, [-page, 0, page], [-page * 0.15, 0, page * 0.3], 'clamp') }]
		};
	});
	const distance = Math.abs(props.index - props.active_index);
	return (
		<SlideContext value={{ active: distance === 0, armed: distance <= 1 }}>
			<Animated.View style={[{ width: props.layout.width, height: page }, animated_style]}>{distance <= 2 ? props.children : null}</Animated.View>
		</SlideContext>
	);
}

function PageDot(props: { index: number; scroll_y: SharedValue<number>; page_height: number; color: string }) {
	const animated_style = useAnimatedStyle(() => {
		const distance = Math.min(1, Math.abs(props.scroll_y.value / props.page_height - props.index));
		return { height: interpolate(distance, [0, 1], [16, 5]), opacity: interpolate(distance, [0, 1], [1, 0.3]) };
	});
	return <Animated.View style={[{ width: 4, borderRadius: 2, backgroundColor: props.color }, animated_style]} />;
}

function RecapSlide(props: { stats: RewindStats; palette: RewindPalette; layout: SlideLayout; on_replay: () => void }) {
	const { colors } = usePTheme();
	const base = primitive_styles(colors);
	const card_ref = useRef<View>(null);
	const [sharing, set_sharing] = useState(false);
	const card_width = Math.min(props.layout.width - 40, (props.layout.height - props.layout.top_inset - props.layout.bottom_inset - 200) * SHARE_CARD_RATIO);

	async function share() {
		if (sharing) return;
		set_sharing(true);
		try {
			const image = await makeImageFromView(card_ref);
			if (!image) return;
			const path = await fs().temp_directory(`illusi-rewind-${props.stats.year}.png`);
			const written = await fs().write_file_as_string(path, image.encodeToBase64(), { encoding: 'base64' });
			if (written !== undefined && 'error' in written) throw written.error;
			if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: `Illusi Rewind ${props.stats.year}` });
		} catch (e) {
			catch_log(e);
		} finally {
			set_sharing(false);
		}
	}

	return (
		<SlideBody layout={props.layout} center gap={16}>
			<Heading align="center">Your Year</Heading>
			<Reveal delay={100} from="scale">
				<RewindShareCard ref={card_ref} stats={props.stats} palette={props.palette} width={card_width} />
			</Reveal>
			<Reveal delay={300} style={{ flexDirection: 'row', gap: 10 }}>
				<TouchableOpacity onPress={() => { share().catch(catch_log); }} style={base.button}>
					{sharing ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="share-outline" size={16} color={colors.primary} />}
					<Text style={base.button_text}>Share</Text>
				</TouchableOpacity>
				<TouchableOpacity onPress={props.on_replay} style={base.button}>
					<Ionicons name="refresh" size={16} color={colors.primary} />
					<Text style={base.button_text}>Replay</Text>
				</TouchableOpacity>
			</Reveal>
		</SlideBody>
	);
}

function StatusView(props: { layout: SlideLayout; year: number; loading: boolean }) {
	const { colors } = usePTheme();
	return (
		<SlideContext value={{ active: true, armed: true }}>
			<SlideBody layout={props.layout} center gap={12}>
				{props.loading ? (
					<ActivityIndicator color={colors.primary} />
				) : (
					<>
						<Heading align="center">Not Enough Listening Yet</Heading>
						<Body align="center">{`Play some music and come back. Your ${props.year} Rewind fills in as you listen.`}</Body>
					</>
				)}
			</SlideBody>
		</SlideContext>
	);
}

export default function IllusiRewind() {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const { width, height } = useDimensions();
	const insets = useSafeAreaInsets();
	const year = new Date().getFullYear();
	const [stats, set_stats] = useState<RewindStats | undefined>(() => peek_rewind_stats(year));
	const [active_index, set_active_index] = useState(0);
	const scroll_y = useSharedValue(0);
	const scroll_ref = useAnimatedRef<Animated.ScrollView>();
	const layout: SlideLayout = { width, height, top_inset: insets.top, bottom_inset: insets.bottom };

	useEffect(() => {
		// Let the modal finish presenting before the synchronous stats query
		const timeout = setTimeout(() => set_stats(cached_rewind_stats(year)), 350);
		return () => clearTimeout(timeout);
	}, [year]);

	function replay() {
		scheduleOnUI(() => {
			'worklet';
			scrollTo(scroll_ref, 0, 0, true);
		});
	}

	const slides = stats && stats.total_plays > 0
		? build_slides(stats, (slide_layout, palette) => <RecapSlide stats={stats} palette={palette} layout={slide_layout} on_replay={replay} />)
		: [];
	const fallback_palette: RewindPalette = { primary: colors.primary, background: colors.primary_dark };
	const palettes = useRewindPalettes(slides.length > 0 ? slides.map(slide => slide.color_source) : [undefined], fallback_palette);

	function on_page_change(index: number) {
		set_active_index(index);
		Haptics.selectionAsync().catch(catch_log);
	}

	useAnimatedReaction(
		() => Math.round(scroll_y.value / height),
		(index, previous) => {
			if (previous !== null && index !== previous) scheduleOnRN(on_page_change, index);
		},
		[height]
	);

	const scroll_handler = useAnimatedScrollHandler((event) => {
		scroll_y.value = event.contentOffset.y;
	});

	function close() {
		if (router.canGoBack()) router.back();
	}

	return (
		<View style={styles.root}>
			<RewindBackground palettes={palettes} scroll_y={scroll_y} page_height={height} />
			{slides.length === 0 ? (
				<StatusView layout={layout} year={year} loading={stats === undefined} />
			) : (
				<Animated.ScrollView ref={scroll_ref} pagingEnabled showsVerticalScrollIndicator={false} decelerationRate="fast" onScroll={scroll_handler} scrollEventThrottle={16} bounces={false} contentInsetAdjustmentBehavior="never">
					{slides.map((slide, index) => (
						<SlideShell key={slide.key} index={index} active_index={active_index} scroll_y={scroll_y} layout={layout}>
							{slide.render(layout, palettes[index] ?? fallback_palette)}
						</SlideShell>
					))}
				</Animated.ScrollView>
			)}
			<View style={[styles.header, { top: insets.top }]} pointerEvents="box-none">
				<IoniconsTouchableOpacity on_press={close} style={styles.header_button} icon_name="chevron-down" icon_size={26} icon_color={colors.primary} icon_style={{}} hitslop={12} />
				<View style={styles.header_title_row} pointerEvents="none">
					<IImage source={Constants.icon_transparent_index} style={{ width: 22, height: 22 }} resizeMode="contain" />
					<Text style={styles.header_title}>{`Rewind ${year}`}</Text>
				</View>
				<View style={styles.header_button} />
			</View>
			{slides.length > 1 ? (
				<View style={styles.dots} pointerEvents="none">
					{slides.map((slide, index) => (
						<PageDot key={slide.key} index={index} scroll_y={scroll_y} page_height={height} color={colors.text} />
					))}
				</View>
			) : null}
		</View>
	);
}

const theme_styles = (colors: Prefs.Theme['colors']) =>
	StyleSheet.create({
		root: { flex: 1, backgroundColor: colors.background },
		header: { position: 'absolute', left: 0, right: 0, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
		header_button: { width: 42, height: 42, justifyContent: 'center', alignItems: 'center' },
		header_title_row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
		header_title: { color: colors.text, fontSize: 17, fontWeight: 'bold' },
		dots: { position: 'absolute', right: 6, top: 0, bottom: 0, justifyContent: 'center', gap: 5 }
	});
