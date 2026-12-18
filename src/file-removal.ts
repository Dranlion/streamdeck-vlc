import { execFile } from "node:child_process";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

export type RemovalErrorCode = "notFound" | "noBin" | "cancelled" | "inUse" | "failed";

export class RemovalError extends Error {
	readonly code: RemovalErrorCode;

	constructor(code: RemovalErrorCode, message: string) {
		super(message);
		this.name = "RemovalError";
		this.code = code;
	}
}

/** How files get removed; replaced by a fake in the tests. */
export type FileRemover = {
	/** Fails when the file can't go to a recycle bin. */
	checkRecycle(path: string): Promise<void>;
	recycle(path: string): Promise<void>;
	deletePermanently(path: string): Promise<void>;
};

const RELEASE_TIMEOUT_MS = 8000;

export const fileRemover: FileRemover = {
	checkRecycle: (path) => runRecycleScript("check", path),
	recycle: (path) => runRecycleScript("recycle", path),

	async deletePermanently(path) {
		// VLC needs a moment to close the file, and Windows refuses to delete an open one.
		const deadline = Date.now() + RELEASE_TIMEOUT_MS;
		for (;;) {
			try {
				return await unlink(path);
			} catch (err) {
				const code = (err as NodeJS.ErrnoException).code ?? "";
				if (code === "ENOENT") {
					throw new RemovalError("notFound", `File not found: ${path}`);
				}
				const inUse = ["EBUSY", "EPERM", "EACCES"].includes(code);
				if (!inUse || Date.now() > deadline) {
					throw new RemovalError(inUse ? "inUse" : "failed", `Can't delete the file: ${String(err)}`);
				}
				await sleep(200);
			}
		}
	},
};

const EXIT_CODES: Record<number, RemovalErrorCode> = { 10: "notFound", 11: "noBin", 12: "cancelled", 13: "inUse" };

function runRecycleScript(mode: "check" | "recycle", path: string): Promise<void> {
	if (process.platform !== "win32") {
		return Promise.reject(new RemovalError("noBin", "The recycle bin is only supported on Windows"));
	}

	const powershell = join(
		process.env.SystemRoot ?? "C:\\Windows",
		"System32\\WindowsPowerShell\\v1.0\\powershell.exe",
	);
	const args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"];
	const script = join(import.meta.dirname, "recycle.ps1");
	// The path goes through the environment, so no character in it needs escaping.
	const env = { ...process.env, VLC_SD_MODE: mode, VLC_SD_PATH: path };

	return new Promise((resolve, reject) => {
		execFile(powershell, [...args, script], { env, windowsHide: true, timeout: 120_000 }, (err, stdout) => {
			if (!err) {
				return resolve();
			}
			const code = (typeof err.code === "number" && EXIT_CODES[err.code]) || "failed";
			reject(new RemovalError(code, `Recycle script (${mode}): ${stdout.trim() || err.message}`));
		});
	});
}
