import type { DecodedSave } from "../saveTypes";
import type { LocationRegion } from "./locations";

export interface ReconstructedSkillState {
	skillId: number;
	unlocked: boolean;
	level: number;
	skillPoints: number;
	skillPointsIntoLevel: number;
	skillPointsForNextLevel: number;
	maxSkillPoints: number;
	milestonesUnlocked: number;
	trackedActionCount: number;
}

export interface CompletionBreakdown {
	totalPercent: number;
	skillsPercent: number;
	mapPercent: number;
	guildPercent: number;
	itemsPercent: number;
	animusPercent: number | null;
	isNgPlus: boolean;
	ngPlusTier: number;
	conqueredLocations: number;
	discoveredItems: number;
	totalItems: number;
	unlockedSkills: number;
	sumSkillLevels: number;
}

export interface EvaluatedSave {
	raw: DecodedSave;
	version: string;
	saveSchema: number;
	activeGameMode: string;
	ngPlusTier: number;
	activeWorldId: number;
	versionMismatch: boolean;
	gold: number;
	guildMarks: number;
	guildRank: number;
	skills: Map<number, ReconstructedSkillState>;
	actionLevels: Map<number, number>;
	actionExperience: Map<number, number>;
	locationLevels: Map<string, number>;
	unlockedActions: Set<number>;
	inventory: Map<number, number>;
	discoveredItems: Set<number>;
	saveOneItems: Set<number>;
	saveOneForAllItems: boolean;
	conqueredLocations: Set<number>;
	locationVictories: Map<number, number>;
	claimedFirstTimeRewards: Set<number>;
	claimedConqueredRewards: Set<number>;
	accessibleLocations: Set<number>;
	unlockedSpirits: Set<number>;
	conceptLevels: Map<number, number>;
	mercantileLevels: Map<number, number>;
	eraLevels: Record<number, number>;
	totalEraStability: number;
	completion: CompletionBreakdown;
	/** True when synthesized solely to simulate Elixir/Cauldron overrides in Codex mode. */
	isCodexSimulation?: boolean;
	/** Skill IDs whose Elixir was explicitly selected via UI override (simulates even at 0 stock). */
	simulatedElixirSkillIds?: ReadonlySet<number>;
	/** Global Elixir override applied to all skills without a per-skill override (simulates even at 0 stock). */
	simulatedGlobalElixirId?: number | null;
	/** True when Combat Tonic was explicitly selected via UI override (simulates even at 0 stock). */
	simulatedTonic?: boolean;
	/** True when Combat Flask (potion) was explicitly selected via UI override (simulates even at 0 stock). */
	simulatedPotion?: boolean;
	/** Explicit combat stage element override ("neutral" | "fire" | "ice" | "lightning"). */
	simulatedStageElement?: LocationRegion;
}

export interface SaveSnapshotSummary {
	completionPercent: number;
	sumSkillLevels: number;
	conqueredLocations: number;
	gold: number;
	ownedDistinctItems: number;
	totalItemUnits: number;
	activeGameMode: string;
	gameVersion: string;
}

export interface SaveSnapshot {
	id: string;
	name: string;
	timestamp: number;
	importedAt: number;
	rawText: string;
	summary: SaveSnapshotSummary;
}

export interface SnapshotDiff {
	completionPercentDelta: number;
	sumSkillLevelsDelta: number;
	conqueredLocationsDelta: number;
	goldDelta: number;
	ownedDistinctItemsDelta: number;
	totalItemUnitsDelta: number;
}
