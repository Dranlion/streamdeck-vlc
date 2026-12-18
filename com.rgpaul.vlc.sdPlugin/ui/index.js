"use strict";

const TEXTS = {
	en: {
		jump: "Jump",
		delete: "Deletion",
		recycle: "To the recycle bin",
		permanent: "Permanent",
		playlist: "From the playlist only",
		recycleHelp: "The file goes to the Windows recycle bin. Network drives and USB sticks have none: the key then refuses to delete.",
		permanentHelp: "The file is deleted for good, with no way back. Also works on network drives.",
		playlistHelp: "The file stays on the disk, it only leaves VLC's playlist.",
		connection: "VLC connection",
		host: "Host",
		port: "Port",
		password: "Password",
		connected: "Connected to VLC",
		noPassword: "Enter the password of VLC's web interface.",
		unauthorized: "VLC refused the password.",
		unreachable: "VLC is not reachable: is it running, with its web interface enabled?",
		unexpected: "VLC gave an unexpected answer.",
	},
	fr: {
		jump: "Saut",
		delete: "Suppression",
		recycle: "Vers la corbeille",
		permanent: "Définitive",
		playlist: "De la playlist seulement",
		recycleHelp: "Le fichier part dans la corbeille de Windows. Les lecteurs réseau et clés USB n'en ont pas : la touche refuse alors de supprimer.",
		permanentHelp: "Le fichier est effacé pour de bon, sans retour possible. Fonctionne aussi sur un lecteur réseau.",
		playlistHelp: "Le fichier reste sur le disque, il quitte seulement la playlist de VLC.",
		connection: "Connexion à VLC",
		host: "Hôte",
		port: "Port",
		password: "Mot de passe",
		connected: "Connecté à VLC",
		noPassword: "Saisis le mot de passe de l'interface web de VLC.",
		unauthorized: "VLC a refusé le mot de passe.",
		unreachable: "VLC est injoignable : est-il lancé, avec son interface web activée ?",
		unexpected: "VLC a donné une réponse inattendue.",
	},
	de: {
		jump: "Sprung",
		delete: "Löschen",
		recycle: "In den Papierkorb",
		permanent: "Endgültig",
		playlist: "Nur aus der Wiedergabeliste",
		recycleHelp: "Die Datei kommt in den Windows-Papierkorb. Netzlaufwerke und USB-Sticks haben keinen: Dann wird nicht gelöscht.",
		permanentHelp: "Die Datei wird endgültig gelöscht. Funktioniert auch auf Netzlaufwerken.",
		playlistHelp: "Die Datei bleibt erhalten und verlässt nur die VLC-Wiedergabeliste.",
		connection: "VLC-Verbindung",
		host: "Host",
		port: "Port",
		password: "Passwort",
		connected: "Mit VLC verbunden",
		noPassword: "Passwort der VLC-Weboberfläche eingeben.",
		unauthorized: "VLC hat das Passwort abgelehnt.",
		unreachable: "VLC ist nicht erreichbar: Läuft es mit aktivierter Weboberfläche?",
		unexpected: "VLC hat unerwartet geantwortet.",
	},
};

const GLOBAL_FIELDS = ["vlcHost", "vlcPort", "vlcPassword"];
const $ = (id) => document.getElementById(id);

// Called by Stream Deck once the page is loaded.
window.connectElgatoStreamDeckSocket = (port, uuid, registerEvent, info, actionInfo) => {
	const texts = TEXTS[JSON.parse(info).application.language] ?? TEXTS.en;
	const { action, context, payload } = JSON.parse(actionInfo);
	let settings = payload.settings ?? {};
	let globalSettings = {};

	const socket = new WebSocket(`ws://127.0.0.1:${port}`);
	const send = (message) => socket.send(JSON.stringify(message));

	for (const element of document.querySelectorAll("[data-i18n]")) {
		element.textContent = texts[element.dataset.i18n];
	}
	$("skip").hidden = !/\.(forward|backward)$/.test(action);
	$("delete").hidden = !action.endsWith(".delete");

	const showSettings = () => {
		$("seconds").value = String(settings.seconds ?? 10);
		$("mode").value = settings.mode ?? "recycle";
		$("mode-help").textContent = texts[`${$("mode").value}Help`];
		$("mode-help").classList.toggle("warning", $("mode").value === "permanent");
	};
	const saveSettings = (change) => {
		settings = { ...settings, ...change };
		send({ action, event: "setSettings", context: uuid, payload: settings });
		showSettings();
	};
	$("seconds").addEventListener("change", () => saveSettings({ seconds: Number($("seconds").value) }));
	$("mode").addEventListener("change", () => saveSettings({ mode: $("mode").value }));
	showSettings();

	for (const id of GLOBAL_FIELDS) {
		$(id).addEventListener("change", () => {
			globalSettings = { ...globalSettings, [id]: $(id).value };
			send({ event: "setGlobalSettings", context: uuid, payload: globalSettings });
		});
	}

	socket.addEventListener("open", () => {
		send({ event: registerEvent, uuid });
		send({ event: "getGlobalSettings", context: uuid });
	});

	socket.addEventListener("message", ({ data }) => {
		const message = JSON.parse(data);
		if (message.event === "didReceiveGlobalSettings") {
			globalSettings = message.payload.settings ?? {};
			for (const id of GLOBAL_FIELDS) {
				$(id).value = globalSettings[id] ?? "";
			}
		} else if (message.event === "didReceiveSettings" && message.context === context) {
			settings = message.payload.settings ?? {};
			showSettings();
		} else if (message.event === "sendToPropertyInspector" && message.payload?.event === "connection") {
			const { state } = message.payload;
			$("state").textContent = texts[state] ?? state;
			$("state").className = state === "connected" ? "ok" : "error";
		}
	});
};
