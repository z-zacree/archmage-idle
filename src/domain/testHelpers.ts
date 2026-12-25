import { deflateSync } from "fflate";
import { AT2_PREFIX, SAVE_XOR_KEY } from "./saveCodec";
import type { DecodedSave } from "./saveTypes";
import type { StorageAdapter } from "./session";

const UTF8_ENCODER = new TextEncoder();
const XOR_KEY_BYTES = UTF8_ENCODER.encode(SAVE_XOR_KEY);

export function encodeAt2SaveString(payload: Record<string, unknown> | DecodedSave): string {
	const compressed = deflateSync(UTF8_ENCODER.encode(JSON.stringify(payload)));
	const xored = new Uint8Array(compressed.length);
	for (let i = 0; i < compressed.length; i++) {
		xored[i] = compressed[i] ^ XOR_KEY_BYTES[i % XOR_KEY_BYTES.length];
	}
	return AT2_PREFIX + Buffer.from(xored).toString("base64");
}

export function createMemoryStorage(): StorageAdapter {
	const store = new Map<string, string>();
	return {
		getItem: (k) => store.get(k) ?? null,
		setItem: (k, v) => {
			store.set(k, v);
		},
		removeItem: (k) => {
			store.delete(k);
		},
	};
}

export function makeSave(overrides: Partial<DecodedSave> = {}): DecodedSave {
	return {
		version: 17,
		appVersion: "3.2.6",
		gameVersion: "3.2.6",
		timestamp: 1765000000000,
		activeGameMode: "standard",
		player: { gold: 100000, guildMarks: 50 },
		...overrides,
	};
}
