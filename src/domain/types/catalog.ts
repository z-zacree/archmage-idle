import type { ActorScope } from "./bonus";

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
	standardNgPlusTierCap?: number | null;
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
		rawListedGold: number;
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
	scavengingDropTable: { itemId: number; chance: number; amount: number }[];
	firstTimeReward: ItemRef | null;
	conqueredReward: ItemRef | null;
	baseSouls: number;
	rawBaseSouls: number;
	baseEnemyHp: number | null;
	baseEnemyDmg: number | null;
	mysteriousArtifactId: number | null;
	curioId: number | null;
	artifactLevel: number | null;
	uniqueArtifactPool: number[];
	artifactDropChance: number;
	scavengingBaseXp: number;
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

export interface SigilPassiveScalingRule {
	scale: number;
	cap: number;
}

export interface SigilPassiveScalingTable {
	default: SigilPassiveScalingRule;
	byBonusId: Record<string, SigilPassiveScalingRule>;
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

export interface TomeSkillingBonusDef {
	bonusId: number;
	skillId: number | null;
	bonusValue: number;
	bonusDescription: string;
}

export interface TomeDef {
	itemId: number;
	elementType: string;
	progressionRank: number;
	arcanePulseMultiplier: number;
	wizardSpellDamageMultiplier: number;
	wizardCastRateBonus: number;
	skillingBonus: TomeSkillingBonusDef | null;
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
		additionalBonusIds: number[];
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
	sigilPassiveScaling: SigilPassiveScalingTable;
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
