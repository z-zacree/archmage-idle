const XOR_KEY = "ArchmageTycoon2026xK9";

export function makeAt1Save(payload: Record<string, unknown>): string {
	const json = JSON.stringify(payload).replace(/[\u0100-\uFFFF]/g, (ch) => {
		return "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
	});
	let xored = "";
	for (let i = 0; i < json.length; i++) {
		xored += String.fromCharCode(
			(json.charCodeAt(i) & 0xff) ^ XOR_KEY.charCodeAt(i % XOR_KEY.length),
		);
	}
	return "AT1:" + Buffer.from(xored, "binary").toString("base64");
}
