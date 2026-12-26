import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TextInput, FlatList, TouchableHighlight, TouchableOpacity, Alert, ScrollView, ActivityIndicator, Keyboard } from 'react-native';
import { Ionicons, Octicons } from '@expo/vector-icons';
import type { CompactArtist, CompactPlaylist, MusicSearchResponse, MusicServiceType, StatefullMusicSearchResponse, Track } from '@illusive/types';
import { Prefs } from '@illusive/prefs';
import { Illusive } from '@illusive/illusive';
import { is_empty, json_catch } from '@common/utils/util';
import { Constants } from '@illusive/constants';
import TrackComponent from '@components/TrackComponent';
import CompactPlaylistComponent from '@components/CompactPlaylistComponent';
import CompactArtistComponent from '@components/CompactArtistComponent';
import { alert_error } from '@illusive/illusi/src/alert';
import { debounce } from 'lodash';
import { IoniconsTouchableOpacity } from '@components/TouchableIconOpacity';
import usePTheme from '@hooks/usePTheme';
import { BASE_WIDTH_FN } from '@components/TrackComponentBase';
import type { ResponseError } from '@common/types';
import { SQLTracks } from '@illusive/sql/sql_tracks';
import { Suggestions } from '@illusive/suggestions';
import useGlobalTracksRefresh from '@hooks/useGlobalTracksRefresh';
import { useFocusEffect } from 'expo-router';
import { catch_log } from '@common/utils/error_util';

function EmptyList() {
	const { colors } = usePTheme();
	return (
		<View style={{ marginHorizontal: 40, marginVertical: 40 }}>
			<Text style={{ color: colors.text, fontWeight: 'bold' }}>No Results...</Text>
		</View>
	);
}

/** Results from the next page that aren't already shown, after the ones that are */
function append_unique<T>(shown: T[], more: T[], key: (item: T) => string): T[] {
	const seen = new Set(shown.map(key));
	return [...shown, ...more.filter((item) => {
		const k = key(item);
		if (seen.has(k)) return false;
		seen.add(k);
		return true;
	})];
}
const named_key = (named: CompactArtist['name']) => named.uri ?? named.uuid ?? named.name;
function merge_search(shown: MusicSearchResponse, more: MusicSearchResponse): MusicSearchResponse {
	return {
		tracks: append_unique(shown.tracks, SQLTracks.add_playback_saved_data_to_tracks(more.tracks), track => track.uid),
		albums: append_unique(shown.albums, more.albums, album => named_key(album.title)),
		artists: append_unique(shown.artists, more.artists, artist => named_key(artist.name)),
		playlists: append_unique(shown.playlists, more.playlists, playlist => named_key(playlist.title)),
		continuation: more.continuation
	};
}

const empty_search_result = { tracks: [] as Track[], playlists: [] as CompactPlaylist[], artists: [] as CompactArtist[], albums: [] as CompactPlaylist[], continuation: null };
const empty_statefull_search_result: StatefullMusicSearchResponse = { state: 'NONE', search_data: empty_search_result };
function SearchScreen() {
	type SearchMode = 'Smart' | 'Tracks' | 'Albums' | 'Artists' | 'Playlists';
	const search_modes: SearchMode[] = ['Tracks', 'Albums', 'Artists', 'Playlists'];
	const [search_mode, set_search_mode] = useState<SearchMode>('Smart');

	type SearchService = 'YouTube' | 'SoundCloud' | 'Spotify' | 'YouTube Music' | 'Illusi';
	const search_services: SearchService[] = ['YouTube Music', 'YouTube', 'SoundCloud', 'Spotify', 'Illusi'];
	const [search_service, set_search_service] = useState<SearchService>(search_services[0]);

	const [search_result, set_search_result] = useState<StatefullMusicSearchResponse>(empty_statefull_search_result);
	const [searching_data, set_searching_data] = useState<Suggestions.SuggestionItem[]>([]);
	const [search_query_state, set_search_query_state] = useState('');

	const [show_clear_button, set_show_clear_button] = useState<boolean>(false);

	const { colors } = usePTheme();
	const styles = theme_styles(colors);

	const input_ref = useRef<any>(null);
	// Which search a page belongs to, so one that lands after a new search is dropped
	const search_generation = useRef(0);
	const loading_more = useRef(false);

	async function refresh_data() {
		if (search_result.state === 'FUFILLED' && search_result.search_data.tracks.length > 0) {
			set_search_result(prev_search_result => ({ ...prev_search_result, search_data: { ...prev_search_result.search_data, tracks: SQLTracks.add_playback_saved_data_to_tracks(prev_search_result.search_data.tracks) } }));
		}
	}

	useEffect(() => {
		(async function () {
			input_ref.current?.focus();
		})().catch(catch_log);
	}, []);

	useGlobalTracksRefresh(refresh_data);
	useFocusEffect(
		useCallback(() => {
			refresh_data().catch(catch_log);
		}, [])
	);
	const debounce_ms = 250;
	// One debouncer per service, so typing fast fetches once; suggestions that land after a search started are dropped
	const on_debounce_search_suggestion = useMemo(() => debounce((search_query: string) => {
		const generation = search_generation.current;
		(async () => {
			const map_suggestion = (item: Suggestions.SuggestionItem) => {
				if (typeof item === 'string') return item;
				if ('uid' in item) return SQLTracks.add_playback_saved_data_to_track(item);
				return item;
			};
			const suggestions = await Suggestions.get_music_service_suggestions(search_query, search_service);
			if (generation !== search_generation.current) return;
			set_searching_data(suggestions.map(map_suggestion));
		})().catch(catch_log);
	}, debounce_ms), [search_service]);
	useEffect(() => () => on_debounce_search_suggestion.cancel(), [on_debounce_search_suggestion]);

	function get_previous_searches() {
		set_search_result(empty_statefull_search_result);
		get_suggestions(search_query_state).catch(catch_log);
	}
	async function search(query: string, service?: MusicServiceType) {
		if (is_empty(query.trim())) return;
		const generation = ++search_generation.current;
		// A focused input would put the screen back into suggestions on its next focus event (iOS restores focus to it)
		Keyboard.dismiss();
		on_debounce_search_suggestion.cancel();
		set_search_result({ state: 'LOADING', search_data: empty_search_result });
		await Prefs.add_to_recent_searches(query);

		const music_search_result: ResponseError | MusicSearchResponse = await Illusive.music_service.get(service ?? search_service)!.search!(query).catch(json_catch);
		if (generation !== search_generation.current) return;
		if ('error' in music_search_result) {
			alert_error(music_search_result as ResponseError);
			set_search_result({ state: 'NONE', search_data: empty_search_result });
			return;
		}
		music_search_result.tracks = SQLTracks.add_playback_saved_data_to_tracks(music_search_result.tracks);
		if (music_search_result.tracks.length === 0 && music_search_result.albums.length === 0 && music_search_result.artists.length === 0 && music_search_result.playlists.length === 0) return false;
		set_search_result({ state: 'FUFILLED', search_data: music_search_result });
	}
	async function load_more() {
		if (search_result.state !== 'FUFILLED' || search_result.search_data.continuation === null || loading_more.current) return;
		const search_continuation = Illusive.music_service.get(search_service)?.search_continuation;
		if (search_continuation === undefined) return;
		const generation = search_generation.current;
		loading_more.current = true;
		try {
			const more: ResponseError | MusicSearchResponse = await search_continuation(search_result.search_data.continuation).catch(json_catch);
			if (generation !== search_generation.current) return;
			// A page that fails ends the paging; what's shown stays
			const next = 'error' in more ? null : more;
			set_search_result(prev => ({
				...prev,
				search_data: next === null ? { ...prev.search_data, continuation: null } : merge_search(prev.search_data, next)
			}));
		} finally {
			loading_more.current = false;
		}
	}
	async function on_end_editing() {
		await search(search_query_state);
	}
	async function on_text_update(search_query: string) {
		set_search_query_state(search_query);
		if (search_query.length > 0) set_show_clear_button(true);
		else set_show_clear_button(false);
	}
	function on_search_service_chip_press(service: SearchService) {
		set_search_service(service);
		if (search_result.state === 'FUFILLED' || search_result.state === 'LOADING') {
			search(search_query_state, service).catch(catch_log);
		}
	}
	function on_search_mode_chip_press(mode: SearchMode) {
		set_search_mode(mode);
	}
	async function get_suggestions(search_query: string) {
		try {
			const recent_searches: string[] = Prefs.get_pref('recent_searches');
			if (is_empty(search_query)) {
				set_searching_data(recent_searches);
				return;
			}
			set_searching_data([]);
			on_debounce_search_suggestion(search_query);
		} catch (error) {
			Alert.alert('Error', String(error));
		}
	}
	useEffect(() => {
		get_suggestions(search_query_state).catch(catch_log);
	}, [search_query_state]);

	const suggestion_value = (suggestion: Suggestions.SuggestionItem) => (typeof suggestion === 'string' ? 0 : 1);

	const render_chip_header_component = () => (
		<View>
			<ScrollView horizontal={true} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips_container}>
				{search_services.map(service => (
					<TouchableOpacity
						style={{ ...styles.chip, borderColor: search_service === service ? colors.secondary : colors.primary, backgroundColor: search_service === service ? colors.card : colors.background }}
						key={service}
						onPress={() => on_search_service_chip_press(service)}
					>
						<Text style={[styles.chip_text, { color: search_service === service ? colors.text : colors.subtext }]}>{service}</Text>
					</TouchableOpacity>
				))}
			</ScrollView>
			{search_result.state === 'FUFILLED' ? (
				<ScrollView horizontal={true} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips_container}>
					{search_modes
						.filter((mode) => {
							if (mode === 'Smart') return true;
							if (mode === 'Tracks' && search_result.search_data.tracks.length > 0) return true;
							if (mode === 'Albums' && search_result.search_data.albums.length > 0) return true;
							if (mode === 'Artists' && search_result.search_data.artists.length > 0) return true;
							if (mode === 'Playlists' && search_result.search_data.playlists.length > 0) return true;
							return false;
						})
						.map(mode => (
							<TouchableOpacity
								style={{
									...styles.chip,
									flex: 1,
									marginHorizontal: 10,
									alignItems: 'center',
									borderColor: search_mode === mode ? colors.secondary : colors.primary,
									backgroundColor: search_mode === mode ? colors.shelf : colors.background
								}}
								key={mode}
								onPress={() => (mode === search_mode ? on_search_mode_chip_press('Smart') : on_search_mode_chip_press(mode))}
							>
								<Text style={[styles.chip_text, { color: search_mode === mode ? colors.text : colors.subtext }]}>{mode}</Text>
							</TouchableOpacity>
						))}
				</ScrollView>
			)
				: null}
		</View>
	);
	const render_misc_component = (item: { item: Track | CompactArtist | CompactPlaylist }) => {
		return 'uid' in item.item
			? (
					<TrackComponent
						base_background={true}
						track_data={item.item}
						width_fn={() => BASE_WIDTH_FN(Constants.library_write_playlist)}
						write_playlist_uuid={Constants.library_write_playlist}
						from={Constants.illusi_mix_from}
						track_callback={() => []}
					/>
				)
			: 'artist' in item.item
				? (
						<CompactPlaylistComponent playlist_data={item.item} base_background={true} />
					)
				: (
						<CompactArtistComponent artist_data={item.item} base_background={true} />
					);
	};
	const render_query_items = (item: { item: Suggestions.SuggestionItem }) =>
		typeof item.item === 'string'
			? (
					<>
						<TouchableHighlight
							style={styles.queryItems}
							onPress={async () => {
								set_search_query_state(item.item as string);
								search(item.item as string).catch(catch_log);
							}}
						>
							<View style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
								{is_empty(search_query_state) && <Ionicons name="time" color="#808080" size={24} style={{ left: 20 }} />}
								<Text style={styles.queryItemsText} numberOfLines={1}>
									{item.item}
								</Text>
								<View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end', right: 50 }}>
									{is_empty(search_query_state) && (
										<TouchableOpacity
											hitSlop={20}
											onPress={async () => {
												set_searching_data(await Prefs.try_remove_from_recent_searches(item.item as string));
											}}
										>
											<Octicons name="x" color={colors.red} size={24} style={{ left: 50, padding: 10, paddingRight: 40 }} />
										</TouchableOpacity>
									)}
								</View>
							</View>
						</TouchableHighlight>
						<View style={{ width: '93%', height: 1, backgroundColor: colors.line, left: 10 }} />
					</>
				)
			: (
					render_misc_component(item as { item: Track | CompactArtist | CompactPlaylist })
				);
	// <TrackComponent track_data={item.item} width_fn={() => BASE_WIDTH_FN(Constants.library_write_playlist)} write_playlist_uuid={Constants.library_write_playlist} from={Constants.illusi_mix_from} track_callback={() => []}/>

	return (
		<View style={styles.topcontainer}>
			<View style={{ height: 70 }} />
			<View style={styles.wrapper}>
				<TextInput
					value={search_query_state}
					ref={input_ref}
					autoCorrect={false}
					placeholder="Search"
					placeholderTextColor={colors.subtext}
					style={styles.searchinput}
					onFocus={get_previous_searches}
					onPress={get_previous_searches}
					onChangeText={on_text_update}
					onSubmitEditing={on_end_editing}
				/>
				{show_clear_button ? (
					<IoniconsTouchableOpacity
						icon_name="close-circle-outline"
						icon_color={colors.subtext}
						icon_size={25}
						icon_style={{}}
						on_press={() => {
							input_ref.current?.clear();
							on_text_update('').catch(catch_log);
						}}
						hitslop={5}
						style={{ position: 'absolute', left: '85%', top: '22%' }}
					/>
				)
					: null}
			</View>
			<View style={styles.searchview}>
				{render_chip_header_component()}
				{search_result.state === 'NONE' ? (
					<FlatList
						style={styles.search_list}
						keyboardShouldPersistTaps="handled"
						keyboardDismissMode="on-drag"
						data={[...searching_data].sort((a, b) => suggestion_value(b) - suggestion_value(a))}
						renderItem={render_query_items}
						ListFooterComponent={() => <View style={{ height: 100 }} />}
						ListEmptyComponent={() => <EmptyList />}
					/>
				)
					: search_result.state === 'LOADING'
						? (
								<ActivityIndicator size={25} />
							)
						: (
								<FlatList
									style={styles.search_list}
									keyboardShouldPersistTaps="handled"
									keyboardDismissMode="on-drag"
									data={
										search_mode === 'Smart'
											? Illusive.smart_search(search_query_state, search_result.search_data)
											: search_mode === 'Tracks'
												? search_result.search_data.tracks
												: search_mode === 'Albums'
													? search_result.search_data.albums
													: search_mode === 'Artists'
														? search_result.search_data.artists
														: search_result.search_data.playlists
									}
									renderItem={render_misc_component}
									onEndReached={() => {
										load_more().catch(catch_log);
									}}
									onEndReachedThreshold={0.5}
									ListFooterComponent={() => <View style={{ height: 100 }} />}
									ListEmptyComponent={() => <EmptyList />}
								/>
							)}
			</View>
		</View>
	);
}
const theme_styles = (colors: Prefs.Theme['colors']) =>
	StyleSheet.create({
		topcontainer: { backgroundColor: colors.background, flex: 1, justifyContent: 'flex-start' },
		wrapper: {
			// justifyContent: 'center',
			alignItems: 'center'
		},
		searchinput: { color: '#F0F0F0', backgroundColor: colors.searchInput, padding: 15, borderRadius: 30, width: '90%' },
		search_list: {},
		searchview: { backgroundColor: colors.background, top: 10, flex: 1 },
		queryItemsText: { color: colors.text, fontSize: 17, marginLeft: 40, width: '70%' },
		queryItems: { height: 50, width: '100%', alignItems: 'center', flexDirection: 'row' },
		chip: { borderRadius: 6, padding: 10, borderColor: colors.primary, borderWidth: 1 },
		chip_text: { color: colors.text, fontSize: 12, fontWeight: 'bold' },
		chips_container: { flexDirection: 'row', flexGrow: 1, justifyContent: 'space-around', marginBottom: 8 }
	});
export default SearchScreen;
