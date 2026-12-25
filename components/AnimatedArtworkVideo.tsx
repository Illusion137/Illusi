import type { ResolvedAnimatedArtworkFile } from '@illusive/animated_artwork';
import { Canvas, Group, Image, useVideo } from '@shopify/react-native-skia';
import { memo, useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import EverythingPlayer, { State } from 'react-native-everything-player';
import { useAnimatedReaction, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

interface AnimatedArtworkVideoProps {
	file: ResolvedAnimatedArtworkFile;
	style?: StyleProp<ViewStyle>;
	// Plays in step with the track (seeking and pausing with it, like a music video) instead of looping on its own
	sync?: boolean;
	// 'contain' letterboxes on black, for artwork that isn't the slot's shape
	fit?: 'cover' | 'contain';
}

// How often a synced video is checked against the player, and how far it may drift before it's seeked back
const SYNC_INTERVAL_MS = 250;
const MAX_DRIFT_MS = 300;

function player_playing(): boolean {
	try {
		return EverythingPlayer.getPlaybackState().state === State.Playing;
	} catch {
		return false;
	}
}

// Follows the player: paused while it is, and seeked to its position whenever the video drifts off it
function useSyncToPlayer(enabled: boolean, paused: SharedValue<boolean>, seek: SharedValue<number | null>, current_time: SharedValue<number>) {
	useEffect(() => {
		if (!enabled) return;
		const tick = () => {
			const playing = player_playing();
			if (paused.value === playing) paused.value = !playing;
			let position_ms: number;
			try {
				position_ms = EverythingPlayer.getProgress().position * 1000;
			} catch {
				return;
			}
			if (Math.abs(current_time.value - position_ms) > MAX_DRIFT_MS) seek.value = position_ms;
		};
		tick();
		const timer = setInterval(tick, SYNC_INTERVAL_MS);
		return () => clearInterval(timer);
	}, [enabled, paused, seek, current_time]);
}

const ArtworkCanvas = memo(function ArtworkCanvas({ uri, width, height, sync, fit }: { uri: string; width: number; height: number; sync: boolean; fit: 'cover' | 'contain' }) {
	const paused = useSharedValue(sync && !player_playing());
	const seek = useSharedValue<number | null>(null);
	const { currentFrame, currentTime } = useVideo(uri, { looping: !sync, volume: 0, paused, seek });
	useSyncToPlayer(sync, paused, seek, currentTime);
	const opacity = useSharedValue(0);
	useAnimatedReaction(
		() => currentFrame.value !== null,
		(has_frame, had_frame) => {
			if (has_frame && !had_frame) opacity.value = withTiming(1, { duration: 240 });
		}
	);

	return (
		<Canvas style={StyleSheet.absoluteFill}>
			<Group opacity={opacity}>
				<Image image={currentFrame} x={0} y={0} width={width} height={height} fit={fit} />
			</Group>
		</Canvas>
	);
});

const AnimatedArtworkVideo = memo(function AnimatedArtworkVideo({ file, style, sync = false, fit = 'cover' }: AnimatedArtworkVideoProps) {
	const [size, set_size] = useState({ width: 0, height: 0 });

	return (
		<View pointerEvents="none" style={[style, { overflow: 'hidden' }, fit === 'contain' ? { backgroundColor: 'black' } : null]} onLayout={e => set_size({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
			{size.width > 0 ? <ArtworkCanvas key={`${file.file_id}:${sync ? 'sync' : 'loop'}`} uri={file.uri} width={size.width} height={size.height} sync={sync} fit={fit} /> : null}
		</View>
	);
});

export default AnimatedArtworkVideo;
