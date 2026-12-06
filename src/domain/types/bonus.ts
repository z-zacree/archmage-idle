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
