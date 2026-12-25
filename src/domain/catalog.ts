import raw from "../data/catalog-3.2.6.json";
import { ITEM_IDS, SKILL_IDS } from "./ids";
import type {
	ActionDef,
	AspectDef,
	AstralWebNodeDef,
	CatalogData,
	ConceptUpgradeDef,
	ElixirDef,
	ItemDef,
	LocationDef,
	MercantileNodeDef,
	PotionDef,
	SigilPassiveDef,
	SkillDef,
	SpiritDef,
	TomeDef,
	TonicDef,
	UsedInConsumer,
} from "./types";

export interface Catalog extends CatalogData {
	skillById: Map<number, SkillDef>;
	actionById: Map<number, ActionDef>;
	actionsBySkillId: Map<number, ActionDef[]>;
	itemById: Map<number, ItemDef>;
	locationById: Map<number, LocationDef>;
	astralById: Map<number, AstralWebNodeDef>;
	conceptUpgradeById: Map<number, ConceptUpgradeDef>;
	mercNodeById: Map<number, MercantileNodeDef>;
	guildItemById: Map<number, CatalogData["guildShop"][number]>;
	wizardById: Map<number, CatalogData["wizards"][number]>;
	wizardSpellById: Map<number, CatalogData["wizardSpells"][number]>;
	spiritById: Map<number, SpiritDef>;
	worldById: Map<number, CatalogData["alteredWorlds"][number]>;
	cauldronBuffByElement: Map<string, CatalogData["cauldronBuffs"][number]>;
	aspectByItemId: Map<number, AspectDef>;
	sigilByItemId: Map<number, SigilPassiveDef>;
	elixirById: Map<number, ElixirDef>;
	potionById: Map<number, PotionDef>;
	tonicById: Map<number, TonicDef>;
	tomeByItemId: Map<number, TomeDef>;
	/** Downstream consumers of each item (the "Used In" panel). */
	usedInByItemId: Map<number, UsedInConsumer[]>;
}

let cached: Catalog | null = null;

function indexBy<K, T>(items: readonly T[], keyFn: (item: T) => K): Map<K, T> {
	const map = new Map<K, T>();
	for (const item of items) map.set(keyFn(item), item);
	return map;
}

function sortSkillsByProgression(skills: SkillDef[]): SkillDef[] {
	const byPrereq = new Map<number | null, SkillDef[]>();
	for (const skill of skills) {
		const prereq = skill.unlock?.prerequisiteSkillId ?? null;
		const bucket = byPrereq.get(prereq) ?? [];
		bucket.push(skill);
		byPrereq.set(prereq, bucket);
	}
	for (const bucket of byPrereq.values()) {
		bucket.sort((a, b) => a.id - b.id);
	}

	const ordered: SkillDef[] = [];
	const visited = new Set<number>();
	const queue: SkillDef[] = [...(byPrereq.get(null) ?? [])];

	for (let head = 0; head < queue.length; head++) {
		const next = queue[head];
		if (visited.has(next.id)) continue;
		visited.add(next.id);
		ordered.push(next);
		for (const child of byPrereq.get(next.id) ?? []) {
			if (!visited.has(child.id)) queue.push(child);
		}
	}

	for (const skill of skills) {
		if (!visited.has(skill.id)) ordered.push(skill);
	}
	return ordered;
}

function buildUsedInIndex(
	base: CatalogData,
	skillById: Map<number, SkillDef>,
	itemById: Map<number, ItemDef>,
): Map<number, UsedInConsumer[]> {
	const usedInByItemId = new Map<number, UsedInConsumer[]>();
	const seenIdsByItemId = new Map<number, Set<string>>();

	const addUsedIn = (itemId: number, c: UsedInConsumer) => {
		let seen = seenIdsByItemId.get(itemId);
		if (!seen) {
			seen = new Set<string>();
			seenIdsByItemId.set(itemId, seen);
		}
		if (seen.has(c.id)) return;
		seen.add(c.id);
		const list = usedInByItemId.get(itemId) ?? [];
		list.push(c);
		usedInByItemId.set(itemId, list);
	};

	const skillName = (id: number) => skillById.get(id)?.name ?? `Skill ${id}`;
	const itemName = (id: number) => itemById.get(id)?.name ?? `Item ${id}`;

	for (const act of base.actions) {
		const route = `/skills?skill=${act.skillId}&action=${act.id}`;
		for (const i of act.itemInputs) {
			addUsedIn(i.itemId, {
				kind: "action",
				id: `action:${act.id}:in:${i.itemId}`,
				label: act.name,
				subtitle: `${skillName(act.skillId)} · Input ×${i.amount}`,
				amount: i.amount,
				route,
			});
		}
		for (const i of act.selectableInputs) {
			addUsedIn(i.itemId, {
				kind: "action",
				id: `action:${act.id}:sel:${i.itemId}`,
				label: act.name,
				subtitle: `${skillName(act.skillId)} · Selectable reagent ×${i.amount}`,
				amount: i.amount,
				route,
			});
		}
		for (const band of act.requirementBands ?? []) {
			for (const i of band.items) {
				addUsedIn(i.itemId, {
					kind: "action",
					id: `action:${act.id}:band:${band.minActionLevel}:${i.itemId}`,
					label: act.name,
					subtitle: `${skillName(act.skillId)} · AL ${band.minActionLevel}+ ×${i.amount}`,
					amount: i.amount,
					route,
				});
			}
		}
	}

	for (const asp of base.aspects) {
		const route = `/items/${asp.aspectItemId}`;
		const label = itemName(asp.aspectItemId);
		for (const s of asp.sigils) {
			addUsedIn(s.itemId, {
				kind: "aspect",
				id: `aspect:${asp.aspectItemId}:${s.itemId}`,
				label,
				subtitle: `Aspect forge ×${s.amount}`,
				amount: s.amount,
				route,
			});
		}
		for (const d of asp.dungeonDrops) {
			addUsedIn(d.itemId, {
				kind: "aspect",
				id: `aspect:${asp.aspectItemId}:boss:${d.itemId}`,
				label,
				subtitle: `Aspect forge ×${d.amount}`,
				amount: d.amount,
				route,
			});
		}
	}

	for (const t of base.itemTransforms) {
		const route = `/items/${t.outputItemId}`;
		const label = itemName(t.outputItemId);
		addUsedIn(t.inputItemId, {
			kind: "transform",
			id: `transform:${t.inputItemId}:${t.outputItemId}`,
			label,
			subtitle: `Transform → ×${t.outputAmount}`,
			route,
		});
		for (const c of t.costItems) {
			if (c.itemId !== t.inputItemId) {
				addUsedIn(c.itemId, {
					kind: "transform",
					id: `transform:${t.inputItemId}:${t.outputItemId}:${c.itemId}`,
					label,
					subtitle: `Transform material ×${c.amount}`,
					amount: c.amount,
					route,
				});
			}
		}
	}

	for (const sp of base.spirits) {
		for (const c of sp.itemCosts) {
			addUsedIn(c.itemId, {
				kind: "spirit",
				id: `spirit:${sp.id}:${c.itemId}`,
				label: sp.name,
				subtitle: `Spirit slotting ×${c.amount}`,
				amount: c.amount,
				route: `/skills?skill=${SKILL_IDS.SUMMONING}`,
			});
		}
	}

	for (const loc of base.locations) {
		if (loc.mysteriousArtifactId) {
			const targets = [...(loc.curioId ? [loc.curioId] : []), ...loc.uniqueArtifactPool];
			for (const t of targets) {
				addUsedIn(loc.mysteriousArtifactId, {
					kind: "appraisal_identify",
					id: `identify:${loc.mysteriousArtifactId}:${t}`,
					label: itemName(t),
					subtitle: `Appraisal identify · Lv ${loc.artifactLevel ?? 1}`,
					route: `/items/${t}`,
				});
			}
		}
		const tribute = loc.diplomacyTribute;
		if (tribute) {
			if (tribute.itemId !== ITEM_IDS.GOLD_SENTINEL) {
				addUsedIn(tribute.itemId, {
					kind: "diplomacy",
					id: `diplomacy:${loc.id}:primary:${tribute.itemId}`,
					label: loc.name,
					subtitle: `Diplomacy tribute ×${tribute.amount}`,
					amount: tribute.amount,
					route: `/skills?skill=${SKILL_IDS.DIPLOMACY}`,
				});
			}
			const extra = tribute.additionalItem;
			if (extra) {
				addUsedIn(extra.itemId, {
					kind: "diplomacy",
					id: `diplomacy:${loc.id}:${extra.itemId}`,
					label: loc.name,
					subtitle: `Diplomacy tribute ×${extra.amount}`,
					amount: extra.amount,
					route: `/skills?skill=${SKILL_IDS.DIPLOMACY}`,
				});
			}
		}
	}

	return usedInByItemId;
}

function defineLazy<T extends object, K extends keyof T>(
	target: T,
	key: K,
	compute: () => T[K],
): void {
	let initialized = false;
	let value: T[K];
	Object.defineProperty(target, key, {
		enumerable: true,
		configurable: true,
		get() {
			if (!initialized) {
				value = compute();
				initialized = true;
			}
			return value;
		},
	});
}

export function getCatalog(): Catalog {
	if (cached) return cached;
	// Bundled static catalog JSON is strictly validated against CatalogDataSchema in schemas.test.ts
	// and verified by scripts/extract-catalog.mjs --check; skip runtime Zod validation on every boot.
	const base = raw as unknown as CatalogData;
	const skills = sortSkillsByProgression(base.skills);

	const catalog = {
		...base,
		skills,
	} as Catalog;

	defineLazy(catalog, "skillById", () => indexBy(skills, (s) => s.id));
	defineLazy(catalog, "itemById", () => indexBy(base.items, (i) => i.id));
	defineLazy(catalog, "locationById", () => indexBy(base.locations, (l) => l.id));
	defineLazy(catalog, "actionById", () => indexBy(base.actions, (a) => a.id));
	defineLazy(catalog, "actionsBySkillId", () => {
		const map = new Map<number, ActionDef[]>(base.skills.map((s) => [s.id, []]));
		for (const a of base.actions) map.get(a.skillId)?.push(a);
		for (const list of map.values()) {
			list.sort((a, b) => a.progressionLevel - b.progressionLevel || a.id - b.id);
		}
		return map;
	});
	defineLazy(catalog, "astralById", () => indexBy(base.astralWeb, (n) => n.id));
	defineLazy(catalog, "conceptUpgradeById", () =>
		indexBy(
			base.concepts.flatMap((c) => c.upgrades),
			(u) => u.id,
		),
	);
	defineLazy(catalog, "mercNodeById", () => indexBy(base.mercantileTree, (n) => n.id));
	defineLazy(catalog, "guildItemById", () => indexBy(base.guildShop, (g) => g.id));
	defineLazy(catalog, "wizardById", () => indexBy(base.wizards, (w) => w.id));
	defineLazy(catalog, "wizardSpellById", () => indexBy(base.wizardSpells, (s) => s.id));
	defineLazy(catalog, "spiritById", () => indexBy(base.spirits, (s) => s.id));
	defineLazy(catalog, "worldById", () => indexBy(base.alteredWorlds, (w) => w.id));
	defineLazy(catalog, "cauldronBuffByElement", () =>
		indexBy(base.cauldronBuffs, (b) => b.element),
	);
	defineLazy(catalog, "aspectByItemId", () => indexBy(base.aspects, (a) => a.aspectItemId));
	defineLazy(catalog, "sigilByItemId", () => indexBy(base.sigilPassives, (s) => s.itemId));
	defineLazy(catalog, "elixirById", () => indexBy(base.elixirs, (e) => e.id));
	defineLazy(catalog, "potionById", () => indexBy(base.potions, (p) => p.id));
	defineLazy(catalog, "tonicById", () => indexBy(base.tonics, (t) => t.id));
	defineLazy(catalog, "tomeByItemId", () => indexBy(base.tomes, (t) => t.itemId));
	defineLazy(catalog, "usedInByItemId", () =>
		buildUsedInIndex(base, catalog.skillById, catalog.itemById),
	);

	cached = catalog;
	return cached;
}
