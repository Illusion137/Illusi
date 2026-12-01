import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Text, TouchableOpacity, ActivityIndicator, Easing } from 'react-native';
import type { Prefs } from '@illusive/prefs';
import { GLOBALS } from '@illusive/globals';
import { artist_string, track_exists } from '@illusive/illusive_utils';
import { Ionicons } from '@expo/vector-icons';
import IImage from '@components/IImage';
import usePTheme from '@hooks/usePTheme';
import useDimensions from '@hooks/useDimensions';
import useIllusiAccount from '@hooks/useIllusiAccount';
import TextTicker from 'react-native-text-ticker';
import { SQLTracks } from '@illusive/sql/sql_tracks';
import { Illusi } from '@origin/illusi/illusi';
import { IllusiViews } from '@illusive/illusi_views';
import { illusive_track_to_track_player_track, setup_track_player } from '@illusive/track_player_service';
import EverythingPlayer, { Event, State, useProgress, useTrackPlayerEvents } from 'react-native-everything-player';
import type { Track } from '@illusive/types';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import Animated, {
	useSharedValue,
	useAnimatedStyle,
	withSpring,
	withTiming,
	interpolate,
	cancelAnimation,
	Extrapolation
} from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { catch_log, generror } from '@common/utils/error_util';

const SWIPE_THRESHOLD = 100;
const SNIPPET_SECONDS = 30;
const SOUNDTRACK_LIMIT = 100;

// Skipped picks stay hidden for the rest of the session; the soundtrack only changes once a day
const skipped_ids = new Set<string>();

type LoadState = 'LOADING' | 'READY' | 'ERROR';

async function fetch_picks(): Promise<Track[] | 'ERROR'> {
	const result = await Illusi.User.soundtrack(SOUNDTRACK_LIMIT);
	if (Illusi.is_error(result)) {
		console.warn(generror('Failed to get Samples soundtrack', 'MEDIUM', { result }));
		return 'ERROR';
	}
	return result.items
		.filter(item => item.reason === 'for_you' && !skipped_ids.has(item.track.id))
		.map(item => IllusiViews.track(item.track))
		.filter(track => !track_exists(track, GLOBALS.global_var.sql_tracks));
}

function snippet_start(track: Track) {
	return track.duration > SNIPPET_SECONDS * 2 ? track.duration * 0.3 : 0;
}

function CenteredMessage(props: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; body: string; action: string; on_action: () => void }) {
	const { colors } = usePTheme();
	return (
		<View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 }}>
			<Ionicons name={props.icon} size={80} color={colors.primary} />
			<Text style={{ color: colors.text, fontSize: 22, fontWeight: '700', marginTop: 20, textAlign: 'center' }}>{props.title}</Text>
			<Text style={{ color: colors.subtext, fontSize: 15, marginTop: 12, textAlign: 'center', lineHeight: 22 }}>{props.body}</Text>
			<TouchableOpacity onPress={props.on_action} style={{ marginTop: 28, backgroundColor: colors.primary, paddingHorizontal: 28, paddingVertical: 12, borderRadius: 10 }}>
				<Text style={{ color: colors.background, fontSize: 16, fontWeight: '600' }}>{props.action}</Text>
			</TouchableOpacity>
			<TouchableOpacity onPress={() => router.back()} style={{ marginTop: 12, paddingHorizontal: 28, paddingVertical: 10 }}>
				<Text style={{ color: colors.subtext, fontSize: 14 }}>Go Back</Text>
			</TouchableOpacity>
		</View>
	);
}

function SnippetProgress(props: { track: Track; active: boolean }) {
	const { colors } = usePTheme();
	const { position } = useProgress(250);
	const start = snippet_start(props.track);
	const ratio = props.active ? Math.min(Math.max((position - start) / SNIPPET_SECONDS, 0), 1) : 0;

	useEffect(() => {
		if (props.active && position >= start + SNIPPET_SECONDS) EverythingPlayer.pause();
	}, [position, props.active, start]);

	return (
		<View style={{ height: 3, borderRadius: 2, backgroundColor: colors.subtext + '33', marginTop: 14, overflow: 'hidden' }}>
			<View style={{ height: '100%', width: `${ratio * 100}%`, backgroundColor: colors.primary }} />
		</View>
	);
}

export default function ExtraSamplesScreen() {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const { width: screen_width } = useDimensions();
	const { logged_in } = useIllusiAccount();

	const [picks, set_picks] = useState<Track[]>([]);
	const [current_index, set_current_index] = useState(0);
	const [load_state, set_load_state] = useState<LoadState>('LOADING');
	const [preview_state, set_preview_state] = useState<State>(State.None);
	const [preview_uid, set_preview_uid] = useState<string | null>(null);

	const is_swiping = useRef(false);
	const play_generation = useRef(0);

	const translate_x = useSharedValue(0);
	const translate_y = useSharedValue(0);

	const card_style = useAnimatedStyle(() => {
		const rotate = interpolate(translate_x.value, [-screen_width / 2, screen_width / 2], [-8, 8], Extrapolation.CLAMP);
		return {
			transform: [
				{ translateX: translate_x.value },
				{ translateY: translate_y.value },
				{ rotate: `${rotate}deg` }
			]
		};
	});

	const add_overlay_style = useAnimatedStyle(() => ({
		opacity: interpolate(translate_x.value, [0, SWIPE_THRESHOLD], [0, 0.45], Extrapolation.CLAMP)
	}));

	const skip_overlay_style = useAnimatedStyle(() => ({
		opacity: interpolate(translate_x.value, [-SWIPE_THRESHOLD, 0], [0.45, 0], Extrapolation.CLAMP)
	}));

	const swipe = useRef<(direction: 'add' | 'skip') => Promise<void>>(null!);

	const swipe_gesture = usePanGesture({
		activeOffsetX: [-10, 10],
		failOffsetY: [-15, 15],
		runOnJS: true,
		onUpdate: (e) => {
			if (is_swiping.current) return;
			translate_x.value = e.translationX;
			translate_y.value = e.translationY;
		},
		onDeactivate: (e) => {
			if (is_swiping.current) return;
			if (e.translationX > SWIPE_THRESHOLD) swipe.current?.('add').catch(catch_log);
			else if (e.translationX < -SWIPE_THRESHOLD) swipe.current?.('skip').catch(catch_log);
			else {
				translate_x.value = withSpring(0, { damping: 20, stiffness: 200 });
				translate_y.value = withSpring(0, { damping: 20, stiffness: 200 });
			}
		}
	});

	useEffect(() => {
		if (logged_in) load_picks().catch(catch_log);
	}, [logged_in]);

	useEffect(() => {
		return () => {
			play_generation.current++;
			GLOBALS.global_var.kill_audioplayer?.();
			EverythingPlayer.reset();
		};
	}, []);

	const current_track = picks[current_index] as Track | undefined;

	useEffect(() => {
		if (current_track === undefined) return;
		play_snippet(current_track).catch(catch_log);
	}, [current_track?.uid]);

	useTrackPlayerEvents([Event.PlaybackState], (event) => {
		set_preview_state(event.state);
	});

	async function load_picks() {
		set_load_state('LOADING');
		set_picks([]);
		set_current_index(0);
		const result = await fetch_picks();
		if (result === 'ERROR') {
			set_load_state('ERROR');
			return;
		}
		set_picks(result);
		set_load_state('READY');
	}

	async function play_snippet(track: Track) {
		const generation = ++play_generation.current;
		set_preview_uid(null);
		GLOBALS.global_var.kill_audioplayer();
		if (!await setup_track_player() || generation !== play_generation.current) return;
		EverythingPlayer.reset();
		EverythingPlayer.add(illusive_track_to_track_player_track(track));
		await EverythingPlayer.skip(0, snippet_start(track));
		if (generation !== play_generation.current) return;
		EverythingPlayer.play();
		set_preview_uid(track.uid);
	}

	function toggle_preview(track: Track) {
		if (preview_uid !== track.uid) {
			play_snippet(track).catch(catch_log);
			return;
		}
		if (preview_state === State.Playing) {
			EverythingPlayer.pause();
			return;
		}
		const { position } = EverythingPlayer.getProgress();
		if (position >= snippet_start(track) + SNIPPET_SECONDS) EverythingPlayer.seekTo(snippet_start(track));
		EverythingPlayer.play();
	}

	async function animate_card_off(direction: 1 | -1): Promise<void> {
		cancelAnimation(translate_x);
		cancelAnimation(translate_y);
		translate_x.value = withTiming(direction * screen_width * 1.5, { duration: 220 });
		return new Promise(resolve => setTimeout(resolve, 225));
	}

	async function do_swipe(direction: 'add' | 'skip') {
		if (is_swiping.current || current_track === undefined) return;
		is_swiping.current = true;
		const track = current_track;

		await animate_card_off(direction === 'add' ? 1 : -1);

		if (direction === 'add') {
			const inserted = await SQLTracks.insert_track(track);
			if (inserted) {
				Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(catch_log);
				GLOBALS.global_var.bottom_alert(`Added "${track.title}"`, 'GOOD');
			}
		} else {
			skipped_ids.add(track.uid);
		}

		translate_x.value = 0;
		translate_y.value = 0;
		set_current_index(index => index + 1);
		is_swiping.current = false;
	}

	swipe.current = do_swipe;

	if (!logged_in) {
		return (
			<View style={{ backgroundColor: colors.background, flex: 1 }}>
				<CenteredMessage
					icon="person-circle-outline"
					title="Sign in for Samples"
					body="Samples picks new music for you from your Illusi listening history."
					action="Sign In"
					on_action={() => router.navigate('/extras/login')}
				/>
			</View>
		);
	}

	if (load_state === 'LOADING') {
		return (
			<View style={{ backgroundColor: colors.background, flex: 1, justifyContent: 'center', alignItems: 'center' }}>
				<ActivityIndicator size="large" color={colors.primary} />
				<Text style={{ color: colors.subtext, marginTop: 16, fontSize: 14 }}>Finding music for you…</Text>
			</View>
		);
	}

	if (load_state === 'ERROR') {
		return (
			<View style={{ backgroundColor: colors.background, flex: 1 }}>
				<CenteredMessage icon="cloud-offline-outline" title="Couldn't reach Illusi" body="Check your connection and try again." action="Retry" on_action={load_picks} />
			</View>
		);
	}

	if (current_track === undefined) {
		return (
			<View style={{ backgroundColor: colors.background, flex: 1 }}>
				<CenteredMessage
					icon="color-wand-outline"
					title="You're all caught up"
					body="New picks show up as you listen. Check back tomorrow for a fresh batch."
					action="Refresh"
					on_action={load_picks}
				/>
			</View>
		);
	}

	const next_track = picks[current_index + 1] as Track | undefined;
	const is_active_preview = preview_uid === current_track.uid;
	const is_playing_preview = is_active_preview && preview_state === State.Playing;
	const is_buffering = !is_active_preview || preview_state === State.Buffering || preview_state === State.Loading;

	return (
		<View style={{ backgroundColor: colors.background, flex: 1 }}>
			<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#22aa44' }, add_overlay_style]} />
			<Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#cc2222' }, skip_overlay_style]} />

			<Text style={styles.counter}>{`${current_index + 1} / ${picks.length}`}</Text>

			<View style={{ flex: 1, paddingTop: 12 }}>
				{next_track && (
					<View
						style={{ position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center', transform: [{ scale: 0.90 }], opacity: 0.25 }}
						pointerEvents="none"
					>
						<View style={styles.card_inner}>
							<IImage
								source={next_track.artwork_url}
								width={screen_width - 60}
								style={{ borderRadius: 16, height: screen_width - 60, maxWidth: screen_width - 60 }}
							/>
						</View>
					</View>
				)}

				<GestureDetector gesture={swipe_gesture}>
					<Animated.View style={[card_style, { alignItems: 'center' }]}>
						<View style={styles.card_inner}>
							<View style={styles.artwork_shadow}>
								<IImage
									source={current_track.artwork_url}
									width={screen_width - 60}
									style={{ borderRadius: 16, height: screen_width - 60, maxWidth: screen_width - 60 }}
								/>
							</View>
							<View style={{ paddingHorizontal: 8, paddingTop: 16 }}>
								<TextTicker
									style={{ color: colors.text, fontSize: 22, fontWeight: '800' }}
									scroll={false}
									duration={12000}
									bounce={false}
									easing={Easing.linear}
								>
									{current_track.title}
								</TextTicker>
								<Text numberOfLines={1} style={{ color: colors.subtext, fontSize: 15, marginTop: 3 }}>
									{artist_string(current_track)}
								</Text>
								{current_track.album?.name
									? <Text numberOfLines={1} style={{ color: colors.subtext, fontSize: 13, marginTop: 2, opacity: 0.8 }}>{current_track.album.name}</Text>
									: null}
								<SnippetProgress track={current_track} active={is_active_preview} />
							</View>
						</View>
					</Animated.View>
				</GestureDetector>
			</View>

			<View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 24, paddingBottom: 48, paddingTop: 12 }}>
				<TouchableOpacity onPress={async () => await do_swipe('skip')}>
					<Ionicons name="close-circle" size={60} color={colors.red} />
				</TouchableOpacity>

				<TouchableOpacity onPress={() => toggle_preview(current_track)} style={styles.preview_btn}>
					{is_buffering && !is_playing_preview
						? <ActivityIndicator size="large" color={colors.primary} />
						: <Ionicons name={is_playing_preview ? 'pause-circle' : 'play-circle'} size={60} color={colors.primary} />}
				</TouchableOpacity>

				<TouchableOpacity onPress={async () => await do_swipe('add')}>
					<Ionicons name="heart-circle" size={60} color={colors.green} />
				</TouchableOpacity>
			</View>
		</View>
	);
}

const theme_styles = (colors: Prefs.Theme['colors']) => StyleSheet.create({
	card_inner: {
		width: '100%',
		paddingHorizontal: 30
	},
	artwork_shadow: {
		borderRadius: 16,
		shadowColor: '#000',
		shadowOffset: { width: 0, height: 6 },
		shadowOpacity: 0.25,
		shadowRadius: 10,
		elevation: 6
	},
	counter: {
		color: colors.subtext,
		fontSize: 13,
		textAlign: 'center',
		marginTop: 12
	},
	preview_btn: {
		width: 60,
		height: 60,
		justifyContent: 'center',
		alignItems: 'center'
	}
});
