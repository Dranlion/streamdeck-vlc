import streamDeck, {
	SingletonAction,
	type KeyDownEvent,
	type WillAppearEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import type { JsonObject } from "@elgato/utils";
import { monitor } from "../monitor.ts";
import type { VlcClient } from "../vlc-client.ts";

/** Key that keeps the monitor running while it is visible. */
export abstract class VlcAction<T extends JsonObject = JsonObject> extends SingletonAction<T> {
	override onWillAppear(_ev: WillAppearEvent<T>): void | Promise<void> {
		monitor.keyAppeared();
	}

	override onWillDisappear(_ev: WillDisappearEvent<T>): void | Promise<void> {
		monitor.keyDisappeared();
	}
}

/** Key that sends something to VLC when pressed, and shows an alert when that fails. */
export abstract class CommandAction<T extends JsonObject = JsonObject> extends VlcAction<T> {
	protected abstract send(client: VlcClient, settings: T): Promise<unknown>;

	override async onKeyDown(ev: KeyDownEvent<T>): Promise<void> {
		try {
			await monitor.run((client) => this.send(client, ev.payload.settings));
		} catch (err) {
			streamDeck.logger.warn(`${this.manifestId}: ${String(err)}`);
			await ev.action.showAlert();
		}
	}
}
