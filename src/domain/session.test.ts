import { describe, expect, it } from "vitest";
import { evaluateActionStats } from "./bonusEngine";
import { getCatalog } from "./catalog";
import type { DecodedSave, SavedQuest } from "./saveTypes";
import {
	computeSnapshotDiff,
	createCompanionSession,
	decodeSaveString,
	encodeSaveString,
	MAX_SNAPSHOTS,
	parseMajorVersion,
	SaveDecodeError,
	SnapshotLimitError,
} from "./session";
import { createMemoryStorage } from "./testHelpers";

function sampleStandardSave(overrides: Partial<DecodedSave> = {}): DecodedSave {
	return {
		version: 17,
		appVersion: "3.2.6",
		gameVersion: "3.2.6",
		timestamp: 1765000000000,
		activeGameMode: "standard",
		player: {
			gold: 54000,
			guildMarks: 85,
		},
		unlock: {
			unlockedSkills: [1, 15, 3, 8],
		},
		actionUnlock: {
			unlockedActions: [1, 2, 3, 200, 701, 1200],
		},
		xp: {
			// Deliberately put a fake stale saved skill level (99) on Research to prove we recompute strictly from Action Levels!
			progress: [{ skillId: 1, level: 99, skillPoints: 9999, selectedActionId: 1 }],
			actionExperience: [
				{ actionId: 1, actionLevel: 50, experience: 120 }, // +49 SP
				{ actionId: 2, actionLevel: 41, experience: 0 }, // +40 SP => 89 SP total on Research (12 actions)
				{ actionId: 701, actionLevel: 21, experience: 0 }, // Spirit 1 backend action => +20 SP on Summoning
			],
			locationExperience: [
				{ skillId: 12, locationId: 1, actionLevel: 11, experience: 0 }, // Scavenging on Loc 1 => +10 SP
			],
		},
		inventory: {
			items: [
				[556, 250],
				[310, 40],
				[1000, 1],
			],
			totalFound: [
				[556, 500],
				[310, 100],
				[1000, 1],
				[600, 25],
			],
		},
		map: {
			currentLocationId: 100,
			locationProgress: [
				{ locationId: 1, victories: 15, conquered: true },
				{ locationId: 100, victories: 5, conquered: false },
			],
		},
		quests: {
			quests: [0, 1, 2, 1000, 1001].map((questId): [number, SavedQuest] => [
				questId,
				{ questId, status: "completed" },
			]),
		},
		wizards: {
			wizards: [
				[1000, { wizardId: 1000, isUnlocked: true, level: 20, xp: 0, xpToNextLevel: 100, currentRole: "commander" }],
				[1020, { wizardId: 1020, isUnlocked: true, level: 15, xp: 0, xpToNextLevel: 100, currentRole: "assistant" }],
			],
		},
		...overrides,
	};
}

describe("Companion Session Seam (#15)", () => {
	const catalog = getCatalog();

	it("reads decoded object records, tuple metadata, and derives guildRank & unlockedSpirits from authentic save fields", () => {
		const session = createCompanionSession(createMemoryStorage(), catalog);
		const active = session.importSave(encodeSaveString(sampleStandardSave({
			inventory: { items: [[556, 250, 1], [310, 40]] },
			conceptUpgrades: { upgrades: { "3000": 2 } },
			chronomancy: { eras: [{ id: 1, level: 7, stabilityPoints: 50 }] },
		})));

		expect(active.actionLevels.get(1)).toBe(50);
		expect(active.actionExperience.get(1)).toBe(120);
		expect(active.locationLevels.get("12:1")).toBe(11);
		expect(active.locationVictories.get(1)).toBe(15);
		expect(active.inventory.get(556)).toBe(250);
		expect(active.saveOneItems.has(556)).toBe(true);
		expect(active.saveOneItems.has(310)).toBe(false);
		expect(active.unlockedSpirits.has(1)).toBe(true); // Spirit 1 backendActionId=701 unlocked by default & in actionUnlock

		// Spirit 1 (Glimmerfox, progressionLevel 1) is unlocked whenever Summoning is unlocked, even if omitted from actionUnlock
		const defaultSpiritSave = session.importSave(
			encodeSaveString(
				sampleStandardSave({
					timestamp: 1765000001000,
					unlock: { unlockedSkills: [1, 8] },
					actionUnlock: { unlockedActions: [1] },
					xp: { actionExperience: [{ actionId: 701, actionLevel: 69, experience: 0 }] },
				}),
			),
		);
		expect(defaultSpiritSave.unlockedSpirits.has(1)).toBe(true);
		expect(active.guildRank).toBe(1); // 5 completed quests -> Rank 1 (3..9)
		expect(active.conceptLevels.get(3000)).toBe(2);
		expect(active.eraLevels[1]).toBe(7);
		expect(active.totalEraStability).toBe(7);

		const expectedGuildPercent =
			((5 / 111 + 2 / catalog.wizards.length +
				35 / (catalog.wizards.length * 100)) / 3) * 100;
		expect(active.completion.guildPercent).toBeCloseTo(expectedGuildPercent, 2);
	});

	it("supplies timestamp and game mode without reshaping decoded collections", () => {
		const payload = {
			xp: { actionExperience: [{ actionId: 1, actionLevel: 2, experience: 3 }] },
		};
		const decoded = decodeSaveString(JSON.stringify(payload));

		expect(decoded.activeGameMode).toBe("standard");
		expect(Number.isFinite(decoded.timestamp)).toBe(true);
		expect(decoded.xp).toEqual(payload.xp);
	});


	it("decodes AT1 saves (including Unicode and cloud key dictionaries) and reconstructs Skill Levels strictly from Action Levels", () => {
		const storage = createMemoryStorage();
		const session = createCompanionSession(storage, catalog);
		expect(session.getActiveSave()).toBeNull();

		const encoded = encodeSaveString(
			sampleStandardSave({
				appVersion: "3.2.6-★Ω",
				player: { gold: 54000, guildMarks: 85 },
			}),
		);
		expect(encoded.startsWith("AT1:")).toBe(true);
		expect(decodeSaveString(encoded).appVersion).toBe("3.2.6-★Ω");

		const active = session.importSave(encoded);
		expect(active.gold).toBe(54000);
		expect(active.guildMarks).toBe(85);
		expect(active.guildRank).toBe(1);
		expect(active.versionMismatch).toBe(false);

		// Research has 89 SP across 12 tracked actions -> reconstructed level must NOT be the stale 99!
		const research = active.skills.get(1)!;
		expect(research.skillPoints).toBe(89);
		expect(research.level).toBeGreaterThan(15);
		expect(research.level).toBeLessThan(35);

		// Conquered loc 1 unlocks adjacent starter hexes (100, 200, 300)
		expect(active.conqueredLocations.has(1)).toBe(true);
		expect(active.accessibleLocations.has(100)).toBe(true);
		expect(active.completion.totalPercent).toBeGreaterThan(0);
		expect(active.completion.conqueredLocations).toBe(1);
		expect(active.completion.discoveredItems).toBe(4);

		// Cloud compressed format ({ c: 1, k, d }) also decodes cleanly
		const cloudPayload = encodeSaveString({
			c: 1,
			k: ["version", "gameVersion", "timestamp", "activeGameMode", "player", "gold"],
			d: { _0: 17, _1: "3.2.6", _2: 1765000999000, _3: "standard", _4: { _5: 77777 } },
		});
		const cloudLoaded = session.importSave(cloudPayload);
		expect(cloudLoaded.gold).toBe(77777);
	});

	it("rejects Turbo saves and corrupted inputs without wiping the existing active save", () => {
		const storage = createMemoryStorage();
		const session = createCompanionSession(storage, catalog);

		session.importSave(encodeSaveString(sampleStandardSave()));
		expect(session.getActiveSave()?.gold).toBe(54000);

		const turboEncoded = encodeSaveString(
			sampleStandardSave({ activeGameMode: "turbo", timestamp: 1765000010000 }),
		);
		expect(() => session.importSave(turboEncoded)).toThrowError(SaveDecodeError);
		try {
			session.importSave(turboEncoded);
		} catch (e) {
			expect((e as SaveDecodeError).code).toBe("UNSUPPORTED_TURBO_MODE");
			expect((e as SaveDecodeError).message).toMatch(/Turbo mode/i);
		}

		expect(() => session.importSave("")).toThrowError(SaveDecodeError);
		expect(() => session.importSave("not-an-at1-save")).toThrowError(SaveDecodeError);
		expect(() => session.importSave("AT1:corrupted===")).toThrowError(SaveDecodeError);

		// Existing active save remains completely intact
		expect(session.getActiveSave()?.gold).toBe(54000);
	});

	it("accepts same-major saves with versionMismatch warning and rejects major version differences", () => {
		expect(parseMajorVersion("3.2.6")).toBe(3);
		expect(parseMajorVersion("v3.0.10-beta")).toBe(3);
		expect(parseMajorVersion("2.4.3")).toBe(2);
		expect(parseMajorVersion("4.0.0")).toBe(4);
		expect(parseMajorVersion("unknown")).toBeNull();

		const storage = createMemoryStorage();
		const session = createCompanionSession(storage, catalog);

		// Same major version (3.0.10 and 3.1.2 vs 3.2.6) -> accepted with versionMismatch=true
		const olderSameMajor = session.importSave(
			encodeSaveString(
				sampleStandardSave({
					gameVersion: "3.0.10",
					timestamp: 1765000001000,
					player: { gold: 11111, guildMarks: 10 },
				}),
			),
		);
		expect(olderSameMajor.versionMismatch).toBe(true);
		expect(olderSameMajor.version).toBe("3.0.10");

		const ngSave = sampleStandardSave({
			gameVersion: "3.1.2",
			activeGameMode: "standard_ng_plus_2",
			worldEngine: {
				attempt: {
					id: "attempt-1",
					parentId: null,
					sequence: 1,
					worldId: 60001,
					definitionRevision: 1,
					startedAt: 1765000000000,
					endedAt: null,
					completion: 0,
					status: "active",
				},
			},
			animus: {
				componentRanks: [
					[3100, 3],
					[3101, 3],
					[3200, 3],
				], // 9 / 117 ranks
			},
		});

		const loaded = session.importSave(encodeSaveString(ngSave));
		expect(loaded.versionMismatch).toBe(true);
		expect(loaded.version).toBe("3.1.2");
		expect(loaded.ngPlusTier).toBe(2);
		expect(loaded.activeWorldId).toBe(60001);
		expect(loaded.completion.isNgPlus).toBe(true);
		expect(loaded.completion.animusPercent).toBeCloseTo((9 / 117) * 100, 1);

		// Different major versions (2.4.3 and 4.0.0 vs 3.2.6) -> rejected without wiping active save
		for (const badVersion of ["2.4.3", "4.0.0"]) {
			const badSave = encodeSaveString(
				sampleStandardSave({
					gameVersion: badVersion,
					timestamp: 1765000099000,
					player: { gold: 999999, guildMarks: 0 },
				}),
			);
			let thrown: unknown;
			try {
				session.importSave(badSave);
			} catch (e) {
				thrown = e;
			}
			expect(thrown).toBeInstanceOf(SaveDecodeError);
			expect((thrown as SaveDecodeError).code).toBe("INCOMPATIBLE_MAJOR_VERSION");
			expect((thrown as SaveDecodeError).message).toMatch(/major version/i);
		}
		expect(session.getActiveSave()?.version).toBe("3.1.2");
	});

	it("persists across reload, deduplicates by timestamp, blocks new imports at 20 snapshots, and supports Rename, Restore, Delete, Clear, and Diff", () => {
		const storage = createMemoryStorage();
		const session = createCompanionSession(storage, catalog);

		const firstRaw = encodeSaveString(
			sampleStandardSave({
				timestamp: 1000,
				player: { gold: 1000, guildMarks: 0 },
			}),
		);
		session.importSave(firstRaw);
		const firstId = session.getSnapshots()[0].id;

		// Duplicate timestamp updates in place instead of creating a duplicate entry
		session.importSave(firstRaw);
		expect(session.getSnapshots()).toHaveLength(1);
		expect(session.getSnapshots()[0].id).toBe(firstId);

		// Fill remaining slots up to MAX_SNAPSHOTS (20), newest first
		for (let i = 1; i < MAX_SNAPSHOTS; i++) {
			session.importSave(
				encodeSaveString(
					sampleStandardSave({
						timestamp: 1000 + i * 1000,
						player: { gold: 1000 + i * 500, guildMarks: i },
						xp: { actionExperience: [{ actionId: 1, actionLevel: 10 + i, experience: 0 }] },
					}),
				),
			);
		}
		expect(session.getSnapshots()).toHaveLength(MAX_SNAPSHOTS);
		expect(session.getSnapshots()[0].timestamp).toBe(20000);
		const activeBeforeLimit = session.getActiveSnapshotId();

		// At 20/20, importing a new save (either newer or older) throws SnapshotLimitError without dangling activeSnapshotId
		const tooManyNewer = encodeSaveString(
			sampleStandardSave({
				timestamp: 25000,
				player: { gold: 99999, guildMarks: 50 },
			}),
		);
		const tooManyOlder = encodeSaveString(
			sampleStandardSave({
				timestamp: 500,
				player: { gold: 500, guildMarks: 0 },
			}),
		);
		expect(() => session.importSave(tooManyNewer)).toThrowError(SnapshotLimitError);
		expect(() => session.importSave(tooManyOlder)).toThrowError(SnapshotLimitError);
		expect(session.getSnapshots()).toHaveLength(MAX_SNAPSHOTS);
		expect(session.getActiveSnapshotId()).toBe(activeBeforeLimit);

		// Re-importing an existing timestamp at 20/20 still updates in place
		session.importSave(
			encodeSaveString(
				sampleStandardSave({
					timestamp: 20000,
					player: { gold: 10500, guildMarks: 19 },
				}),
			),
		);
		expect(session.getSnapshots()).toHaveLength(MAX_SNAPSHOTS);

		// New session over same storage restores active save and snapshots automatically
		const reloaded = createCompanionSession(storage, catalog);
		expect(reloaded.getActiveSave()?.gold).toBe(10500);
		expect(reloaded.getSnapshots()).toHaveLength(MAX_SNAPSHOTS);

		// Rename & Restore older snapshot
		const olderSnap = reloaded.getSnapshots()[5];
		reloaded.renameSnapshot(olderSnap.id, "Milestone Checkpoint");
		expect(reloaded.getSnapshots().find((s) => s.id === olderSnap.id)?.name).toBe(
			"Milestone Checkpoint",
		);

		const newestSummary = reloaded.getSnapshots()[0].summary;
		const diff = computeSnapshotDiff(newestSummary, olderSnap.summary);
		expect(diff.goldDelta).toBeGreaterThan(0);
		expect(diff.sumSkillLevelsDelta).toBeGreaterThanOrEqual(0);

		reloaded.restoreSnapshot(olderSnap.id);
		expect(reloaded.getActiveSave()?.gold).toBe(olderSnap.summary.gold);

		// Clear Active Save returns to Codex mode while preserving snapshots
		reloaded.clearActiveSave();
		expect(reloaded.getActiveSave()).toBeNull();
		expect(reloaded.getSnapshots()).toHaveLength(MAX_SNAPSHOTS);

		// Deleting the last (oldest) snapshot frees a slot so a new save can be imported
		const oldestSnap = reloaded.getSnapshots()[reloaded.getSnapshots().length - 1];
		reloaded.deleteSnapshot(oldestSnap.id);
		expect(reloaded.getSnapshots()).toHaveLength(MAX_SNAPSHOTS - 1);

		reloaded.importSave(tooManyNewer);
		expect(reloaded.getSnapshots()).toHaveLength(MAX_SNAPSHOTS);
		expect(reloaded.getActiveSave()?.gold).toBe(99999);
	});

	it("exposes evaluate(evaluateActionStats) through CompanionSession in both Codex mode and Save-loaded mode (#18)", () => {
		const storage = createMemoryStorage();
		const session = createCompanionSession(storage, catalog);

		// Codex mode -> Base Values
		const codexStats = session.evaluate((c, s) => evaluateActionStats(c, s, 1));
		expect(codexStats.isCodexMode).toBe(true);
		expect(codexStats.durationMs).toBe(2000);
		expect(codexStats.xp.effectiveValue).toBe(6);

		// Save-loaded mode -> live Effective Values with itemized Stat Breakdown
		session.importSave(
			encodeSaveString(
				sampleStandardSave({
					xp: {
						actionExperience: [{ actionId: 1, actionLevel: 50, experience: 0 }],
					},
					conceptUpgrades: { upgrades: { "3000": 4 } }, // +20% Research XP
					guildShop: { purchases: { "6": 2 } }, // +10% additive Global XP
				}),
			),
		);
		const liveStats = session.evaluate((c, s) => evaluateActionStats(c, s, 1));
		expect(liveStats.isCodexMode).toBe(false);
		expect(liveStats.actionLevel).toBe(50);
		// Research AL 50 => x1.25 Rate -> duration = floor(2000 / 1.25) = 1600ms
		expect(liveStats.durationMs).toBe(1600);
		// XP = floor(6 * 1.20 * 1.10) = 7
		expect(liveStats.xp.effectiveValue).toBe(7);
		expect(liveStats.xp.factors.length).toBeGreaterThanOrEqual(2);
	});

	it("persists account-level VIP & IAP purchases across reloads and snapshots while leaving Codex mode unmodified", () => {
		const storage = createMemoryStorage();
		const session = createCompanionSession(storage, catalog);

		// Configure VIP 1-5 + Remove Ads (1) + ignore unknown ID 9999
		session.setAccountPurchases([1, 100, 101, 102, 103, 104, 9999]);
		expect(session.getAccountPurchases()).toEqual([1, 100, 101, 102, 103, 104]);

		// Codex mode remains pure Base Values even when account purchases are configured
		const codexStats = session.evaluate((c, s) => evaluateActionStats(c, s, 1));
		expect(codexStats.isCodexMode).toBe(true);
		expect(codexStats.xp.effectiveValue).toBe(6);

		// Importing a save without VIP 1-5 merges account purchases automatically while preserving raw save packs
		session.importSave(
			encodeSaveString(
				sampleStandardSave({
					timestamp: 1765000050000,
					iap: { purchasedPacks: [8] }, // Animus Augment only in save
					xp: { actionExperience: [{ actionId: 1, actionLevel: 1, experience: 0 }] },
				}),
			),
		);
		expect(session.getSavePurchasedPacks()).toEqual([8]);
		const liveWithVip = session.evaluate((c, s) => evaluateActionStats(c, s, 1));
		// Base XP 6 * 1.5 (Remove Ads) * 1.1 (VIP 4) = 9.9 -> floor 9; Rate * 1.1 (VIP 5) -> duration floor(2000 / 1.1) = 1818ms
		expect(liveWithVip.xp.effectiveValue).toBe(9);
		expect(liveWithVip.xp.factors.some((f) => f.id === "2001:iap:ad_remover")).toBe(true);
		expect(liveWithVip.xp.factors.some((f) => f.id === "2001:vip:103:0")).toBe(true);
		expect(liveWithVip.durationMs).toBe(Math.floor(2000 / 1.1));

		// Reloading session from storage restores account purchases and applies them to the active snapshot
		const reloaded = createCompanionSession(storage, catalog);
		expect(reloaded.getAccountPurchases()).toEqual([1, 100, 101, 102, 103, 104]);
		expect(reloaded.getSavePurchasedPacks()).toEqual([8]);
		const reloadedStats = reloaded.evaluate((c, s) => evaluateActionStats(c, s, 1));
		expect(reloadedStats.xp.effectiveValue).toBe(9);

		// Clearing account purchases immediately removes VIP/Ad Remover buffs while keeping save's own pack 8
		reloaded.setAccountPurchases([]);
		expect(reloaded.getAccountPurchases()).toEqual([]);
		expect(reloaded.getActiveSave()?.raw.iap?.purchasedPacks).toEqual([8]);
		expect(reloaded.evaluate((c, s) => evaluateActionStats(c, s, 1)).xp.effectiveValue).toBe(6);
	});
});
