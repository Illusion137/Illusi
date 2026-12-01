import usePTheme from '@hooks/usePTheme';
import type { Prefs } from '@illusive/prefs';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

interface SlideState {
	/** The slide is the current page */
	active: boolean;
	/** The slide is on, or next to, the current page; leaving this range resets entrances so they replay */
	armed: boolean;
}

export const SlideContext = createContext<SlideState>({ active: true, armed: true });

export function useSlide() {
	return useContext(SlideContext);
}

/** 0 → 1 when the slide becomes active, reset once it is far enough away to replay unseen */
export function useEntrance(delay = 0, duration = 600): SharedValue<number> {
	const { active, armed } = useSlide();
	const progress = useSharedValue(0);
	useEffect(() => {
		if (active) progress.value = withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.cubic) }));
		else if (!armed) {
			cancelAnimation(progress);
			progress.value = 0;
		}
	}, [active, armed]);
	return progress;
}

export function useSpringEntrance(delay = 0): SharedValue<number> {
	const { active, armed } = useSlide();
	const progress = useSharedValue(0);
	useEffect(() => {
		if (active) progress.value = withDelay(delay, withSpring(1, { damping: 16, stiffness: 140 }));
		else if (!armed) {
			cancelAnimation(progress);
			progress.value = 0;
		}
	}, [active, armed]);
	return progress;
}

type RevealFrom = 'up' | 'right' | 'scale' | 'fade';

export function Reveal(props: { children: ReactNode; delay?: number; from?: RevealFrom; style?: StyleProp<ViewStyle> }) {
	const from = props.from ?? 'up';
	const progress = useEntrance(props.delay ?? 0);
	const animated_style = useAnimatedStyle(() => {
		const offset = interpolate(progress.value, [0, 1], [20, 0]);
		const transform = from === 'up'
			? [{ translateY: offset }]
			: from === 'right'
				? [{ translateX: offset * 1.5 }]
				: from === 'scale'
					? [{ scale: interpolate(progress.value, [0, 1], [0.92, 1]) }]
					: [];
		return { opacity: progress.value, transform };
	});
	return <Animated.View style={[props.style, animated_style]}>{props.children}</Animated.View>;
}

function group_digits(value: number, decimals: number) {
	const [whole, fraction] = value.toFixed(decimals).split('.');
	const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
	return fraction ? `${grouped}.${fraction}` : grouped;
}

export function CountUp(props: { value: number; delay?: number; duration?: number; decimals?: number; suffix?: string; style?: StyleProp<TextStyle> }) {
	const decimals = props.decimals ?? 0;
	const progress = useEntrance(props.delay ?? 0, props.duration ?? 1400);
	const [shown, set_shown] = useState(0);
	useAnimatedReaction(
		() => Number((props.value * progress.value).toFixed(decimals)),
		(value, previous) => {
			if (value !== previous) scheduleOnRN(set_shown, value);
		},
		[props.value, decimals]
	);
	const format = (value: number) => `${group_digits(value, decimals)}${props.suffix ?? ''}`;
	return (
		<View>
			<Text style={[props.style, { opacity: 0 }]} numberOfLines={1}>
				{format(props.value)}
			</Text>
			<Text style={[props.style, { position: 'absolute', left: 0, right: 0, top: 0 }]} numberOfLines={1}>
				{format(shown)}
			</Text>
		</View>
	);
}

export function Heading(props: { children: ReactNode; delay?: number; align?: TextStyle['textAlign'] }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	return (
		<Reveal delay={props.delay ?? 0}>
			<Text style={[styles.heading, { textAlign: props.align ?? 'left' }]}>{props.children}</Text>
		</Reveal>
	);
}

export function Body(props: { children: ReactNode; delay?: number; align?: TextStyle['textAlign'] }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	return (
		<Reveal delay={props.delay ?? 150}>
			<Text style={[styles.body, { textAlign: props.align ?? 'left' }]}>{props.children}</Text>
		</Reveal>
	);
}

export function Highlight(props: { children: ReactNode }) {
	const { colors } = usePTheme();
	return <Text style={{ color: colors.text, fontWeight: '600' }}>{props.children}</Text>;
}

export function StatTile(props: { label: string; value: number; suffix?: string; delay?: number }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	return (
		<Reveal delay={props.delay ?? 0} style={styles.tile}>
			<CountUp value={props.value} suffix={props.suffix} delay={(props.delay ?? 0) + 100} duration={1000} style={styles.tile_value} />
			<Text style={styles.tile_label} numberOfLines={1}>
				{props.label}
			</Text>
		</Reveal>
	);
}

export function TextTile(props: { label: string; value: string; delay?: number }) {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	return (
		<Reveal delay={props.delay ?? 0} style={styles.tile}>
			<Text style={styles.tile_value} numberOfLines={1} adjustsFontSizeToFit>
				{props.value}
			</Text>
			<Text style={styles.tile_label} numberOfLines={1}>
				{props.label}
			</Text>
		</Reveal>
	);
}

export const theme_styles = (colors: Prefs.Theme['colors']) =>
	StyleSheet.create({
		heading: { color: colors.text, fontSize: 28, fontWeight: 'bold' },
		body: { color: colors.subtext, fontSize: 16, lineHeight: 22 },
		hero_number: { color: colors.text, fontSize: 64, fontWeight: 'bold', fontVariant: ['tabular-nums'] },
		hero_unit: { color: colors.subtext, fontSize: 20, fontWeight: '600' },
		section_card: { backgroundColor: colors.text + '0a', borderRadius: 16, borderWidth: 0.5, borderColor: colors.text + '14', padding: 16 },
		card_label: { color: colors.subtext, fontSize: 13 },
		card_title: { color: colors.text, fontSize: 16, fontWeight: 'bold', marginTop: 2 },
		card_sub: { color: colors.subtext, fontSize: 14, marginTop: 2 },
		tile: { flex: 1, backgroundColor: colors.text + '0a', borderRadius: 16, borderWidth: 0.5, borderColor: colors.text + '14', paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center' },
		tile_value: { color: colors.text, fontSize: 20, fontWeight: 'bold', textAlign: 'center', fontVariant: ['tabular-nums'] },
		tile_label: { color: colors.subtext, fontSize: 13, marginTop: 2 },
		button: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary + '18', borderRadius: 8, borderWidth: 0.5, borderColor: colors.primary + '30', paddingVertical: 10, paddingHorizontal: 18 },
		button_text: { color: colors.primary, fontSize: 15, fontWeight: '600' }
	});
