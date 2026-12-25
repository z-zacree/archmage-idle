import { deflateRawSync, deflateSync, gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
import {
	AT1_PREFIX,
	AT2_PREFIX,
	decodeSaveString,
	encodeSaveString,
	SAVE_XOR_KEY,
	SaveDecodeError,
} from "./saveCodec";
import { createCompanionSession } from "./session";
import { createMemoryStorage, encodeAt2SaveString } from "./testHelpers";

const KEY_BYTES = Buffer.from(SAVE_XOR_KEY, "ascii");

function xorBytes(buf: Buffer): Buffer {
	const out = Buffer.allocUnsafe(buf.length);
	for (let i = 0; i < buf.length; i++) {
		out[i] = buf[i] ^ KEY_BYTES[i % KEY_BYTES.length];
	}
	return out;
}

function encodeNodeAt2(payload: unknown): string {
	const compressed = deflateRawSync(Buffer.from(JSON.stringify(payload), "utf8"));
	return AT2_PREFIX + xorBytes(compressed).toString("base64");
}

function expectDecodeErrorCode(fn: () => unknown, expectedCode: SaveDecodeError["code"]) {
	let caught: unknown;
	try {
		fn();
	} catch (err) {
		caught = err;
	}
	expect(caught).toBeInstanceOf(SaveDecodeError);
	expect((caught as SaveDecodeError).code).toBe(expectedCode);
}

describe("AT1 & AT2 Save Codec", () => {
	const catalog = getCatalog();

	it("decodes AT2 saves compressed with Node zlib deflateRawSync and via encodeAt2SaveString, preserving fields and Unicode", () => {
		const rawPayload = {
			version: 17,
			appVersion: "3.2.9-★Ω🔥",
			gameVersion: "3.2.9",
			timestamp: 1766592000000,
			activeGameMode: "standard",
			player: { gold: 123456, guildMarks: 42 },
			unlock: { unlockedSkills: [1, 15, 3] },
			inventory: { items: [[556, 99]], totalFound: [[556, 150]] },
			extraNull: null,
			extraBool: false,
		};

		const fromNode = encodeNodeAt2(rawPayload);
		const fromCodec = encodeAt2SaveString(rawPayload);
		expect(fromNode.startsWith("AT2:")).toBe(true);
		expect(fromCodec.startsWith("AT2:")).toBe(true);

		for (const encoded of [fromNode, fromCodec]) {
			const decoded = decodeSaveString(encoded);
			expect(decoded.version).toBe(17);
			expect(decoded.gameVersion).toBe("3.2.9");
			expect(decoded.appVersion).toBe("3.2.9-★Ω🔥");
			expect(decoded.player?.gold).toBe(123456);
			expect(decoded.player?.guildMarks).toBe(42);
			expect((decoded as Record<string, unknown>).extraNull).toBeNull();
			expect((decoded as Record<string, unknown>).extraBool).toBe(false);
		}
	});

	it("strips optional UTF-8 BOM and surrounding whitespace for AT1, AT2, and raw JSON, and decodes raw UTF-8 bytes in AT1", () => {
		const payload = {
			version: 17,
			gameVersion: "3.2.6",
			appVersion: "3.2.6-αβγ",
			timestamp: 1765000000000,
			activeGameMode: "standard",
			player: { gold: 9001, guildMarks: 7 },
		};

		// Raw UTF-8 bytes (not \uXXXX-escaped) in AT1
		const rawUtf8At1 =
			AT1_PREFIX + xorBytes(Buffer.from(JSON.stringify(payload), "utf8")).toString("base64");
		const at2 = encodeNodeAt2(payload);

		expect(decodeSaveString(`\uFEFF  ${rawUtf8At1}  \r\n`).appVersion).toBe("3.2.6-αβγ");
		expect(decodeSaveString(`\uFEFF\n ${at2}\t`).player?.gold).toBe(9001);
		expect(decodeSaveString(`\uFEFF ${JSON.stringify(payload)} `).player?.gold).toBe(9001);
	});

	it("decodes cloud-compressed ({ c: 1, k, d }) AT2 saves", () => {
		const cloudAt2 = encodeNodeAt2({
			c: 1,
			k: ["version", "gameVersion", "timestamp", "activeGameMode", "player", "gold"],
			d: { _0: 17, _1: "3.2.9", _2: 1766592111000, _3: "standard", _4: { _5: 88888 } },
		});

		const decoded = decodeSaveString(cloudAt2);
		expect(decoded.gameVersion).toBe("3.2.9");
		expect(decoded.player?.gold).toBe(88888);
	});

	it("integrates AT2 saves with CompanionSession without renaming AT2 to AT1 and flags 3.2.9 minor mismatch", () => {
		const storage = createMemoryStorage();
		const session = createCompanionSession(storage, catalog);

		const at2 = encodeNodeAt2({
			version: 17,
			gameVersion: "3.2.9",
			timestamp: 1766593000000,
			activeGameMode: "standard",
			player: { gold: 42000, guildMarks: 15 },
			xp: { actionExperience: [{ actionId: 1, actionLevel: 30, experience: 0 }] },
		});

		const active = session.importSave(`\uFEFF${at2}`);
		expect(active.gold).toBe(42000);
		expect(active.version).toBe("3.2.9");
		expect(active.versionMismatch).toBe(true);
		expect(session.getSnapshots()[0].rawText.startsWith("AT2:")).toBe(true);

		// Persists and re-hydrates from storage cleanly
		const reloaded = createCompanionSession(storage, catalog);
		expect(reloaded.getActiveSave()?.gold).toBe(42000);
		expect(reloaded.getSnapshots()[0].rawText.startsWith("AT2:")).toBe(true);
	});

	it("enforces case-sensitive prefixes and rejects unknown prefixes", () => {
		const validAt1Body = encodeSaveString({ version: 17, timestamp: 1 }).slice(4);
		const validAt2Body = encodeNodeAt2({ version: 17, timestamp: 1 }).slice(4);

		expectDecodeErrorCode(() => decodeSaveString(`at1:${validAt1Body}`), "INVALID_FORMAT");
		expectDecodeErrorCode(() => decodeSaveString(`at2:${validAt2Body}`), "INVALID_FORMAT");
		expectDecodeErrorCode(() => decodeSaveString(`AT3:${validAt2Body}`), "INVALID_FORMAT");
	});

	it("rejects zlib-wrapped, gzip-wrapped, truncated, and non-DEFLATE payloads under AT2:", () => {
		const jsonBytes = Buffer.from(JSON.stringify({ version: 17, timestamp: 1 }), "utf8");

		// Zlib-wrapped (RFC 1950) is NOT raw DEFLATE
		const zlibWrapped = AT2_PREFIX + xorBytes(deflateSync(jsonBytes)).toString("base64");
		expectDecodeErrorCode(() => decodeSaveString(zlibWrapped), "DECOMPRESSION_FAILED");

		// Gzip-wrapped (RFC 1952) is NOT raw DEFLATE
		const gzipWrapped = AT2_PREFIX + xorBytes(gzipSync(jsonBytes)).toString("base64");
		expectDecodeErrorCode(() => decodeSaveString(gzipWrapped), "DECOMPRESSION_FAILED");

		// Truncated raw DEFLATE stream
		const fullCompressed = deflateRawSync(jsonBytes);
		const truncated =
			AT2_PREFIX +
			xorBytes(fullCompressed.subarray(0, Math.max(1, fullCompressed.length - 4))).toString(
				"base64",
			);
		expectDecodeErrorCode(() => decodeSaveString(truncated), "DECOMPRESSION_FAILED");

		// Malformed Base64
		expectDecodeErrorCode(() => decodeSaveString("AT2:not-valid-base64!!!"), "INVALID_BASE64");
	});

	it("rejects invalid UTF-8 bytes strictly (without silent replacement) and non-object JSON", () => {
		const invalidUtf8 = Buffer.from([0x7b, 0xff, 0xfe, 0x7d]);

		const badAt1 = AT1_PREFIX + xorBytes(invalidUtf8).toString("base64");
		expectDecodeErrorCode(() => decodeSaveString(badAt1), "INVALID_UTF8");

		const badAt2 = AT2_PREFIX + xorBytes(deflateRawSync(invalidUtf8)).toString("base64");
		expectDecodeErrorCode(() => decodeSaveString(badAt2), "INVALID_UTF8");

		const arrayAt2 = encodeNodeAt2([1, 2, 3]);
		expectDecodeErrorCode(() => decodeSaveString(arrayAt2), "INVALID_JSON");
	});

	it("enforces input length and decompressed byte size limits (zip-bomb protection)", () => {
		// Highly compressible payload (50 KB of repeated spaces inside a valid JSON string)
		const bigPayload = { version: 17, timestamp: 1, pad: "a".repeat(50_000) };
		const compactAt2 = encodeNodeAt2(bigPayload);
		expect(compactAt2.length).toBeLessThan(2000);

		// Succeeds under default limits
		expect(decodeSaveString(compactAt2).version).toBe(17);

		// Rejected when decompressed output exceeds maxDecompressedBytes
		expectDecodeErrorCode(
			() => decodeSaveString(compactAt2, { maxDecompressedBytes: 1024 }),
			"PAYLOAD_TOO_LARGE",
		);

		// Rejected when raw input string exceeds maxInputChars
		expectDecodeErrorCode(
			() => decodeSaveString(compactAt2, { maxInputChars: 32 }),
			"PAYLOAD_TOO_LARGE",
		);
	});
});
