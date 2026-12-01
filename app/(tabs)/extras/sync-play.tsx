import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, PermissionsAndroid, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View, type Permission } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { SharePlay, SharePlayEvent, SharePlayRole, SharePlayStatus, type SharePlayQueueItem } from 'react-native-everything-player';
import type { Prefs } from '@illusive/prefs';
import { GLOBALS } from '@illusive/globals';
import { setup_track_player } from '@illusive/track_player_service';
import { catch_log } from '@common/utils/error_util';
import usePTheme from '@hooks/usePTheme';
import useSharePlay from '@hooks/useSharePlay';
import useIllusiAccount from '@hooks/useIllusiAccount';

const SYNCED_DRIFT_SECONDS = 0.3;

async function request_nearby_permissions(): Promise<boolean> {
	if (Platform.OS !== 'android') return true;
	const bluetooth = ['android.permission.BLUETOOTH_SCAN', 'android.permission.BLUETOOTH_ADVERTISE', 'android.permission.BLUETOOTH_CONNECT'];
	const wanted = Platform.Version >= 33
		? [...bluetooth, 'android.permission.NEARBY_WIFI_DEVICES']
		: Platform.Version >= 31 ? [...bluetooth, 'android.permission.ACCESS_FINE_LOCATION'] : ['android.permission.ACCESS_FINE_LOCATION'];
	const results = await PermissionsAndroid.requestMultiple(wanted as Permission[]);
	return Object.values(results).every(result => result === PermissionsAndroid.RESULTS.GRANTED);
}

function describe_error(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export default function ExtraSyncPlayScreen() {
	const { colors } = usePTheme();
	const styles = theme_styles(colors);
	const snapshot = useSharePlay();
	const { account } = useIllusiAccount();
	const [name, set_name] = useState('');
	const [approve_listeners, set_approve_listeners] = useState(false);
	const [starting, set_starting] = useState(false);

	const display_name = name.trim() || account?.username || 'Illusi listener';
	const is_host = snapshot.role === SharePlayRole.Host;
	const current = snapshot.queue.find(item => item.id === snapshot.currentId);
	const in_sync = Math.abs(snapshot.drift ?? 0) <= SYNCED_DRIFT_SECONDS;

	const pulse = useSharedValue(1);
	useEffect(() => {
		pulse.value = snapshot.status === SharePlayStatus.Idle ? withTiming(1) : withRepeat(withTiming(1.5, { duration: 900 }), -1, true);
	}, [snapshot.status]);
	const pulse_style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

	useEffect(() => {
		const error_subscription = SharePlay.addEventListener(SharePlayEvent.Error, error => GLOBALS.global_var.bottom_alert(`SharePlay: ${error.message}`, 'WARN'));
		const ended_subscription = SharePlay.addEventListener(SharePlayEvent.Ended, ({ reason }) => GLOBALS.global_var.bottom_alert(reason === 'removed' ? 'The host removed you from the session' : 'The SharePlay session ended', 'WARN'));
		const request_subscription = SharePlay.addEventListener(SharePlayEvent.JoinRequest, (peer) => {
			Alert.alert('Join request', `${peer.name} wants to listen along`, [
				{ text: 'Decline', style: 'cancel', onPress: () => SharePlay.respond(peer.id, false) },
				{ text: 'Accept', onPress: () => SharePlay.respond(peer.id, true) }
			]);
		});
		return () => {
			error_subscription.remove();
			ended_subscription.remove();
			request_subscription.remove();
		};
	}, []);

	async function start(role: SharePlayRole) {
		set_starting(true);
		try {
			if (!await request_nearby_permissions()) {
				GLOBALS.global_var.bottom_alert('SharePlay needs Nearby devices permission', 'WARN');
				return;
			}
			await setup_track_player();
			if (role === SharePlayRole.Host) SharePlay.host({ name: display_name, autoAccept: !approve_listeners });
			else SharePlay.browse({ name: display_name });
		} catch (error) {
			GLOBALS.global_var.bottom_alert(`SharePlay: ${describe_error(error)}`, 'WARN');
		} finally {
			set_starting(false);
		}
	}

	function join(host_id: string) {
		try {
			SharePlay.join(host_id);
		} catch (error) {
			GLOBALS.global_var.bottom_alert(`SharePlay: ${describe_error(error)}`, 'WARN');
		}
	}

	async function leave() {
		const was_guest = snapshot.role === SharePlayRole.Guest;
		await SharePlay.leave().catch(catch_log);
		if (was_guest) GLOBALS.global_var.kill_audioplayer();
	}

	function confirm_leave() {
		if (!is_host || snapshot.peers.length === 0) {
			leave().catch(catch_log);
			return;
		}
		Alert.alert('End session?', 'Everyone listening will be disconnected.', [
			{ text: 'Cancel', style: 'cancel' },
			{ text: 'End', style: 'destructive', onPress: () => { leave().catch(catch_log); } }
		]);
	}

	function render_status_badge(item: SharePlayQueueItem) {
		if (item.status === 'failed') return <Text style={[styles.badge, { color: colors.red, backgroundColor: colors.red + '20' }]}>Failed</Text>;
		if (item.status === 'preparing') return <Text style={[styles.badge, { color: colors.orange, backgroundColor: colors.orange + '20' }]}>Preparing</Text>;
		if (item.status === 'transferring') return <Text style={[styles.badge, { color: colors.primary, backgroundColor: colors.primary + '20' }]}>{`${Math.round(item.progress * 100)}%`}</Text>;
		if (item.mode === 'stream') return <Text style={[styles.badge, { color: colors.subtext, backgroundColor: colors.track }]}>Streaming</Text>;
		return null;
	}

	function render_queue() {
		return (
			<View style={{ marginTop: 20 }}>
				<Text style={styles.section_label}>{`SESSION QUEUE · ${snapshot.queue.length}`}</Text>
				{snapshot.queue.length === 0
					? <Text style={styles.empty_label}>Tap a song, or use Play Next / Add to Queue, to share it with everyone</Text>
					: snapshot.queue.map((item) => {
							const playing = item.id === snapshot.currentId;
							return (
								<View key={item.id} style={[styles.queue_row, playing && { backgroundColor: colors.primary + '18' }]}>
									{item.track.artwork !== undefined
										? <Image source={typeof item.track.artwork === 'string' ? { uri: item.track.artwork } : item.track.artwork} style={styles.queue_artwork} />
										: <View style={[styles.queue_artwork, styles.artwork_placeholder]}><Ionicons name="musical-note" size={16} color={colors.subtext} /></View>}
									<View style={{ flex: 1 }}>
										<Text style={[styles.track_title, playing && { color: colors.primary }]} numberOfLines={1}>{item.track.title}</Text>
										<Text style={styles.track_artist} numberOfLines={1}>{`${item.track.artist ?? 'Unknown'} · added by ${item.addedBy.name}`}</Text>
									</View>
									{render_status_badge(item)}
									{playing && <Ionicons name="volume-medium" size={16} color={colors.primary} />}
								</View>
							);
						})}
			</View>
		);
	}

	function render_now_playing() {
		if (current === undefined) return null;
		return (
			<View style={{ marginTop: 16 }}>
				<Text style={styles.section_label}>NOW PLAYING</Text>
				<View style={styles.track_card}>
					{current.track.artwork !== undefined
						? <Image source={typeof current.track.artwork === 'string' ? { uri: current.track.artwork } : current.track.artwork} style={styles.card_artwork} />
						: <View style={[styles.card_artwork, styles.artwork_placeholder]}><Ionicons name="musical-note" size={24} color={colors.subtext} /></View>}
					<View style={{ flex: 1, marginLeft: 12 }}>
						<Text style={styles.track_title} numberOfLines={1}>{current.track.title}</Text>
						<Text style={styles.track_artist} numberOfLines={1}>{current.track.artist ?? 'Unknown'}</Text>
					</View>
					<Ionicons name={snapshot.playing ? 'pause-circle' : 'play-circle'} size={22} color={colors.subtext} />
				</View>
			</View>
		);
	}

	function render_idle() {
		return (
			<>
				<View style={styles.hero}>
					<View style={[styles.hero_icon, { backgroundColor: colors.primary + '22' }]}>
						<Ionicons name="radio-outline" size={34} color={colors.primary} />
					</View>
					<Text style={styles.hero_title}>Listen together</Text>
					<Text style={styles.hero_body}>Start a session and nearby devices can join, add songs to a shared queue and play it in sync. No internet needed.</Text>
				</View>
				<Text style={styles.section_label}>YOUR NAME</Text>
				<TextInput
					value={name}
					onChangeText={set_name}
					placeholder={account?.username ?? 'Illusi listener'}
					placeholderTextColor={colors.subtext}
					style={[styles.input, { color: colors.text, backgroundColor: colors.shelf, borderColor: colors.line }]}
					maxLength={32}
				/>
				<View style={styles.option_row}>
					<View style={{ flex: 1 }}>
						<Text style={styles.option_title}>Approve listeners</Text>
						<Text style={styles.option_sub}>Ask before letting someone join when you host</Text>
					</View>
					<Switch value={approve_listeners} onValueChange={set_approve_listeners} trackColor={{ true: colors.primary, false: colors.line }} />
				</View>
				<TouchableOpacity disabled={starting} onPress={() => { start(SharePlayRole.Host).catch(catch_log); }} style={[styles.action_btn, { backgroundColor: colors.primary, marginTop: 20 }]}>
					<Ionicons name="radio" size={18} color="#fff" />
					<Text style={styles.action_btn_text}>Host a session</Text>
				</TouchableOpacity>
				<TouchableOpacity disabled={starting} onPress={() => { start(SharePlayRole.Guest).catch(catch_log); }} style={[styles.action_btn, styles.secondary_btn, { borderColor: colors.primary, marginTop: 10 }]}>
					<Ionicons name="search" size={18} color={colors.primary} />
					<Text style={[styles.action_btn_text, { color: colors.primary }]}>Join nearby</Text>
				</TouchableOpacity>
				{starting && <ActivityIndicator style={{ marginTop: 16 }} color={colors.primary} />}
			</>
		);
	}

	function render_status(text: string, color: string, spinner = false) {
		return (
			<View style={styles.status_row}>
				{spinner
					? <ActivityIndicator size="small" color={color} />
					: <Animated.View style={pulse_style}><View style={[styles.status_dot, { backgroundColor: color }]} /></Animated.View>}
				<Text style={[styles.status_text, { color }]}>{text}</Text>
			</View>
		);
	}

	function render_hosting() {
		return (
			<>
				{render_status(snapshot.peers.length === 0 ? `Hosting as ${snapshot.self?.name ?? display_name} · waiting for listeners` : `Hosting · ${snapshot.peers.length} listening`, colors.green)}
				{render_now_playing()}
				<View style={{ marginTop: 20 }}>
					<Text style={styles.section_label}>LISTENERS</Text>
					{snapshot.peers.length === 0
						? <Text style={styles.empty_label}>Nearby devices can find you from Extras → SyncPlay → Join nearby</Text>
						: snapshot.peers.map(peer => (
								<View key={peer.id} style={styles.peer_row}>
									<View style={[styles.avatar, { backgroundColor: colors.primary }]}><Text style={styles.avatar_text}>{peer.name.slice(0, 1).toUpperCase()}</Text></View>
									<Text style={[styles.peer_name, { flex: 1 }]} numberOfLines={1}>{peer.name}</Text>
									<TouchableOpacity onPress={() => SharePlay.kick(peer.id)} hitSlop={10}>
										<Ionicons name="close-circle-outline" size={22} color={colors.subtext} />
									</TouchableOpacity>
								</View>
							))}
				</View>
				{render_queue()}
			</>
		);
	}

	function render_browsing() {
		return (
			<>
				{render_status('Looking for nearby sessions…', colors.subtext, true)}
				<View style={{ marginTop: 12 }}>
					{snapshot.hosts.length === 0
						? <Text style={styles.empty_label}>Make sure the host has SyncPlay open and is nearby</Text>
						: snapshot.hosts.map(host => (
								<View key={host.id} style={styles.peer_row}>
									<Ionicons name="radio-outline" size={22} color={colors.primary} />
									<Text style={[styles.peer_name, { flex: 1 }]} numberOfLines={1}>{host.name}</Text>
									<TouchableOpacity onPress={() => join(host.id)} style={[styles.join_btn, { backgroundColor: colors.primary }]}>
										<Text style={styles.join_btn_text}>Join</Text>
									</TouchableOpacity>
								</View>
							))}
				</View>
			</>
		);
	}

	function render_joined() {
		return (
			<>
				{render_status(`Listening with ${snapshot.host?.name ?? 'host'}`, colors.green)}
				<View style={[styles.sync_chip, { backgroundColor: (in_sync ? colors.green : colors.orange) + '20' }]}>
					<Ionicons name={in_sync ? 'checkmark-circle' : 'sync'} size={14} color={in_sync ? colors.green : colors.orange} />
					<Text style={[styles.sync_text, { color: in_sync ? colors.green : colors.orange }]}>
						{in_sync ? 'In sync' : `Syncing · ${(snapshot.drift ?? 0) > 0 ? '+' : ''}${(snapshot.drift ?? 0).toFixed(1)}s`}
					</Text>
				</View>
				{render_now_playing()}
				{render_queue()}
			</>
		);
	}

	function render_session() {
		switch (snapshot.status) {
			case SharePlayStatus.Hosting: return render_hosting();
			case SharePlayStatus.Browsing: return render_browsing();
			case SharePlayStatus.Joining: return render_status(`Waiting for ${snapshot.host?.name ?? 'the host'} to let you in…`, colors.subtext, true);
			case SharePlayStatus.Joined: return render_joined();
			default: return render_idle();
		}
	}

	const leave_label = is_host ? 'End session' : snapshot.status === SharePlayStatus.Joined ? 'Leave session' : 'Cancel';

	return (
		<ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: 16, paddingBottom: 160 }}>
			{render_session()}
			{snapshot.status !== SharePlayStatus.Idle && (
				<TouchableOpacity onPress={confirm_leave} style={[styles.action_btn, { backgroundColor: colors.red, marginTop: 28 }]}>
					<Text style={styles.action_btn_text}>{leave_label}</Text>
				</TouchableOpacity>
			)}
		</ScrollView>
	);
}

const theme_styles = (colors: Prefs.Theme['colors']) =>
	StyleSheet.create({
		hero: { alignItems: 'center', paddingVertical: 20 },
		hero_icon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
		hero_title: { color: colors.text, fontSize: 22, fontWeight: '800', marginTop: 14 },
		hero_body: { color: colors.subtext, fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20, paddingHorizontal: 12 },
		input: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
		option_row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.shelf },
		option_title: { color: colors.text, fontSize: 14, fontWeight: '700' },
		option_sub: { color: colors.subtext, fontSize: 12, marginTop: 2 },
		status_row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
		status_dot: { width: 10, height: 10, borderRadius: 5 },
		status_text: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
		sync_chip: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
		sync_text: { fontSize: 12, fontWeight: '600' },
		action_btn: { flexDirection: 'row', gap: 8, borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
		secondary_btn: { borderWidth: 1.5, backgroundColor: 'transparent' },
		action_btn_text: { color: '#fff', fontSize: 16, fontWeight: '700' },
		section_label: { color: colors.subtext, fontSize: 11, fontWeight: '600', letterSpacing: 0.8, marginBottom: 8 },
		track_card: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.shelf, borderRadius: 12, padding: 12 },
		card_artwork: { width: 52, height: 52, borderRadius: 8 },
		queue_row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 10 },
		queue_artwork: { width: 40, height: 40, borderRadius: 6 },
		artwork_placeholder: { backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center' },
		track_title: { color: colors.text, fontSize: 15, fontWeight: '600' },
		track_artist: { color: colors.subtext, fontSize: 12, marginTop: 2 },
		badge: { fontSize: 11, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
		peer_row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
		peer_name: { color: colors.text, fontSize: 15 },
		avatar: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
		avatar_text: { color: '#fff', fontSize: 12, fontWeight: '800' },
		join_btn: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 8 },
		join_btn_text: { color: '#fff', fontSize: 14, fontWeight: '700' },
		empty_label: { color: colors.subtext, fontSize: 13, marginTop: 8, textAlign: 'center', lineHeight: 18 }
	});
