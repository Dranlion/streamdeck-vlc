import streamDeck from "@elgato/streamdeck";
import { DeleteMedia } from "./actions/delete-media.ts";
import { Next, Pause, Play, PlayPause, Previous, Title, VolumeDown, VolumeUp } from "./actions/playback.ts";
import { SkipBackward, SkipForward } from "./actions/skip.ts";
import { monitor } from "./monitor.ts";
import type { VlcSettings } from "./vlc-client.ts";

for (const Action of [
	Title,
	Play,
	Pause,
	PlayPause,
	Next,
	Previous,
	VolumeUp,
	VolumeDown,
	SkipForward,
	SkipBackward,
	DeleteMedia,
]) {
	streamDeck.actions.registerAction(new Action());
}

// Tell the property inspector whether VLC answers.
function sendConnection(): void {
	if (streamDeck.ui.action && monitor.connection) {
		void streamDeck.ui.sendToPropertyInspector({ event: "connection", state: monitor.connection });
	}
}
monitor.onUpdate(sendConnection);
streamDeck.ui.onDidAppear(() => monitor.refresh());

streamDeck.settings.onDidReceiveGlobalSettings<VlcSettings>((ev) => monitor.configure(ev.settings));

await streamDeck.connect();
monitor.configure(await streamDeck.settings.getGlobalSettings<VlcSettings>());
