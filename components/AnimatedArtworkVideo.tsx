import type { ResolvedAnimatedArtworkFile } from '@illusive/animated_artwork';
import { Canvas, Group, Image, useVideo } from '@shopify/react-native-skia';
import { memo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAnimatedReaction, useSharedValue, withTiming } from 'react-native-reanimated';

interface AnimatedArtworkVideoProps {
	file: ResolvedAnimatedArtworkFile;
	style?: StyleProp<ViewStyle>;
}

const ArtworkCanvas = memo(function ArtworkCanvas({ uri, width, height }: { uri: string; width: number; height: number }) {
	const { currentFrame } = useVideo(uri, { looping: true, volume: 0 });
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
				<Image image={currentFrame} x={0} y={0} width={width} height={height} fit="cover" />
			</Group>
		</Canvas>
	);
});

const AnimatedArtworkVideo = memo(function AnimatedArtworkVideo({ file, style }: AnimatedArtworkVideoProps) {
	const [size, set_size] = useState({ width: 0, height: 0 });

	return (
		<View pointerEvents="none" style={[style, { overflow: 'hidden' }]} onLayout={e => set_size({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
			{size.width > 0 ? <ArtworkCanvas key={file.file_id} uri={file.uri} width={size.width} height={size.height} /> : null}
		</View>
	);
});

export default AnimatedArtworkVideo;
