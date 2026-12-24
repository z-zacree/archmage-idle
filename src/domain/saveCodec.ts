import type { DecodedSave } from "./saveTypes";
import { CloudCompressedSaveSchema, DecodedSaveSchema } from "./schemas/save";

export const AT1_PREFIX = "AT1:";
export const AT1_XOR_KEY = "ArchmageTycoon2026xK9";

export type SaveDecodeErrorCode =
	| "EMPTY_INPUT"
	| "INVALID_FORMAT"
	| "INVALID_BASE64"
	| "INVALID_JSON"
	| "INVALID_SCHEMA"
	| "UNSUPPORTED_TURBO_MODE"
	| "INCOMPATIBLE_MAJOR_VERSION";

export class SaveDecodeError extends Error {
	readonly code: SaveDecodeErrorCode;

	constructor(code: SaveDecodeErrorCode, message: string) {
		super(message);
		this.name = "SaveDecodeError";
		this.code = code;
	}
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function escapeNonAscii(str: string): string {
	return str.replace(/[\u0100-\uFFFF]/g, (ch) => {
		return "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
	});
}

function xorLatin1(input: string, key = AT1_XOR_KEY): string {
	let out = "";
	const kLen = key.length;
	for (let i = 0; i < input.length; i++) {
		out += String.fromCharCode((input.charCodeAt(i) & 0xff) ^ key.charCodeAt(i % kLen));
	}
	return out;
}

function toBase64(binary: string): string {
	if (typeof globalThis.btoa === "function") return globalThis.btoa(binary);
	return Buffer.from(binary, "binary").toString("base64");
}

function fromBase64(b64: string): string {
	const cleaned = b64.replace(/\s+/g, "");
	if (!cleaned || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 !== 0) {
		throw new SaveDecodeError(
			"INVALID_BASE64",
			"Save payload is not valid Base64. Make sure you copied the full AT1: save export.",
		);
	}
	try {
		if (typeof globalThis.atob === "function") return globalThis.atob(cleaned);
		return Buffer.from(cleaned, "base64").toString("binary");
	} catch {
		throw new SaveDecodeError("INVALID_BASE64", "Failed to decode Base64 AT1: payload.");
	}
}

function expandCloudKeys(node: unknown, dict: readonly string[]): unknown {
	if (Array.isArray(node)) return node.map((v) => expandCloudKeys(v, dict));
	if (isPlainRecord(node)) {
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(node)) {
			let realKey = k;
			if (k.startsWith("_") && k.length > 1) {
				const idx = parseInt(k.slice(1), 36);
				if (Number.isInteger(idx) && idx >= 0 && idx < dict.length) {
					realKey = dict[idx];
				}
			}
			out[realKey] = expandCloudKeys(v, dict);
		}
		return out;
	}
	return node;
}

export function encodeSaveString(payload: Record<string, unknown> | DecodedSave): string {
	const json = escapeNonAscii(JSON.stringify(payload));
	return AT1_PREFIX + toBase64(xorLatin1(json));
}

export function decodeSaveString(rawInput: string): DecodedSave {
	const trimmed = rawInput.trim();
	if (!trimmed) {
		throw new SaveDecodeError(
			"EMPTY_INPUT",
			"Save input is empty. Paste an AT1: save string or drop a .txt save export.",
		);
	}

	let jsonText: string;
	if (trimmed.startsWith(AT1_PREFIX)) {
		const binary = fromBase64(trimmed.slice(AT1_PREFIX.length));
		jsonText = xorLatin1(binary);
	} else if (trimmed.startsWith("{")) {
		jsonText = trimmed;
	} else {
		throw new SaveDecodeError(
			"INVALID_FORMAT",
			'Unrecognized save format. Archmage Idle save exports start with "AT1:".',
		);
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(jsonText);
	} catch {
		throw new SaveDecodeError(
			"INVALID_JSON",
			"Corrupted or truncated save JSON. Please export a fresh save from Archmage Idle.",
		);
	}

	if (!isPlainRecord(parsed)) {
		throw new SaveDecodeError("INVALID_JSON", "Save payload must decode to a JSON object.");
	}

	let candidate: Record<string, unknown> = parsed;
	const compressed = CloudCompressedSaveSchema.safeParse(parsed);
	if (compressed.success) {
		const expanded = expandCloudKeys(compressed.data.d, compressed.data.k);
		if (!isPlainRecord(expanded)) {
			throw new SaveDecodeError(
				"INVALID_SCHEMA",
				"Cloud-compressed save data must expand to a JSON object.",
			);
		}
		candidate = expanded;
	}

	const normalized: Record<string, unknown> = {
		...candidate,
		timestamp: candidate.timestamp === undefined ? Date.now() : candidate.timestamp,
		activeGameMode:
			candidate.activeGameMode === undefined ? "standard" : candidate.activeGameMode,
	};

	if (
		typeof normalized.activeGameMode === "string" &&
		normalized.activeGameMode.toLowerCase().startsWith("turbo")
	) {
		throw new SaveDecodeError(
			"UNSUPPORTED_TURBO_MODE",
			"Turbo mode saves are not supported yet — Standard mode only.",
		);
	}

	const validated = DecodedSaveSchema.safeParse(normalized);
	if (!validated.success) {
		const firstIssue = validated.error.issues[0];
		const pathLabel = firstIssue?.path.length ? `${firstIssue.path.join(".")}: ` : "";
		throw new SaveDecodeError(
			"INVALID_SCHEMA",
			`Save file does not match the expected Archmage Idle schema (${pathLabel}${firstIssue?.message ?? "invalid structure"}).`,
		);
	}

	return validated.data;
}

export function readMapEntries<K extends string | number, V>(
	raw: [K, V, ...unknown[]][] | V[] | Record<string, V> | undefined | null,
	key?: string | ((entry: Record<string, unknown>) => string | number),
): [string, V][] {
	if (!raw || typeof raw !== "object") return [];
	if (!Array.isArray(raw)) return Object.entries(raw);

	const entries: [string, V][] = [];

	for (const entry of raw) {
		if (Array.isArray(entry)) {
			if (entry.length >= 2) {
				entries.push([String(entry[0]), entry[1]]);
			}
			continue;
		}

		if (!isPlainRecord(entry) || key === undefined) {
			continue;
		}

		const id = typeof key === "function" ? key(entry) : entry[key];

		if (typeof id === "string" || typeof id === "number") {
			entries.push([String(id), entry]);
		}
	}

	return entries;
}
