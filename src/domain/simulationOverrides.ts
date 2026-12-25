import type { Catalog } from "./catalog";
import { DEFAULT_WORLD_ID } from "./ids";
import { clamp } from "./stationBreakdown";
import type { EvaluatedSave } from "./types";

export const CAULDRON_TIER_BASE = [0.1, 0.2, 0.35, 0.5, 0.75, 1.0] as const;

export type CauldronElement = "fire" | "ice" | "lightning" | "chromatic";

export const CAULDRON_ELEMENTS: readonly CauldronElement[] = [
	"fire",
	"ice",
	"lightning",
	"chromatic",
] as const;

export const CAULDRON_TIERS = [0, 1, 2, 3, 4, 5] as const;

export interface CauldronConfig {
	active: boolean;
	element: CauldronElement;
	/** Zero-based tier index 0..5 (displayed as T1..T6). */
	tier: number;
	hearthEnabled: boolean;
	crucibleEnabled: boolean;
}

export interface SimulationOverrides {
	/** Per-skill Elixir override: skillId -> elixir itemId, or null for explicitly "None". */
	elixirsBySkill: Readonly<Record<number, number | null>>;
	/** Global Runic Cauldron override, or null to use the loaded save's default (or Off in Codex mode). */
	cauldron: CauldronConfig | null;
	/** Global Combat Tonic override: itemId, null for "None", or undefined to use the save's default. */
	tonicId: number | null | undefined;
}

export const EMPTY_SIMULATION_OVERRIDES: SimulationOverrides = {
	elixirsBySkill: {},
	cauldron: null,
	tonicId: undefined,
};

export function isCauldronElement(val: string | null | undefined): val is CauldronElement {
	return val === "fire" || val === "ice" || val === "lightning" || val === "chromatic";
}

export function hasSimulationOverrides(overrides: SimulationOverrides): boolean {
	return (
		overrides.cauldron !== null ||
		overrides.tonicId !== undefined ||
		Object.keys(overrides.elixirsBySkill).length > 0
	);
}

export function cauldronConfigsEqual(a: CauldronConfig, b: CauldronConfig): boolean {
	if (!a.active && !b.active) return true;
	return (
		a.active === b.active &&
		a.element === b.element &&
		a.tier === b.tier &&
		a.hearthEnabled === b.hearthEnabled &&
		a.crucibleEnabled === b.crucibleEnabled
	);
}

/**
 * Extracts the default Runic Cauldron configuration from a loaded save
 * (or Off in Codex mode when save is null).
 */
export function getDefaultCauldronConfig(save: EvaluatedSave | null): CauldronConfig {
	const raw = save?.raw.cauldron;
	if (!raw) {
		return {
			active: false,
			element: "fire",
			tier: 0,
			hearthEnabled: false,
			crucibleEnabled: false,
		};
	}
	const active = Boolean(raw.unlocked && raw.burningEnabled && isCauldronElement(raw.currentElement));
	const element: CauldronElement = isCauldronElement(raw.currentElement)
		? raw.currentElement
		: "fire";
	const tier = clamp(Math.floor(Number(raw.currentTier ?? 0)), 0, 5);
	const hearthEnabled = Boolean(raw.hearthEnabled && raw.hearthUnlocked !== false);
	const crucibleEnabled = Boolean(raw.crucibleEnabled && raw.crucibleUnlocked !== false);
	return {
		active,
		element,
		tier,
		hearthEnabled,
		crucibleEnabled,
	};
}

function getUsableQty(save: EvaluatedSave, itemId: number): number {
	const rawQty = save.inventory.get(itemId) ?? 0;
	if (rawQty <= 0) return 0;
	const reserveOne = save.saveOneForAllItems || save.saveOneItems.has(itemId);
	return reserveOne ? Math.max(0, rawQty - 1) : rawQty;
}

/**
 * Returns the save's effective active Elixir itemId for a skill (null if none or 0 usable stock).
 */
export function getDefaultSkillElixirId(
	catalog: Catalog,
	save: EvaluatedSave | null,
	skillId: number,
): number | null {
	if (!save || save.isCodexSimulation) return null;
	const selectedId = save.raw.elixirs?.selectedElixirs?.[String(skillId)];
	if (selectedId == null) return null;
	const elixir = catalog.elixirById.get(selectedId);
	if (!elixir) return null;
	if (getUsableQty(save, elixir.id) <= 0) return null;
	return elixir.id;
}

/**
 * Returns the save's effective active Combat Tonic itemId (null if disabled, none, or 0 usable stock).
 */
export function getDefaultTonicId(catalog: Catalog, save: EvaluatedSave | null): number | null {
	if (!save || save.isCodexSimulation) return null;
	if (save.raw.battle?.tonicToggleEnabled === false) return null;
	const tonicId = save.raw.battle?.loadout?.tonicId;
	if (tonicId == null) return null;
	const tonic = catalog.tonicById.get(tonicId);
	if (!tonic) return null;
	if (getUsableQty(save, tonic.id) <= 0) return null;
	return tonic.id;
}

export function computeCauldronConfigPreview(
	catalog: Catalog,
	config: CauldronConfig,
): { buffLabel: string | null; chambers: string } {
	const chambers =
		config.hearthEnabled && config.crucibleEnabled
			? "Hearth+Crucible"
			: config.hearthEnabled
				? "Hearth"
				: config.crucibleEnabled
					? "Crucible"
					: "Base";
	if (!config.active) {
		return { buffLabel: null, chambers };
	}
	const buff = catalog.cauldronBuffByElement.get(config.element) ?? null;
	if (!buff) return { buffLabel: null, chambers };
	const tier = clamp(Math.floor(config.tier), 0, 5);
	const mag = (config.hearthEnabled ? 2 : 1) * (config.crucibleEnabled ? 2 : 1);
	const delta = CAULDRON_TIER_BASE[tier] * buff.bonusScale * (mag / 4);
	const buffLabel =
		buff.channel === "multiplicative"
			? `${buff.name} ×${(1 + delta).toFixed(2)}`
			: `${buff.name} +${(delta * 100).toFixed(1)}%`;
	return { buffLabel, chambers };
}

function buildOverriddenRawCauldron(
	baseCauldron: EvaluatedSave["raw"]["cauldron"] | undefined,
	override: CauldronConfig,
) {
	return {
		...baseCauldron,
		unlocked: true,
		burningEnabled: override.active,
		currentElement: override.active ? override.element : null,
		currentTier: clamp(Math.floor(override.tier), 0, 5),
		hearthUnlocked: true,
		hearthEnabled: override.hearthEnabled,
		crucibleUnlocked: true,
		crucibleEnabled: override.crucibleEnabled,
	};
}

function createCodexSimulationSave(overrides: SimulationOverrides): EvaluatedSave {
	const selectedElixirs: Record<string, number | null> = {};
	const simulatedSkillIds = new Set<number>();
	for (const [k, v] of Object.entries(overrides.elixirsBySkill)) {
		selectedElixirs[k] = v;
		simulatedSkillIds.add(Number(k));
	}

	return {
		raw: {
			timestamp: 0,
			activeGameMode: "standard",
			elixirs: { selectedElixirs },
			cauldron: overrides.cauldron
				? buildOverriddenRawCauldron(undefined, overrides.cauldron)
				: undefined,
			battle:
				overrides.tonicId !== undefined
					? {
							tonicToggleEnabled: overrides.tonicId !== null,
							loadout: { tonicId: overrides.tonicId },
						}
					: undefined,
		},
		version: "",
		saveSchema: 0,
		activeGameMode: "standard",
		ngPlusTier: 0,
		activeWorldId: DEFAULT_WORLD_ID,
		versionMismatch: false,
		gold: 0,
		guildMarks: 0,
		guildRank: 0,
		skills: new Map(),
		actionLevels: new Map(),
		actionExperience: new Map(),
		locationLevels: new Map(),
		unlockedActions: new Set(),
		inventory: new Map(),
		discoveredItems: new Set(),
		saveOneItems: new Set(),
		saveOneForAllItems: false,
		conqueredLocations: new Set(),
		locationVictories: new Map(),
		claimedFirstTimeRewards: new Set(),
		claimedConqueredRewards: new Set(),
		accessibleLocations: new Set(),
		unlockedSpirits: new Set(),
		conceptLevels: new Map(),
		mercantileLevels: new Map(),
		eraLevels: {},
		totalEraStability: 0,
		completion: {
			totalPercent: 0,
			skillsPercent: 0,
			mapPercent: 0,
			guildPercent: 0,
			itemsPercent: 0,
			animusPercent: null,
			isNgPlus: false,
			ngPlusTier: 0,
			conqueredLocations: 0,
			discoveredItems: 0,
			totalItems: 0,
			unlockedSkills: 0,
			sumSkillLevels: 0,
		},
		isCodexSimulation: true,
		simulatedElixirSkillIds: simulatedSkillIds,
		simulatedTonic: overrides.tonicId !== undefined,
	};
}

/**
 * Produces an immutable EvaluatedSave reflecting the user's what-if Elixir & Cauldron overrides.
 * Returns `baseSave` by reference when no overrides are active (zero overhead / full WeakMap cache hits).
 * In Codex mode (`baseSave === null`), returns a lightweight `isCodexSimulation` save when overrides are active.
 */
export function applySimulationOverrides(
	baseSave: EvaluatedSave | null,
	overrides: SimulationOverrides,
): EvaluatedSave | null {
	if (!hasSimulationOverrides(overrides)) {
		return baseSave;
	}

	if (!baseSave) {
		return createCodexSimulationSave(overrides);
	}

	const elixirEntries = Object.entries(overrides.elixirsBySkill);
	const mergedSelectedElixirs: Record<string, number | null> = {
		...(baseSave.raw.elixirs?.selectedElixirs ?? {}),
	};
	const simulatedSkillIds = new Set<number>();
	for (const [k, v] of elixirEntries) {
		mergedSelectedElixirs[k] = v;
		simulatedSkillIds.add(Number(k));
	}

	const nextRaw = {
		...baseSave.raw,
		elixirs:
			elixirEntries.length > 0
				? { ...baseSave.raw.elixirs, selectedElixirs: mergedSelectedElixirs }
				: baseSave.raw.elixirs,
		cauldron: overrides.cauldron
			? buildOverriddenRawCauldron(baseSave.raw.cauldron, overrides.cauldron)
			: baseSave.raw.cauldron,
		battle:
			overrides.tonicId !== undefined
				? {
						...baseSave.raw.battle,
						tonicToggleEnabled: overrides.tonicId !== null,
						loadout: {
							...baseSave.raw.battle?.loadout,
							tonicId: overrides.tonicId,
						},
					}
				: baseSave.raw.battle,
	};

	return {
		...baseSave,
		raw: nextRaw,
		simulatedElixirSkillIds: simulatedSkillIds.size > 0 ? simulatedSkillIds : undefined,
		simulatedTonic: overrides.tonicId !== undefined,
	};
}
