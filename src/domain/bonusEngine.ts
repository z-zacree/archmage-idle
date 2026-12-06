import type { Catalog } from "./catalog";
import type {
	ActionStats,
	ActionStatsOptions,
	ActorScope,
	BonusChannel,
	BonusFactor,
	EffectiveMilestone,
	EvaluatedSave,
	SkillBonusSummary,
	StatBreakdown,
} from "./types";

const CAULDRON_TIER_BASE = [0.1, 0.2, 0.35, 0.5, 0.75, 1.0] as const;

function clamp(v: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, v));
}

function normalizeBonusId(bonusId: number): number {
	// GOLD_GAIN (2010) and SALE_PRICE_BONUS (2050) alias the same container
	return bonusId === 2010 ? 2050 : bonusId;
}

function isSkillScopedBonusId(bonusId: number): boolean {
	return bonusId >= 2071 && bonusId <= 2074;
}

function inferSkillIdFromText(text: string): number | null {
	const t = text.toLowerCase();
	if (t.includes("research")) return 1;
	if (t.includes("runecraft") || t.includes("tomes")) return 3;
	if (t.includes("alchemy") || t.includes("alchemical") || t.includes("brewing")) return 5;
	if (t.includes("meditation")) return 6;
	if (t.includes("summoning")) return 8;
	if (t.includes("chronomancy")) return 9;
	if (t.includes("sigilry") || t.includes("sigil")) return 10;
	if (t.includes("scavenging")) return 12;
	if (t.includes("appraisal")) return 13;
	if (t.includes("mercantile")) return 14;
	if (t.includes("attunement")) return 15;
	if (t.includes("diplomacy") || t.includes("diplomatic")) return 16;
	if (t.includes("academy")) return 17;
	return null;
}

function getUsableInventoryQty(save: EvaluatedSave, itemId: number): number {
	const qty = save.inventory.get(itemId) ?? 0;
	if (qty <= 0) return 0;
	if (save.saveOneForAllItems || save.saveOneItems.has(itemId)) {
		return Math.max(0, qty - 1);
	}
	return qty;
}

// ============================================================
// Static v3.0.10 Spec Tables for Catalog Entries Missing Fields
// ============================================================

interface ConceptSpec {
	perLevel: number;
	targetSkillId?: number;
	channel: BonusChannel;
}

const CONCEPT_SPECS: Record<number, ConceptSpec> = {
	3000: { perLevel: 0.05, targetSkillId: 1, channel: "multiplicative" },
	3001: { perLevel: 0.01, channel: "multiplicative" },
	3002: { perLevel: 0.01, channel: "additive" },
	3003: { perLevel: 0.01, channel: "multiplicative" },
	3004: { perLevel: 0.05, targetSkillId: 1, channel: "multiplicative" },
	3005: { perLevel: 0.01, channel: "multiplicative" },
	3006: { perLevel: 0.05, targetSkillId: 3, channel: "multiplicative" },
	3007: { perLevel: 0.05, targetSkillId: 5, channel: "multiplicative" },
	3008: { perLevel: 0.01, channel: "additive" },
	3009: { perLevel: 0.02, channel: "additive" },
	3010: { perLevel: 0.05, targetSkillId: 5, channel: "multiplicative" },
	3011: { perLevel: 0.05, channel: "multiplicative" },
	3012: { perLevel: 0.05, targetSkillId: 15, channel: "multiplicative" },
	3013: { perLevel: 0.05, channel: "multiplicative" },
	3014: { perLevel: 5, channel: "additive" },
	3015: { perLevel: 0.05, channel: "multiplicative" },
	3016: { perLevel: 0.05, channel: "additive" },
	3017: { perLevel: 0.05, channel: "multiplicative" },
	3018: { perLevel: 0.05, targetSkillId: 8, channel: "multiplicative" },
	3019: { perLevel: 0.05, channel: "multiplicative" },
	3020: { perLevel: 0.05, channel: "multiplicative" },
	3021: { perLevel: 0.05, channel: "multiplicative" },
	3022: { perLevel: 0.05, targetSkillId: 8, channel: "multiplicative" },
	3023: { perLevel: 0.05, channel: "multiplicative" },
	3024: { perLevel: 0.05, targetSkillId: 9, channel: "multiplicative" },
	3025: { perLevel: 0.05, targetSkillId: 10, channel: "multiplicative" },
	3026: { perLevel: 0.02, channel: "additive" },
	3027: { perLevel: 2, channel: "additive" },
	3028: { perLevel: 0.01, channel: "additive" },
	3029: { perLevel: 0.05, targetSkillId: 10, channel: "multiplicative" },
	3030: { perLevel: 0.05, targetSkillId: 12, channel: "multiplicative" },
	3031: { perLevel: 0.05, targetSkillId: 13, channel: "multiplicative" },
	3032: { perLevel: 0.0125, channel: "multiplicative" },
	3033: { perLevel: 0.05, channel: "multiplicative" },
	3034: { perLevel: 0.05, targetSkillId: 12, channel: "multiplicative" },
	3035: { perLevel: 0.05, targetSkillId: 13, channel: "multiplicative" },
	3036: { perLevel: 0.05, channel: "multiplicative" },
	3037: { perLevel: 0.05, channel: "multiplicative" },
	3038: { perLevel: 0.05, channel: "multiplicative" },
	3039: { perLevel: 0.05, channel: "multiplicative" },
	3040: { perLevel: 0.08, channel: "multiplicative" },
	3041: { perLevel: 0.05, channel: "multiplicative" },
	3042: { perLevel: 0.05, targetSkillId: 16, channel: "multiplicative" },
	3043: { perLevel: 0.05, targetSkillId: 17, channel: "multiplicative" },
	3044: { perLevel: 0.05, channel: "additive" },
	3045: { perLevel: 0.05, targetSkillId: 17, channel: "multiplicative" },
	3046: { perLevel: 0.05, targetSkillId: 16, channel: "multiplicative" },
	3047: { perLevel: 0.05, channel: "multiplicative" },
};

interface MercantileSpec {
	bonusId: number;
	perLevel: number;
	channel: BonusChannel;
	targetSkillId?: number;
}

const MERCANTILE_SPECS: Record<number, MercantileSpec> = {
	1: { bonusId: 2000, perLevel: 0.025, channel: "multiplicative" },
	2: { bonusId: 2073, perLevel: 0.05, channel: "multiplicative", targetSkillId: 14 },
	3: { bonusId: 2050, perLevel: 0.025, channel: "multiplicative" },
	5: { bonusId: 2051, perLevel: 0.025, channel: "multiplicative" },
	7: { bonusId: 2862, perLevel: 0.025, channel: "additive" },
	8: { bonusId: 2254, perLevel: 0.025, channel: "additive" },
	9: { bonusId: 2651, perLevel: 0.025, channel: "multiplicative" },
	10: { bonusId: 2252, perLevel: 0.025, channel: "additive" },
	11: { bonusId: 2871, perLevel: 0.025, channel: "additive" },
	12: { bonusId: 2861, perLevel: 0.025, channel: "multiplicative" },
	13: { bonusId: 2650, perLevel: 0.025, channel: "multiplicative" },
	14: { bonusId: 2071, perLevel: 0.05, channel: "multiplicative", targetSkillId: 13 },
	15: { bonusId: 2102, perLevel: 0.025, channel: "additive" },
	16: { bonusId: 2740, perLevel: 0.5, channel: "additive" },
	17: { bonusId: 2071, perLevel: 0.05, channel: "multiplicative", targetSkillId: 1 },
	18: { bonusId: 2073, perLevel: 0.05, channel: "multiplicative", targetSkillId: 3 },
	19: { bonusId: 2072, perLevel: 0.05, channel: "multiplicative", targetSkillId: 5 },
	20: { bonusId: 2073, perLevel: 0.05, channel: "multiplicative", targetSkillId: 10 },
	21: { bonusId: 2802, perLevel: 0.1, channel: "multiplicative" },
	22: { bonusId: 2072, perLevel: 0.05, channel: "multiplicative", targetSkillId: 8 },
	23: { bonusId: 2071, perLevel: 0.05, channel: "multiplicative", targetSkillId: 12 },
	24: { bonusId: 2072, perLevel: 0.05, channel: "multiplicative", targetSkillId: 13 },
	25: { bonusId: 2071, perLevel: 0.05, channel: "multiplicative", targetSkillId: 9 },
	26: { bonusId: 2072, perLevel: 0.05, channel: "multiplicative", targetSkillId: 17 },
	27: { bonusId: 2071, perLevel: 0.05, channel: "multiplicative", targetSkillId: 16 },
	28: { bonusId: 2072, perLevel: 0.05, channel: "multiplicative", targetSkillId: 14 },
	29: { bonusId: 2255, perLevel: 0.5, channel: "multiplicative" },
	30: { bonusId: 2001, perLevel: 0.025, channel: "multiplicative" },
	31: { bonusId: 2060, perLevel: 0.025, channel: "multiplicative" },
	32: { bonusId: 2012, perLevel: 0.025, channel: "multiplicative" },
};

interface GuildShopSpec {
	bonusId: number;
	perRank: number;
	targetSkillId?: number;
}

const GUILD_SHOP_SPECS: Record<number, GuildShopSpec> = {
	4: { bonusId: 2020, perRank: 0.05 },
	6: { bonusId: 2001, perRank: 0.05 },
	13: { bonusId: 2650, perRank: 0.05 },
	14: { bonusId: 2060, perRank: 0.05 },
	22: { bonusId: 2651, perRank: 0.05 },
	23: { bonusId: 2021, perRank: 5 },
	32: { bonusId: 2072, perRank: 0.05, targetSkillId: 13 },
	33: { bonusId: 2022, perRank: 0.05 },
};

interface WizardPassiveSpec {
	bonusId: number;
	base: number;
	maxMult: number;
	channel: BonusChannel;
	targetSkillId?: number;
}

const WIZARD_PASSIVE_SPECS: Record<number, WizardPassiveSpec> = {
	1175: { bonusId: 2252, base: 0.05, maxMult: 2, channel: "additive" }, // Miravel: All Epiphany Chances
	1176: { bonusId: 2060, base: 0.05, maxMult: 2, channel: "multiplicative" }, // Valdris: Global Rate
	1177: { bonusId: 2001, base: 0.05, maxMult: 4, channel: "multiplicative" }, // Crystallis: Global XP
	1180: { bonusId: 2251, base: 0.05, maxMult: 5, channel: "multiplicative" }, // Pyra: Elemental Rune Output
	1181: { bonusId: 2073, base: 0.1, maxMult: 4, channel: "multiplicative", targetSkillId: 1 }, // Nihilus: Research Output
	1182: { bonusId: 2031, base: 0.1, maxMult: 5, channel: "multiplicative" }, // Cryon: Essence Gain
	1183: { bonusId: 2072, base: 0.05, maxMult: 4, channel: "multiplicative", targetSkillId: 5 }, // Voltaris / Arachnia: Alchemy Rate
	1184: { bonusId: 2071, base: 0.1, maxMult: 4, channel: "multiplicative", targetSkillId: 5 }, // Voltaris: Alchemy XP
	1185: { bonusId: 2072, base: 0.05, maxMult: 4, channel: "multiplicative", targetSkillId: 6 }, // Glaciana: Meditation Rate
	1186: { bonusId: 2071, base: 0.1, maxMult: 4, channel: "multiplicative", targetSkillId: 6 }, // Glaciana: Meditation XP
	1190: { bonusId: 2071, base: 0.1, maxMult: 4, channel: "multiplicative", targetSkillId: 9 }, // Temporus: Chronomancy XP
	1193: { bonusId: 2510, base: 5, maxMult: 10, channel: "additive" }, // Bindicus: Harmonization
	1194: { bonusId: 2651, base: 0.1, maxMult: 5, channel: "multiplicative" }, // Finder: Mysterious Artifact Drop Rate
	1196: { bonusId: 2071, base: 0.1, maxMult: 4, channel: "multiplicative", targetSkillId: 13 }, // Obscura: Appraisal XP
	1197: { bonusId: 2072, base: 0.05, maxMult: 4, channel: "multiplicative", targetSkillId: 13 }, // Obscura: Appraisal Rate
	1199: { bonusId: 2071, base: 0.1, maxMult: 4, channel: "multiplicative", targetSkillId: 15 }, // Frostine: Attunement XP
	1200: { bonusId: 2071, base: 0.1, maxMult: 4, channel: "multiplicative", targetSkillId: 15 }, // Zappy: Attunement XP
	1201: { bonusId: 2072, base: 0.05, maxMult: 4, channel: "multiplicative", targetSkillId: 3 }, // Granite: Runecraft Rate
	1202: { bonusId: 2040, base: 0.01, maxMult: 10, channel: "additive" }, // Arachnia: Global Preserve
	1203: { bonusId: 2012, base: 0.02, maxMult: 5, channel: "multiplicative" }, // Chromius / Deepforge: Global Output
	1204: { bonusId: 2071, base: 0.1, maxMult: 4, channel: "multiplicative", targetSkillId: 12 }, // Sylvanus: Scavenging XP
	1205: { bonusId: 2073, base: 0.05, maxMult: 6, channel: "multiplicative", targetSkillId: 12 }, // Glimmer: Scavenging Output
	1206: { bonusId: 2072, base: 0.05, maxMult: 4, channel: "multiplicative", targetSkillId: 15 }, // Hex: Attunement Rate
	1207: { bonusId: 2071, base: 0.1, maxMult: 4, channel: "multiplicative", targetSkillId: 1 }, // Ignis: Research XP
	1208: { bonusId: 2050, base: 0.01, maxMult: 10, channel: "multiplicative" }, // Lumina: Sale Price
	1209: { bonusId: 2863, base: 0.05, maxMult: 4, channel: "multiplicative" }, // Murkveil: Wizard XP
	1210: { bonusId: 2802, base: 0.1, maxMult: 4, channel: "multiplicative" }, // Murkveil: Mana Regen
};

// ============================================================
// Bonus Container (pt) & Bonus Engine
// ============================================================

export class BonusContainer {
	readonly bonusId: number;
	readonly label: string;
	readonly baseValue: number;
	private readonly factors = new Map<string, BonusFactor>();

	constructor(bonusId: number, label: string, baseValue: number) {
		this.bonusId = bonusId;
		this.label = label;
		this.baseValue = baseValue;
	}

	register(factor: BonusFactor): void {
		const channel: BonusChannel =
			factor.channel === "multiplicative" ? "multiplicative" : "additive";
		this.factors.set(factor.id, {
			...factor,
			channel,
			actorScope: factor.actorScope ?? "all",
		});
	}

	remove(id: string): void {
		this.factors.delete(id);
	}

	evaluate(
		actor: Exclude<ActorScope, "all"> = "archmage",
		extraFactors: BonusFactor[] = [],
	): StatBreakdown {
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

		return {
			label: this.label,
			baseValue: this.baseValue,
			effectiveValue,
			multiplicativeProduct: multProd,
			additiveSum: addSum,
			combinedMultiplier,
			factors: activeFactors,
			unit: this.baseValue === 1 ? "multiplier" : "flat",
		};
	}
}

export class BonusEngine {
	private readonly catalog: Catalog;
	private readonly activeWorldId: number;
	private readonly strengths: Record<string, number>;
	private readonly milestoneSwapMap = new Map<number, number>();
	private readonly globalContainers = new Map<number, BonusContainer>();
	private readonly skillContainers = new Map<string, BonusContainer>();

	constructor(catalog: Catalog, activeWorldId = 60000) {
		this.catalog = catalog;
		this.activeWorldId = activeWorldId;
		const world = catalog.alteredWorlds.find((w) => w.id === activeWorldId);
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
		return {
			name: def?.name ?? `Bonus ${norm}`,
			format,
			baseValue: format === "multiplier" ? 1 : 0,
		};
	}

	private getOrCreateGlobal(bonusId: number): BonusContainer {
		const norm = normalizeBonusId(bonusId);
		let c = this.globalContainers.get(norm);
		if (!c) {
			const meta = this.getBonusMeta(norm);
			c = new BonusContainer(norm, meta.name, meta.baseValue);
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
			c = new BonusContainer(norm, `${skillName} ${meta.name}`, meta.baseValue);
			this.skillContainers.set(key, c);
		}
		return c;
	}

	registerGlobal(factor: BonusFactor): void {
		const norm = normalizeBonusId(factor.bonusId);
		this.getOrCreateGlobal(norm).register({ ...factor, bonusId: norm });
	}

	registerSkill(skillId: number, factor: BonusFactor): void {
		const norm = normalizeBonusId(factor.bonusId);
		this.getOrCreateSkill(skillId, norm).register({ ...factor, bonusId: norm, skillId });
	}

	evaluateGlobal(
		bonusId: number,
		actor: Exclude<ActorScope, "all"> = "archmage",
		extraFactors: BonusFactor[] = [],
	): StatBreakdown {
		const norm = normalizeBonusId(bonusId);
		const c = this.globalContainers.get(norm);
		if (c) return c.evaluate(actor, extraFactors);
		const meta = this.getBonusMeta(norm);
		return new BonusContainer(norm, meta.name, meta.baseValue).evaluate(actor, extraFactors);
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
		const meta = this.getBonusMeta(norm);
		const skillName = this.catalog.skillById.get(skillId)?.name ?? `Skill ${skillId}`;
		return new BonusContainer(norm, `${skillName} ${meta.name}`, meta.baseValue).evaluate(
			actor,
			extraFactors,
		);
	}
}

// ============================================================
// Helper: Milestone Value Calculation
// ============================================================

export function computeMilestoneEffectiveValue(
	rawValue: number,
	isMultiplicative: boolean,
	ngPlusTier: number,
	ngPlusAdditiveBonusPerTier: number | null,
): number {
	const scale = 2 + Math.max(0, ngPlusTier);
	if (isMultiplicative) {
		return 1 + (rawValue - 1) * scale;
	}
	if (ngPlusAdditiveBonusPerTier != null) {
		return 2 * rawValue + ngPlusAdditiveBonusPerTier * Math.max(0, ngPlusTier);
	}
	return rawValue * scale;
}

export function formatMilestoneValue(value: number, format: string, channel: BonusChannel): string {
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

// ============================================================
// Build 1:1 Bonus Engine from EvaluatedSave
// ============================================================

export function buildBonusEngine(catalog: Catalog, save: EvaluatedSave): BonusEngine {
	const engine = new BonusEngine(catalog, save.activeWorldId);
	const raw = save.raw;

	// ---- 1. Astral Web Nodes (register first so dependent multipliers like 2934 & 2942 are ready) ----
	const allocatedNodes = Array.isArray(raw.worldEngine?.allocated)
		? raw.worldEngine!.allocated
		: [];
	const astralById = new Map(catalog.astralWeb.map((n) => [n.id, n]));
	for (const nodeId of allocatedNodes) {
		const node = astralById.get(nodeId);
		const eff = node?.effect;
		if (!node || !eff || eff.bonusId == null || eff.value == null) continue;
		const channel: BonusChannel =
			eff.channel === "multiplicative" ? "multiplicative" : "additive";
		const actorScope: ActorScope = eff.actorScope ?? "all";
		const factor: BonusFactor = {
			id: `${eff.bonusId}:astral:${node.id}`,
			bonusId: eff.bonusId,
			label: `Astral Web: ${node.name}`,
			sourceCategory: "astralWeb",
			channel,
			value: eff.value,
			actorScope,
			skillId: eff.target === "skill" ? eff.skillId : undefined,
		};
		if (eff.target === "skill" && eff.skillId != null) {
			engine.registerSkill(eff.skillId, factor);
		} else {
			engine.registerGlobal(factor);
		}
	}

	// ---- 2. VIP Ranks & IAP Packs (save.raw.iap.purchasedPacks) ----
	const purchasedPacks = new Set<number>(
		Array.isArray(raw.iap?.purchasedPacks) ? raw.iap!.purchasedPacks : [],
	);
	for (const rank of catalog.vipRanks) {
		if (!purchasedPacks.has(rank.id)) continue;
		rank.bonusFactors.forEach((bf, idx) => {
			if (bf.bonusId == null || bf.value == null) return;
			const meta = engine.getBonusMeta(bf.bonusId);
			const channel: BonusChannel = bf.channel
				? bf.channel === "multiplicative"
					? "multiplicative"
					: "additive"
				: meta.format === "multiplier"
					? "multiplicative"
					: "additive";
			engine.registerGlobal({
				id: `${bf.bonusId}:vip:${rank.id}:${idx}`,
				bonusId: bf.bonusId,
				label: `VIP ${rank.tier} (${rank.name})`,
				sourceCategory: "vip",
				channel,
				value: bf.value,
				actorScope: "all",
			});
		});
	}
	if (purchasedPacks.has(8)) {
		// IAP Pack 8: Animus Augment -> Animus-scoped x1.1 XP & x1.1 Output
		engine.registerGlobal({
			id: "2001:iap:animus_augment",
			bonusId: 2001,
			label: "Animus Augment",
			sourceCategory: "iap",
			channel: "multiplicative",
			value: 1.1,
			actorScope: "animus",
		});
		engine.registerGlobal({
			id: "2012:iap:animus_augment",
			bonusId: 2012,
			label: "Animus Augment",
			sourceCategory: "iap",
			channel: "multiplicative",
			value: 1.1,
			actorScope: "animus",
		});
	}
	const vipPlusFlags: [number, number, string][] = [
		[9, 2949, "VIP+ 1: Chromatic Crafting"],
		[10, 2950, "VIP+ 3: Container Preservation"],
		[11, 2951, "VIP+ 4: Academy Rotation"],
		[12, 2952, "VIP+ 5: Early Spillover"],
	];
	for (const [packId, bonusId, label] of vipPlusFlags) {
		if (purchasedPacks.has(packId)) {
			engine.registerGlobal({
				id: `${bonusId}:iap:${packId}`,
				bonusId,
				label,
				sourceCategory: "vip",
				channel: "additive",
				value: 1,
				actorScope: "all",
			});
		}
	}

	// ---- 3. Skill Milestones (2 + ngPlusTier scaling & Altered World swaps) ----
	for (const skill of catalog.skills) {
		const st = save.skills.get(skill.id);
		if (!st || !st.unlocked) continue;
		const sourceSkillId = engine.getMilestoneSourceSkillId(skill.id);
		const sourceSkill = catalog.skillById.get(sourceSkillId) ?? skill;
		for (const ms of sourceSkill.milestones) {
			if (st.level < ms.level) continue;
			const meta = engine.getBonusMeta(ms.bonusId);
			const isMult = ms.channel
				? ms.channel === "multiplicative"
				: meta.format === "multiplier";
			const channel: BonusChannel = isMult ? "multiplicative" : "additive";
			const effectiveValue = computeMilestoneEffectiveValue(
				ms.value,
				isMult,
				save.ngPlusTier,
				ms.ngPlusAdditiveBonusPerTier,
			);
			const targetSkillId =
				ms.targetSkillId ?? (isSkillScopedBonusId(ms.bonusId) ? skill.id : null);
			const factor: BonusFactor = {
				id: `${ms.bonusId}:milestone:${skill.id}:${ms.level}`,
				bonusId: ms.bonusId,
				label: `${skill.name} Lv ${ms.level} Milestone`,
				sourceCategory: "milestone",
				channel,
				value: effectiveValue,
				actorScope: "all",
				skillId: targetSkillId ?? undefined,
			};
			if (targetSkillId != null && isSkillScopedBonusId(ms.bonusId)) {
				engine.registerSkill(targetSkillId, factor);
			} else {
				engine.registerGlobal(factor);
			}
		}
	}

	// ---- 4. Attunement Derived Flat Arcane Pulse Damage ----
	const attState = save.skills.get(15);
	if (attState?.unlocked && attState.level > 1) {
		engine.registerGlobal({
			id: "2810:attunement:level",
			bonusId: 2810,
			label: `Attunement Lv ${attState.level}`,
			sourceCategory: "skill",
			channel: "additive",
			value: attState.level - 1,
			actorScope: "all",
		});
	}

	// ---- 5. Concept Upgrades ----
	const meditationStrength = engine.getSourceStrength("meditation");
	const conceptUpgradeById = new Map(
		catalog.concepts.flatMap((c) => c.upgrades.map((u) => [u.id, u] as const)),
	);
	for (const [upgradeId, level] of save.conceptLevels.entries()) {
		if (level <= 0) continue;
		const def = conceptUpgradeById.get(upgradeId);
		const spec = CONCEPT_SPECS[upgradeId];
		if (!def || !spec) continue;
		const delta = spec.perLevel * level * meditationStrength;
		const value = spec.channel === "multiplicative" ? 1 + delta : delta;
		const targetSkillId =
			def.targetSkillId ??
			spec.targetSkillId ??
			(isSkillScopedBonusId(def.bonusId) ? inferSkillIdFromText(def.description) : null);
		const factor: BonusFactor = {
			id: `${def.bonusId}:concept:${upgradeId}`,
			bonusId: def.bonusId,
			label: `Concept: ${def.name} (Lv ${level})`,
			sourceCategory: "concept",
			channel: spec.channel,
			value,
			actorScope: "all",
			skillId: targetSkillId ?? undefined,
		};
		if (targetSkillId != null && isSkillScopedBonusId(def.bonusId)) {
			engine.registerSkill(targetSkillId, factor);
		} else {
			engine.registerGlobal(factor);
		}
	}

	// ---- 6. Mercantile Skill Tree ----
	const mercantileStrength = engine.getSourceStrength("mercantile");
	const mercNodeById = new Map(catalog.mercantileTree.map((n) => [n.id, n]));
	for (const [nodeId, level] of save.mercantileLevels.entries()) {
		if (level <= 0) continue;
		const spec = MERCANTILE_SPECS[nodeId];
		if (!spec) continue;
		const node = mercNodeById.get(nodeId);
		const delta = spec.perLevel * level * mercantileStrength;
		const value = spec.channel === "multiplicative" ? 1 + delta : delta;
		const factor: BonusFactor = {
			id: `${spec.bonusId}:mercantile:${nodeId}`,
			bonusId: spec.bonusId,
			label: `Mercantile: ${node?.name ?? `Node ${nodeId}`} (Lv ${level})`,
			sourceCategory: "mercantile",
			channel: spec.channel,
			value,
			actorScope: "all",
			skillId: spec.targetSkillId,
		};
		if (spec.targetSkillId != null && isSkillScopedBonusId(spec.bonusId)) {
			engine.registerSkill(spec.targetSkillId, factor);
		} else {
			engine.registerGlobal(factor);
		}
	}

	// ---- 7. Guild Shop (Additive Channel Nuance!) ----
	const guildPurchases = raw.guildShop?.purchases ?? {};
	const guildItemById = new Map(catalog.guildShop.map((g) => [g.id, g]));
	for (const [rawId, rawRanks] of Object.entries(guildPurchases)) {
		const id = Number(rawId);
		const ranks = Math.max(0, Math.floor(Number(rawRanks ?? 0)));
		const spec = GUILD_SHOP_SPECS[id];
		if (!spec || ranks <= 0) continue;
		const item = guildItemById.get(id);
		const factor: BonusFactor = {
			id: `${spec.bonusId}:guildShop:${id}`,
			bonusId: spec.bonusId,
			label: `Guild Shop: ${item?.name ?? `#${id}`} (Rk ${ranks})`,
			sourceCategory: "guildShop",
			channel: "additive",
			value: spec.perRank * ranks,
			actorScope: "all",
			skillId: spec.targetSkillId,
		};
		if (spec.targetSkillId != null && isSkillScopedBonusId(spec.bonusId)) {
			engine.registerSkill(spec.targetSkillId, factor);
		} else {
			engine.registerGlobal(factor);
		}
	}

	// ---- 8. Gold Shop Permanent Bonuses ----
	const lectureEff = Number(raw.shop?.lectureEfficiencyLevel ?? 0);
	if (lectureEff > 0) {
		engine.registerGlobal({
			id: "2863:shop:lectureEfficiency",
			bonusId: 2863,
			label: `Shop: Lecture Efficiency (Rk ${lectureEff})`,
			sourceCategory: "shop",
			channel: "additive",
			value: 0.05 * lectureEff,
			actorScope: "all",
		});
	}
	const stoneSeeker = Number(raw.shop?.researchStoneLevel ?? 0);
	if (stoneSeeker > 0) {
		engine.registerGlobal({
			id: "2853:shop:stoneSeeker",
			bonusId: 2853,
			label: `Shop: Stone Seeker (Rk ${stoneSeeker})`,
			sourceCategory: "shop",
			channel: "additive",
			value: 0.01 * stoneSeeker,
			actorScope: "all",
		});
	}

	// ---- 9. Unlocked Spirits (All unlocked spirits active permanently!) ----
	const spiritStrength = engine.getSourceStrength("spirit");
	for (const sp of catalog.spirits) {
		if (!save.unlockedSpirits.has(sp.id)) continue;
		const lv = save.actionLevels.get(sp.backendActionId) ?? 1;
		const progress = clamp((lv - 1) / 99, 0, 1);
		if (progress <= 0) continue;
		const isMult = sp.bonusMode === "multiplicative";
		const channel: BonusChannel = isMult ? "multiplicative" : "additive";
		const value = isMult
			? 1 + (sp.maxBonus - 1) * progress * spiritStrength
			: sp.maxBonus * progress * spiritStrength;
		const targetSkillId =
			sp.targetSkillId ??
			(isSkillScopedBonusId(sp.bonusId) ? inferSkillIdFromText(sp.effectLabel) : null);
		const factor: BonusFactor = {
			id: `${sp.bonusId}:spirit:${sp.id}`,
			bonusId: sp.bonusId,
			label: `Spirit: ${sp.name} (Lv ${lv})`,
			sourceCategory: "spirit",
			channel,
			value,
			actorScope: "all",
			skillId: targetSkillId ?? undefined,
		};
		if (targetSkillId != null && isSkillScopedBonusId(sp.bonusId)) {
			engine.registerSkill(targetSkillId, factor);
		} else {
			engine.registerGlobal(factor);
		}
	}

	// ---- 10. Wizards (Manager/Assistant passives & Commander/Acolyte combat) ----
	const wizardStrength = engine.getSourceStrength("wizard");
	const wizardDefById = new Map(catalog.wizards.map((w) => [w.id, w]));
	const wizardEntries = Array.isArray(raw.wizards?.wizards) ? raw.wizards!.wizards : [];
	const loadoutCommanderId = raw.battle?.loadout?.commanderId ?? null;
	const loadoutAcolyteId = raw.battle?.loadout?.apprenticeId ?? null;

	for (const entry of wizardEntries) {
		const wiz = Array.isArray(entry) ? entry[1] : entry;
		if (!wiz || !wiz.isUnlocked) continue;
		const def = wizardDefById.get(wiz.wizardId);
		if (!def) continue;
		const lv = clamp(Math.floor(Number(wiz.level ?? 1)), 1, 102);
		const role =
			wiz.currentRole ??
			(def.type === "major"
				? loadoutCommanderId === def.id
					? "commander"
					: "manager"
				: loadoutAcolyteId === def.id
					? "acolyte"
					: "assistant");

		if (role === "manager" || role === "assistant") {
			const progress = Math.pow(clamp((lv - 1) / 99, 0, 1), def.growthExponent);
			for (const spellId of def.spellIds) {
				const spec = WIZARD_PASSIVE_SPECS[spellId];
				if (!spec) continue;
				const mult = 1 + (spec.maxMult - 1) * progress;
				const delta = spec.base * mult * wizardStrength;
				const value = spec.channel === "multiplicative" ? 1 + delta : delta;
				const factor: BonusFactor = {
					id: `${spec.bonusId}:wizard:${def.id}:${spellId}`,
					bonusId: spec.bonusId,
					label: `Wizard: ${def.name} (Lv ${lv})`,
					sourceCategory: "wizard",
					channel: spec.channel,
					value,
					actorScope: "all",
					skillId: spec.targetSkillId,
				};
				if (spec.targetSkillId != null && isSkillScopedBonusId(spec.bonusId)) {
					engine.registerSkill(spec.targetSkillId, factor);
				} else {
					engine.registerGlobal(factor);
				}
			}
		} else if (role === "commander" || role === "acolyte") {
			const linearProgress = clamp((lv - 1) / 99, 0, 1);
			const burstBonusId = role === "commander" ? 2867 : 2868;
			engine.registerGlobal({
				id: `${burstBonusId}:wizard:${def.id}`,
				bonusId: burstBonusId,
				label: `${role === "commander" ? "Commander" : "Acolyte"}: ${def.name} (Lv ${lv})`,
				sourceCategory: "wizard",
				channel: "multiplicative",
				value: 1 + 3.25 * linearProgress * wizardStrength,
				actorScope: "all",
			});
			const castSpeedSteps = lv >= 9 ? 1 + Math.floor((lv - 9) / 10) : 0;
			if (castSpeedSteps > 0) {
				engine.registerGlobal({
					id: `2022:wizard:${def.id}`,
					bonusId: 2022,
					label: `${def.name} Cast Speed (Lv ${lv})`,
					sourceCategory: "wizard",
					channel: "additive",
					value: castSpeedSteps * 0.01 * wizardStrength,
					actorScope: "all",
				});
			}
		}
	}

	// ---- 11. Chronomancy Era Stability ----
	const totalStability = save.totalEraStability;
	if (totalStability > 0) {
		const oddLevels = Math.ceil(totalStability / 2);
		const evenLevels = Math.floor(totalStability / 2);
		const eraEchoMult = engine.evaluateGlobal(2934, "archmage").effectiveValue;
		const echoValue = Math.min(oddLevels * 0.0015, 0.3) * eraEchoMult;
		if (echoValue > 0) {
			engine.registerGlobal({
				id: "2420:chronomancy:eraStability",
				bonusId: 2420,
				label: `Era Stability (${totalStability}/400)`,
				sourceCategory: "chronomancy",
				channel: "additive",
				value: echoValue,
				actorScope: "all",
			});
		}
		const castSpeedValue = Math.min(evenLevels * 0.0015, 0.3);
		if (castSpeedValue > 0) {
			engine.registerGlobal({
				id: "2421:chronomancy:eraStability",
				bonusId: 2421,
				label: `Era Stability (${totalStability}/400)`,
				sourceCategory: "chronomancy",
				channel: "additive",
				value: castSpeedValue,
				actorScope: "all",
			});
		}
	}

	// ---- 12. Runic Cauldron (Hearth x2, Crucible x2) ----
	const cauldron = raw.cauldron;
	if (cauldron?.unlocked && cauldron.burningEnabled && cauldron.currentElement) {
		const buff = catalog.cauldronBuffs.find((b) => b.element === cauldron.currentElement);
		const tier = clamp(Math.floor(Number(cauldron.currentTier ?? 0)), 0, 5);
		if (buff) {
			let mag = 1;
			if (cauldron.hearthEnabled && cauldron.hearthUnlocked !== false) mag *= 2;
			if (cauldron.crucibleEnabled && cauldron.crucibleUnlocked !== false) mag *= 2;
			const delta = CAULDRON_TIER_BASE[tier] * buff.bonusScale * (mag / 4);
			const isMult = buff.channel === "multiplicative";
			const chambers =
				mag === 4
					? "Hearth+Crucible"
					: cauldron.hearthEnabled
						? "Hearth"
						: cauldron.crucibleEnabled
							? "Crucible"
							: "Base";
			engine.registerGlobal({
				id: `${buff.bonusId}:cauldron:${buff.element}`,
				bonusId: buff.bonusId,
				label: `Cauldron T${tier} ${buff.element[0].toUpperCase() + buff.element.slice(1)} (${chambers})`,
				sourceCategory: "cauldron",
				channel: isMult ? "multiplicative" : "additive",
				value: isMult ? 1 + delta : delta,
				actorScope: "all",
			});
		}
	}

	// ---- 13. Owned Inventory Sigil Passives ----
	const sigilStrength = engine.getSourceStrength("sigil");
	for (const sp of catalog.sigilPassives) {
		if ((save.inventory.get(sp.itemId) ?? 0) <= 0) continue;
		const itemName = catalog.itemById.get(sp.itemId)?.name ?? `Sigil ${sp.itemId}`;

		// Combat Passive
		if (sp.combatBonusId && sp.combatBonusValue) {
			const meta = engine.getBonusMeta(sp.combatBonusId);
			const isMult = sp.combatChannel
				? sp.combatChannel === "multiplicative"
				: meta.format === "multiplier";
			const delta = sp.combatBonusValue * sigilStrength;
			engine.registerGlobal({
				id: `${sp.combatBonusId}:sigil:combat:${sp.itemId}`,
				bonusId: sp.combatBonusId,
				label: `Sigil: ${itemName}`,
				sourceCategory: "sigil",
				channel: isMult ? "multiplicative" : "additive",
				value: isMult ? 1 + delta : delta,
				actorScope: "all",
			});
		}

		// Skilling Passive
		if (sp.skillingBonusId && sp.skillingBonusValue) {
			const meta = engine.getBonusMeta(sp.skillingBonusId);
			const isMult = sp.skillingChannel
				? sp.skillingChannel === "multiplicative"
				: meta.format === "multiplier";
			const delta = sp.skillingBonusValue * sigilStrength;
			const targetSkillId =
				sp.targetSkillId ??
				(isSkillScopedBonusId(sp.skillingBonusId)
					? inferSkillIdFromText(sp.skillingBonusDescription)
					: null);
			const factor: BonusFactor = {
				id: `${sp.skillingBonusId}:sigil:skill:${sp.itemId}`,
				bonusId: sp.skillingBonusId,
				label: `Sigil: ${itemName}`,
				sourceCategory: "sigil",
				channel: isMult ? "multiplicative" : "additive",
				value: isMult ? 1 + delta : delta,
				actorScope: "all",
				skillId: targetSkillId ?? undefined,
			};
			if (targetSkillId != null && isSkillScopedBonusId(sp.skillingBonusId)) {
				engine.registerSkill(targetSkillId, factor);
			} else {
				engine.registerGlobal(factor);
			}
		}
	}

	// ---- 14. Equipped Skilling Artifact, Aspect & Tome ----
	const loadout = raw.battle?.loadout;
	if (loadout?.skillingArtifactId != null) {
		const artId = loadout.skillingArtifactId;
		const astralArtStrength = engine.evaluateGlobal(2942, "archmage").effectiveValue;
		const worldArtStrength = engine.getSourceStrength("artifact");
		const totalArtStrength = astralArtStrength * worldArtStrength;
		const artName = catalog.itemById.get(artId)?.name ?? `Artifact ${artId}`;
		if (artId === 1214) {
			engine.registerGlobal({
				id: "2254:artifact:1214",
				bonusId: 2254,
				label: `Artifact: ${artName}`,
				sourceCategory: "artifact",
				channel: "additive",
				value: 0.05 * totalArtStrength,
				actorScope: "all",
			});
		} else if (artId === 1217) {
			engine.registerGlobal({
				id: "2420:artifact:1217",
				bonusId: 2420,
				label: `Artifact: ${artName}`,
				sourceCategory: "artifact",
				channel: "additive",
				value: 0.05 * totalArtStrength,
				actorScope: "all",
			});
		} else if (artId === 1218) {
			engine.registerGlobal({
				id: "2863:artifact:1218",
				bonusId: 2863,
				label: `Artifact: ${artName}`,
				sourceCategory: "artifact",
				channel: "additive",
				value: 0.2 * totalArtStrength,
				actorScope: "all",
			});
		}
	}

	if (loadout?.aspectId != null) {
		const asp = catalog.aspects.find((a) => a.aspectItemId === loadout.aspectId);
		if (asp) {
			const aspectStrength = engine.getSourceStrength("aspect");
			const itemName = catalog.itemById.get(asp.aspectItemId)?.name ?? `Aspect`;
			engine.registerGlobal({
				id: `2900:aspect:${asp.aspectItemId}`,
				bonusId: 2900,
				label: `Aspect: ${itemName}`,
				sourceCategory: "aspect",
				channel: "multiplicative",
				value: 1 + (asp.multiplier - 1) * aspectStrength,
				actorScope: "all",
			});
		}
	}

	if (loadout?.spellTomeId != null) {
		const tome = catalog.tomes.find((t) => t.itemId === loadout.spellTomeId);
		if (tome) {
			const tomeStrength = engine.getSourceStrength("tome");
			const itemName = catalog.itemById.get(tome.itemId)?.name ?? `Tome`;
			if (tome.wizardSpellDamageMultiplier > 0) {
				engine.registerGlobal({
					id: `2869:tome:${tome.itemId}`,
					bonusId: 2869,
					label: `Tome: ${itemName}`,
					sourceCategory: "tome",
					channel: "multiplicative",
					value: 1 + tome.wizardSpellDamageMultiplier * tomeStrength,
					actorScope: "all",
				});
			}
			if (tome.wizardCastRateBonus > 0) {
				engine.registerGlobal({
					id: `2022:tome:${tome.itemId}`,
					bonusId: 2022,
					label: `Tome: ${itemName}`,
					sourceCategory: "tome",
					channel: "additive",
					value: tome.wizardCastRateBonus * tomeStrength,
					actorScope: "all",
				});
			}
		}
	}

	return engine;
}

// ============================================================
// Dynamic Action Stats Evaluation
// ============================================================

function combineMultiplicativeBreakdowns(
	label: string,
	baseValue: number,
	parts: { breakdown: StatBreakdown; prefix?: string }[],
	extraMultFactors: BonusFactor[] = [],
	unit: StatBreakdown["unit"] = "multiplier",
): StatBreakdown {
	const factors: BonusFactor[] = [];
	let combined = 1;
	let multProd = 1;
	let addSum = 0;

	for (const part of parts) {
		combined *= part.breakdown.effectiveValue;
		multProd *= part.breakdown.multiplicativeProduct;
		addSum += part.breakdown.additiveSum;
		for (const f of part.breakdown.factors) {
			factors.push(part.prefix ? { ...f, label: `${part.prefix}${f.label}` } : f);
		}
	}
	for (const f of extraMultFactors) {
		factors.push(f);
		if (f.channel === "multiplicative") {
			combined *= f.value;
			multProd *= f.value;
		} else {
			combined *= 1 + f.value;
			addSum += f.value;
		}
	}

	return {
		label,
		baseValue,
		effectiveValue: baseValue * combined,
		multiplicativeProduct: multProd,
		additiveSum: addSum,
		combinedMultiplier: combined,
		factors,
		unit,
	};
}

function getActiveSkillElixir(
	catalog: Catalog,
	save: EvaluatedSave,
	skillId: number,
	engine: BonusEngine,
): {
	itemId: number;
	name: string;
	bonusType: string;
	bonusValue: number;
	effectiveValue: number;
	ownedQty: number;
} | null {
	const selectedId = save.raw.elixirs?.selectedElixirs?.[String(skillId)];
	if (selectedId == null) return null;
	const elixir = catalog.elixirs.find((e) => e.id === selectedId);
	if (!elixir) return null;
	const ownedQty = save.inventory.get(elixir.id) ?? 0;
	if (getUsableInventoryQty(save, elixir.id) <= 0) return null;

	const alchemyStrength = engine.getSourceStrength("alchemy");
	const elixirPotency = engine.evaluateGlobal(2253, "archmage").effectiveValue;
	const totalElixirScale = alchemyStrength * elixirPotency;
	const isPreserve = elixir.bonusType === "preserve";
	const effectiveValue = isPreserve
		? elixir.bonusValue * totalElixirScale
		: 1 + (elixir.bonusValue - 1) * totalElixirScale;
	return {
		itemId: elixir.id,
		name: elixir.name,
		bonusType: elixir.bonusType,
		bonusValue: elixir.bonusValue,
		effectiveValue,
		ownedQty,
	};
}

export function evaluateActionStats(
	catalog: Catalog,
	save: EvaluatedSave | null,
	actionId: number,
	options: ActionStatsOptions = {},
	prebuiltEngine?: BonusEngine,
): ActionStats {
	const action = catalog.actionById.get(actionId);
	if (!action) {
		throw new Error(`Unknown actionId: ${actionId}`);
	}
	const skill = catalog.skillById.get(action.skillId);
	const actor = options.actor ?? "archmage";
	const baseTimeSec = action.actionTimeMs / 1000;
	const baseXp = action.baseXp ?? 0;
	const preserveApplicable =
		action.id !== 1101 &&
		(action.itemInputs.length > 0 ||
			action.selectableInputs.length > 0 ||
			(action.requirementBands?.length ?? 0) > 0);

	// ---- Codex Mode (save === null): pure Base Values ----
	if (!save) {
		const rate: StatBreakdown = {
			label: "Action Rate",
			baseValue: 1,
			effectiveValue: 1,
			multiplicativeProduct: 1,
			additiveSum: 0,
			combinedMultiplier: 1,
			factors: [],
			unit: "multiplier",
		};
		const duration: StatBreakdown = {
			label: "Action Time",
			baseValue: baseTimeSec,
			effectiveValue: baseTimeSec,
			multiplicativeProduct: 1,
			additiveSum: 0,
			combinedMultiplier: 1,
			factors: [],
			unit: "seconds",
		};
		const xp: StatBreakdown = {
			label: "Action XP",
			baseValue: baseXp,
			effectiveValue: baseXp,
			multiplicativeProduct: 1,
			additiveSum: 0,
			combinedMultiplier: 1,
			factors: [],
			unit: "xp",
		};
		const output: StatBreakdown = {
			label: "Output Multiplier",
			baseValue: 1,
			effectiveValue: 1,
			multiplicativeProduct: 1,
			additiveSum: 0,
			combinedMultiplier: 1,
			factors: [],
			unit: "multiplier",
		};
		const preserve: StatBreakdown = {
			label: "Resource Preservation",
			baseValue: 0,
			effectiveValue: 0,
			multiplicativeProduct: 1,
			additiveSum: 0,
			combinedMultiplier: 1,
			factors: [],
			unit: "percent",
		};
		const echo: StatBreakdown = {
			label: "Echo Chance",
			baseValue: 0,
			effectiveValue: 0,
			multiplicativeProduct: 1,
			additiveSum: 0,
			combinedMultiplier: 1,
			factors: [],
			unit: "percent",
		};
		const successRate: StatBreakdown | null =
			action.successRate != null
				? {
						label: "Brew Success Rate",
						baseValue: action.successRate,
						effectiveValue: action.successRate,
						multiplicativeProduct: 1,
						additiveSum: 0,
						combinedMultiplier: 1,
						factors: [],
						unit: "percent",
					}
				: null;
		const manaCost: StatBreakdown | null =
			action.manaCost != null
				? {
						label: "Mana Cost",
						baseValue: action.manaCost,
						effectiveValue: action.manaCost,
						multiplicativeProduct: 1,
						additiveSum: 0,
						combinedMultiplier: 1,
						factors: [],
						unit: "mana",
					}
				: null;
		const chromaticChance: StatBreakdown | null =
			action.chromaticRuneId != null
				? {
						label: "Chromatic Rune Chance",
						baseValue: 0,
						effectiveValue: 0,
						multiplicativeProduct: 1,
						additiveSum: 0,
						combinedMultiplier: 1,
						factors: [],
						unit: "percent",
					}
				: null;
		const wizardXp: StatBreakdown | null =
			action.skillId === 17
				? {
						label: "Wizard XP",
						baseValue: 10,
						effectiveValue: 10,
						multiplicativeProduct: 1,
						additiveSum: 0,
						combinedMultiplier: 1,
						factors: [],
						unit: "xp",
					}
				: null;

		return {
			actionId: action.id,
			skillId: action.skillId,
			actor,
			isCodexMode: true,
			actionLevel: options.actionLevel ?? 1,
			unlocked: action.progressionLevel <= 1,
			rate,
			duration,
			durationMs: action.actionTimeMs,
			rawDurationMs: action.actionTimeMs,
			compression: 1,
			xp,
			output,
			preserve,
			preserveCap: 0.95,
			preserveApplicable,
			echo,
			successRate,
			manaCost,
			chromaticChance,
			wizardXp,
		};
	}

	// ---- Save-Loaded Mode: Full 1:1 Effective Values ----
	const engine = prebuiltEngine ?? buildBonusEngine(catalog, save);
	const actionLevel = clamp(
		Math.floor(options.actionLevel ?? save.actionLevels.get(action.id) ?? 1),
		1,
		100,
	);
	const skillUnlocked = save.skills.get(action.skillId)?.unlocked ?? false;
	const unlocked =
		skillUnlocked && (save.unlockedActions.has(action.id) || action.progressionLevel <= 1);

	// Project Action Level Bonuses dynamically for this actionLevel
	const projectedByBonusId = new Map<number, BonusFactor[]>();
	for (const alb of skill?.actionLevelBonuses ?? []) {
		const steps = Math.floor(actionLevel / alb.interval);
		if (steps <= 0) continue;
		const isMult = alb.channel === "multiplicative";
		const value = isMult ? Math.pow(alb.value, steps) : steps * alb.value;
		const list = projectedByBonusId.get(alb.bonusId) ?? [];
		list.push({
			id: `${alb.bonusId}:al:${action.id}:${alb.interval}`,
			bonusId: alb.bonusId,
			label: `Action Lv ${actionLevel} Bonus`,
			sourceCategory: "actionLevel",
			channel: isMult ? "multiplicative" : "additive",
			value,
			actorScope: "all",
			skillId: isSkillScopedBonusId(alb.bonusId) ? action.skillId : undefined,
		});
		projectedByBonusId.set(alb.bonusId, list);
	}

	const elixir = getActiveSkillElixir(catalog, save, action.skillId, engine);

	// 1. Action Rate & 50 ms Compression
	const globalRateBd = engine.evaluateGlobal(2060, actor);
	const skillRateBd = engine.evaluateSkill(
		action.skillId,
		2072,
		actor,
		projectedByBonusId.get(2072) ?? [],
	);
	const extraRateFactors: BonusFactor[] = [];

	// Attunement Elemental Synergy
	const currentLoc =
		save.raw.map?.currentLocationId != null
			? catalog.locationById.get(save.raw.map.currentLocationId)
			: undefined;
	const elemSynergyUnlocked = save.raw.shop?.attunementElementalSynergyPurchased === true;
	const elemSynergyBonus = engine.evaluateGlobal(2870, actor).effectiveValue;
	const isElementMatch =
		action.skillId === 15 &&
		elemSynergyUnlocked &&
		currentLoc != null &&
		currentLoc.element === action.category;
	const isElementMismatch =
		action.skillId === 15 &&
		currentLoc != null &&
		currentLoc.element !== "neutral" &&
		currentLoc.element !== action.category;

	if (isElementMatch) {
		const synRate = 1 + (elemSynergyBonus > 0 ? elemSynergyBonus : 0.15);
		extraRateFactors.push({
			id: "2870:attunement:synergyRate",
			bonusId: 2870,
			label: `Elemental Synergy (${currentLoc.element})`,
			sourceCategory: "attunement",
			channel: "multiplicative",
			value: synRate,
			actorScope: actor,
		});
	}

	if (elixir && elixir.bonusType === "rate") {
		extraRateFactors.push({
			id: `2060:elixir:${elixir.itemId}`,
			bonusId: 2060,
			label: `Elixir: ${elixir.name}`,
			sourceCategory: "elixir",
			channel: "multiplicative",
			value: elixir.effectiveValue,
			actorScope: actor,
		});
	}

	const preFloorRateBd = combineMultiplicativeBreakdowns(
		"Action Rate",
		1,
		[{ breakdown: globalRateBd }, { breakdown: skillRateBd }],
		extraRateFactors,
		"multiplier",
	);
	let effectiveRate = Math.max(0.1, preFloorRateBd.effectiveValue);
	const postFloorFactors = [...preFloorRateBd.factors];
	let postMult = preFloorRateBd.multiplicativeProduct;

	// Warp Tokens (Archmage only, non-warp, non-Appraisal-Study)
	const warpSuppressed =
		save.raw.shop?.warpControlPurchased === true &&
		save.raw.chronomancy?.warpControlEnabled === true;
	const warpStock = getUsableInventoryQty(save, 882);
	if (
		actor === "archmage" &&
		action.category !== "warp" &&
		!(action.skillId === 13 && action.category === "study") &&
		!warpSuppressed &&
		warpStock > 0
	) {
		const warpIncrease = engine.evaluateGlobal(2933, actor).effectiveValue;
		const warpMult = 1.5 + warpIncrease;
		effectiveRate *= warpMult;
		postMult *= warpMult;
		postFloorFactors.push({
			id: "2933:warpToken",
			bonusId: 2933,
			label: "Warp Token",
			sourceCategory: "chronomancy",
			channel: "multiplicative",
			value: warpMult,
			actorScope: "archmage",
		});
	}

	// Field Research (Research skillId === 1)
	const fieldResearchStock = save.inventory.get(562) ?? 0;
	const fieldResearchRate = Number(save.raw.research?.fieldResearchSpendRate ?? 0);
	const fieldResearchUnlocked = save.raw.shop?.fieldResearchPurchased === true;
	if (
		action.skillId === 1 &&
		fieldResearchUnlocked &&
		fieldResearchRate > 0 &&
		fieldResearchStock > 0
	) {
		const hasVip1 = (save.raw.iap?.purchasedPacks ?? []).includes(100);
		const maxBoost = hasVip1 ? 5 : 2;
		const frMult = 1 + maxBoost * (fieldResearchRate / 10);
		effectiveRate *= frMult;
		postMult *= frMult;
		postFloorFactors.push({
			id: "2948:fieldResearch",
			bonusId: 2948,
			label: `Field Research (Rate ${fieldResearchRate})`,
			sourceCategory: "research",
			channel: "multiplicative",
			value: frMult,
			actorScope: actor,
		});
	}

	const rate: StatBreakdown = {
		label: "Action Rate",
		baseValue: 1,
		effectiveValue: effectiveRate,
		multiplicativeProduct: postMult,
		additiveSum: preFloorRateBd.additiveSum,
		combinedMultiplier: effectiveRate,
		factors: postFloorFactors,
		unit: "multiplier",
		note: preFloorRateBd.effectiveValue < 0.1 ? "Floored at ×0.10" : undefined,
	};

	const rawDurationMs = action.actionTimeMs / effectiveRate;
	const isCompressed = rawDurationMs < 50;
	const durationMs = isCompressed ? 50 : Math.floor(rawDurationMs);
	const compression = isCompressed ? 50 / rawDurationMs : 1;

	const duration: StatBreakdown = {
		label: "Action Time",
		baseValue: baseTimeSec,
		effectiveValue: durationMs / 1000,
		multiplicativeProduct: rate.multiplicativeProduct,
		additiveSum: rate.additiveSum,
		combinedMultiplier: effectiveRate,
		factors: rate.factors,
		unit: "seconds",
		note: isCompressed
			? `50 ms floor · ×${compression.toFixed(2)} Compression batching`
			: undefined,
	};

	// 2. Action XP
	const globalXpBd = engine.evaluateGlobal(2001, actor);
	const skillXpBd = engine.evaluateSkill(
		action.skillId,
		2071,
		actor,
		projectedByBonusId.get(2071) ?? [],
	);
	const extraXpFactors: BonusFactor[] = [];

	if (actionLevel > 95) {
		const finishLineBd = engine.evaluateGlobal(2919, actor);
		if (finishLineBd.effectiveValue !== 1) {
			for (const f of finishLineBd.factors) extraXpFactors.push(f);
		}
	}
	if (elixir && elixir.bonusType === "xpGain") {
		extraXpFactors.push({
			id: `2001:elixir:${elixir.itemId}`,
			bonusId: 2001,
			label: `Elixir: ${elixir.name}`,
			sourceCategory: "elixir",
			channel: "multiplicative",
			value: elixir.effectiveValue,
			actorScope: actor,
		});
	}
	if (compression > 1) {
		extraXpFactors.push({
			id: "compression:xp",
			bonusId: 2001,
			label: `50 ms Compression (×${compression.toFixed(2)})`,
			sourceCategory: "compression",
			channel: "multiplicative",
			value: compression,
			actorScope: actor,
		});
	}

	const rawXpBd = combineMultiplicativeBreakdowns(
		"Action XP",
		baseXp,
		[{ breakdown: globalXpBd }, { breakdown: skillXpBd }],
		extraXpFactors,
		"xp",
	);
	const xp: StatBreakdown = {
		...rawXpBd,
		effectiveValue: baseXp > 0 ? Math.floor(rawXpBd.effectiveValue) : 0,
	};

	// 3. Output Multiplier
	const globalOutBd = engine.evaluateGlobal(2012, actor);
	const skillOutBd = engine.evaluateSkill(
		action.skillId,
		2073,
		actor,
		projectedByBonusId.get(2073) ?? [],
	);
	const extraOutParts: { breakdown: StatBreakdown }[] = [
		{ breakdown: globalOutBd },
		{ breakdown: skillOutBd },
	];
	const extraOutFactors: BonusFactor[] = [];

	if (action.skillId === 3 && action.category !== "tomes") {
		const runeOutBd = engine.evaluateGlobal(2251, actor);
		if (runeOutBd.factors.length > 0) extraOutParts.push({ breakdown: runeOutBd });
	}
	if (isElementMismatch) {
		const mismatchBd = engine.evaluateGlobal(2932, actor);
		if (mismatchBd.factors.length > 0) extraOutParts.push({ breakdown: mismatchBd });
	}
	if (elixir && elixir.bonusType === "yield") {
		extraOutFactors.push({
			id: `2012:elixir:${elixir.itemId}`,
			bonusId: 2012,
			label: `Elixir: ${elixir.name}`,
			sourceCategory: "elixir",
			channel: "multiplicative",
			value: elixir.effectiveValue,
			actorScope: actor,
		});
	}
	if (compression > 1) {
		extraOutFactors.push({
			id: "compression:output",
			bonusId: 2012,
			label: `50 ms Compression (×${compression.toFixed(2)})`,
			sourceCategory: "compression",
			channel: "multiplicative",
			value: compression,
			actorScope: actor,
		});
	}
	const rawOutBd = combineMultiplicativeBreakdowns(
		"Output Multiplier",
		1,
		extraOutParts,
		extraOutFactors,
		"multiplier",
	);
	const output: StatBreakdown = {
		...rawOutBd,
		effectiveValue: Math.max(1, rawOutBd.effectiveValue),
		note: rawOutBd.effectiveValue < 1 ? "Floored at ×1.00" : undefined,
	};

	// 4. Resource Preservation (capped at min(1, 0.95 + bonus(2041)))
	const capIncrease = engine.evaluateGlobal(2041, actor).effectiveValue;
	const preserveCap = Math.min(1, 0.95 + capIncrease);
	const globalPreserveBd = engine.evaluateGlobal(2040, actor);
	const skillPreserveBd = engine.evaluateSkill(
		action.skillId,
		2074,
		actor,
		projectedByBonusId.get(2074) ?? [],
	);
	const preserveFactors = [...globalPreserveBd.factors, ...skillPreserveBd.factors];
	let rawPreserve = globalPreserveBd.effectiveValue + skillPreserveBd.effectiveValue;
	if (elixir && elixir.bonusType === "preserve") {
		rawPreserve += elixir.effectiveValue;
		preserveFactors.push({
			id: `2040:elixir:${elixir.itemId}`,
			bonusId: 2040,
			label: `Elixir: ${elixir.name}`,
			sourceCategory: "elixir",
			channel: "additive",
			value: elixir.effectiveValue,
			actorScope: actor,
		});
	}
	const effectivePreserve = clamp(rawPreserve, 0, preserveCap);
	const preserve: StatBreakdown = {
		label: "Resource Preservation",
		baseValue: 0,
		effectiveValue: effectivePreserve,
		multiplicativeProduct: 1,
		additiveSum: rawPreserve,
		combinedMultiplier: 1,
		factors: preserveFactors,
		unit: "percent",
		note:
			rawPreserve > preserveCap
				? `Capped at ${(preserveCap * 100).toFixed(0)}% (raw ${(rawPreserve * 100).toFixed(1)}%)`
				: `Cap: ${(preserveCap * 100).toFixed(0)}%`,
	};

	// 5. Echo Chance (clamped [0, 1]; 0 for Animus & Identify Artifact)
	const echoBd = engine.evaluateGlobal(2420, actor);
	const echoDisabled = actor === "animus" || action.id === 1101;
	const effectiveEcho = echoDisabled ? 0 : clamp(echoBd.effectiveValue, 0, 1);
	const echo: StatBreakdown = {
		...echoBd,
		label: "Echo Chance",
		baseValue: 0,
		effectiveValue: effectiveEcho,
		factors: echoDisabled ? [] : echoBd.factors,
		unit: "percent",
		note: echoDisabled
			? actor === "animus"
				? "Disabled for Animus"
				: "Disabled for Identify Artifact"
			: echoBd.effectiveValue > 1
				? "Clamped at 100%"
				: undefined,
	};

	// 6. Alchemy Success Rate
	let successRate: StatBreakdown | null = null;
	if (action.successRate != null) {
		const alchBonusBd = engine.evaluateGlobal(2862, actor);
		const alchLevel = save.skills.get(5)?.level ?? 1;
		const alchSkillBonus = Math.max(0, alchLevel - 1) * 0.005;
		const factors = [...alchBonusBd.factors];
		if (alchSkillBonus > 0) {
			factors.push({
				id: "2862:alchemy:skillLevel",
				bonusId: 2862,
				label: `Alchemy Skill Lv ${alchLevel}`,
				sourceCategory: "skill",
				channel: "additive",
				value: alchSkillBonus,
				actorScope: actor,
			});
		}
		const addSum = alchBonusBd.effectiveValue + alchSkillBonus;
		const rawSuccess = action.successRate + addSum;
		successRate = {
			label: "Brew Success Rate",
			baseValue: action.successRate,
			effectiveValue: clamp(rawSuccess, 0, 1),
			multiplicativeProduct: 1,
			additiveSum: addSum,
			combinedMultiplier: 1,
			factors,
			unit: "percent",
			note: rawSuccess > 1 ? "Clamped at 100%" : undefined,
		};
	}

	// 7. Attunement Mana Cost
	let manaCost: StatBreakdown | null = null;
	if (action.manaCost != null) {
		const extraManaFactors = [...(projectedByBonusId.get(2100) ?? [])];
		if (isElementMatch) {
			const synReduction = -(elemSynergyBonus > 0 ? elemSynergyBonus : 0.15);
			extraManaFactors.push({
				id: "2870:attunement:synergyMana",
				bonusId: 2100,
				label: `Elemental Synergy (${currentLoc.element})`,
				sourceCategory: "attunement",
				channel: "additive",
				value: synReduction,
				actorScope: actor,
			});
		}
		const manaBd = engine.evaluateGlobal(2100, actor, extraManaFactors);
		const multiplier = Math.max(0, 1 + manaBd.effectiveValue);
		const effectiveMana = Math.max(1, action.manaCost * multiplier);
		manaCost = {
			label: "Mana Cost",
			baseValue: action.manaCost,
			effectiveValue: effectiveMana,
			multiplicativeProduct: manaBd.multiplicativeProduct,
			additiveSum: manaBd.additiveSum,
			combinedMultiplier: multiplier,
			factors: manaBd.factors,
			unit: "mana",
			note: action.manaCost * multiplier < 1 ? "Floored at 1 Mana" : undefined,
		};
	}

	// 8. Runecraft Chromatic Rune Chance
	let chromaticChance: StatBreakdown | null = null;
	if (action.chromaticRuneId != null) {
		const extraChrom = [...(projectedByBonusId.get(2254) ?? [])];
		const hasVipChrom = engine.evaluateGlobal(2949, actor).effectiveValue > 0;
		if (hasVipChrom && actionLevel < 20) {
			extraChrom.push({
				id: "2254:vipPlus1:early",
				bonusId: 2254,
				label: "VIP+ 1: Early Chromatic",
				sourceCategory: "vip",
				channel: "additive",
				value: 0.02,
				actorScope: actor,
			});
		}
		const baseChromBd = engine.evaluateGlobal(2254, actor, extraChrom);
		const vipMult = hasVipChrom ? 2 : 1;
		const chromFactors = [...baseChromBd.factors];
		if (hasVipChrom) {
			chromFactors.push({
				id: "2254:vipPlus1:double",
				bonusId: 2254,
				label: "VIP+ 1: Chromatic Crafting",
				sourceCategory: "vip",
				channel: "multiplicative",
				value: 2,
				actorScope: actor,
			});
		}
		chromaticChance = {
			label: "Chromatic Rune Chance",
			baseValue: 0,
			effectiveValue: Math.max(0, baseChromBd.effectiveValue) * vipMult,
			multiplicativeProduct: baseChromBd.multiplicativeProduct * vipMult,
			additiveSum: baseChromBd.additiveSum,
			combinedMultiplier: vipMult,
			factors: chromFactors,
			unit: "percent",
		};
	}

	// 9. Academy Lecture Wizard XP
	let wizardXp: StatBreakdown | null = null;
	if (action.skillId === 17) {
		const topicSkillId = action.id - 1399;
		const topicLevel = save.skills.get(topicSkillId)?.level ?? 1;
		const completionMult = Math.pow(10, save.completion.totalPercent / 100);
		const topicMult = 1 + topicLevel / 100;
		const wizXpBd = engine.evaluateGlobal(2863, actor, projectedByBonusId.get(2863) ?? []);
		const extraWizFactors: BonusFactor[] = [
			{
				id: "2863:academy:completion",
				bonusId: 2863,
				label: `Completion Log (${save.completion.totalPercent.toFixed(1)}%)`,
				sourceCategory: "completion",
				channel: "multiplicative",
				value: completionMult,
				actorScope: actor,
			},
			{
				id: "2863:academy:topic",
				bonusId: 2863,
				label: `${catalog.skillById.get(topicSkillId)?.name ?? "Topic"} Lv ${topicLevel}`,
				sourceCategory: "skill",
				channel: "multiplicative",
				value: topicMult,
				actorScope: actor,
			},
		];
		const combined = combineMultiplicativeBreakdowns(
			"Wizard XP",
			10,
			[{ breakdown: wizXpBd }],
			extraWizFactors,
			"xp",
		);
		wizardXp = {
			...combined,
			effectiveValue: Math.floor(combined.effectiveValue),
		};
	}

	return {
		actionId: action.id,
		skillId: action.skillId,
		actor,
		isCodexMode: false,
		actionLevel,
		unlocked,
		rate,
		duration,
		durationMs,
		rawDurationMs,
		compression,
		xp,
		output,
		preserve,
		preserveCap,
		preserveApplicable,
		echo,
		successRate,
		manaCost,
		chromaticChance,
		wizardXp,
	};
}

// ============================================================
// Skill Header Bonus Summary (Milestones, Field Research, Mana, Cauldron)
// ============================================================

export function evaluateSkillBonusSummary(
	catalog: Catalog,
	save: EvaluatedSave | null,
	skillId: number,
	prebuiltEngine?: BonusEngine,
): SkillBonusSummary {
	const skill = catalog.skillById.get(skillId);
	if (!skill) throw new Error(`Unknown skillId: ${skillId}`);

	const engine = save
		? (prebuiltEngine ?? buildBonusEngine(catalog, save))
		: new BonusEngine(catalog, 60000);

	const sourceSkillId = engine.getMilestoneSourceSkillId(skillId);
	const sourceSkill = catalog.skillById.get(sourceSkillId) ?? skill;
	const swappedWithSkillId = sourceSkillId !== skillId ? sourceSkillId : null;
	const skillState = save?.skills.get(skillId) ?? null;
	const ngPlusTier = save?.ngPlusTier ?? 0;

	const milestones: EffectiveMilestone[] = sourceSkill.milestones.map((ms) => {
		const meta = engine.getBonusMeta(ms.bonusId);
		const isMult = ms.channel
			? ms.channel === "multiplicative"
			: meta.format === "multiplier";
		const channel: BonusChannel = isMult ? "multiplicative" : "additive";
		const effectiveValue = computeMilestoneEffectiveValue(
			ms.value,
			isMult,
			ngPlusTier,
			ms.ngPlusAdditiveBonusPerTier,
		);
		const targetSkillId =
			ms.targetSkillId ?? (isSkillScopedBonusId(ms.bonusId) ? skillId : null);
		const targetPrefix =
			targetSkillId != null && isSkillScopedBonusId(ms.bonusId)
				? `${catalog.skillById.get(targetSkillId)?.name ?? `Skill ${targetSkillId}`} `
				: "";
		return {
			level: ms.level,
			bonusId: ms.bonusId,
			rawValue: ms.value,
			effectiveValue,
			channel,
			targetSkillId,
			unlocked: Boolean(skillState?.unlocked && skillState.level >= ms.level),
			sourceSkillId,
			swappedFromSkillName: swappedWithSkillId != null ? sourceSkill.name : null,
			label: `${targetPrefix}${meta.name}`,
			formattedValue: formatMilestoneValue(effectiveValue, meta.format, channel),
		};
	});

	const activeElixirRaw = save ? getActiveSkillElixir(catalog, save, skillId, engine) : null;
	const activeElixir = activeElixirRaw
		? {
				itemId: activeElixirRaw.itemId,
				name: activeElixirRaw.name,
				bonusType: activeElixirRaw.bonusType,
				bonusValue: activeElixirRaw.effectiveValue,
				ownedQty: activeElixirRaw.ownedQty,
			}
		: null;

	// Research Field Research summary
	let fieldResearch: SkillBonusSummary["fieldResearch"] = null;
	if (skillId === 1) {
		const unlocked = save?.raw.shop?.fieldResearchPurchased === true;
		const stock = save?.inventory.get(562) ?? 0;
		const spendRate = Number(save?.raw.research?.fieldResearchSpendRate ?? 0);
		const hasVip1 = (save?.raw.iap?.purchasedPacks ?? []).includes(100);
		const maxBoost = hasVip1 ? 5 : 2;
		const rateMultiplier =
			unlocked && spendRate > 0 && stock > 0 ? 1 + maxBoost * (spendRate / 10) : 1;
		fieldResearch = { unlocked, stock, spendRate, maxBoost, rateMultiplier };
	}

	// Attunement Mana summary
	let mana: SkillBonusSummary["mana"] = null;
	if (skillId === 15) {
		const attLevel = save ? (save.skills.get(15)?.level ?? 1) : 1;
		const poolBd = engine.evaluateGlobal(2811, "archmage");
		const regenBd = engine.evaluateGlobal(2802, "archmage");
		const pulseBd = engine.evaluateGlobal(2810, "archmage");
		mana = {
			currentMana: Number(save?.raw.mana?.currentMana ?? 100 * attLevel),
			maxMana: {
				...poolBd,
				label: "Max Mana Pool",
				baseValue: 100 * attLevel,
				effectiveValue: Math.max(1, Math.floor(100 * attLevel * poolBd.effectiveValue)),
				unit: "mana",
			},
			manaRegen: {
				...regenBd,
				label: "Mana Regen / sec",
				baseValue: attLevel,
				effectiveValue: attLevel * regenBd.effectiveValue,
				unit: "flat",
			},
			arcanePulseFlatDamage: {
				...pulseBd,
				label: "Arcane Pulse Flat Damage",
				unit: "flat",
			},
		};
	}

	// Cauldron summary
	const cauldronRaw = save?.raw.cauldron;
	const cauldronActive = Boolean(
		cauldronRaw?.unlocked && cauldronRaw.burningEnabled && cauldronRaw.currentElement,
	);
	let cauldronMag = 1;
	if (cauldronActive && cauldronRaw) {
		if (cauldronRaw.hearthEnabled && cauldronRaw.hearthUnlocked !== false) cauldronMag *= 2;
		if (cauldronRaw.crucibleEnabled && cauldronRaw.crucibleUnlocked !== false) cauldronMag *= 2;
	}
	const cauldronTier = clamp(Math.floor(Number(cauldronRaw?.currentTier ?? 0)), 0, 5);
	const cauldronBuff = cauldronActive
		? catalog.cauldronBuffs.find((b) => b.element === cauldronRaw?.currentElement)
		: null;
	let cauldronBuffLabel: string | null = null;
	if (cauldronBuff) {
		const delta = CAULDRON_TIER_BASE[cauldronTier] * cauldronBuff.bonusScale * (cauldronMag / 4);
		cauldronBuffLabel =
			cauldronBuff.channel === "multiplicative"
				? `${cauldronBuff.name} ×${(1 + delta).toFixed(2)}`
				: `${cauldronBuff.name} +${(delta * 100).toFixed(1)}%`;
	}

	return {
		skillId,
		swappedWithSkillId,
		milestones,
		activeElixir,
		fieldResearch,
		mana,
		cauldron: {
			active: cauldronActive,
			element: cauldronActive ? (cauldronRaw?.currentElement ?? null) : null,
			tier: cauldronTier,
			hearthEnabled: Boolean(cauldronRaw?.hearthEnabled),
			crucibleEnabled: Boolean(cauldronRaw?.crucibleEnabled),
			magnitudeMultiplier: cauldronMag,
			buffLabel: cauldronBuffLabel,
		},
	};
}
