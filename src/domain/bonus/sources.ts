import type { Catalog } from "../catalog";
import { BONUS_IDS, IAP_PACK_IDS, ITEM_IDS, SKILL_IDS } from "../ids";
import { readMapEntries } from "../saveCodec";
import type { SavedWizard } from "../saveTypes";
import { clamp } from "../stationBreakdown";
import type { BonusChannel, BonusFactor, EvaluatedSave } from "../types";
import {
	BonusEngine,
	computeEraStabilityBonuses,
	computeMercantileNodeValue,
	computeSpiritBonusValue,
	getArtifactStrength,
} from "./engine";
import { computeActiveCauldronState, resolveMilestone } from "./helpers";

const VIP_PLUS_FLAGS: readonly [number, number, string][] = [
	[IAP_PACK_IDS.VIP_PLUS_2, BONUS_IDS.VIP_PLUS_EARLY_CHROMATIC, "VIP+ 1: Chromatic Crafting"],
	[IAP_PACK_IDS.VIP_PLUS_3, 2950, "VIP+ 3: Container Preservation"],
	[IAP_PACK_IDS.VIP_PLUS_4, 2951, "VIP+ 4: Academy Rotation"],
	[IAP_PACK_IDS.VIP_PLUS_5, 2952, "VIP+ 5: Early Spillover"],
];

const SKILLING_ARTIFACT_SPECS: Record<number, { bonusId: number; value: number }> = {
	[ITEM_IDS.CHROMA_PRISM]: { bonusId: BONUS_IDS.CHROMATIC_CHANCE, value: 0.05 },
	[ITEM_IDS.ECHO_AMULET]: { bonusId: BONUS_IDS.ECHO_CHANCE, value: 0.05 },
	[ITEM_IDS.EXPERIENCE_MEDALLION]: { bonusId: BONUS_IDS.WIZARD_XP, value: 0.2 },
};

function resolveWizardRole(
	wiz: SavedWizard,
	def: Catalog["wizards"][number],
	commanderId: number | null,
	acolyteId: number | null,
): string {
	if (wiz.currentRole) return wiz.currentRole;
	if (def.type === "major") return commanderId === def.id ? "commander" : "manager";
	return acolyteId === def.id ? "acolyte" : "assistant";
}

function registerAstralWeb(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	for (const nodeId of save.raw.worldEngine?.allocated ?? []) {
		const node = catalog.astralById.get(nodeId);
		const eff = node?.effect;
		if (!node || !eff || eff.bonusId == null || eff.value == null) continue;
		const channel: BonusChannel =
			eff.channel === "multiplicative" ? "multiplicative" : "additive";
		const factor: BonusFactor = {
			id: `${eff.bonusId}:astral:${node.id}`,
			bonusId: eff.bonusId,
			label: `Astral Web: ${node.name}`,
			sourceCategory: "astralWeb",
			channel,
			value: eff.value,
			actorScope: eff.actorScope ?? "all",
			skillId: eff.target === "skill" ? eff.skillId : undefined,
		};
		if (eff.target === "skill" && eff.skillId != null) {
			engine.registerSkill(eff.skillId, factor);
		} else {
			engine.registerGlobal(factor);
		}
	}
}

function registerVipAndIap(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	const purchasedPacks = new Set<number>(save.raw.iap?.purchasedPacks ?? []);
	for (const rank of catalog.vipRanks) {
		if (!purchasedPacks.has(rank.id)) continue;
		rank.bonusFactors.forEach((bf, idx) => {
			if (bf.bonusId == null || bf.value == null) return;
			const meta = engine.getBonusMeta(bf.bonusId);
			const isMult = bf.channel
				? bf.channel === "multiplicative"
				: meta.format === "multiplier";
			engine.registerGlobal({
				id: `${bf.bonusId}:vip:${rank.id}:${idx}`,
				bonusId: bf.bonusId,
				label: `VIP ${rank.tier} (${rank.name})`,
				sourceCategory: "vip",
				channel: isMult ? "multiplicative" : "additive",
				value: bf.value,
				actorScope: "all",
			});
		});
	}
	if (purchasedPacks.has(IAP_PACK_IDS.AD_REMOVER)) {
		engine.registerGlobal({
			id: `${BONUS_IDS.GLOBAL_XP}:iap:ad_remover`,
			bonusId: BONUS_IDS.GLOBAL_XP,
			label: "Remove Ads + XP Boost",
			sourceCategory: "iap",
			channel: "multiplicative",
			value: 1.5,
			actorScope: "all",
		});
	}
	if (purchasedPacks.has(IAP_PACK_IDS.VIP_PLUS_1)) {
		for (const bonusId of [BONUS_IDS.GLOBAL_XP, BONUS_IDS.GLOBAL_OUTPUT]) {
			engine.registerGlobal({
				id: `${bonusId}:iap:animus_augment`,
				bonusId,
				label: "Animus Augment",
				sourceCategory: "iap",
				channel: "multiplicative",
				value: 1.1,
				actorScope: "animus",
			});
		}
	}
	for (const [packId, bonusId, label] of VIP_PLUS_FLAGS) {
		if (!purchasedPacks.has(packId)) continue;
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

function registerSkillMilestones(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	for (const skill of catalog.skills) {
		const st = save.skills.get(skill.id);
		if (!st?.unlocked) continue;
		const sourceSkill = catalog.skillById.get(engine.getMilestoneSourceSkillId(skill.id)) ?? skill;
		for (const ms of sourceSkill.milestones) {
			if (st.level < ms.level) continue;
			const { channel, effectiveValue, targetSkillId } = resolveMilestone(
				engine,
				ms,
				skill.id,
				save.ngPlusTier,
			);
			engine.registerScoped(
				{
					id: `${ms.bonusId}:milestone:${skill.id}:${ms.level}`,
					bonusId: ms.bonusId,
					label: `${skill.name} Lv ${ms.level} Milestone`,
					sourceCategory: "milestone",
					channel,
					value: effectiveValue,
					actorScope: "all",
					skillId: targetSkillId ?? undefined,
				},
				targetSkillId,
			);
		}
	}

	const attState = save.skills.get(SKILL_IDS.ATTUNEMENT);
	if (attState?.unlocked && attState.level > 1) {
		engine.registerGlobal({
			id: `${BONUS_IDS.ARCANE_PULSE_FLAT_DMG}:attunement:level`,
			bonusId: BONUS_IDS.ARCANE_PULSE_FLAT_DMG,
			label: `Attunement Lv ${attState.level}`,
			sourceCategory: "skill",
			channel: "additive",
			value: attState.level - 1,
			actorScope: "all",
		});
	}
}

function registerConcepts(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	const meditationStrength = engine.getSourceStrength("meditation");
	for (const [upgradeId, level] of save.conceptLevels.entries()) {
		if (level <= 0) continue;
		const def = catalog.conceptUpgradeById.get(upgradeId);
		if (!def || def.bonusPerLevel == null) continue;
		const delta = def.bonusPerLevel * level * meditationStrength;
		const isMult = def.channel === "multiplicative";
		engine.registerScoped(
			{
				id: `${def.bonusId}:concept:${upgradeId}`,
				bonusId: def.bonusId,
				label: `Concept: ${def.name} (Lv ${level})`,
				sourceCategory: "concept",
				channel: isMult ? "multiplicative" : "additive",
				value: isMult ? 1 + delta : delta,
				actorScope: "all",
				skillId: def.targetSkillId ?? undefined,
			},
			def.targetSkillId,
		);
	}
}

function registerMercantile(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	const mercantileStrength = engine.getSourceStrength("mercantile");
	for (const [nodeId, level] of save.mercantileLevels.entries()) {
		if (level <= 0) continue;
		const node = catalog.mercNodeById.get(nodeId);
		if (!node || node.bonusId == null) continue;
		const computed = computeMercantileNodeValue(node, level, mercantileStrength);
		if (!computed) continue;
		engine.registerScoped(
			{
				id: `${node.bonusId}:mercantile:${nodeId}`,
				bonusId: node.bonusId,
				label: `Mercantile: ${node.name} (Lv ${level})`,
				sourceCategory: "mercantile",
				channel: computed.channel,
				value: computed.value,
				actorScope: "all",
				skillId: node.targetSkillId ?? undefined,
			},
			node.targetSkillId,
		);
	}
}

function registerGuildAndGoldShop(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	for (const [rawId, rawRanks] of readMapEntries(save.raw.guildShop?.purchases)) {
		const id = Number(rawId);
		const ranks = Math.max(0, Math.floor(Number(rawRanks ?? 0)));
		if (ranks <= 0) continue;
		const item = catalog.guildItemById.get(id);
		if (!item || item.bonusId == null || item.bonusValue == null) continue;
		engine.registerScoped(
			{
				id: `${item.bonusId}:guildShop:${id}`,
				bonusId: item.bonusId,
				label: `Guild Shop: ${item.name} (Rk ${ranks})`,
				sourceCategory: "guildShop",
				channel: "additive",
				value: item.bonusValue * ranks,
				actorScope: "all",
				skillId: item.targetSkillId ?? undefined,
			},
			item.targetSkillId,
		);
	}

	const lectureEff = Number(save.raw.shop?.lectureEfficiencyLevel ?? 0);
	if (lectureEff > 0) {
		engine.registerGlobal({
			id: `${BONUS_IDS.WIZARD_XP}:shop:lectureEfficiency`,
			bonusId: BONUS_IDS.WIZARD_XP,
			label: `Shop: Lecture Efficiency (Rk ${lectureEff})`,
			sourceCategory: "shop",
			channel: "additive",
			value: 0.05 * lectureEff,
			actorScope: "all",
		});
	}
	const stoneSeeker = Number(save.raw.shop?.researchStoneLevel ?? 0);
	if (stoneSeeker > 0) {
		engine.registerGlobal({
			id: `${BONUS_IDS.STONE_SEEKER}:shop:stoneSeeker`,
			bonusId: BONUS_IDS.STONE_SEEKER,
			label: `Shop: Stone Seeker (Rk ${stoneSeeker})`,
			sourceCategory: "shop",
			channel: "additive",
			value: 0.01 * stoneSeeker,
			actorScope: "all",
		});
	}
}

function registerSpirits(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	const spiritStrength = engine.getSourceStrength("spirit");
	for (const sp of catalog.spirits) {
		if (!save.unlockedSpirits.has(sp.id)) continue;
		const lv = save.actionLevels.get(sp.backendActionId) ?? 1;
		const { isMult, progress, value } = computeSpiritBonusValue(sp, lv, spiritStrength);
		if (progress <= 0) continue;
		engine.registerScoped(
			{
				id: `${sp.bonusId}:spirit:${sp.id}`,
				bonusId: sp.bonusId,
				label: `Spirit: ${sp.name} (Lv ${lv})`,
				sourceCategory: "spirit",
				channel: isMult ? "multiplicative" : "additive",
				value,
				actorScope: "all",
				skillId: sp.targetSkillId ?? undefined,
			},
			sp.targetSkillId,
		);
	}
}

function registerWizards(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	const wizardStrength = engine.getSourceStrength("wizard");
	const loadoutCommanderId = save.raw.battle?.loadout?.commanderId ?? null;
	const loadoutAcolyteId = save.raw.battle?.loadout?.apprenticeId ?? null;

	for (const [, wiz] of readMapEntries(save.raw.wizards?.wizards, "wizardId")) {
		if (!wiz || typeof wiz !== "object" || !wiz.isUnlocked) continue;
		const def = catalog.wizardById.get(wiz.wizardId);
		if (!def) continue;
		const lv = clamp(Math.floor(Number(wiz.level ?? 1)), 1, 102);
		const role = resolveWizardRole(wiz, def, loadoutCommanderId, loadoutAcolyteId);

		if (role === "manager" || role === "assistant") {
			const progress = Math.pow(clamp((lv - 1) / 99, 0, 1), def.growthExponent);
			for (const spellId of def.spellIds) {
				const spell = catalog.wizardSpellById.get(spellId);
				if (!spell || spell.bonusId == null || spell.baseBonusValue == null) continue;
				const maxMult = spell.maxBonusMultiplier ?? 1;
				const delta =
					spell.baseBonusValue * (1 + (maxMult - 1) * progress) * wizardStrength;
				const targetBonusIds = [
					spell.bonusId,
					...spell.additionalBonusIds.filter((id) => id !== spell.bonusId),
				];
				for (const targetBonusId of targetBonusIds) {
					const meta = engine.getBonusMeta(targetBonusId);
					const isMult = meta.format === "multiplier";
					engine.registerScoped(
						{
							id: `${targetBonusId}:wizard:${def.id}:${spellId}`,
							bonusId: targetBonusId,
							label: `Wizard: ${def.name} (Lv ${lv})`,
							sourceCategory: "wizard",
							channel: isMult ? "multiplicative" : "additive",
							value: isMult ? 1 + delta : delta,
							actorScope: "all",
							skillId: spell.targetSkillId ?? undefined,
						},
						spell.targetSkillId,
					);
				}
			}
			continue;
		}
		if (role !== "commander" && role !== "acolyte") continue;

		const linearProgress = clamp((lv - 1) / 99, 0, 1);
		const burstBonusId =
			role === "commander" ? BONUS_IDS.COMMANDER_BURST_DMG : BONUS_IDS.ACOLYTE_BURST_DMG;
		engine.registerGlobal({
			id: `${burstBonusId}:wizard:${def.id}`,
			bonusId: burstBonusId,
			label: `${role === "commander" ? "Commander" : "Acolyte"}: ${def.name} (Lv ${lv})`,
			sourceCategory: "wizard",
			channel: "multiplicative",
			value: 1 + 3.25 * linearProgress * wizardStrength,
			actorScope: "all",
		});
	}
}

function registerEraStability(engine: BonusEngine, save: EvaluatedSave): void {
	const totalStability = save.totalEraStability;
	if (totalStability <= 0) return;
	const eraEchoMult = engine.evaluateGlobal(BONUS_IDS.RESONANT_TIMELINE, "archmage").effectiveValue;
	const { echoBonus, castSpeedBonus } = computeEraStabilityBonuses(totalStability, eraEchoMult);
	if (echoBonus > 0) {
		engine.registerGlobal({
			id: `${BONUS_IDS.ECHO_CHANCE}:chronomancy:eraStability`,
			bonusId: BONUS_IDS.ECHO_CHANCE,
			label: `Era Stability (${totalStability}/400)`,
			sourceCategory: "chronomancy",
			channel: "additive",
			value: echoBonus,
			actorScope: "all",
		});
	}
	if (castSpeedBonus > 0) {
		engine.registerGlobal({
			id: `${BONUS_IDS.WIZARD_SPELL_CAST_SPEED}:chronomancy:eraStability`,
			bonusId: BONUS_IDS.WIZARD_SPELL_CAST_SPEED,
			label: `Era Stability (${totalStability}/400)`,
			sourceCategory: "chronomancy",
			channel: "additive",
			value: castSpeedBonus,
			actorScope: "all",
		});
	}
}

function registerCauldron(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	const cauldronState = computeActiveCauldronState(catalog, save);
	if (!cauldronState.buff) return;
	const isMult = cauldronState.buff.channel === "multiplicative";
	const elemName =
		cauldronState.buff.element[0].toUpperCase() + cauldronState.buff.element.slice(1);
	engine.registerGlobal({
		id: `${cauldronState.buff.bonusId}:cauldron:${cauldronState.buff.element}`,
		bonusId: cauldronState.buff.bonusId,
		label: `Cauldron T${cauldronState.tier + 1} ${elemName} (${cauldronState.chambers})`,
		sourceCategory: "cauldron",
		channel: isMult ? "multiplicative" : "additive",
		value: isMult ? 1 + cauldronState.delta : cauldronState.delta,
		actorScope: "all",
	});
}

function registerSigilPassives(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	const sigilStrength = engine.getSourceStrength("sigil");
	const scalingTable = catalog.sigilPassiveScaling;

	interface SigilGroupAcc {
		group: "combat" | "skilling";
		bonusId: number;
		skillId: number | null;
		channelHint: string | null;
		scaledTotal: number;
		sigilNames: string[];
	}

	const groups = new Map<string, SigilGroupAcc>();
	const addContribution = (
		group: "combat" | "skilling",
		bonusId: number,
		rawValue: number,
		skillId: number | null,
		channelHint: string | null,
		itemName: string,
	) => {
		if (!bonusId || !rawValue) return;
		const rule = scalingTable.byBonusId[String(bonusId)] ?? scalingTable.default;
		const scaled = rawValue * rule.scale * sigilStrength;
		const key = `${group}:${bonusId}:${skillId ?? -1}`;
		const existing = groups.get(key);
		if (existing) {
			existing.scaledTotal += scaled;
			existing.sigilNames.push(itemName);
		} else {
			groups.set(key, {
				group,
				bonusId,
				skillId,
				channelHint,
				scaledTotal: scaled,
				sigilNames: [itemName],
			});
		}
	};

	for (const sp of catalog.sigilPassives) {
		if ((save.inventory.get(sp.itemId) ?? 0) <= 0) continue;
		const itemName = catalog.itemById.get(sp.itemId)?.name ?? `Sigil ${sp.itemId}`;
		addContribution(
			"combat",
			sp.combatBonusId,
			sp.combatBonusValue,
			null,
			sp.combatChannel,
			itemName,
		);
		addContribution(
			"skilling",
			sp.skillingBonusId,
			sp.skillingBonusValue,
			sp.targetSkillId,
			sp.skillingChannel,
			itemName,
		);
	}

	for (const acc of groups.values()) {
		const rule = scalingTable.byBonusId[String(acc.bonusId)] ?? scalingTable.default;
		const appliedTotal = Math.min(acc.scaledTotal, rule.cap);
		if (appliedTotal === 0) continue;
		const capped = acc.scaledTotal > rule.cap;
		const meta = engine.getBonusMeta(acc.bonusId);
		const isMult = acc.channelHint
			? acc.channelHint === "multiplicative"
			: meta.format === "multiplier";
		const label =
			acc.sigilNames.length === 1
				? `Sigil: ${acc.sigilNames[0]}${capped ? " (Capped)" : ""}`
				: `Sigil Passives (${acc.sigilNames.length} Sigils${capped ? ", Capped" : ""})`;
		engine.registerScoped(
			{
				id: `${acc.bonusId}:sigil:${acc.group}:${acc.skillId ?? -1}`,
				bonusId: acc.bonusId,
				label,
				sourceCategory: "sigil",
				channel: isMult ? "multiplicative" : "additive",
				value: isMult ? 1 + appliedTotal : appliedTotal,
				actorScope: "all",
				skillId: acc.skillId ?? undefined,
			},
			acc.skillId,
		);
	}
}

function registerLoadout(engine: BonusEngine, catalog: Catalog, save: EvaluatedSave): void {
	const loadout = save.raw.battle?.loadout;
	if (!loadout) return;

	if (loadout.skillingArtifactId != null) {
		const spec = SKILLING_ARTIFACT_SPECS[loadout.skillingArtifactId];
		if (spec) {
			const totalArtStrength = getArtifactStrength(engine);
			const artName =
				catalog.itemById.get(loadout.skillingArtifactId)?.name ??
				`Artifact ${loadout.skillingArtifactId}`;
			engine.registerGlobal({
				id: `${spec.bonusId}:artifact:${loadout.skillingArtifactId}`,
				bonusId: spec.bonusId,
				label: `Artifact: ${artName}`,
				sourceCategory: "artifact",
				channel: "additive",
				value: spec.value * totalArtStrength,
				actorScope: "all",
			});
		}
	}

	if (loadout.aspectId != null) {
		const asp = catalog.aspectByItemId.get(loadout.aspectId);
		if (asp) {
			const aspectStrength = engine.getSourceStrength("aspect");
			const itemName = catalog.itemById.get(asp.aspectItemId)?.name ?? `Aspect`;
			engine.registerGlobal({
				id: `${BONUS_IDS.ASPECT_DMG}:aspect:${asp.aspectItemId}`,
				bonusId: BONUS_IDS.ASPECT_DMG,
				label: `Aspect: ${itemName}`,
				sourceCategory: "aspect",
				channel: "multiplicative",
				value: 1 + (asp.multiplier - 1) * aspectStrength,
				actorScope: "all",
			});
		}
	}

	if (loadout.skillingTomeId != null) {
		const tome = catalog.tomeByItemId.get(loadout.skillingTomeId);
		const sb = tome?.skillingBonus;
		if (tome && sb && sb.bonusValue !== 0) {
			const tomeStrength = engine.getSourceStrength("tome");
			const itemName = catalog.itemById.get(tome.itemId)?.name ?? "Tome";
			const delta = sb.bonusValue * tomeStrength;
			const meta = engine.getBonusMeta(sb.bonusId);
			const isMult = meta.format === "multiplier";
			engine.registerScoped(
				{
					id: `${sb.bonusId}:skillingTome:${tome.itemId}`,
					bonusId: sb.bonusId,
					label: `Skilling Tome: ${itemName}`,
					sourceCategory: "tome",
					channel: isMult ? "multiplicative" : "additive",
					value: isMult ? 1 + delta : delta,
					actorScope: "all",
					skillId: sb.skillId ?? undefined,
				},
				sb.skillId,
			);
		}
	}
}

export function buildBonusEngine(catalog: Catalog, save: EvaluatedSave): BonusEngine {
	const engine = new BonusEngine(catalog, save.activeWorldId);
	if (save.isCodexSimulation) {
		registerCauldron(engine, catalog, save);
		return engine;
	}
	// Astral Web registers first so downstream strength multipliers (2934, 2942) are ready
	registerAstralWeb(engine, catalog, save);
	registerVipAndIap(engine, catalog, save);
	registerSkillMilestones(engine, catalog, save);
	registerConcepts(engine, catalog, save);
	registerMercantile(engine, catalog, save);
	registerGuildAndGoldShop(engine, catalog, save);
	registerSpirits(engine, catalog, save);
	registerWizards(engine, catalog, save);
	registerEraStability(engine, save);
	registerCauldron(engine, catalog, save);
	registerSigilPassives(engine, catalog, save);
	registerLoadout(engine, catalog, save);
	return engine;
}

const bonusEngineCache = new WeakMap<Catalog, WeakMap<EvaluatedSave, BonusEngine>>();

/**
 * Memoizes the immutable BonusEngine per `(catalog, save)` pair via WeakMap,
 * eliminating `prebuiltEngine` threading and session pass-through wrappers.
 */
export function getBonusEngine(catalog: Catalog, save: EvaluatedSave): BonusEngine {
	let bySave = bonusEngineCache.get(catalog);
	if (!bySave) {
		bySave = new WeakMap<EvaluatedSave, BonusEngine>();
		bonusEngineCache.set(catalog, bySave);
	}
	let engine = bySave.get(save);
	if (!engine) {
		engine = buildBonusEngine(catalog, save);
		bySave.set(save, engine);
	}
	return engine;
}
