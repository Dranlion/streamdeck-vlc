import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { TestContext } from "node:test";
import { VlcClient } from "../src/vlc-client.ts";

type Item = { id: number; uri: string };

/** Minimal imitation of VLC's HTTP interface. */
export async function startFakeVlc(t: TestContext, items: Item[], { ignoreNext = false } = {}) {
	const vlc = { items: [...items], current: items[0]?.id ?? -1, state: "playing", requests: [] as string[] };

	const server = createServer((req, res) => {
		if (req.headers.authorization !== `Basic ${Buffer.from(":secret").toString("base64")}`) {
			res.writeHead(401).end();
			return;
		}
		const url = new URL(req.url ?? "", "http://vlc");
		const command = url.searchParams.get("command");
		if (command) {
			vlc.requests.push(url.search);
		}
		if (command === "pl_next" && !ignoreNext) {
			const index = vlc.items.findIndex(({ id }) => id === vlc.current);
			vlc.current = vlc.items[(index + 1) % vlc.items.length]?.id ?? -1;
		} else if (command === "pl_stop") {
			vlc.state = "stopped";
			vlc.current = -1;
		} else if (command === "pl_delete") {
			vlc.items = vlc.items.filter(({ id }) => id !== Number(url.searchParams.get("id")));
		}
		const leaves = vlc.items.map(({ id, uri }) => ({ type: "leaf", id: String(id), name: uri, uri }));
		res.end(
			JSON.stringify(
				url.pathname.endsWith("playlist.json")
					? {
							type: "node",
							id: "0",
							children: [
								{ type: "node", id: "1", name: "Playlist", children: [{ type: "node", id: "9", children: leaves }] },
								{ type: "node", id: "2", name: "Media Library", children: [] },
							],
						}
					: { state: vlc.state, currentplid: vlc.current, time: 1, length: 100, volume: 256 },
			),
		);
	});
	t.after(() => server.close());
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));

	const client = new VlcClient();
	const settings = { vlcHost: "127.0.0.1", vlcPort: String((server.address() as AddressInfo).port), vlcPassword: "secret" };
	client.configure(settings);
	return { vlc, client, settings };
}
