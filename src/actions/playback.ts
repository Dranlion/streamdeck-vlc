import { action, type WillAppearEvent } from "@elgato/streamdeck";
import { monitor } from "../monitor.ts";
import type { VlcClient, VlcStatus } from "../vlc-client.ts";
import { CommandAction, VlcAction } from "./base.ts";

@action({ UUID: "com.rgpaul.vlc.play" })
export class Play extends CommandAction {
	protected override send(client: VlcClient): Promise<unknown> {
		// Also resumes a paused media.
		return client.command("pl_play");
	}
}

@action({ UUID: "com.rgpaul.vlc.pause" })
export class Pause extends CommandAction {
	protected override send(client: VlcClient): Promise<unknown> {
		return client.command("pl_forcepause");
	}
}

@action({ UUID: "com.rgpaul.vlc.playpause" })
export class PlayPause extends CommandAction {
	constructor() {
		super();
		monitor.onUpdate(() => this.#showState());
	}

	override onWillAppear(ev: WillAppearEvent): void {
		super.onWillAppear(ev);
		this.#showState();
	}

	protected override send(client: VlcClient): Promise<unknown> {
		// Toggles, and starts the playlist when VLC is stopped.
		return client.command("pl_pause");
	}

	#showState(): void {
		const state = monitor.status?.state === "playing" ? 1 : 0;
		for (const key of this.actions) {
			if (key.isKey()) {
				void key.setState(state);
			}
		}
	}
}

@action({ UUID: "com.rgpaul.vlc.next" })
export class Next extends CommandAction {
	protected override send(client: VlcClient): Promise<unknown> {
		return client.command("pl_next");
	}
}

@action({ UUID: "com.rgpaul.vlc.prev" })
export class Previous extends CommandAction {
	protected override send(client: VlcClient): Promise<unknown> {
		return client.command("pl_previous");
	}
}

@action({ UUID: "com.rgpaul.vlc.volumeup" })
export class VolumeUp extends CommandAction {
	protected override send(client: VlcClient): Promise<unknown> {
		return client.command("volume", { val: "+10" });
	}
}

@action({ UUID: "com.rgpaul.vlc.volumedown" })
export class VolumeDown extends CommandAction {
	protected override send(client: VlcClient): Promise<unknown> {
		return client.command("volume", { val: "-10" });
	}
}

@action({ UUID: "com.rgpaul.vlc.title" })
export class Title extends VlcAction {
	#shown: string | undefined;

	constructor() {
		super();
		monitor.onUpdate(() => {
			if (titleOf(monitor.status) !== this.#shown) {
				this.#showTitle();
			}
		});
	}

	override onWillAppear(ev: WillAppearEvent): void {
		super.onWillAppear(ev);
		this.#showTitle();
	}

	#showTitle(): void {
		this.#shown = titleOf(monitor.status);
		for (const key of this.actions) {
			if (key.isKey()) {
				void key.setTitle(this.#shown);
			}
		}
	}
}

/** Title tag of the media, or its file name: most video files have no title tag. */
function titleOf(status: VlcStatus | undefined): string {
	const meta = status?.information?.category?.meta;
	return meta?.title || meta?.filename?.replace(/\.[^.]{1,5}$/, "") || "";
}
