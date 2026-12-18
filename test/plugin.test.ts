import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { executeDelete, prepareDelete, toLocalPath } from "../src/delete-current.ts";
import { type FileRemover, fileRemover, RemovalError } from "../src/file-removal.ts";
import { VlcClient } from "../src/vlc-client.ts";
import { startFakeVlc } from "./fake-vlc.ts";

const dir = mkdtempSync(join(tmpdir(), "vlc-"));
after(() => rmSync(dir, { recursive: true }));

function media(id: number) {
	const path = join(dir, `film ${id} é#&%+.mkv`);
	writeFileSync(path, "x");
	return { id, path, uri: pathToFileURL(path).href };
}

test("seeks with an explicit sign and unit", async (t) => {
	const fake = await startFakeVlc(t, []);
	await fake.client.seekBy(30);
	await fake.client.seekBy(-10);
	assert.deepEqual(fake.vlc.requests, ["?command=seek&val=%2B30s", "?command=seek&val=-10s"]);
});

test("reports connection problems", async (t) => {
	const fake = await startFakeVlc(t, []);
	const client = new VlcClient();
	await assert.rejects(client.getStatus(), { code: "noPassword" });
	client.configure({ ...fake.settings, vlcPassword: "wrong" });
	await assert.rejects(client.getStatus(), { code: "unauthorized" });
	client.configure({ ...fake.settings, vlcPort: "1" });
	await assert.rejects(client.getStatus(), { code: "unreachable" });
});

test("deletes the current file only, then plays the next one", async (t) => {
	const [a, b] = [media(3), media(4)];
	const fake = await startFakeVlc(t, [a, b]);
	await executeDelete(fake.client, await prepareDelete(fake.client, "permanent"));
	assert.equal(existsSync(a.path), false);
	assert.equal(existsSync(b.path), true);
	assert.equal(fake.vlc.current, 4);
	assert.deepEqual(fake.vlc.items.map(({ id }) => id), [4]);
});

test("stops VLC when there is nothing else to play, or when it stays on the file", async (t) => {
	for (const options of [{ count: 1 }, { count: 2, ignoreNext: true }]) {
		const items = [media(3), media(4)].slice(0, options.count);
		const fake = await startFakeVlc(t, items, options);
		await executeDelete(fake.client, await prepareDelete(fake.client, "permanent"));
		assert.equal(fake.vlc.state, "stopped");
		assert.equal(existsSync(items[0]?.path ?? ""), false);
	}
});

test("deletes nothing when the media changed in the meantime", async (t) => {
	const [a, b] = [media(3), media(4)];
	const fake = await startFakeVlc(t, [a, b]);
	const target = await prepareDelete(fake.client, "permanent");
	fake.vlc.current = 4;
	await assert.rejects(executeDelete(fake.client, target), { code: "mediaChanged" });
	assert.ok(existsSync(a.path) && existsSync(b.path));
	assert.deepEqual(fake.vlc.requests, []);
});

test("keeps the file in playlist mode", async (t) => {
	const a = media(3);
	const fake = await startFakeVlc(t, [a, media(4)]);
	await executeDelete(fake.client, await prepareDelete(fake.client, "playlist"));
	assert.ok(existsSync(a.path));
	assert.deepEqual(fake.vlc.items.map(({ id }) => id), [4]);
});

test("leaves VLC alone when there is no recycle bin, and never falls back to a permanent deletion", async (t) => {
	const a = media(3);
	const fake = await startFakeVlc(t, [a]);
	const remover: FileRemover = {
		...fileRemover,
		checkRecycle: () => Promise.reject(new RemovalError("noBin", "network drive")),
		deletePermanently: () => assert.fail("must not be called"),
	};
	await assert.rejects(prepareDelete(fake.client, "recycle", remover), { code: "noBin" });
	assert.ok(existsSync(a.path));
	assert.deepEqual(fake.vlc.requests, []);
});

test("keeps the item in the playlist when the file can't be removed", async (t) => {
	const fake = await startFakeVlc(t, [media(3), media(4)]);
	const remover: FileRemover = {
		...fileRemover,
		checkRecycle: () => Promise.resolve(),
		recycle: () => Promise.reject(new RemovalError("inUse", "locked")),
	};
	const target = await prepareDelete(fake.client, "recycle", remover);
	await assert.rejects(executeDelete(fake.client, target, remover), { code: "inUse" });
	assert.deepEqual(fake.vlc.items.map(({ id }) => id), [3, 4]);
});

test("refuses streams, folders and an empty player", async (t) => {
	for (const uri of ["https://example.com/a.mp4", "dvd:///D:/", pathToFileURL(dir).href]) {
		const fake = await startFakeVlc(t, [{ id: 3, uri }]);
		await assert.rejects(prepareDelete(fake.client, "permanent"), { code: "notLocalFile" });
	}
	const fake = await startFakeVlc(t, []);
	await assert.rejects(prepareDelete(fake.client, "permanent"), { code: "noMedia" });
});

test("converts VLC's Windows URIs", () => {
	assert.equal(toLocalPath("file:///D:/Films/%C3%89t%C3%A9%20100%25%20%231.mkv", true), "D:\\Films\\Été 100% #1.mkv");
	assert.equal(toLocalPath("file://serveur/films/a.mkv", true), "\\\\serveur\\films\\a.mkv");
});
