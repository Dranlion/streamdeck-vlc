/** Client for the HTTP ("Web") interface of VLC 3.x. */

export type VlcSettings = {
	vlcHost?: string;
	vlcPort?: string;
	vlcPassword?: string;
};

export type VlcStatus = {
	state: "playing" | "paused" | "stopped";
	/** Playlist id of the current item; -1 when there is none. */
	currentplid: number;
	time: number;
	length: number;
	volume: number;
	information?: { category?: { meta?: Record<string, string> } };
};

export type PlaylistItem = { id: number; name: string; uri: string };

type PlaylistNode = {
	type: "node" | "leaf";
	id: string;
	name: string;
	uri?: string;
	children?: PlaylistNode[];
};

export type VlcErrorCode = "noPassword" | "unauthorized" | "unreachable" | "unexpected";

export class VlcError extends Error {
	readonly code: VlcErrorCode;

	constructor(code: VlcErrorCode, message: string) {
		super(message);
		this.name = "VlcError";
		this.code = code;
	}
}

const TIMEOUT_MS = 3000;

export class VlcClient {
	#settings: VlcSettings = {};

	configure(settings: VlcSettings): void {
		this.#settings = settings;
	}

	getStatus(): Promise<VlcStatus> {
		return this.#get("status.json");
	}

	/** Runs a command; VLC applies it asynchronously, so the returned status may still be the previous one. */
	command(command: string, params: Record<string, string> = {}): Promise<VlcStatus> {
		return this.#get("status.json", { command, ...params });
	}

	/** Jumps by the given number of seconds, relative to the current position. */
	seekBy(seconds: number): Promise<VlcStatus> {
		return this.command("seek", { val: `${seconds < 0 ? "-" : "+"}${Math.abs(seconds)}s` });
	}

	/** Items of the list (playlist or media library) that holds the given item; empty when it isn't found. */
	async getSiblings(id: number): Promise<PlaylistItem[]> {
		const root = await this.#get<PlaylistNode>("playlist.json");
		for (const list of root.children ?? []) {
			const items = leaves(list);
			if (items.some((item) => item.id === id)) {
				return items;
			}
		}
		return [];
	}

	async #get<T>(resource: string, params?: Record<string, string>): Promise<T> {
		const { vlcHost, vlcPort, vlcPassword } = this.#settings;
		if (!vlcPassword) {
			throw new VlcError("noPassword", "No VLC password configured");
		}

		// URLSearchParams encodes "+" as %2B, which VLC needs for relative values.
		const query = params ? `?${new URLSearchParams(params)}` : "";
		const url = `http://${vlcHost?.trim() || "localhost"}:${vlcPort?.trim() || "8080"}/requests/${resource}${query}`;

		let response: Response;
		let body: string;
		try {
			response = await fetch(url, {
				headers: { Authorization: `Basic ${Buffer.from(`:${vlcPassword}`).toString("base64")}` },
				signal: AbortSignal.timeout(TIMEOUT_MS),
			});
			body = await response.text();
		} catch (err) {
			throw new VlcError("unreachable", `VLC is unreachable: ${describe(err)}`);
		}

		if (response.status === 401 || response.status === 403) {
			throw new VlcError("unauthorized", `VLC refused the password (HTTP ${response.status})`);
		}
		if (!response.ok) {
			throw new VlcError("unexpected", `VLC answered HTTP ${response.status}`);
		}
		try {
			return JSON.parse(body) as T;
		} catch {
			throw new VlcError("unexpected", "VLC answered with invalid JSON");
		}
	}
}

function leaves(node: PlaylistNode): PlaylistItem[] {
	if (node.type === "leaf") {
		return [{ id: Number(node.id), name: node.name, uri: node.uri ?? "" }];
	}
	return (node.children ?? []).flatMap(leaves);
}

function describe(err: unknown): string {
	if (err instanceof Error) {
		return err.cause instanceof Error ? `${err.message} (${err.cause.message})` : err.message;
	}
	return String(err);
}
