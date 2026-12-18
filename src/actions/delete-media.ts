import streamDeck, {
	action,
	type KeyAction,
	type KeyDownEvent,
	type KeyUpEvent,
	type WillDisappearEvent,
} from "@elgato/streamdeck";
import { type DeleteMode, type DeleteTarget, executeDelete, prepareDelete } from "../delete-current.ts";
import { holdImage, messageImage } from "../images.ts";
import { monitor } from "../monitor.ts";
import { VlcAction } from "./base.ts";

type DeleteSettings = { mode?: DeleteMode };

const HOLD_MS = 3000;
const FRAME_MS = 200;
const MESSAGE_MS = 3000;

/** Deletes the media being played, once its key has been held for three seconds. */
@action({ UUID: "com.rgpaul.vlc.delete" })
export class DeleteMedia extends VlcAction<DeleteSettings> {
	/** Keys being held. */
	readonly #holds = new Map<string, AbortController>();
	/** One deletion at a time, whatever the number of keys. */
	#deleting = false;

	override async onKeyDown(ev: KeyDownEvent<DeleteSettings>): Promise<void> {
		const key = ev.action;
		if (this.#deleting || this.#holds.has(key.id)) {
			return;
		}

		const hold = new AbortController();
		this.#holds.set(key.id, hold);
		const { mode } = ev.payload.settings;
		// What is playing now is what gets deleted: executeDelete() refuses if it changes in the meantime.
		const preparation = prepareDelete(monitor.client, mode === "permanent" || mode === "playlist" ? mode : "recycle");

		try {
			const [target] = await Promise.all([preparation, this.#countdown(key, hold.signal)]);
			if (!hold.signal.aborted && !this.#deleting) {
				await this.#delete(key, target);
			}
			await key.setImage();
		} catch (err) {
			const aborted = hold.signal.aborted;
			hold.abort(); // stops the countdown when the preparation failed
			if (aborted) {
				await key.setImage();
			} else {
				await this.#showError(key, err);
			}
		} finally {
			this.#holds.delete(key.id);
		}
	}

	override onKeyUp(ev: KeyUpEvent<DeleteSettings>): void {
		this.#holds.get(ev.action.id)?.abort();
	}

	override async onWillDisappear(ev: WillDisappearEvent<DeleteSettings>): Promise<void> {
		this.#holds.get(ev.action.id)?.abort();
		await super.onWillDisappear(ev);
	}

	/** Resolves when the key has been held long enough, or as soon as it is released. */
	async #countdown(key: KeyAction<DeleteSettings>, released: AbortSignal): Promise<void> {
		const start = performance.now();
		for (;;) {
			const elapsed = performance.now() - start;
			if (released.aborted) {
				return key.setImage();
			}
			if (elapsed >= HOLD_MS) {
				break;
			}
			void key.setImage(holdImage(elapsed / HOLD_MS, Math.ceil((HOLD_MS - elapsed) / 1000)));
			await new Promise<void>((resolve) => {
				const done = () => {
					clearTimeout(timer);
					released.removeEventListener("abort", done);
					resolve();
				};
				const timer = setTimeout(done, Math.min(FRAME_MS, HOLD_MS - elapsed));
				released.addEventListener("abort", done);
			});
		}
		// If the computer lagged, a release may be waiting to be read: let it through before concluding.
		await new Promise((resolve) => setTimeout(resolve, 50));
	}

	async #delete(key: KeyAction<DeleteSettings>, target: DeleteTarget): Promise<void> {
		this.#deleting = true;
		try {
			await key.setImage(messageImage(["..."]));
			await monitor.run((client) => executeDelete(client, target));
			streamDeck.logger.info(`Deleted (${target.mode}): ${target.path ?? target.item.uri}`);
			await key.showOk();
		} finally {
			this.#deleting = false;
		}
	}

	async #showError(key: KeyAction<DeleteSettings>, err: unknown): Promise<void> {
		streamDeck.logger.warn(`Delete: ${String(err)}`);
		const code = err instanceof Error && "code" in err ? String(err.code) : "failed";
		const id = `delete.${code}`;
		const message = streamDeck.i18n.translate(id);
		await key.setImage(messageImage((message === id ? "?" : message).split("\n")));
		await new Promise((resolve) => setTimeout(resolve, MESSAGE_MS));
		await key.setImage();
	}
}
