import { action, type Action, type DidReceiveSettingsEvent, type WillAppearEvent } from "@elgato/streamdeck";
import { skipImage } from "../images.ts";
import type { VlcClient } from "../vlc-client.ts";
import { CommandAction } from "./base.ts";

type SkipSettings = { seconds?: number };

const DURATIONS = [10, 20, 30];

function secondsOf(settings: SkipSettings): number {
	const seconds = Number(settings.seconds);
	return DURATIONS.includes(seconds) ? seconds : 10;
}

abstract class Skip extends CommandAction<SkipSettings> {
	protected abstract readonly direction: "forward" | "backward";

	override async onWillAppear(ev: WillAppearEvent<SkipSettings>): Promise<void> {
		await super.onWillAppear(ev);
		await this.#draw(ev.action, ev.payload.settings);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<SkipSettings>): Promise<void> {
		return this.#draw(ev.action, ev.payload.settings);
	}

	protected override async send(client: VlcClient, settings: SkipSettings): Promise<void> {
		const seconds = secondsOf(settings);
		const status = await client.seekBy(this.direction === "forward" ? seconds : -seconds);
		if (status.state === "stopped") {
			throw new Error("Nothing is playing");
		}
	}

	async #draw(key: Action<SkipSettings>, settings: SkipSettings): Promise<void> {
		if (key.isKey()) {
			await key.setImage(skipImage(this.direction, secondsOf(settings)));
		}
	}
}

@action({ UUID: "com.rgpaul.vlc.forward" })
export class SkipForward extends Skip {
	protected override readonly direction = "forward";
}

@action({ UUID: "com.rgpaul.vlc.backward" })
export class SkipBackward extends Skip {
	protected override readonly direction = "backward";
}
