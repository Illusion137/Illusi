import { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { router, usePathname } from 'expo-router';
import Animated, { cancelAnimation, FadeInUp, FadeOutUp, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SharePlayRole, SharePlayStatus, type SharePlayPeer } from 'react-native-everything-player';
import usePTheme from '@hooks/usePTheme';
import useSharePlay from '@hooks/useSharePlay';

const SYNCED_DRIFT_SECONDS = 0.3;
const MAX_AVATARS = 3;

function initials(peer: SharePlayPeer): string {
	return peer.name.trim().slice(0, 1).toUpperCase() || '?';
}

export default function SharePlayIndicator() {
	const { colors } = usePTheme();
	const snapshot = useSharePlay();
	const pathname = usePathname();
	const ring = useSharedValue(0);

	const visible = snapshot.status === SharePlayStatus.Hosting || snapshot.status === SharePlayStatus.Joining || snapshot.status === SharePlayStatus.Joined;
	const is_host = snapshot.role === SharePlayRole.Host;
	const current = snapshot.queue.find(item => item.id === snapshot.currentId);
	const moving = snapshot.queue.filter(item => item.status === 'preparing' || item.status === 'transferring');
	const moving_progress = moving.length === 0 ? 0 : moving.reduce((sum, item) => sum + item.progress, 0) / moving.length;
	const syncing = snapshot.status === SharePlayStatus.Joining || (!is_host && Math.abs(snapshot.drift ?? 0) > SYNCED_DRIFT_SECONDS);
	const live = snapshot.playing && !syncing;

	useEffect(() => {
		cancelAnimation(ring);
		ring.value = 0;
		if (live) ring.value = withRepeat(withTiming(1, { duration: 1400 }), -1, false);
	}, [live]);

	const ring_style = useAnimatedStyle(() => ({ opacity: 1 - ring.value, transform: [{ scale: 1 + ring.value * 1.6 }] }));

	if (!visible || pathname.endsWith('/sync-play')) return null;

	const title = is_host
		? snapshot.peers.length === 0 ? 'Hosting SharePlay' : `${snapshot.peers.length} listening`
		: snapshot.status === SharePlayStatus.Joining ? `Joining ${snapshot.host?.name ?? ''}…` : `With ${snapshot.host?.name ?? 'host'}`;
	const subtitle = moving.length > 0
		? `Sharing ${moving.length} track${moving.length === 1 ? '' : 's'}`
		: current?.track.title ?? (is_host ? 'Waiting for listeners' : 'Waiting for music');
	const dot_color = syncing ? colors.orange : live ? colors.green : colors.subtext;
	const artwork = current?.track.artwork;

	return (
		<Animated.View entering={FadeInUp} exiting={FadeOutUp} pointerEvents="box-none" style={styles.wrapper}>
			<TouchableOpacity activeOpacity={0.85} onPress={() => router.push('/extras/sync-play')} style={[styles.pill, { borderColor: colors.primary + '40' }]}>
				<BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
				<View style={[StyleSheet.absoluteFill, { backgroundColor: colors.shelf + '99' }]} />
				<View style={styles.artwork_wrap}>
					{artwork !== undefined
						? <Image source={typeof artwork === 'string' ? { uri: artwork } : artwork} style={[styles.artwork, { borderColor: colors.line }]} />
						: (
								<View style={[styles.artwork, styles.artwork_empty, { backgroundColor: colors.primary + '30', borderColor: colors.line }]}>
									<Ionicons name="radio-outline" size={16} color={colors.primary} />
								</View>
							)}
					<View style={styles.dot_anchor}>
						<Animated.View style={[styles.dot, styles.ring, { backgroundColor: dot_color }, ring_style]} />
						<View style={[styles.dot, { backgroundColor: dot_color, borderColor: colors.shelf }]} />
					</View>
				</View>
				<View style={styles.text_col}>
					<Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{title}</Text>
					<Text style={[styles.subtitle, { color: colors.subtext }]} numberOfLines={1}>{subtitle}</Text>
				</View>
				{snapshot.peers.length > 0 && (
					<View style={styles.avatars}>
						{snapshot.peers.slice(0, MAX_AVATARS).map((peer, index) => (
							<View key={peer.id} style={[styles.avatar, { backgroundColor: colors.primary, borderColor: colors.shelf, marginLeft: index === 0 ? 0 : -8 }]}>
								<Text style={styles.avatar_text}>{initials(peer)}</Text>
							</View>
						))}
						{snapshot.peers.length > MAX_AVATARS && (
							<View style={[styles.avatar, { backgroundColor: colors.track, borderColor: colors.shelf, marginLeft: -8 }]}>
								<Text style={[styles.avatar_text, { color: colors.text }]}>{`+${snapshot.peers.length - MAX_AVATARS}`}</Text>
							</View>
						)}
					</View>
				)}
				{moving.length > 0 && (
					<View style={[styles.progress_track, { backgroundColor: colors.primary + '25' }]}>
						<View style={[styles.progress_fill, { backgroundColor: colors.primary, width: `${Math.round(moving_progress * 100)}%` }]} />
					</View>
				)}
			</TouchableOpacity>
		</Animated.View>
	);
}

const styles = StyleSheet.create({
	wrapper: { position: 'absolute', top: 52, right: 12, zIndex: 998 },
	pill: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 6, paddingRight: 12, paddingVertical: 6, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', maxWidth: 260 },
	artwork_wrap: { width: 32, height: 32 },
	artwork: { width: 32, height: 32, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
	artwork_empty: { alignItems: 'center', justifyContent: 'center' },
	dot_anchor: { position: 'absolute', right: -1, bottom: -1, width: 11, height: 11, alignItems: 'center', justifyContent: 'center' },
	dot: { width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
	ring: { position: 'absolute', borderWidth: 0 },
	text_col: { flexShrink: 1 },
	title: { fontSize: 12, fontWeight: '700' },
	subtitle: { fontSize: 10, fontWeight: '500', marginTop: 1 },
	avatars: { flexDirection: 'row', alignItems: 'center' },
	avatar: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
	avatar_text: { color: '#fff', fontSize: 9, fontWeight: '800' },
	progress_track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2 },
	progress_fill: { height: '100%' }
});
