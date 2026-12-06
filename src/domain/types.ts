import type { DecodedSave } from "./saveTypes";

export type { DecodedSave } from "./saveTypes";

// Domain types for the bundled Catalog & Save Session (Archmage Idle v3.0.10, Standard mode).

export interface ItemRef {
	itemId: number;
	amount: number;
}

export interface SkillMilestoneDef {
	level: number;
	bonusId: number;
	value: number;
	targetSkillId: number | null;
	channel: string | null;
	ngPlusAdditiveBonusPerTier: number | null;
}

export interface ActionLevelBonusDef {
	bonusId: number;
	value: number;
	interval: number;
	channel: string;
	description: string | null;
}

export interface SkillDef {
	id: number;
	name: string;
	color: string;
	palette: Record<string, string> | null;
	description: string;
	actionVerb: string;
	startingTier: number;
	completionTier: number;
	unlock: {
		cost: number;
		tier: number;
		prerequisiteSkillId: number | null;
		requiredGuildRank: number | null;
		listedGold: number;
	} | null;
	milestones: SkillMilestoneDef[];
	actionLevelBonuses: ActionLevelBonusDef[];
}

export interface ActionDef {
	id: number;
	skillId: number;
	name: string;
	description: string;
	progressionLevel: number;
	actionTimeMs: number;
	baseXp: number | null;
	category: string | null;
	tier: number;
	hiddenFromActionLists: boolean;
	excludeFromExperience: boolean;
	peerGroup: string | null;
	unlockGoldCost: number | { gold: number } | null;
	goldCost: number | null;
	manaCost: number | null;
	successRate: number | null;
	instability: number | null;
	backfireStunMs: number | null;
	itemInputs: (ItemRef & { priorSkillId: number | null })[];
	selectableInputs: (ItemRef & { outputMultiplier: number })[];
	itemOutputs: { itemId: number; chance: number; amount: number }[];
	failureOutputs: ItemRef[];
	requirementBands: { minActionLevel: number; gold: number; items: ItemRef[] }[] | null;
	sigilryConfig: {
		actionId: number;
		shape: string;
		substrate: string;
		actionUniqueId: number;
		instability: number;
	} | null;
	sigilryDifficulty: number | null;
	sigilryOutcomes: { itemId: number; chance: number; amount: number }[] | null;
	chromaticRuneId: number | null;
	commoditySwaps: { itemId: number; amount: number; weight: number; minTier: number }[] | null;
	studyCandidates: number[] | null;
	warpSpec: { bonusId: number; baseMult: number; maxMult: number } | null;
}

export type AcquisitionSource =
	| {
			kind:
				| "action"
				| "action_failure"
				| "chromatic_proc"
				| "sigilry"
				| "epiphany"
				| "stone_seeker";
			actionId: number;
			skillId: number;
			chance: number;
			amount: number;
			note?: string;
	  }
	| {
			kind: "commodity_swap";
			actionId: number;
			skillId: number;
			chance: number;
			amount: number;
			minTier: number;
	  }
	| {
			kind:
				| "combat_drop"
				| "scavenging"
				| "first_victory"
				| "conquest_reward"
				| "scavenging_artifact";
			locationId: number;
			difficulty: number;
			chance: number;
			amount: number;
	  }
	| {
			kind: "appraisal_identify";
			inputItemId: number;
			locationId: number;
			difficulty: number;
			artifactLevel: number;
			chance: number;
			amount: number;
	  }
	| {
			kind: "aspect_forge";
			tier: number;
			shape: string;
			sigils: { itemId: number; amount: number; role: string }[];
			dungeonDrops: { itemId: number; amount: number; locationId: number }[];
			chance: number;
			amount: number;
	  }
	| { kind: "gold_shop"; goldCost: number; chance: number; amount: number; label: string }
	| {
			kind: "item_transform";
			inputItemId: number;
			costGold: number;
			costItems: ItemRef[];
			amount: number;
			chance: number;
	  }
	| { kind: "ubiquitous"; label: string; detail: string; chance: number; amount: number };

export interface ItemDef {
	id: number;
	name: string;
	rarity: string;
	category: string;
	description: string;
	stackable: boolean;
	sellValue: number;
	tier: number | null;
	isLegacy: boolean;
	acquisitionSources: AcquisitionSource[];
}

export interface LocationDef {
	id: number;
	name: string;
	description: string;
	coords: { q: number; r: number };
	element: string;
	isDungeon: boolean;
	difficulty: number;
	conquestRequired: number;
	enemyName: string | null;
	enemyHealthMultiplier: number;
	adjacentIds: number[];
	abilityIds: number[];
	dropTable: { itemId: number; chance: number; amount: number }[];
	firstTimeReward: ItemRef | null;
	conqueredReward: ItemRef | null;
	baseSouls: number;
	baseEnemyHp: number | null;
	baseEnemyDmg: number | null;
	mysteriousArtifactId: number | null;
	curioId: number | null;
	artifactLevel: number | null;
	uniqueArtifactPool: number[];
	artifactDropChance: number;
	diplomacyTribute: { itemId: number; amount: number; additionalItem?: ItemRef } | null;
}

export interface AspectDef {
	tier: number;
	shape: string;
	aspectItemId: number;
	multiplier: number;
	sigils: { itemId: number; amount: number; role: string }[];
	dungeonDrops: { itemId: number; amount: number; locationId: number }[];
}

export interface SpiritDef {
	id: number;
	slotId: number;
	name: string;
	description: string;
	progressionLevel: number;
	backendActionId: number;
	goldCost: number;
	itemCosts: ItemRef[];
	effectLabel: string;
	bonusId: number;
	maxBonus: number;
	bonusMode: string;
	targetSkillId: number | null;
}

export interface SigilPassiveDef {
	itemId: number;
	combatBonusId: number;
	combatBonusValue: number;
	combatBonusDescription: string;
	combatChannel: string | null;
	skillingBonusId: number;
	skillingBonusValue: number;
	skillingBonusDescription: string;
	skillingChannel: string | null;
	targetSkillId: number | null;
}

export interface ConceptUpgradeDef {
	id: number;
	name: string;
	description: string;
	maxLevel: number;
	requiredActionLevel: number;
	bonusId: number;
	bonusPerLevel: number | null;
	channel: string;
	targetSkillId: number | null;
	stoneItemId: number | null;
	epiphanyItemId: number | null;
	baseStoneCost?: number;
	baseEpiphanyCost?: number;
}

export interface ConceptDef {
	id: number;
	name: string;
	description: string;
	actionId: number | null;
	upgrades: ConceptUpgradeDef[];
}

export interface MercantileNodeDef {
	id: number;
	row: number;
	col: number;
	name: string;
	description: string;
	maxLevel: number;
	sealCostByLevel: number[];
	bonusId: number | null;
	bonusPerLevel: number | null;
	bonusValues: number[] | null;
	channel: string | null;
	targetSkillId: number | null;
}

export interface AstralWebNodeDef {
	id: number;
	q: number;
	r: number;
	ring: number;
	index: number;
	category: number;
	name: string;
	description: string;
	effect: {
		target?: string;
		bonusId?: number;
		value?: number;
		channel?: string;
		skillId?: number;
		actorScope?: ActorScope;
	} | null;
}

export interface ElixirDef {
	id: number;
	name: string;
	description: string;
	applicableSkillIds: number[];
	bonusType: string;
	bonusValue: number;
}

export interface PotionDef {
	id: number;
	damageMultiplier: number;
	wizardCastSpeedBonus: number;
}

export interface TonicDef {
	id: number;
	name: string;
	effects: { type: string; value: number }[];
}

export interface TomeDef {
	itemId: number;
	elementType: string;
	progressionRank: number;
	arcanePulseMultiplier: number;
	wizardSpellDamageMultiplier: number;
	wizardCastRateBonus: number;
}

export interface VipRankDef {
	id: number;
	tier: number;
	name: string;
	storageSlots: number;
	bonusFactors: { bonusId?: number; value?: number; channel?: string }[];
}

export interface CatalogData {
	version: string;
	saveSchema: number;
	extractedAt: string;
	skills: SkillDef[];
	actions: ActionDef[];
	items: ItemDef[];
	locations: LocationDef[];
	wizards: {
		id: number;
		name: string;
		title: string;
		description: string;
		type: string;
		element: string;
		unlockSource: string;
		unlockRequirement: number | null;
		growthExponent: number;
		spellIds: number[];
	}[];
	wizardSpells: {
		id: number;
		name: string;
		description: string;
		type: string;
		element: string | null;
		baseCooldownMs: number | null;
		baseDamage: number | null;
		bonusId: number | null;
		targetSkillId: number | null;
		baseBonusValue: number | null;
		maxBonusMultiplier: number | null;
		channel: string | null;
		scaling: { perLevel: number } | null;
	}[];
	spiritSlots: {
		id: number;
		name: string;
		description: string;
		color: string;
		spiritIds: number[];
		unlockGoldCost: number;
	}[];
	spirits: SpiritDef[];
	sigilPassives: SigilPassiveDef[];
	aspects: AspectDef[];
	concepts: ConceptDef[];
	mercantileTree: MercantileNodeDef[];
	astralWeb: AstralWebNodeDef[];
	alteredWorlds: {
		id: number;
		key: string;
		pairs: [number, number][];
		strengths: Record<string, number>;
	}[];
	elixirs: ElixirDef[];
	potions: PotionDef[];
	tonics: TonicDef[];
	tomes: TomeDef[];
	vipRanks: VipRankDef[];
	cauldronBuffs: {
		element: string;
		bonusId: number;
		name: string;
		channel: string;
		bonusScale: number;
	}[];
	guildShop: {
		id: number;
		name: string;
		description: string;
		cost: number;
		maxPurchases: number;
		tier: number;
		bonusId: number | null;
		bonusValue: number | null;
		targetSkillId: number | null;
		storageSlots: number | null;
	}[];
	shopMaterials: { itemId: number; name: string; description: string; baseCost: number }[];
	itemTransforms: {
		inputItemId: number;
		outputItemId: number;
		outputAmount: number;
		costGold: number;
		costItems: ItemRef[];
	}[];
	bonusDefs: Record<
		string,
		{
			id: number;
			name: string;
			format: string | null;
			isRate: boolean;
			isGlobal: boolean;
			displayAsCostMultiplier: boolean;
		}
	>;
}

export interface UsedInConsumer {
	kind: "action" | "aspect" | "transform" | "spirit" | "diplomacy" | "appraisal_identify";
	id: string;
	label: string;
	subtitle: string;
	amount?: number;
	/** In-app route the consumer links to. */
	route: string;
}

export type ActorScope = "all" | "archmage" | "animus";
export type BonusChannel = "multiplicative" | "additive";

export interface BonusFactor {
	id: string;
	bonusId: number;
	label: string;
	sourceCategory: string;
	channel: BonusChannel;
	value: number;
	actorScope: ActorScope;
	skillId?: number;
}

export interface StatBreakdown {
	label: string;
	baseValue: number;
	effectiveValue: number;
	multiplicativeProduct: number;
	additiveSum: number;
	combinedMultiplier: number;
	factors: BonusFactor[];
	unit?: "multiplier" | "percent" | "seconds" | "flat" | "xp" | "mana";
	/** Optional cap or floor note (e.g. "Capped at 95%", "50 ms floor (×2.4 compression)"). */
	note?: string;
}

export interface ActionStatsOptions {
	actor?: Exclude<ActorScope, "all">;
	/** Override action level for projection; defaults to save's actionLevel or 1 in Codex mode. */
	actionLevel?: number;
}

export interface ActionStats {
	actionId: number;
	skillId: number;
	actor: Exclude<ActorScope, "all">;
	isCodexMode: boolean;
	actionLevel: number;
	unlocked: boolean;
	/** Effective rate multiplier after floor (0.1), Warp Tokens, and Field Research. */
	rate: StatBreakdown;
	/** Duration in seconds (baseTime / rate, floored at 0.05s / 50ms). */
	duration: StatBreakdown;
	/** Duration in milliseconds (floored at 50ms). */
	durationMs: number;
	/** Raw unclamped duration in milliseconds (`actionTimeMs / rate`). */
	rawDurationMs: number;
	/** 50ms compression factor (`1` when rawDurationMs >= 50, else `50 / rawDurationMs`). */
	compression: number;
	/** Effective XP per cycle (includes compression when > 1). */
	xp: StatBreakdown;
	/** Effective output multiplier (floored at 1). */
	output: StatBreakdown;
	/** Resource preservation chance `[0, preserveCap]` (`0.95 + capIncrease`, max `1.0`). */
	preserve: StatBreakdown;
	preserveCap: number;
	/** Whether preservation is applicable (has item inputs or requirement bands, and not Identify Artifact). */
	preserveApplicable: boolean;
	/** Echo chance clamped to `[0, 1]` (`0` for Animus or Identify Artifact). */
	echo: StatBreakdown;
	/** Alchemy brewing success rate `[0, 1]` (only present when `action.successRate != null`). */
	successRate: StatBreakdown | null;
	/** Attunement mana cost (floored at 1; only present when `action.manaCost != null`). */
	manaCost: StatBreakdown | null;
	/** Runecraft chromatic rune proc chance (only present for Runecraft actions with `chromaticRuneId != null`). */
	chromaticChance: StatBreakdown | null;
	/** Academy lecture Wizard XP (only present for Academy lecture actions). */
	wizardXp: StatBreakdown | null;
}

export interface EffectiveMilestone {
	level: number;
	bonusId: number;
	rawValue: number;
	effectiveValue: number;
	channel: BonusChannel;
	targetSkillId: number | null;
	unlocked: boolean;
	/** Original skill ID when swapped by an Altered World, else same as owning skill ID. */
	sourceSkillId: number;
	swappedFromSkillName: string | null;
	label: string;
	formattedValue: string;
}

export interface SkillBonusSummary {
	skillId: number;
	/** Swapped skill ID if an Altered World swaps this skill's milestone table, else null. */
	swappedWithSkillId: number | null;
	milestones: EffectiveMilestone[];
	/** Active per-skill Elixir if selected & owned in inventory. */
	activeElixir: {
		itemId: number;
		name: string;
		bonusType: string;
		bonusValue: number;
		ownedQty: number;
	} | null;
	/** Research Field Research summary (`skillId === 1`). */
	fieldResearch: {
		unlocked: boolean;
		stock: number;
		spendRate: number;
		maxBoost: number;
		rateMultiplier: number;
	} | null;
	/** Attunement Mana Pool, Regen, and derived flat Arcane Pulse damage (`skillId === 15`). */
	mana: {
		currentMana: number;
		maxMana: StatBreakdown;
		manaRegen: StatBreakdown;
		arcanePulseFlatDamage: StatBreakdown;
	} | null;
	/** Active Runic Cauldron summary if burning. */
	cauldron: {
		active: boolean;
		element: string | null;
		tier: number;
		hearthEnabled: boolean;
		crucibleEnabled: boolean;
		magnitudeMultiplier: number;
		buffLabel: string | null;
	};
}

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
	accessibleLocations: Set<number>;
	unlockedSpirits: Set<number>;
	conceptLevels: Map<number, number>;
	mercantileLevels: Map<number, number>;
	eraLevels: Record<number, number>;
	totalEraStability: number;
	completion: CompletionBreakdown;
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

export type LocationRegion = "neutral" | "fire" | "ice" | "lightning";
export type LocationRegionFilter = "all" | LocationRegion;
export type LocationStatus = "conquered" | "accessible" | "locked";
export type LocationStatusFilter = "all" | LocationStatus;

export interface LocationDropStats {
	itemId: number;
	baseChance: number;
	baseAmount: number;
	chance: StatBreakdown;
	quantity: StatBreakdown;
	isOverflow: boolean;
}

export interface LocationStats {
	locationId: number;
	isCodexMode: boolean;
	status: LocationStatus;
	victories: number;
	conquestRequired: number;
	conquestPercent: number;
	diplomacyLevel: number;
	enemyHp: StatBreakdown;
	enemyDps: StatBreakdown;
	souls: StatBreakdown;
	drops: LocationDropStats[];
	activeTonic: {
		itemId: number;
		name: string;
		ownedQty: number;
	} | null;
	firstTimeReward: ItemRef | null;
	firstTimeRewardClaimed: boolean;
	conqueredReward: ItemRef | null;
	conqueredRewardClaimed: boolean;
}

export interface LocationsFilterOptions {
	region: LocationRegionFilter;
	dungeonsOnly: boolean;
	status: LocationStatusFilter;
	search: string;
}

export interface MeditationConceptUpgradeView {
	id: number;
	conceptId: number;
	conceptName: string;
	name: string;
	description: string;
	rank: number;
	maxLevel: number;
	requiredActionLevel: number;
	conceptActionLevel: number;
	unlocked: boolean;
	stoneItemId: number;
	baseStoneCost: number;
	epiphanyItemId: number | null;
	baseEpiphanyCost: number;
}

export interface MeditationConceptGroup {
	conceptId: number;
	name: string;
	description: string;
	action: ActionDef;
	stats: ActionStats;
	silverStoneChance: StatBreakdown;
	goldStoneChance: StatBreakdown;
	upgrades: MeditationConceptUpgradeView[];
}

export interface MeditationData {
	isCodexMode: boolean;
	concepts: MeditationConceptGroup[];
	totalUpgradeRanks: number;
	maxUpgradeRanks: number;
}

export interface SpiritView {
	id: number;
	slotId: number;
	name: string;
	description: string;
	effectLabel: string;
	progressionLevel: number;
	backendActionId: number;
	bonusId: number;
	bonusMode: string;
	unlocked: boolean;
	permanentlyActive: boolean;
	slotted: boolean;
	level: number;
	progress: number;
	currentBonusValue: number;
	maxBonusValue: number;
	currentBonusLabel: string;
	maxBonusLabel: string;
	baseGoldCost: number;
	effectiveGoldCost: number;
	effectiveItemCosts: ItemRef[];
}

export interface SpiritSlotView {
	id: number;
	name: string;
	description: string;
	color: string;
	unlockGoldCost: number;
	unlocked: boolean;
	selectedSpiritId: number | null;
	spirits: SpiritView[];
}

export interface SummoningData {
	isCodexMode: boolean;
	anchoringStats: ActionStats;
	passiveCycleSeconds: number;
	passiveAnchorXpMultiplier: StatBreakdown;
	slottedCount: number;
	activeSoulCostPerCycle: number;
	goldDiscount: StatBreakdown;
	itemDiscount: StatBreakdown;
	unlockedSpiritsCount: number;
	totalSpiritsCount: number;
	slots: SpiritSlotView[];
}

export type SigilryShape = "circle" | "triangle" | "square" | "pentagon" | "hexagon";
export type SigilrySubstrate = "paper" | "stone" | "bone" | "essence";
export type SigilryOutcomeTier = "cracked" | "inert" | "utility" | "perfect" | "unique";

export interface SigilryOutcomeView {
	itemId: number;
	tier: SigilryOutcomeTier;
	baseChance: number;
	effectiveChance: number;
	amount: number;
	ownedQty: number | null;
	discovered: boolean;
	weightBoosted: boolean;
}

export interface SigilryActionView {
	action: ActionDef;
	shape: SigilryShape;
	substrate: SigilrySubstrate;
	stats: ActionStats;
	difficulty: number;
	harmonization: StatBreakdown;
	successRate: StatBreakdown;
	backfireStunMs: number;
	goldCost: number;
	outcomes: SigilryOutcomeView[];
}

export interface SigilryShapeGroup {
	shape: SigilryShape;
	label: string;
	actionsBySubstrate: Record<SigilrySubstrate, SigilryActionView>;
}

export interface SigilryData {
	isCodexMode: boolean;
	sigilrySkillLevel: number;
	globalHarmonization: StatBreakdown;
	shapes: SigilryShapeGroup[];
}

export interface ChronomancyEraView {
	id: number;
	name: string;
	level: number;
	maxLevel: number;
	isLeastStable: boolean;
}

export interface ChronomancyWarpView {
	action: ActionDef;
	stats: ActionStats;
	targetLabel: string;
	warpMultiplier: StatBreakdown | null;
}

export interface ChronomancyStabilizeView {
	action: ActionDef;
	stats: ActionStats;
	targetEraIds: number[];
	targetEraLabels: string[];
	timeCrystalCost: number;
	stabilityPerCompletion: StatBreakdown;
}

export interface ChronomancyData {
	isCodexMode: boolean;
	eras: ChronomancyEraView[];
	totalStability: number;
	maxStability: number;
	expRatio: number;
	eraEchoBonus: StatBreakdown;
	eraCastSpeedBonus: StatBreakdown;
	potency: StatBreakdown;
	warpActions: ChronomancyWarpView[];
	stabilizeActions: ChronomancyStabilizeView[];
}

export interface AppraisalStudyActionView {
	action: ActionDef;
	stats: ActionStats;
	candidateItemIds: number[];
	isCurioStudy: boolean;
}

export interface AppraisalArtifactEntryView {
	locationId: number;
	locationName: string;
	mysteriousArtifactId: number;
	artifactLevel: number;
	curioId: number | null;
	uniqueArtifactPool: number[];
	unlocked: boolean;
	ownedArtifactQty: number | null;
}

export interface AppraisalData {
	isCodexMode: boolean;
	skillUnlocked: boolean;
	appraisalSkillLevel: number;
	identifyAction: ActionDef;
	identifyStats: ActionStats;
	secondOutcomeThreshold: number;
	curioStudyXpBonus: StatBreakdown;
	sagesMonocleActive: boolean;
	sagesMonocleXpBonus: number;
	relicOfPreservationActive: boolean;
	relicOfPreservationXpBonus: number;
	studyActions: AppraisalStudyActionView[];
	artifacts: AppraisalArtifactEntryView[];
}

export interface MercantileFundingActionView {
	action: ActionDef;
	stats: ActionStats;
	sealOutput: StatBreakdown;
	activeBandIndex: number;
	bands: {
		minActionLevel: number;
		gold: number;
		items: ItemRef[];
	}[];
	commoditySwaps: {
		itemId: number;
		baseAmount: number;
		effectiveAmount: number;
		chance: number;
		minTier: number;
		unlocked: boolean;
	}[];
}

export interface MercantileTreeNodeView {
	id: number;
	row: number;
	col: number;
	name: string;
	description: string;
	rank: number;
	maxLevel: number;
	requiredSkillLevel: number;
	unlocked: boolean;
	sealCostByLevel: number[];
	nextSealCost: number | null;
	activeEffectLabel: string | null;
	maxEffectLabel: string | null;
}

export interface MercantileData {
	isCodexMode: boolean;
	skillUnlocked: boolean;
	mercantileSkillLevel: number;
	sealItemId: number;
	ownedMerchantSeals: number | null;
	commoditySwapChance: number;
	commoditySwapMaxTier: number;
	commoditySwapQty: StatBreakdown;
	upgradeDiscount: StatBreakdown;
	fundingActions: MercantileFundingActionView[];
	treeNodes: MercantileTreeNodeView[];
	rowLevelGates: readonly number[];
}

export interface ScavengingAdjacentSearchView {
	locationId: number;
	locationName: string;
	mysteriousArtifactId: number | null;
	artifactDropChance: number;
}

export interface ScavengingDropEntryView {
	itemId: number;
	chance: number;
	baseAmount: number;
	effectiveAmount: number;
}

export interface ScavengingLocationView {
	location: LocationDef;
	conquered: boolean;
	unlocked: boolean;
	scavLevel: number;
	stats: ActionStats;
	xpBreakdown: StatBreakdown;
	outputBreakdown: StatBreakdown;
	adjacentLevelSum: number;
	adjacentXpSynergyPct: number;
	materialDrops: ScavengingDropEntryView[];
	artifactChance: StatBreakdown;
	ownedArtifactQty: number | null;
	overStockpileCap: boolean;
	adjacentConqueredSearches: ScavengingAdjacentSearchView[];
	lensOfFortuneActive: boolean;
	lensOfFortuneExtraChance: number;
}

export interface ScavengingData {
	isCodexMode: boolean;
	skillUnlocked: boolean;
	scavengingSkillLevel: number;
	stockpileAllowance: number;
	lensOfFortuneEquipped: boolean;
	lensOfFortuneExtraChance: number;
	locations: ScavengingLocationView[];
}

export interface DiplomacyPrimaryTributeView {
	itemId: number;
	isGold: boolean;
	baseAmount: number;
	effectiveAmount: number;
}

export interface DiplomacyLocationView {
	location: LocationDef;
	status: LocationStatus;
	inRange: boolean;
	unlocked: boolean;
	diplomacyLevel: number;
	stats: ActionStats;
	xpBreakdown: StatBreakdown;
	tributeReduction: StatBreakdown;
	primaryTribute: DiplomacyPrimaryTributeView;
	additionalItemTribute: {
		itemId: number;
		baseAmount: number;
		effectiveAmount: number;
	} | null;
	enemyDpsReduction: number;
}

export interface DiplomacyData {
	isCodexMode: boolean;
	skillUnlocked: boolean;
	diplomacySkillLevel: number;
	rangeLevel: number;
	spilloverTiers: { distance: number; percent: number; active: boolean; source: string }[];
	globalEnemyHpReduction: number;
	locations: DiplomacyLocationView[];
}
