import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import usePTheme from '@hooks/usePTheme';

export default function ExtrasLayout() {
	const { colors } = usePTheme();
	return (
		<Stack
			screenOptions={{ headerShown: true }}
			screenLayout={({ route, children }) => route.name === 'index' || route.name.startsWith('(shared)')
				? children
				: <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>{children}</SafeAreaView>}
		>
			<Stack.Screen name="index" options={{ title: 'Extras', headerShown: false }} />
			<Stack.Screen name="backpack" options={{ title: 'Backpack', headerShown: true }} />
			<Stack.Screen name="batch-downloader" options={{ title: 'Batch Downloader', headerShown: true }} />
			<Stack.Screen name="changelog" options={{ title: 'Changelog', headerShown: true }} />
			<Stack.Screen name="dev-test-screen" options={{ title: 'DevTestEnv', headerShown: true }} />
			<Stack.Screen name="dev" options={{ title: 'Dev', headerShown: true }} />
			<Stack.Screen name="discord" options={{ title: 'Discord', headerShown: true }} />
			<Stack.Screen name="external-services" options={{ title: 'External Services', headerShown: true }} />
			<Stack.Screen name="help" options={{ title: 'Help', headerShown: true }} />
			<Stack.Screen name="keep-delete" options={{ title: 'Keep Delete', headerShown: true, gestureEnabled: false }} />
			<Stack.Screen name="samples" options={{ title: 'Samples', headerShown: true, gestureEnabled: false }} />
			<Stack.Screen name="service-importer" options={{ title: 'Service Importer', headerShown: true }} />
			<Stack.Screen name="lyrics-finder" options={{ title: 'Lyrics Finder', headerShown: true }} />
			<Stack.Screen name="track-sampler" options={{ title: 'Track Sampler', headerShown: true }} />
			<Stack.Screen name="linker" options={{ title: 'Linker', headerShown: true }} />
			<Stack.Screen name="sync" options={{ title: 'Sync', headerShown: true }} />
			<Stack.Screen name="sync-play" options={{ title: 'SyncPlay', headerShown: true }} />
			<Stack.Screen name="login" options={{ title: 'Log In', presentation: 'modal', headerShown: false }} />
			<Stack.Screen name="shuffler" options={{ title: 'Shuffler', headerShown: true }} />
			<Stack.Screen name="shuffler-test" options={{ title: 'Shuffler Test', headerShown: true, presentation: 'formSheet' }} />
			<Stack.Screen name="statistics" options={{ title: 'Statistics', headerShown: true }} />
			<Stack.Screen name="themes" options={{ title: 'Themes', headerShown: true }} />
			<Stack.Screen name="settings/index" options={{ title: 'Settings', headerShown: true }} />
			<Stack.Screen name="settings/experimental" options={{ title: 'Experimental Settings', headerShown: true }} />
			<Stack.Screen name="settings/danger" options={{ title: 'Danger', headerShown: true }} />
			<Stack.Screen name="link" options={{ title: 'Link', headerShown: false, presentation: 'formSheet' }} />
			<Stack.Screen name="(shared)/add-to-playlists/[track]" options={{ title: 'Add To Playlist', presentation: 'modal', headerShown: false }} />
			<Stack.Screen name="(shared)/artist/[uri]" options={{ title: 'Artist', headerShown: false }} />
			<Stack.Screen name="(shared)/playlist/[uri]" options={{ title: 'Playlist', headerShown: false }} />
			<Stack.Screen name="(shared)/track-edit/[uid]" options={{ title: 'Edit Track', presentation: 'modal', headerShown: false }} />
			<Stack.Screen name="(shared)/track-info/[uid]" options={{ title: 'Track Info', presentation: 'modal', headerShown: false }} />
			<Stack.Screen name="(shared)/track-trim/[uid]" options={{ title: 'Trim Track', presentation: 'formSheet', sheetAllowedDetents: [0.6], headerShown: false }} />
			<Stack.Screen name="(shared)/player/lyrics" options={{ title: 'Lyrics', presentation: 'modal', headerShown: false }} />
			<Stack.Screen name="(shared)/player/queue" options={{ title: 'Queue', presentation: 'modal', headerShown: false }} />
			<Stack.Screen name="(shared)/player/settings" options={{ title: 'Settings', presentation: 'modal', headerShown: false }} />
			<Stack.Screen name="(shared)/player/visualizer" options={{ title: 'Visualizer', presentation: 'modal', headerShown: false }} />
			<Stack.Screen name="(shared)/album_grid" options={{ title: 'Albums', headerShown: false }} />
			<Stack.Screen name="(shared)/artist_grid" options={{ title: 'Artists', headerShown: false }} />
		</Stack>
	);
}
