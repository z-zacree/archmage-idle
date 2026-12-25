import { Inflate } from "fflate";
import type { DecodedSave } from "./saveTypes";
import { isCloudCompressedSave, validateDecodedSave } from "./saveValidator";

export const AT1_PREFIX = "AT1:";
export const AT2_PREFIX = "AT2:";
export const SAVE_XOR_KEY = "ArchmageTycoon2026xK9";
/** @deprecated Prefer `SAVE_XOR_KEY`; kept for backward compatibility. */
export const AT1_XOR_KEY = SAVE_XOR_KEY;

export const MAX_SAVE_INPUT_CHARS = 10 * 1024 * 1024;
export const MAX_DECOMPRESSED_BYTES = 20 * 1024 * 1024;

const INFLATE_CHUNK_BYTES = 4096;
const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });
const XOR_KEY_BYTES = UTF8_ENCODER.encode(SAVE_XOR_KEY);

export type SaveDecodeErrorCode =
	| "EMPTY_INPUT"
	| "INVALID_FORMAT"
	| "INVALID_BASE64"
	| "DECOMPRESSION_FAILED"
	| "INVALID_UTF8"
	| "PAYLOAD_TOO_LARGE"
	| "INVALID_JSON"
	| "INVALID_SCHEMA"
	| "UNSUPPORTED_TURBO_MODE"
	| "INCOMPATIBLE_MAJOR_VERSION";

export interface DecodeSaveOptions {
	maxInputChars?: number;
	maxDecompressedBytes?: number;
}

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

function xorBytes(input: Uint8Array, keyBytes: Uint8Array = XOR_KEY_BYTES): Uint8Array {
	const out = new Uint8Array(input.length);
	const kLen = keyBytes.length;
	for (let i = 0; i < input.length; i++) {
		out[i] = input[i] ^ keyBytes[i % kLen];
	}
	return out;
}

function bytesToBase64(bytes: Uint8Array): string {
	if (typeof globalThis.btoa === "function") {
		let binary = "";
		const step = 0x8000;
		for (let i = 0; i < bytes.length; i += step) {
			binary += String.fromCharCode(...bytes.subarray(i, i + step));
		}
		return globalThis.btoa(binary);
	}
	return Buffer.from(bytes).toString("base64");
}

function base64ToBytes(b64: string, prefix: string): Uint8Array {
	const cleaned = b64.replace(/\s+/g, "");
	if (!cleaned || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 !== 0) {
		throw new SaveDecodeError(
			"INVALID_BASE64",
			`Save payload is not valid Base64. Make sure you copied the full ${prefix} save export.`,
		);
	}
	try {
		if (typeof globalThis.atob === "function") {
			const binary = globalThis.atob(cleaned);
			const bytes = new Uint8Array(binary.length);
			for (let i = 0; i < binary.length; i++) {
				bytes[i] = binary.charCodeAt(i);
			}
			return bytes;
		}
		return new Uint8Array(Buffer.from(cleaned, "base64"));
	} catch {
		throw new SaveDecodeError("INVALID_BASE64", `Failed to decode Base64 ${prefix} payload.`);
	}
}

function inflateRawBounded(compressed: Uint8Array, maxBytes: number): Uint8Array {
	if (compressed.length === 0) {
		throw new SaveDecodeError(
			"DECOMPRESSION_FAILED",
			"Failed to decompress AT2: save payload. The compressed stream is empty.",
		);
	}

	const chunks: Uint8Array[] = [];
	let totalBytes = 0;
	let sawFinal = false;

	const inflator = new Inflate((chunk, final) => {
		totalBytes += chunk.byteLength;
		if (totalBytes > maxBytes) {
			throw new SaveDecodeError(
				"PAYLOAD_TOO_LARGE",
				`Decompressed AT2: save exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB safety limit.`,
			);
		}
		if (chunk.byteLength > 0) {
			chunks.push(chunk);
		}
		if (final) {
			sawFinal = true;
		}
	});

	try {
		for (let offset = 0; offset < compressed.length; offset += INFLATE_CHUNK_BYTES) {
			const end = Math.min(offset + INFLATE_CHUNK_BYTES, compressed.length);
			const isLast = end >= compressed.length;
			inflator.push(compressed.subarray(offset, end), isLast);
		}
	} catch (err) {
		if (err instanceof SaveDecodeError) throw err;
		throw new SaveDecodeError(
			"DECOMPRESSION_FAILED",
			"Failed to decompress AT2: save payload. Make sure you copied the full AT2: save export.",
		);
	}

	if (!sawFinal) {
		throw new SaveDecodeError(
			"DECOMPRESSION_FAILED",
			"Truncated AT2: save payload. Please export a fresh save from Archmage Idle.",
		);
	}

	const output = new Uint8Array(totalBytes);
	let pos = 0;
	for (const chunk of chunks) {
		output.set(chunk, pos);
		pos += chunk.byteLength;
	}
	return output;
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
	return AT1_PREFIX + bytesToBase64(xorBytes(UTF8_ENCODER.encode(json)));
}

export function decodeSaveString(rawInput: string, options: DecodeSaveOptions = {}): DecodedSave {
	const maxInputChars = options.maxInputChars ?? MAX_SAVE_INPUT_CHARS;
	const maxDecompressedBytes = options.maxDecompressedBytes ?? MAX_DECOMPRESSED_BYTES;

	if (rawInput.length > maxInputChars) {
		throw new SaveDecodeError(
			"PAYLOAD_TOO_LARGE",
			`Save input exceeds the ${Math.round(maxInputChars / (1024 * 1024))} MB size limit.`,
		);
	}

	const trimmed = rawInput.replace(/^\uFEFF/, "").trim();
	if (!trimmed) {
		throw new SaveDecodeError(
			"EMPTY_INPUT",
			"Save input is empty. Paste an AT1:/AT2: save string or drop a .txt save export.",
		);
	}

	let jsonText: string;
	if (trimmed.startsWith(AT1_PREFIX)) {
		const payloadBytes = base64ToBytes(trimmed.slice(AT1_PREFIX.length), AT1_PREFIX);
		const plainBytes = xorBytes(payloadBytes);
		try {
			jsonText = UTF8_DECODER.decode(plainBytes);
		} catch {
			throw new SaveDecodeError(
				"INVALID_UTF8",
				"Decoded AT1: save contains invalid UTF-8 text. Please export a fresh save from Archmage Idle.",
			);
		}
	} else if (trimmed.startsWith(AT2_PREFIX)) {
		const payloadBytes = base64ToBytes(trimmed.slice(AT2_PREFIX.length), AT2_PREFIX);
		const compressedBytes = xorBytes(payloadBytes);
		const plainBytes = inflateRawBounded(compressedBytes, maxDecompressedBytes);
		try {
			jsonText = UTF8_DECODER.decode(plainBytes);
		} catch {
			throw new SaveDecodeError(
				"INVALID_UTF8",
				"Decompressed AT2: save contains invalid UTF-8 text. Please export a fresh save from Archmage Idle.",
			);
		}
	} else if (trimmed.startsWith("{")) {
		jsonText = trimmed;
	} else {
		throw new SaveDecodeError(
			"INVALID_FORMAT",
			'Unrecognized save format. Archmage Idle save exports start with "AT1:" or "AT2:".',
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
	if (isCloudCompressedSave(parsed)) {
		const expanded = expandCloudKeys(parsed.d, parsed.k);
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

	const validated = validateDecodedSave(normalized);
	if (!validated.ok) {
		const pathLabel = validated.path ? `${validated.path}: ` : "";
		throw new SaveDecodeError(
			"INVALID_SCHEMA",
			`Save file does not match the expected Archmage Idle schema (${pathLabel}${validated.message}).`,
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
