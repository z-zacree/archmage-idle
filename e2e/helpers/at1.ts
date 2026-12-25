import { deflateRawSync } from "node:zlib";

const XOR_KEY = "ArchmageTycoon2026xK9";
const XOR_KEY_BYTES = Buffer.from(XOR_KEY, "ascii");

function xorBuffer(buf: Buffer): Buffer {
	const out = Buffer.allocUnsafe(buf.length);
	for (let i = 0; i < buf.length; i++) {
		out[i] = buf[i] ^ XOR_KEY_BYTES[i % XOR_KEY_BYTES.length];
	}
	return out;
}

export function makeAt1Save(payload: Record<string, unknown>): string {
	const json = JSON.stringify(payload).replace(/[\u0100-\uFFFF]/g, (ch) => {
		return "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
	});
	return "AT1:" + xorBuffer(Buffer.from(json, "utf8")).toString("base64");
}

export function makeAt2Save(payload: Record<string, unknown>): string {
	const compressed = deflateRawSync(Buffer.from(JSON.stringify(payload), "utf8"));
	return "AT2:" + xorBuffer(compressed).toString("base64");
}
