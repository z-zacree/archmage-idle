import raw from "../data/catalog-3.0.10.json";
import type {
	ActionDef,
	CatalogData,
	ItemDef,
	LocationDef,
	SkillDef,
	UsedInConsumer,
} from "./types";

export interface Catalog extends CatalogData {
	skillById: Map<number, SkillDef>;
	actionById: Map<number, ActionDef>;
	actionsBySkillId: Map<number, ActionDef[]>;
	itemById: Map<number, ItemDef>;
	locationById: Map<number, LocationDef>;
	/** Downstream consumers of each item (the "Used In" panel). */
	usedInByItemId: Map<number, UsedInConsumer[]>;
}

let cached: Catalog | null = null;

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

	while (queue.length > 0) {
		const next = queue.shift()!;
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

export function getCatalog(): Catalog {
	if (cached) return cached;
	const base = raw as unknown as CatalogData;
	const skills = sortSkillsByProgression(base.skills);

	const skillById = new Map(skills.map((s) => [s.id, s]));
	const itemById = new Map(base.items.map((i) => [i.id, i]));
	const locationById = new Map(base.locations.map((l) => [l.id, l]));
	const actionById = new Map(base.actions.map((a) => [a.id, a]));
	const actionsBySkillId = new Map<number, ActionDef[]>(base.skills.map((s) => [s.id, []]));
	for (const a of base.actions) actionsBySkillId.get(a.skillId)?.push(a);
	for (const list of actionsBySkillId.values()) {
		list.sort((a, b) => a.progressionLevel - b.progressionLevel || a.id - b.id);
	}

	const usedInByItemId = new Map<number, UsedInConsumer[]>();
	const addUsedIn = (itemId: number, c: UsedInConsumer) => {
		const list = usedInByItemId.get(itemId) ?? [];
		if (!list.some((x) => x.id === c.id)) list.push(c);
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
		for (const s of asp.sigils)
			addUsedIn(s.itemId, {
				kind: "aspect",
				id: `aspect:${asp.aspectItemId}:${s.itemId}`,
				label,
				subtitle: `Aspect forge ×${s.amount}`,
				amount: s.amount,
				route,
			});
		for (const d of asp.dungeonDrops)
			addUsedIn(d.itemId, {
				kind: "aspect",
				id: `aspect:${asp.aspectItemId}:boss:${d.itemId}`,
				label,
				subtitle: `Aspect forge ×${d.amount}`,
				amount: d.amount,
				route,
			});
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
			if (c.itemId !== t.inputItemId)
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
	for (const sp of base.spirits) {
		for (const c of sp.itemCosts) {
			addUsedIn(c.itemId, {
				kind: "spirit",
				id: `spirit:${sp.id}:${c.itemId}`,
				label: sp.name,
				subtitle: `Spirit slotting ×${c.amount}`,
				amount: c.amount,
				route: "/skills?skill=8",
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
		const extra = loc.diplomacyTribute?.additionalItem;
		if (extra) {
			addUsedIn(extra.itemId, {
				kind: "diplomacy",
				id: `diplomacy:${loc.id}:${extra.itemId}`,
				label: loc.name,
				subtitle: `Diplomacy tribute ×${extra.amount}`,
				amount: extra.amount,
				route: "/skills?skill=16",
			});
		}
	}

	cached = {
		...base,
		skills,
		skillById,
		actionById,
		actionsBySkillId,
		itemById,
		locationById,
		usedInByItemId,
	};
	return cached;
}
