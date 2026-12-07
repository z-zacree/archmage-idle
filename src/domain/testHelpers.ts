import type { DecodedSave } from "./saveTypes";
import type { StorageAdapter } from "./session";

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
		appVersion: "3.0.10",
		gameVersion: "3.0.10",
		timestamp: 1765000000000,
		activeGameMode: "standard",
		player: { gold: 100000, guildMarks: 50 },
		...overrides,
	};
}
