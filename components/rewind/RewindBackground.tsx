import useDimensions from '@hooks/useDimensions';
import usePTheme from '@hooks/usePTheme';
import { Canvas, LinearGradient, Rect, vec } from '@shopify/react-native-skia';
import { StyleSheet, View } from 'react-native';
import { interpolateColor, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import type { RewindPalette } from './palette';

interface RewindBackgroundProps {
	palettes: RewindPalette[];
	scroll_y: SharedValue<number>;
	page_height: number;
}

export default function RewindBackground(props: RewindBackgroundProps) {
	const { colors } = usePTheme();
	const { width, height } = useDimensions();

	const input_range = props.palettes.map((_, index) => index * props.page_height);
	const primaries = props.palettes.map(p => p.primary);
	const backgrounds = props.palettes.map(p => p.background);

	function blend(values: string[], scroll: number) {
		'worklet';
		if (values.length === 1) return values[0];
		return interpolateColor(scroll, input_range, values);
	}

	const gradient_colors = useDerivedValue(() => [blend(primaries, props.scroll_y.value), blend(backgrounds, props.scroll_y.value), colors.background]);

	if (props.palettes.length === 0) return null;

	return (
		<View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
			<Canvas style={StyleSheet.absoluteFill}>
				<Rect x={0} y={0} width={width} height={height} opacity={0.55}>
					<LinearGradient start={vec(0, 0)} end={vec(0, height * 0.7)} colors={gradient_colors} positions={[0, 0.45, 1]} />
				</Rect>
			</Canvas>
		</View>
	);
}
