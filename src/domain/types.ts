// Domain types for the bundled Catalog (Archmage Idle v3.0.10, Standard mode).
// Shapes consumed by the app are modelled strictly; deeper tables stay loose until a slice needs them.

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
  unlock: { cost: number; tier: number; prerequisiteSkillId: number | null; listedGold: number } | null;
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
  unlockGoldCost: number | null;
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
  sigilryConfig: { actionId: number; shape: string; substrate: string; actionUniqueId: number; instability: number } | null;
  sigilryDifficulty: number | null;
  sigilryOutcomes: { itemId: number; chance: number; amount: number }[] | null;
  chromaticRuneId: number | null;
  commoditySwaps: { itemId: number; amount: number; weight: number; minTier: number }[] | null;
  studyCandidates: number[] | null;
  warpSpec: { bonusId: number; baseMult: number; maxMult: number } | null;
}

export type AcquisitionSource =
  | { kind: 'action' | 'action_failure' | 'chromatic_proc' | 'sigilry' | 'epiphany' | 'stone_seeker'; actionId: number; skillId: number; chance: number; amount: number; note?: string }
  | { kind: 'commodity_swap'; actionId: number; skillId: number; chance: number; amount: number; minTier: number }
  | { kind: 'combat_drop' | 'scavenging' | 'first_victory' | 'conquest_reward' | 'scavenging_artifact'; locationId: number; difficulty: number; chance: number; amount: number }
  | { kind: 'appraisal_identify'; inputItemId: number; locationId: number; difficulty: number; artifactLevel: number; chance: number; amount: number }
  | { kind: 'aspect_forge'; tier: number; shape: string; sigils: { itemId: number; amount: number; role: string }[]; dungeonDrops: { itemId: number; amount: number; locationId: number }[]; chance: number; amount: number }
  | { kind: 'gold_shop'; goldCost: number; chance: number; amount: number; label: string }
  | { kind: 'item_transform'; inputItemId: number; costGold: number; costItems: ItemRef[]; amount: number; chance: number }
  | { kind: 'ubiquitous'; label: string; detail: string; chance: number; amount: number };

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

export interface ConceptDef {
  id: number;
  name: string;
  description: string;
  actionId: number | null;
  upgrades: {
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
  }[];
}

export interface CatalogData {
  version: string;
  saveSchema: number;
  extractedAt: string;
  skills: SkillDef[];
  actions: ActionDef[];
  items: ItemDef[];
  locations: LocationDef[];
  wizards: { id: number; name: string; type: string; element: string; spellIds: number[]; [k: string]: unknown }[];
  wizardSpells: { id: number; name: string; [k: string]: unknown }[];
  spiritSlots: { id: number; name: string; spiritIds: number[]; unlockGoldCost: number; [k: string]: unknown }[];
  spirits: SpiritDef[];
  sigilPassives: { itemId: number; [k: string]: unknown }[];
  aspects: AspectDef[];
  concepts: ConceptDef[];
  mercantileTree: { id: number; row: number; col: number; name: string; [k: string]: unknown }[];
  astralWeb: { id: number; name: string; [k: string]: unknown }[];
  alteredWorlds: { id: number; key: string; pairs: [number, number][]; strengths: Record<string, number> }[];
  elixirs: { id: number; name: string; [k: string]: unknown }[];
  potions: { id: number; [k: string]: unknown }[];
  tonics: { id: number; name: string; effects: { type: string; value: number }[] }[];
  cauldronBuffs: { element: string; [k: string]: unknown }[];
  guildShop: { id: number; name: string; [k: string]: unknown }[];
  shopMaterials: { itemId: number; name: string; baseCost: number; [k: string]: unknown }[];
  itemTransforms: { inputItemId: number; outputItemId: number; outputAmount: number; costGold: number; costItems: ItemRef[] }[];
  bonusDefs: Record<string, { id: number; name: string; [k: string]: unknown }>;
}

export interface UsedInConsumer {
  kind: 'action' | 'aspect' | 'transform' | 'spirit' | 'diplomacy' | 'appraisal_identify';
  id: string;
  label: string;
  subtitle: string;
  amount?: number;
  /** In-app route the consumer links to. */
  route: string;
}
