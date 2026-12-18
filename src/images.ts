/** Key images drawn at runtime, in the style of the bundled ones. */

const ORANGE = "#bc7000";
const RED = "#b3261e";
const WHITE = "#eee";

function key(background: string, content: string): string {
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">` +
		`<rect width="144" height="144" fill="${background}"/>${content}</svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function text(value: string | number, y: number, size: number): string {
	const escaped = String(value).replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
	return (
		`<text x="72" y="${y}" fill="${WHITE}" font-family="Arial, Helvetica, sans-serif" font-weight="bold" ` +
		`font-size="${size}" text-anchor="middle">${escaped}</text>`
	);
}

/** Circular arrow around the number of seconds. */
export function skipImage(direction: "forward" | "backward", seconds: number): string {
	const mirror = direction === "backward" ? ` transform="translate(144 0) scale(-1 1)"` : "";
	const arrow =
		`<g${mirror}><path d="M72 28A46 46 0 1 0 118 74" fill="none" stroke="${WHITE}" stroke-width="9" stroke-linecap="round"/>` +
		`<path d="M70 8L98 28L70 48Z" fill="${WHITE}"/></g>`;
	return key(ORANGE, arrow + text(seconds, 89, 42));
}

/** Ring that fills up while the key is held, around the seconds left. */
export function holdImage(progress: number, secondsLeft: number): string {
	const length = 2 * Math.PI * 54;
	const ring =
		`<circle cx="72" cy="72" r="54" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="12"/>` +
		`<circle cx="72" cy="72" r="54" fill="none" stroke="${WHITE}" stroke-width="12" ` +
		`stroke-dasharray="${(length * progress).toFixed(1)} ${length.toFixed(1)}" transform="rotate(-90 72 72)"/>`;
	return key(RED, ring + text(secondsLeft, 92, 56));
}

/** Short message, one line per array item. */
export function messageImage(lines: string[]): string {
	const top = 72 - (lines.length - 1) * 14 + 8;
	return key(RED, lines.map((line, i) => text(line, top + i * 28, 23)).join(""));
}
