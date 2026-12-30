import { z } from "zod";
import type { ActorScope, CatalogData } from "../types";

const finiteNumber = z.number();

const ActorScopeSchema: z.ZodType<ActorScope> = z.enum(["all", "archmage", "animus"]);

const ItemRefSchema = z.strictObject({
	itemId: finiteNumber,
	amount: finiteNumber,
});

const SkillMilestoneSchema = z.strictObject({
	level: finiteNumber,
	bonusId: finiteNumber,
	value: finiteNumber,
	targetSkillId: finiteNumber.nullable(),
	channel: z.string().nullable(),
	ngPlusAdditiveBonusPerTier: finiteNumber.nullable(),
	standardNgPlusTierCap: finiteNumber.nullable().optional(),
});

const ActionLevelBonusSchema = z.strictObject({
	bonusId: finiteNumber,
	value: finiteNumber,
	interval: finiteNumber,
	channel: z.string(),
	description: z.string().nullable(),
});

const SkillDefSchema = z.strictObject({
	id: finiteNumber,
	name: z.string(),
	color: z.string(),
	palette: z.record(z.string(), z.string()).nullable(),
	description: z.string(),
	actionVerb: z.string(),
	startingTier: finiteNumber,
	completionTier: finiteNumber,
	unlock: z
		.strictObject({
			cost: finiteNumber,
			tier: finiteNumber,
			prerequisiteSkillId: finiteNumber.nullable(),
			requiredGuildRank: finiteNumber.nullable(),
			listedGold: finiteNumber,
			rawListedGold: finiteNumber,
		})
		.nullable(),
	milestones: z.array(SkillMilestoneSchema),
	actionLevelBonuses: z.array(ActionLevelBonusSchema),
});

const ActionDefSchema = z.strictObject({
	id: finiteNumber,
	skillId: finiteNumber,
	name: z.string(),
	description: z.string(),
	progressionLevel: finiteNumber,
	actionTimeMs: finiteNumber,
	baseXp: finiteNumber.nullable(),
	category: z.string().nullable(),
	tier: finiteNumber,
	hiddenFromActionLists: z.boolean(),
	excludeFromExperience: z.boolean(),
	peerGroup: z.string().nullable(),
	unlockGoldCost: z
		.union([finiteNumber, z.strictObject({ gold: finiteNumber })])
		.nullable(),
	goldCost: finiteNumber.nullable(),
	manaCost: finiteNumber.nullable(),
	successRate: finiteNumber.nullable(),
	instability: finiteNumber.nullable(),
	backfireStunMs: finiteNumber.nullable(),
	itemInputs: z.array(
		z.strictObject({
			itemId: finiteNumber,
			amount: finiteNumber,
			priorSkillId: finiteNumber.nullable(),
		}),
	),
	selectableInputs: z.array(
		z.strictObject({
			itemId: finiteNumber,
			amount: finiteNumber,
			outputMultiplier: finiteNumber,
		}),
	),
	itemOutputs: z.array(
		z.strictObject({
			itemId: finiteNumber,
			chance: finiteNumber,
			amount: finiteNumber,
		}),
	),
	failureOutputs: z.array(ItemRefSchema),
	requirementBands: z
		.array(
			z.strictObject({
				minActionLevel: finiteNumber,
				gold: finiteNumber,
				items: z.array(ItemRefSchema),
			}),
		)
		.nullable(),
	sigilryConfig: z
		.strictObject({
			actionId: finiteNumber,
			shape: z.string(),
			substrate: z.string(),
			actionUniqueId: finiteNumber,
			instability: finiteNumber,
		})
		.nullable(),
	sigilryDifficulty: finiteNumber.nullable(),
	sigilryOutcomes: z
		.array(
			z.strictObject({
				itemId: finiteNumber,
				chance: finiteNumber,
				amount: finiteNumber,
			}),
		)
		.nullable(),
	chromaticRuneId: finiteNumber.nullable(),
	commoditySwaps: z
		.array(
			z.strictObject({
				itemId: finiteNumber,
				amount: finiteNumber,
				weight: finiteNumber,
				minTier: finiteNumber,
			}),
		)
		.nullable(),
	studyCandidates: z.array(finiteNumber).nullable(),
	warpSpec: z
		.strictObject({
			bonusId: finiteNumber,
			baseMult: finiteNumber,
			maxMult: finiteNumber,
		})
		.nullable(),
});

const AcquisitionSourceSchema = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("action"),
		actionId: finiteNumber,
		skillId: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
		note: z.string().optional(),
	}),
	z.strictObject({
		kind: z.literal("action_failure"),
		actionId: finiteNumber,
		skillId: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
		note: z.string().optional(),
	}),
	z.strictObject({
		kind: z.literal("chromatic_proc"),
		actionId: finiteNumber,
		skillId: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
		note: z.string().optional(),
	}),
	z.strictObject({
		kind: z.literal("sigilry"),
		actionId: finiteNumber,
		skillId: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
		note: z.string().optional(),
	}),
	z.strictObject({
		kind: z.literal("epiphany"),
		actionId: finiteNumber,
		skillId: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
		note: z.string().optional(),
	}),
	z.strictObject({
		kind: z.literal("stone_seeker"),
		actionId: finiteNumber,
		skillId: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
		note: z.string().optional(),
	}),
	z.strictObject({
		kind: z.literal("commodity_swap"),
		actionId: finiteNumber,
		skillId: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
		minTier: finiteNumber,
	}),
	z.strictObject({
		kind: z.literal("combat_drop"),
		locationId: finiteNumber,
		difficulty: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
	}),
	z.strictObject({
		kind: z.literal("scavenging"),
		locationId: finiteNumber,
		difficulty: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
	}),
	z.strictObject({
		kind: z.literal("first_victory"),
		locationId: finiteNumber,
		difficulty: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
	}),
	z.strictObject({
		kind: z.literal("conquest_reward"),
		locationId: finiteNumber,
		difficulty: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
	}),
	z.strictObject({
		kind: z.literal("scavenging_artifact"),
		locationId: finiteNumber,
		difficulty: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
	}),
	z.strictObject({
		kind: z.literal("appraisal_identify"),
		inputItemId: finiteNumber,
		locationId: finiteNumber,
		difficulty: finiteNumber,
		artifactLevel: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
	}),
	z.strictObject({
		kind: z.literal("aspect_forge"),
		tier: finiteNumber,
		shape: z.string(),
		sigils: z.array(
			z.strictObject({
				itemId: finiteNumber,
				amount: finiteNumber,
				role: z.string(),
			}),
		),
		dungeonDrops: z.array(
			z.strictObject({
				itemId: finiteNumber,
				amount: finiteNumber,
				locationId: finiteNumber,
			}),
		),
		chance: finiteNumber,
		amount: finiteNumber,
	}),
	z.strictObject({
		kind: z.literal("gold_shop"),
		goldCost: finiteNumber,
		chance: finiteNumber,
		amount: finiteNumber,
		label: z.string(),
	}),
	z.strictObject({
		kind: z.literal("item_transform"),
		inputItemId: finiteNumber,
		costGold: finiteNumber,
		costItems: z.array(ItemRefSchema),
		amount: finiteNumber,
		chance: finiteNumber,
	}),
	z.strictObject({
		kind: z.literal("ubiquitous"),
		label: z.string(),
		detail: z.string(),
		chance: finiteNumber,
		amount: finiteNumber,
	}),
]);

const ItemDefSchema = z.strictObject({
	id: finiteNumber,
	name: z.string(),
	rarity: z.string(),
	category: z.string(),
	description: z.string(),
	stackable: z.boolean(),
	sellValue: finiteNumber,
	tier: finiteNumber.nullable(),
	isLegacy: z.boolean(),
	acquisitionSources: z.array(AcquisitionSourceSchema),
});

const LocationDefSchema = z.strictObject({
	id: finiteNumber,
	name: z.string(),
	description: z.string(),
	coords: z.strictObject({ q: finiteNumber, r: finiteNumber }),
	element: z.string(),
	isDungeon: z.boolean(),
	difficulty: finiteNumber,
	conquestRequired: finiteNumber,
	enemyName: z.string().nullable(),
	enemyHealthMultiplier: finiteNumber,
	adjacentIds: z.array(finiteNumber),
	abilityIds: z.array(finiteNumber),
	dropTable: z.array(
		z.strictObject({
			itemId: finiteNumber,
			chance: finiteNumber,
			amount: finiteNumber,
		}),
	),
	scavengingDropTable: z.array(
		z.strictObject({
			itemId: finiteNumber,
			chance: finiteNumber,
			amount: finiteNumber,
		}),
	),
	firstTimeReward: ItemRefSchema.nullable(),
	conqueredReward: ItemRefSchema.nullable(),
	baseSouls: finiteNumber,
	rawBaseSouls: finiteNumber,
	baseEnemyHp: finiteNumber.nullable(),
	baseEnemyDmg: finiteNumber.nullable(),
	mysteriousArtifactId: finiteNumber.nullable(),
	curioId: finiteNumber.nullable(),
	artifactLevel: finiteNumber.nullable(),
	uniqueArtifactPool: z.array(finiteNumber),
	artifactDropChance: finiteNumber,
	scavengingBaseXp: finiteNumber,
	diplomacyTribute: z
		.strictObject({
			itemId: finiteNumber,
			amount: finiteNumber,
			additionalItem: ItemRefSchema.optional(),
		})
		.nullable(),
});

const AspectDefSchema = z.strictObject({
	tier: finiteNumber,
	shape: z.string(),
	aspectItemId: finiteNumber,
	multiplier: finiteNumber,
	sigils: z.array(
		z.strictObject({
			itemId: finiteNumber,
			amount: finiteNumber,
			role: z.string(),
		}),
	),
	dungeonDrops: z.array(
		z.strictObject({
			itemId: finiteNumber,
			amount: finiteNumber,
			locationId: finiteNumber,
		}),
	),
});

const SpiritDefSchema = z.strictObject({
	id: finiteNumber,
	slotId: finiteNumber,
	name: z.string(),
	description: z.string(),
	progressionLevel: finiteNumber,
	backendActionId: finiteNumber,
	goldCost: finiteNumber,
	itemCosts: z.array(ItemRefSchema),
	effectLabel: z.string(),
	bonusId: finiteNumber,
	maxBonus: finiteNumber,
	bonusMode: z.string(),
	targetSkillId: finiteNumber.nullable(),
});

const SigilPassiveScalingRuleSchema = z.strictObject({
	scale: finiteNumber,
	cap: finiteNumber,
});

const SigilPassiveScalingTableSchema = z.strictObject({
	default: SigilPassiveScalingRuleSchema,
	byBonusId: z.record(z.string(), SigilPassiveScalingRuleSchema),
});

const SigilPassiveDefSchema = z.strictObject({
	itemId: finiteNumber,
	combatBonusId: finiteNumber,
	combatBonusValue: finiteNumber,
	combatBonusDescription: z.string(),
	combatChannel: z.string().nullable(),
	skillingBonusId: finiteNumber,
	skillingBonusValue: finiteNumber,
	skillingBonusDescription: z.string(),
	skillingChannel: z.string().nullable(),
	targetSkillId: finiteNumber.nullable(),
});

const ConceptUpgradeDefSchema = z.strictObject({
	id: finiteNumber,
	name: z.string(),
	description: z.string(),
	maxLevel: finiteNumber,
	requiredActionLevel: finiteNumber,
	bonusId: finiteNumber,
	bonusPerLevel: finiteNumber.nullable(),
	channel: z.string(),
	targetSkillId: finiteNumber.nullable(),
	stoneItemId: finiteNumber.nullable(),
	epiphanyItemId: finiteNumber.nullable(),
	baseStoneCost: finiteNumber.optional(),
	baseEpiphanyCost: finiteNumber.optional(),
});

const ConceptDefSchema = z.strictObject({
	id: finiteNumber,
	name: z.string(),
	description: z.string(),
	actionId: finiteNumber.nullable(),
	upgrades: z.array(ConceptUpgradeDefSchema),
});

const MercantileNodeDefSchema = z.strictObject({
	id: finiteNumber,
	row: finiteNumber,
	col: finiteNumber,
	name: z.string(),
	description: z.string(),
	maxLevel: finiteNumber,
	sealCostByLevel: z.array(finiteNumber),
	bonusId: finiteNumber.nullable(),
	bonusPerLevel: finiteNumber.nullable(),
	bonusValues: z.array(finiteNumber).nullable(),
	channel: z.string().nullable(),
	targetSkillId: finiteNumber.nullable(),
});

const AstralWebNodeDefSchema = z.strictObject({
	id: finiteNumber,
	q: finiteNumber,
	r: finiteNumber,
	ring: finiteNumber,
	index: finiteNumber,
	category: finiteNumber,
	name: z.string(),
	description: z.string(),
	effect: z
		.strictObject({
			target: z.string().optional(),
			bonusId: finiteNumber.optional(),
			value: finiteNumber.optional(),
			channel: z.string().optional(),
			skillId: finiteNumber.optional(),
			actorScope: ActorScopeSchema.optional(),
		})
		.nullable(),
});

const ElixirDefSchema = z.strictObject({
	id: finiteNumber,
	name: z.string(),
	description: z.string(),
	applicableSkillIds: z.array(finiteNumber),
	bonusType: z.string(),
	bonusValue: finiteNumber,
});

const PotionDefSchema = z.strictObject({
	id: finiteNumber,
	damageMultiplier: finiteNumber,
	wizardCastSpeedBonus: finiteNumber,
});

const TonicDefSchema = z.strictObject({
	id: finiteNumber,
	name: z.string(),
	effects: z.array(
		z.strictObject({
			type: z.string(),
			value: finiteNumber,
		}),
	),
});

const TomeSkillingBonusDefSchema = z.strictObject({
	bonusId: finiteNumber,
	skillId: finiteNumber.nullable(),
	bonusValue: finiteNumber,
	bonusDescription: z.string(),
});

const TomeDefSchema = z.strictObject({
	itemId: finiteNumber,
	elementType: z.string(),
	progressionRank: finiteNumber,
	arcanePulseMultiplier: finiteNumber,
	wizardSpellDamageMultiplier: finiteNumber,
	wizardCastRateBonus: finiteNumber,
	skillingBonus: TomeSkillingBonusDefSchema.nullable(),
});

const VipRankDefSchema = z.strictObject({
	id: finiteNumber,
	tier: finiteNumber,
	name: z.string(),
	storageSlots: finiteNumber,
	bonusFactors: z.array(
		z.strictObject({
			bonusId: finiteNumber.optional(),
			value: finiteNumber.optional(),
			channel: z.string().optional(),
		}),
	),
});

export const CatalogDataSchema = z.strictObject({
	version: z.string(),
	saveSchema: finiteNumber,
	extractedAt: z.string(),
	skills: z.array(SkillDefSchema),
	actions: z.array(ActionDefSchema),
	items: z.array(ItemDefSchema),
	locations: z.array(LocationDefSchema),
	wizards: z.array(
		z.strictObject({
			id: finiteNumber,
			name: z.string(),
			title: z.string(),
			description: z.string(),
			type: z.string(),
			element: z.string(),
			unlockSource: z.string(),
			unlockRequirement: finiteNumber.nullable(),
			growthExponent: finiteNumber,
			spellIds: z.array(finiteNumber),
		}),
	),
	wizardSpells: z.array(
		z.strictObject({
			id: finiteNumber,
			name: z.string(),
			description: z.string(),
			type: z.string(),
			element: z.string().nullable(),
			baseCooldownMs: finiteNumber.nullable(),
			baseDamage: finiteNumber.nullable(),
			bonusId: finiteNumber.nullable(),
			additionalBonusIds: z.array(finiteNumber),
			targetSkillId: finiteNumber.nullable(),
			baseBonusValue: finiteNumber.nullable(),
			maxBonusMultiplier: finiteNumber.nullable(),
			channel: z.string().nullable(),
			scaling: z.strictObject({ perLevel: finiteNumber }).nullable(),
		}),
	),
	spiritSlots: z.array(
		z.strictObject({
			id: finiteNumber,
			name: z.string(),
			description: z.string(),
			color: z.string(),
			spiritIds: z.array(finiteNumber),
			unlockGoldCost: finiteNumber,
		}),
	),
	spirits: z.array(SpiritDefSchema),
	sigilPassives: z.array(SigilPassiveDefSchema),
	sigilPassiveScaling: SigilPassiveScalingTableSchema,
	aspects: z.array(AspectDefSchema),
	concepts: z.array(ConceptDefSchema),
	mercantileTree: z.array(MercantileNodeDefSchema),
	astralWeb: z.array(AstralWebNodeDefSchema),
	alteredWorlds: z.array(
		z.strictObject({
			id: finiteNumber,
			key: z.string(),
			pairs: z.array(z.tuple([finiteNumber, finiteNumber])),
			strengths: z.record(z.string(), finiteNumber),
		}),
	),
	elixirs: z.array(ElixirDefSchema),
	potions: z.array(PotionDefSchema),
	tonics: z.array(TonicDefSchema),
	tomes: z.array(TomeDefSchema),
	vipRanks: z.array(VipRankDefSchema),
	cauldronBuffs: z.array(
		z.strictObject({
			element: z.string(),
			bonusId: finiteNumber,
			name: z.string(),
			channel: z.string(),
			bonusScale: finiteNumber,
		}),
	),
	guildShop: z.array(
		z.strictObject({
			id: finiteNumber,
			name: z.string(),
			description: z.string(),
			cost: finiteNumber,
			maxPurchases: finiteNumber,
			tier: finiteNumber,
			bonusId: finiteNumber.nullable(),
			bonusValue: finiteNumber.nullable(),
			targetSkillId: finiteNumber.nullable(),
			storageSlots: finiteNumber.nullable(),
		}),
	),
	shopMaterials: z.array(
		z.strictObject({
			itemId: finiteNumber,
			name: z.string(),
			description: z.string(),
			baseCost: finiteNumber,
		}),
	),
	itemTransforms: z.array(
		z.strictObject({
			inputItemId: finiteNumber,
			outputItemId: finiteNumber,
			outputAmount: finiteNumber,
			costGold: finiteNumber,
			costItems: z.array(ItemRefSchema),
		}),
	),
	bonusDefs: z.record(
		z.string(),
		z.strictObject({
			id: finiteNumber,
			name: z.string(),
			format: z.string().nullable(),
			isRate: z.boolean(),
			isGlobal: z.boolean(),
			displayAsCostMultiplier: z.boolean(),
		}),
	),
}) satisfies z.ZodType<CatalogData>;

export function parseCatalogData(input: unknown): CatalogData {
	const result = CatalogDataSchema.safeParse(input);
	if (!result.success) {
		throw new Error(`Invalid bundled catalog data:\n${z.prettifyError(result.error)}`);
	}
	return result.data;
}
