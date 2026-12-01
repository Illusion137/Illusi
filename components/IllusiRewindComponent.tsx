import { Ionicons } from '@expo/vector-icons';
import { catch_log } from '@common/utils/error_util';
import { Constants } from '@illusive/constants';
import type { Artwork } from '@illusive/types';
import { cached_rewind_stats, format_count, peek_rewind_stats } from '@utils/rewind_stats';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import IImage from './IImage';
import usePTheme from '@hooks/usePTheme';
import type { Prefs } from '@illusive/prefs';

const CARD_HEIGHT = 190;
const TILE = 74;
const TILE_GAP = 10;
const STATS_DELAY_MS = 1500;

function ArtworkStrip(props: { artworks: Artwork[]; direction: 1 | -1; top: number }) {
	const offset = useSharedValue(0);
	const strip_width = props.artworks.length * (TILE + TILE_GAP);

	useEffect(() => {
		if (props.artworks.length === 0) return;
		offset.value = withRepeat(withTiming(1, { duration: props.artworks.length * 2600, easing: Easing.linear }), -1, false);
		return () => cancelAnimation(offset);
	}, [props.artworks.length]);

	const animated_style = useAnimatedStyle(() => ({
		transform: [{ translateX: props.direction === 1 ? -offset.value * strip_width : (offset.value - 1) * strip_width }]
	}));

	return (
		<Animated.View style={[strip_styles.strip, { top: props.top }, animated_style]}>
			{[...props.artworks, ...props.artworks].map((artwork, index) => (
				<IImage key={index} source={artwork} style={strip_styles.tile} resizeMode="cover" />
			))}
		</Animated.View>
	);
}

export default function IllusiRewindComponent() {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const year = new Date().getFullYear();
	const [stats, set_stats] = useState(() => peek_rewind_stats(year));
	const press = useSharedValue(1);

	useEffect(() => {
		if (stats) return;
		const timeout = setTimeout(() => {
			try {
				set_stats(cached_rewind_stats(year));
			} catch (e) {
				catch_log(e);
			}
		}, STATS_DELAY_MS);
		return () => clearTimeout(timeout);
	}, [year]);

	const artworks = stats?.artworks ?? [];
	const row_a = artworks.filter((_, i) => i % 2 === 0).slice(0, 8);
	const row_b = artworks.filter((_, i) => i % 2 === 1).slice(0, 8);

	const press_style = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

	function on_press() {
		Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(catch_log);
		router.push('/explore/rewind');
	}

	return (
		<Pressable
			onPress={on_press}
			onPressIn={() => {
				press.value = withSpring(0.97, { damping: 18, stiffness: 300 });
			}}
			onPressOut={() => {
				press.value = withSpring(1, { damping: 14, stiffness: 220 });
			}}
			style={styles.wrap}
		>
			<Animated.View style={[styles.card, press_style]}>
				<LinearGradient colors={['#7c3aed', '#db2777', '#f97316']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
				{row_a.length > 2 ? (
					<View style={[StyleSheet.absoluteFill, styles.strips]} pointerEvents="none">
						<ArtworkStrip artworks={row_a} direction={1} top={-14} />
						{row_b.length > 2 ? <ArtworkStrip artworks={row_b} direction={-1} top={TILE - 4} /> : null}
					</View>
				) : null}
				<LinearGradient colors={['rgba(7,6,12,0.1)', 'rgba(7,6,12,0.55)', 'rgba(7,6,12,0.92)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
				<View style={styles.content}>
					<View style={styles.brand_row}>
						<IImage source={Constants.icon_transparent_index} style={styles.logo} resizeMode="contain" />
						<Text style={styles.kicker}>Illusi Rewind</Text>
					</View>
					<View style={styles.bottom_row}>
						<View style={{ flex: 1, minWidth: 0 }}>
							<Text style={styles.title}>{`Your ${year}, rewinded`}</Text>
							<Text style={styles.subtitle} numberOfLines={1}>
								{stats && stats.total_plays > 0 ? `${format_count(stats.total_minutes)} minutes of music, wrapped up` : 'Your year in music is ready'}
							</Text>
						</View>
						<View style={styles.cta}>
							<Ionicons name="play" size={16} color="#000" />
						</View>
					</View>
				</View>
			</Animated.View>
		</Pressable>
	);
}

const theme_styles = (colors: Prefs.Theme['colors']) =>
	StyleSheet.create({
		wrap: { paddingHorizontal: 14, paddingVertical: 12 },
		card: { height: CARD_HEIGHT, borderRadius: 4, borderColor: colors.line, borderWidth: 1, overflow: 'hidden', backgroundColor: '#07060c' },
		strips: { transform: [{ rotate: '-8deg' }, { scale: 1.15 }], opacity: 0.85 },
		content: { flex: 1, padding: 18, justifyContent: 'space-between' },
		brand_row: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.35)' },
		logo: { width: 16, height: 16 },
		kicker: { color: '#fff', fontSize: 11, fontWeight: '900' },
		bottom_row: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
		title: { color: '#fff', fontSize: 26, fontWeight: '900', letterSpacing: -0.6 },
		subtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 14, fontWeight: '600', marginTop: 2 },
		cta: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', paddingLeft: 3 }
	});

const strip_styles = StyleSheet.create({
	strip: { position: 'absolute', left: 0, flexDirection: 'row', gap: TILE_GAP },
	tile: { width: TILE, height: TILE, borderRadius: 14 }
});
