import type { Catalog } from "../catalog";
import { BONUS_IDS, DEFAULT_WORLD_ID, SKILL_IDS } from "../ids";
import { clamp } from "../stationBreakdown";
import type {
	ActorScope,
	BonusChannel,
	BonusFactor,
	EvaluatedSave,
	MercantileNodeDef,
	SpiritDef,
	StatBreakdown,
} from "../types";

export function normalizeBonusId(bonusId: number): number {
	// GOLD_GAIN (2010) and SALE_PRICE_BONUS (2050) alias the same container
	return bonusId === 2010 ? BONUS_IDS.SALE_PRICE : bonusId;
}

export function isSkillScopedBonusId(bonusId: number): boolean {
	return bonusId >= BONUS_IDS.SKILL_XP && bonusId <= BONUS_IDS.SKILL_PRESERVE;
}

export function getUsableInventoryQty(save: EvaluatedSave, itemId: number): number {
	const qty = save.inventory.get(itemId) ?? 0;
	if (qty <= 0) return 0;
	if (save.saveOneForAllItems || save.saveOneItems.has(itemId)) {
		return Math.max(0, qty - 1);
	}
	return qty;
}

export function computeMilestoneEffectiveValue(
	rawValue: number,
	isMultiplicative: boolean,
	ngPlusTier: number,
	ngPlusAdditiveBonusPerTier: number | null,
	standardNgPlusTierCap?: number | null,
): number {
	const clampedTier = Math.max(0, ngPlusTier);
	const effectiveTier =
		standardNgPlusTierCap != null ? Math.min(clampedTier, standardNgPlusTierCap) : clampedTier;
	if (ngPlusAdditiveBonusPerTier != null) {
		return rawValue + ngPlusAdditiveBonusPerTier * effectiveTier;
	}
	const scale = 2 + effectiveTier;
	if (isMultiplicative) {
		return 1 + (rawValue - 1) * scale;
	}
	return rawValue * scale;
}

export function formatBonusValue(
	value: number,
	format: string | null,
	channel: BonusChannel | string,
): string {
	if (channel === "multiplicative" || format === "multiplier") {
		return `×${Number(value.toFixed(3))}`;
	}
	if (format === "percent") {
		const pct = value * 100;
		const sign = pct >= 0 ? "+" : "";
		return `${sign}${Number(pct.toFixed(2))}%`;
	}
	const sign = value >= 0 ? "+" : "";
	return `${sign}${Number(value.toFixed(2))}`;
}

export const formatMilestoneValue = formatBonusValue;

export function createBaseBreakdown(
	label: string,
	baseValue: number,
	unit: StatBreakdown["unit"],
	note?: string,
): StatBreakdown {
	return {
		label,
		baseValue,
		effectiveValue: baseValue,
		multiplicativeProduct: 1,
		additiveSum: 0,
		combinedMultiplier: 1,
		factors: [],
		unit,
		note,
	};
}

export function resolveBreakdownUnit(format: string, baseValue: number): StatBreakdown["unit"] {
	if (format === "percent") return "percent";
	if (format === "multiplier") return "multiplier";
	return baseValue === 1 && format !== "flat" ? "multiplier" : "flat";
}

export class BonusContainer {
	readonly bonusId: number;
	readonly label: string;
	readonly baseValue: number;
	readonly unit: StatBreakdown["unit"];
	private readonly factors = new Map<string, BonusFactor>();
	private readonly cachedEval = new Map<Exclude<ActorScope, "all">, StatBreakdown>();

	constructor(
		bonusId: number,
		label: string,
		baseValue: number,
		unit: StatBreakdown["unit"] = baseValue === 1 ? "multiplier" : "flat",
	) {
		this.bonusId = bonusId;
		this.label = label;
		this.baseValue = baseValue;
		this.unit = unit;
	}

	register(factor: BonusFactor): void {
		const channel: BonusChannel =
			factor.channel === "multiplicative" ? "multiplicative" : "additive";
		this.factors.set(factor.id, {
			...factor,
			channel,
			actorScope: factor.actorScope ?? "all",
		});
		this.cachedEval.clear();
	}

	remove(id: string): void {
		this.factors.delete(id);
		this.cachedEval.clear();
	}

	evaluate(
		actor: Exclude<ActorScope, "all"> = "archmage",
		extraFactors: BonusFactor[] = [],
	): StatBreakdown {
		if (extraFactors.length === 0) {
			const cached = this.cachedEval.get(actor);
			if (cached) return cached;
		}
		const activeFactors: BonusFactor[] = [];
		let multProd = 1;
		let addSum = 0;

		const apply = (f: BonusFactor) => {
			if (f.actorScope !== "all" && f.actorScope !== actor) return;
			activeFactors.push(f);
			if (f.channel === "multiplicative") {
				multProd *= f.value;
			} else {
				addSum += f.value;
			}
		};

		for (const f of this.factors.values()) apply(f);
		for (const f of extraFactors) apply(f);

		const effectiveValue =
			this.baseValue === 0 ? addSum * multProd : this.baseValue * multProd * (1 + addSum);
		const combinedMultiplier = this.baseValue === 0 ? multProd : multProd * (1 + addSum);

		const result: StatBreakdown = {
			label: this.label,
			baseValue: this.baseValue,
			effectiveValue,
			multiplicativeProduct: multProd,
			additiveSum: addSum,
			combinedMultiplier,
			factors: activeFactors,
			unit: this.unit,
		};
		if (extraFactors.length === 0) {
			this.cachedEval.set(actor, result);
		}
		return result;
	}
}

export class BonusEngine {
	private readonly catalog: Catalog;
	private readonly activeWorldId: number;
	private readonly strengths: Record<string, number>;
	private readonly milestoneSwapMap = new Map<number, number>();
	private readonly globalContainers = new Map<number, BonusContainer>();
	private readonly skillContainers = new Map<string, BonusContainer>();
	private readonly emptyGlobalCache = new Map<number, StatBreakdown>();
	private readonly emptySkillCache = new Map<string, StatBreakdown>();

	constructor(catalog: Catalog, activeWorldId = DEFAULT_WORLD_ID) {
		this.catalog = catalog;
		this.activeWorldId = activeWorldId;
		const world = catalog.worldById.get(activeWorldId);
		this.strengths = world?.strengths ?? {};
		if (world) {
			for (const [a, b] of world.pairs) {
				this.milestoneSwapMap.set(a, b);
				this.milestoneSwapMap.set(b, a);
			}
		}
	}

	getActiveWorldId(): number {
		return this.activeWorldId;
	}

	getSourceStrength(sourceKey: string): number {
		return this.strengths[sourceKey] ?? 1;
	}

	getMilestoneSourceSkillId(skillId: number): number {
		return this.milestoneSwapMap.get(skillId) ?? skillId;
	}

	getBonusMeta(bonusId: number): { name: string; format: string; baseValue: number } {
		const norm = normalizeBonusId(bonusId);
		const def = this.catalog.bonusDefs[String(norm)];
		const format = def?.format ?? "multiplier";
		let baseValue = format === "multiplier" ? 1 : 0;
		if (norm === BONUS_IDS.CRIT_DAMAGE) {
			baseValue = 1.5;
		} else if (
			norm === BONUS_IDS.WIZARD_STARTING_LEVEL ||
			norm === BONUS_IDS.SPIRIT_STARTING_LEVEL
		) {
			baseValue = 1;
		}
		return {
			name: def?.name ?? `Bonus ${norm}`,
			format,
			baseValue,
		};
	}

	private getOrCreateGlobal(bonusId: number): BonusContainer {
		const norm = normalizeBonusId(bonusId);
		let c = this.globalContainers.get(norm);
		if (!c) {
			const meta = this.getBonusMeta(norm);
			c = new BonusContainer(
				norm,
				meta.name,
				meta.baseValue,
				resolveBreakdownUnit(meta.format, meta.baseValue),
			);
			this.globalContainers.set(norm, c);
		}
		return c;
	}

	private getOrCreateSkill(skillId: number, bonusId: number): BonusContainer {
		const norm = normalizeBonusId(bonusId);
		const key = `${skillId}:${norm}`;
		let c = this.skillContainers.get(key);
		if (!c) {
			const meta = this.getBonusMeta(norm);
			const skillName = this.catalog.skillById.get(skillId)?.name ?? `Skill ${skillId}`;
			c = new BonusContainer(
				norm,
				`${skillName} ${meta.name}`,
				meta.baseValue,
				resolveBreakdownUnit(meta.format, meta.baseValue),
			);
			this.skillContainers.set(key, c);
		}
		return c;
	}

	registerGlobal(factor: BonusFactor): void {
		const norm = normalizeBonusId(factor.bonusId);
		this.emptyGlobalCache.delete(norm);
		this.getOrCreateGlobal(norm).register({ ...factor, bonusId: norm });
	}

	registerSkill(skillId: number, factor: BonusFactor): void {
		const norm = normalizeBonusId(factor.bonusId);
		this.emptySkillCache.delete(`${skillId}:${norm}`);
		this.getOrCreateSkill(skillId, norm).register({ ...factor, bonusId: norm, skillId });
	}

	registerScoped(factor: BonusFactor, targetSkillId?: number | null): void {
		if (targetSkillId != null && isSkillScopedBonusId(factor.bonusId)) {
			this.registerSkill(targetSkillId, factor);
		} else {
			this.registerGlobal(factor);
		}
	}

	evaluateGlobal(
		bonusId: number,
		actor: Exclude<ActorScope, "all"> = "archmage",
		extraFactors: BonusFactor[] = [],
	): StatBreakdown {
		const norm = normalizeBonusId(bonusId);
		const c = this.globalContainers.get(norm);
		if (c) return c.evaluate(actor, extraFactors);
		if (extraFactors.length === 0) {
			let empty = this.emptyGlobalCache.get(norm);
			if (!empty) {
				const meta = this.getBonusMeta(norm);
				empty = createBaseBreakdown(
					meta.name,
					meta.baseValue,
					resolveBreakdownUnit(meta.format, meta.baseValue),
				);
				this.emptyGlobalCache.set(norm, empty);
			}
			return empty;
		}
		const meta = this.getBonusMeta(norm);
		return new BonusContainer(
			norm,
			meta.name,
			meta.baseValue,
			resolveBreakdownUnit(meta.format, meta.baseValue),
		).evaluate(actor, extraFactors);
	}

	evaluateSkill(
		skillId: number,
		bonusId: number,
		actor: Exclude<ActorScope, "all"> = "archmage",
		extraFactors: BonusFactor[] = [],
	): StatBreakdown {
		const norm = normalizeBonusId(bonusId);
		const key = `${skillId}:${norm}`;
		const c = this.skillContainers.get(key);
		if (c) return c.evaluate(actor, extraFactors);
		if (extraFactors.length === 0) {
			let empty = this.emptySkillCache.get(key);
			if (!empty) {
				const meta = this.getBonusMeta(norm);
				const skillName = this.catalog.skillById.get(skillId)?.name ?? `Skill ${skillId}`;
				empty = createBaseBreakdown(
					`${skillName} ${meta.name}`,
					meta.baseValue,
					resolveBreakdownUnit(meta.format, meta.baseValue),
				);
				this.emptySkillCache.set(key, empty);
			}
			return empty;
		}
		const meta = this.getBonusMeta(norm);
		const skillName = this.catalog.skillById.get(skillId)?.name ?? `Skill ${skillId}`;
		return new BonusContainer(
			norm,
			`${skillName} ${meta.name}`,
			meta.baseValue,
			resolveBreakdownUnit(meta.format, meta.baseValue),
		).evaluate(actor, extraFactors);
	}
}

// ---- Shared single-source micro-formulas ----

export function getArtifactStrength(engine: BonusEngine | undefined): number {
	if (!engine) return 1;
	return (
		engine.evaluateGlobal(BONUS_IDS.EMPOWERED_ARTIFACTS, "archmage").effectiveValue *
		engine.getSourceStrength("artifact")
	);
}

export function computeSpiritBonusValue(
	spirit: SpiritDef,
	actionLevel: number,
	spiritStrength: number,
): { isMult: boolean; progress: number; value: number } {
	const progress = clamp((actionLevel - 1) / 99, 0, 1);
	const isMult = spirit.bonusMode === "multiplicative";
	const value = isMult
		? 1 + (spirit.maxBonus - 1) * progress * spiritStrength
		: spirit.maxBonus * progress * spiritStrength;
	return { isMult, progress, value };
}

export function computeEraStabilityBonuses(
	totalStability: number,
	eraEchoMult: number,
): { oddLevels: number; evenLevels: number; echoBonus: number; castSpeedBonus: number } {
	const oddLevels = Math.ceil(totalStability / 2);
	const evenLevels = Math.floor(totalStability / 2);
	return {
		oddLevels,
		evenLevels,
		echoBonus: Math.min(oddLevels * 0.0015, 0.3) * eraEchoMult,
		castSpeedBonus: Math.min(evenLevels * 0.0015, 0.3),
	};
}

export function computeDiplomacyEnemyHpReduction(
	save: EvaluatedSave | null,
	engine: BonusEngine | undefined,
): number {
	if (!save) return 0;
	const dipState = save.skills.get(SKILL_IDS.DIPLOMACY);
	if (!dipState?.unlocked || dipState.level <= 1) return 0;
	const diplomacyStrength = engine?.getSourceStrength("diplomacy") ?? 1;
	return Math.min(0.5, (dipState.level - 1) * (0.5 / 99) * diplomacyStrength);
}

export function computeDiplomacyEnemyDpsReduction(
	save: EvaluatedSave | null,
	locationId: number,
	engine: BonusEngine | undefined,
): { locDpsRed: number; globalDipDpsRed: number; total: number } {
	if (!save || !engine) return { locDpsRed: 0, globalDipDpsRed: 0, total: 0 };
	const dipState = save.skills.get(SKILL_IDS.DIPLOMACY);
	const diplomacyLevel = save.locationLevels.get(`${SKILL_IDS.DIPLOMACY}:${locationId}`) ?? 1;
	const diplomacyStrength = engine.getSourceStrength("diplomacy");
	const locDpsRed =
		dipState?.unlocked && diplomacyLevel >= 2
			? Math.min(0.5, Math.floor(diplomacyLevel / 2) * 0.01 * diplomacyStrength)
			: 0;
	const globalDipDpsRed = Math.max(
		0,
		engine.evaluateGlobal(BONUS_IDS.DIPLOMACY_GLOBAL_DPS_RED, "archmage").effectiveValue,
	);
	return { locDpsRed, globalDipDpsRed, total: Math.min(0.95, locDpsRed + globalDipDpsRed) };
}

export function computeMercantileNodeValue(
	node: MercantileNodeDef,
	rank: number,
	mercantileStrength: number,
): { channel: BonusChannel; value: number } | null {
	if (node.bonusId == null || rank <= 0) return null;
	const channel: BonusChannel =
		node.channel === "multiplicative" ? "multiplicative" : "additive";
	const rawVal = node.bonusValues?.[rank - 1];
	if (rawVal != null) {
		if (channel === "multiplicative") {
			return { channel, value: 1 + (rawVal - 1) * mercantileStrength };
		}
		return { channel, value: rawVal * mercantileStrength };
	}
	if (node.bonusPerLevel == null) return null;
	if (channel === "multiplicative") {
		const baseMult =
			node.bonusPerLevel > 1
				? Math.pow(node.bonusPerLevel, rank)
				: 1 + node.bonusPerLevel * rank;
		return { channel, value: 1 + (baseMult - 1) * mercantileStrength };
	}
	return { channel, value: node.bonusPerLevel * rank * mercantileStrength };
}
