import { useEffect, useState } from 'react';
import { SharePlay, SharePlayEvent, type SharePlaySnapshot } from 'react-native-everything-player';
import { shareplay_guest } from '@illusive/shareplay';

export default function useSharePlay(): SharePlaySnapshot {
	const [snapshot, set_snapshot] = useState(() => SharePlay.getSnapshot());
	useEffect(() => {
		set_snapshot(SharePlay.getSnapshot());
		const subscription = SharePlay.addEventListener(SharePlayEvent.Changed, set_snapshot);
		return () => subscription.remove();
	}, []);
	return snapshot;
}

export function useSharePlayGuest(): boolean {
	const [guest, set_guest] = useState(shareplay_guest);
	useEffect(() => {
		set_guest(shareplay_guest());
		const subscription = SharePlay.addEventListener(SharePlayEvent.Changed, () => set_guest(shareplay_guest()));
		return () => subscription.remove();
	}, []);
	return guest;
}
