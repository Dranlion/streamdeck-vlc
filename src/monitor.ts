import { VlcClient, VlcError, type VlcErrorCode, type VlcSettings, type VlcStatus } from "./vlc-client.ts";

export type ConnectionState = "connected" | VlcErrorCode;

const POLL_MS = 2000;
const POLL_UNREACHABLE_MS = 5000;
/** VLC applies commands asynchronously: wait a little before reading the result. */
const AFTER_COMMAND_MS = 250;

/** Polls VLC while at least one key is visible, and tells the listeners about it. */
export class VlcMonitor {
	readonly client = new VlcClient();
	status: VlcStatus | undefined;
	connection: ConnectionState | undefined;

	readonly #listeners = new Set<() => void>();
	#visible = 0;
	#timer: NodeJS.Timeout | undefined;
	#poll = 0;

	configure(settings: VlcSettings): void {
		this.client.configure(settings);
		this.refresh();
	}

	onUpdate(listener: () => void): void {
		this.#listeners.add(listener);
	}

	keyAppeared(): void {
		if (this.#visible++ === 0) {
			this.refresh();
		}
	}

	keyDisappeared(): void {
		this.#visible = Math.max(0, this.#visible - 1);
		if (this.#visible === 0) {
			clearTimeout(this.#timer);
		}
	}

	refresh(delay = 0): void {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => void this.#update(), delay);
	}

	/** Runs something on VLC, then refreshes the keys whether it worked or not. */
	async run<T>(task: (client: VlcClient) => Promise<T>): Promise<T> {
		try {
			return await task(this.client);
		} finally {
			this.refresh(AFTER_COMMAND_MS);
		}
	}

	async #update(): Promise<void> {
		const poll = ++this.#poll;
		let status: VlcStatus | undefined;
		let connection: ConnectionState;
		try {
			status = await this.client.getStatus();
			connection = "connected";
		} catch (err) {
			connection = err instanceof VlcError ? err.code : "unexpected";
		}
		if (poll !== this.#poll) {
			return; // a newer poll is on its way
		}

		this.status = status;
		this.connection = connection;
		for (const listener of this.#listeners) {
			listener();
		}
		if (this.#visible > 0) {
			this.refresh(connection === "connected" ? POLL_MS : POLL_UNREACHABLE_MS);
		}
	}
}

export const monitor = new VlcMonitor();
