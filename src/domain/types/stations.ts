import type { ActionStats, StatBreakdown } from "./bonus";
import type { ActionDef, ItemRef, LocationDef } from "./catalog";
import type { LocationStatus } from "./locations";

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
	lockedCount: number;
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
	lockedCount: number;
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
	lockedCount: number;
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
	lockedCount: number;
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
	lockedCount: number;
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
	lockedCount: number;
}

export interface ScavengingAdjacentSearchView {
	locationId: number;
	locationName: string;
	mysteriousArtifactId: number | null;
	artifactDropChance: number;
	ownedArtifactQty: number;
	overStockpileCap: boolean;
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
	materialOutputBreakdown: StatBreakdown;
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
	lockedCount: number;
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
	lockedCount: number;
}
