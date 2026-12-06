import type { StatBreakdown } from "./bonus";
import type { ItemRef } from "./catalog";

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
