import { lstat } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { type FileRemover, fileRemover } from "./file-removal.ts";
import type { PlaylistItem, VlcClient, VlcStatus } from "./vlc-client.ts";

/**
 * recycle: send the file to the recycle bin; permanent: delete it for good;
 * playlist: leave the file alone and only remove the item from VLC's playlist.
 */
export type DeleteMode = "recycle" | "permanent" | "playlist";

export type DeleteErrorCode = "noMedia" | "mediaChanged" | "notLocalFile" | "vlcBusy";

export class DeleteError extends Error {
	readonly code: DeleteErrorCode;

	constructor(code: DeleteErrorCode, message: string) {
		super(message);
		this.name = "DeleteError";
		this.code = code;
	}
}

/** What will be deleted, resolved when the key goes down. */
export type DeleteTarget = { item: PlaylistItem; mode: DeleteMode; path?: string };

/** Finds the current media and makes sure it can be deleted, without touching anything. */
export async function prepareDelete(
	vlc: VlcClient,
	mode: DeleteMode,
	remover: FileRemover = fileRemover,
): Promise<DeleteTarget> {
	const status = await vlc.getStatus();
	const item = (await vlc.getSiblings(status.currentplid)).find(({ id }) => id === status.currentplid);
	if (!item || status.state === "stopped") {
		throw new DeleteError("noMedia", "Nothing is playing");
	}
	if (mode === "playlist") {
		return { item, mode };
	}

	const path = toLocalPath(item.uri);
	const isFile = await lstat(path).then(
		(stats) => stats.isFile(),
		() => false,
	);
	if (!isFile) {
		throw new DeleteError("notLocalFile", `Not a regular file: ${path}`);
	}
	if (mode === "recycle") {
		await remover.checkRecycle(path);
	}
	return { item, mode, path };
}

/**
 * Deletes the target, provided that it is still what VLC plays. VLC first moves on to the next item (or stops),
 * because Windows can't delete a file that is open. The item leaves the playlist last, so that a failure keeps it there.
 */
export async function executeDelete(
	vlc: VlcClient,
	{ item, mode, path }: DeleteTarget,
	remover: FileRemover = fileRemover,
): Promise<void> {
	const status = await vlc.getStatus();
	const siblings = await vlc.getSiblings(item.id);
	if (status.currentplid !== item.id || !siblings.some(({ id, uri }) => id === item.id && uri === item.uri)) {
		throw new DeleteError("mediaChanged", "The media changed while the key was held");
	}

	await leaveItem(vlc, item.id, siblings.length > 1);

	if (path !== undefined) {
		await (mode === "permanent" ? remover.deletePermanently(path) : remover.recycle(path));
	}
	await vlc.command("pl_delete", { id: String(item.id) });
}

async function leaveItem(vlc: VlcClient, id: number, hasOthers: boolean): Promise<void> {
	if (hasOthers) {
		await vlc.command("pl_next");
		if (await waitFor(vlc, (status) => status.currentplid !== id)) {
			return;
		}
	}
	await vlc.command("pl_stop");
	if (!(await waitFor(vlc, (status) => status.state === "stopped"))) {
		throw new DeleteError("vlcBusy", "VLC did not stop playing the file");
	}
}

async function waitFor(vlc: VlcClient, condition: (status: VlcStatus) => boolean): Promise<boolean> {
	for (let attempt = 0; attempt < 20; attempt++) {
		if (condition(await vlc.getStatus())) {
			return true;
		}
		await sleep(100);
	}
	return false;
}

/** Converts VLC's URI to a path; network shares (file://server/share/...) are fine on Windows. */
export function toLocalPath(uri: string, windows = process.platform === "win32"): string {
	if (/^file:/i.test(uri)) {
		try {
			return fileURLToPath(uri, { windows });
		} catch {
			// Reported below.
		}
	}
	throw new DeleteError("notLocalFile", `Not a local file: ${uri}`);
}
