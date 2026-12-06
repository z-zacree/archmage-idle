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

// ============================================================
// Save File & Companion Session Types
// ============================================================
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
	unit?: "multiplier" | "percent" | "seconds" | "flat" | "xp";
}

export interface DecodedSave {
	version?: number;
	appVersion?: string;
	gameVersion?: string;
	timestamp: number;
	activeGameMode?: string;
	player?: { gold?: number; guildMarks?: number; guildRank?: number; [k: string]: unknown };
	xp?: {
		progress?: [number, Record<string, unknown>][] | Record<string, unknown>;
		actionExperience?:
			| [number, { actionLevel?: number; experience?: number }][]
			| Record<string, { actionLevel?: number; experience?: number }>;
		locationExperience?:
			| [string, { actionLevel?: number; experience?: number }][]
			| Record<string, { actionLevel?: number; experience?: number }>;
		[k: string]: unknown;
	};
	inventory?: {
		items?: [number, number][] | Record<string, number>;
		totalFound?: [number, number][] | Record<string, number>;
		saveOneItems?: number[];
		saveOneForAllItems?: boolean;
		maxSlots?: number;
		[k: string]: unknown;
	};
	map?: {
		currentLocationId?: number | null;
		locationProgress?:
			| [number, { victories?: number; conquered?: boolean }][]
			| Record<string, { victories?: number; conquered?: boolean }>;
		[k: string]: unknown;
	};
	unlock?: { unlockedSkills?: number[]; [k: string]: unknown };
	actionUnlock?: { unlockedActions?: number[]; [k: string]: unknown };
	conceptUpgrades?: {
		levels?: [number, number][] | Record<string, number>;
		[k: string]: unknown;
	};
	mercantile?: { nodeLevels?: [number, number][] | Record<string, number>; [k: string]: unknown };
	guildShop?: { purchases?: [number, number][] | Record<string, number>; [k: string]: unknown };
	spirits?: {
		unlockedSpirits?: number[];
		selectedSpirits?: [number, number | null][] | Record<string, number | null>;
		[k: string]: unknown;
	};
	wizards?: {
		progress?:
			| [number, { unlocked?: boolean; level?: number; role?: string; experience?: number }][]
			| Record<
					string,
					{ unlocked?: boolean; level?: number; role?: string; experience?: number }
			  >;
		[k: string]: unknown;
	};
	chronomancy?: {
		eras?:
			| Record<string, { level?: number; stability?: number }>
			| [number, { level?: number; stability?: number }][];
		[k: string]: unknown;
	};
	cauldron?: {
		unlocked?: boolean;
		burningEnabled?: boolean;
		activeElement?: string | null;
		hearthActive?: boolean;
		crucibleActive?: boolean;
		[k: string]: unknown;
	};
	battle?: {
		loadout?: {
			commanderId?: number | null;
			acolyteId?: number | null;
			spellTomeId?: number | null;
			skillingTomeId?: number | null;
			combatArtifactId?: number | null;
			skillingArtifactId?: number | null;
			aspectId?: number | null;
		};
		equippedTonicId?: number | null;
		[k: string]: unknown;
	};
	elixirs?: {
		selectedElixirs?: [number, number | null][] | Record<string, number | null>;
		[k: string]: unknown;
	};
	research?: {
		fieldResearchSpendRate?: number;
		fieldResearchEnabled?: boolean;
		[k: string]: unknown;
	};
	mana?: { currentMana?: number; [k: string]: unknown };
	quests?: {
		completedQuests?: number[];
		progress?:
			| [number, { status?: string; completed?: boolean }][]
			| Record<string, { status?: string; completed?: boolean }>;
		[k: string]: unknown;
	};
	vip?: { ownedRanks?: number[]; [k: string]: unknown };
	worldEngine?: {
		activeWorldId?: number;
		astralWeb?: { allocated?: number[]; discovered?: number[] };
		[k: string]: unknown;
	};
	animus?: { componentRanks?: [number, number][] | Record<string, number>; [k: string]: unknown };
	[k: string]: unknown;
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
