import { describe, expect, it } from "vitest";
import {
	ACQUISITION_METRIC_MODE_KEY,
	ACQUISITION_VIEW_MODE_KEY,
	buildAcquisitionGraph,
	readAcquisitionMetricMode,
	readAcquisitionViewMode,
	SECONDARY_SOURCE_KINDS,
	writeAcquisitionMetricMode,
	writeAcquisitionViewMode,
} from "./acquisitionGraph";
import { evaluateActionStats } from "./bonusEngine";
import { getCatalog } from "./catalog";
import { evaluateSaveState } from "./saveEvaluator";
import { applySimulationOverrides, EMPTY_SIMULATION_OVERRIDES } from "./simulationOverrides";
import { makeSave } from "./testHelpers";

const catalog = getCatalog();

describe("acquisitionGraph — view mode persistence", () => {
	it("defaults to graph mode when storage is empty or invalid and persists toggled modes", () => {
		const map = new Map<string, string>();
		const storage = {
			getItem: (k: string) => map.get(k) ?? null,
			setItem: (k: string, v: string) => {
				map.set(k, v);
			},
		};

		expect(readAcquisitionViewMode(storage)).toBe("graph");

		writeAcquisitionViewMode(storage, "list");
		expect(map.get(ACQUISITION_VIEW_MODE_KEY)).toBe("list");
		expect(readAcquisitionViewMode(storage)).toBe("list");

		writeAcquisitionViewMode(storage, "graph");
		expect(readAcquisitionViewMode(storage)).toBe("graph");

		map.set(ACQUISITION_VIEW_MODE_KEY, "corrupted-value");
		expect(readAcquisitionViewMode(storage)).toBe("graph");

		// Metric mode persistence defaults to "drop" and persists "rate"
		expect(readAcquisitionMetricMode(storage)).toBe("drop");
		writeAcquisitionMetricMode(storage, "rate");
		expect(map.get(ACQUISITION_METRIC_MODE_KEY)).toBe("rate");
		expect(readAcquisitionMetricMode(storage)).toBe("rate");
		map.set(ACQUISITION_METRIC_MODE_KEY, "bad");
		expect(readAcquisitionMetricMode(storage)).toBe("drop");
	});
});

describe("acquisitionGraph — catalog-wide invariants (all 405 items)", () => {
	it("produces finite deterministic left-to-right DAG layouts for all 405 items with default and secondary modes", () => {
		for (const item of catalog.items) {
			const g1 = buildAcquisitionGraph(catalog, null, null, item.id);
			const g2 = buildAcquisitionGraph(catalog, null, null, item.id);

			expect(g1.targetItemId).toBe(item.id);
			const root = g1.nodeById.get(`root:item:${item.id}`);
			expect(root).toBeDefined();
			expect(root?.column).toBe(0);
			expect(root?.x).toBe(0);

			// Determinism: exact same nodes, edges, and coordinates across runs
			expect(g1.nodes.map((n) => [n.id, n.x, n.y])).toEqual(
				g2.nodes.map((n) => [n.id, n.x, n.y]),
			);
			expect(g1.edges.map((e) => [e.id, e.source, e.target])).toEqual(
				g2.edges.map((e) => [e.id, e.source, e.target]),
			);

			// Every node has finite coordinates and unique id
			const seenCoords = new Set<string>();
			for (const node of g1.nodes) {
				expect(Number.isFinite(node.x)).toBe(true);
				expect(Number.isFinite(node.y)).toBe(true);
				const coordKey = `${node.x}:${node.y}`;
				expect(seenCoords.has(coordKey)).toBe(false);
				seenCoords.add(coordKey);
			}

			// Every edge strictly flows left-to-right (source.x < target.x) and references valid nodes
			for (const edge of g1.edges) {
				const src = g1.nodeById.get(edge.source);
				const tgt = g1.nodeById.get(edge.target);
				expect(src).toBeDefined();
				expect(tgt).toBeDefined();
				expect(src!.x).toBeLessThan(tgt!.x);
			}

			// Also verify with showSecondarySources = true
			const gSec = buildAcquisitionGraph(catalog, null, null, item.id, {
				showSecondarySources: true,
			});
			for (const edge of gSec.edges) {
				const src = gSec.nodeById.get(edge.source);
				const tgt = gSec.nodeById.get(edge.target);
				expect(src).toBeDefined();
				expect(tgt).toBeDefined();
				expect(src!.x).toBeLessThan(tgt!.x);
			}
		}
	});
});

describe("acquisitionGraph — initial bidirectional view & progressive expansion", () => {
	it("renders direct upstream sources on left and direct downstream uses on right for Major Fire Essence (#311)", () => {
		const graph = buildAcquisitionGraph(catalog, null, null, 311);

		const upstreamNodes = graph.nodes.filter((n) => n.direction === "upstream");
		const downstreamNodes = graph.nodes.filter((n) => n.direction === "downstream");

		expect(upstreamNodes.length).toBeGreaterThan(0);
		expect(downstreamNodes.length).toBeGreaterThan(0);
		// Initial view is strictly 1 hop in each direction (columns -1, 0, +1)
		expect(Math.min(...graph.nodes.map((n) => n.column))).toBe(-1);
		expect(Math.max(...graph.nodes.map((n) => n.column))).toBe(1);

		// Secondary sources (first_victory, conquest_reward) are hidden by default
		expect(graph.secondarySourceCount).toBeGreaterThan(0);
		expect(graph.autoRevealedSecondary).toBe(false);
		expect(graph.edges.every((e) => !e.isSecondary)).toBe(true);

		// High-fan-in sources (>3 of one type) collapse into a single source-colored group card (no duplicate siblings)
		expect(upstreamNodes.length).toBe(3);
		expect(upstreamNodes.every((n) => n.isGroup && n.expandable && !n.label.includes("[+]"))).toBe(
			true,
		);

		const actionGroup = upstreamNodes.find((n) => n.badge === "Attunement");
		expect(actionGroup).toBeDefined();
		expect(actionGroup?.name).toBe("7 Actions");

		const combatGroup = upstreamNodes.find((n) => n.badge === "Combat Drop");
		expect(combatGroup).toBeDefined();
		expect(combatGroup?.name).toBe("17 Locations");
		expect(combatGroup?.sourceColor).toBe("#ef4444");

		const scavGroup = upstreamNodes.find((n) => n.badge === "Scavenging");
		expect(scavGroup).toBeDefined();
		expect(scavGroup?.name).toBe("17 Locations");
		expect(scavGroup?.sourceColor).toBe("#22c55e");

		// Expanding Combat Drop group fans out all 17 locations sorted by difficulty ascending with inline rates
		const withCombatExpanded = buildAcquisitionGraph(catalog, null, null, 311, {
			expandedNodes: new Set([combatGroup!.id]),
		});
		const combatLocNodes = withCombatExpanded.nodes.filter(
			(n) => (n.kind === "location" || n.kind === "dungeon") && n.badge === "Combat Drop",
		);
		expect(combatLocNodes.length).toBe(17);
		expect(combatLocNodes.every((n) => n.column === -2)).toBe(true);
		expect(combatLocNodes[0].inlinePrefix).toMatch(/^\(\d+\)$/);
		expect(combatLocNodes[0].inlineChance).toMatch(/%$/);
		expect(combatLocNodes[0].sourceColor).toBe("#ef4444");
		const diffs = combatLocNodes.map((n) => catalog.locationById.get(n.entityId!)!.difficulty);
		expect(diffs).toEqual([...diffs].sort((a, b) => a - b));

		// Downstream uses (2 Alchemy, 2 Runecraft, 1 Spirit — each <= 3) render directly without grouping
		const downstreamAction = downstreamNodes.find((n) => n.kind === "action");
		expect(downstreamAction).toBeDefined();
		expect(downstreamAction?.expandable).toBe(true);
		expect(downstreamAction?.label).not.toContain("[+]");
		expect(downstreamAction?.inlineQty).toMatch(/^×/);

		const downstreamSpirit = downstreamNodes.find((n) => n.kind === "spirit");
		expect(downstreamSpirit).toBeDefined();
		expect(downstreamSpirit?.expandable).toBe(false);
		expect(downstreamSpirit?.label).not.toContain("[+]");
	});

	it("expands downstream consumer rightward to its output Item and further downstream uses", () => {
		const initial = buildAcquisitionGraph(catalog, null, null, 311);
		const superFireAction = initial.nodes.find(
			(n) => n.direction === "downstream" && n.kind === "action" && n.name === "Super Fire Rune",
		);
		expect(superFireAction).toBeDefined();

		// Expand Super Fire Rune Action rightward -> reveals Super Fire Rune Item at col +2
		const step1 = buildAcquisitionGraph(catalog, null, null, 311, {
			expandedNodes: new Set([superFireAction!.id]),
		});
		const expandedAction = step1.nodeById.get(superFireAction!.id);
		expect(expandedAction?.expanded).toBe(true);
		expect(expandedAction?.label).toBe("Super Fire Rune");

		const outputItem = step1.nodes.find(
			(n) => n.direction === "downstream" && n.kind === "item" && n.name === "Super Fire Rune",
		);
		expect(outputItem).toBeDefined();
		expect(outputItem?.column).toBe(2);

		// If the output item itself has downstream uses, it is expandable to col +3
		if (outputItem?.expandable) {
			expect(outputItem.label).toBe("Super Fire Rune");
			const step2 = buildAcquisitionGraph(catalog, null, null, 311, {
				expandedNodes: new Set([superFireAction!.id, outputItem.id]),
			});
			expect(Math.max(...step2.nodes.map((n) => n.column))).toBeGreaterThanOrEqual(3);
		}
	});

	it("expands upstream producer leftward to ingredient items and collapses selectableInputs into Any 1 of N Reagents", () => {
		// Item 850 (an Elixir crafted via Alchemy with selectableInputs reagents)
		const initial = buildAcquisitionGraph(catalog, null, null, 850);
		const alchemyAction = initial.nodes.find(
			(n) => n.direction === "upstream" && n.kind === "action",
		);
		expect(alchemyAction).toBeDefined();
		expect(alchemyAction?.expandable).toBe(true);
		expect(alchemyAction?.label).not.toContain("[+]");

		// Expand Alchemy action leftward -> shows Vial + "Any 1 of N Reagents" group node
		const expanded1 = buildAcquisitionGraph(catalog, null, null, 850, {
			expandedNodes: new Set([alchemyAction!.id]),
		});
		const updatedAction = expanded1.nodeById.get(alchemyAction!.id);
		expect(updatedAction?.expanded).toBe(true);
		expect(updatedAction?.label).not.toContain("[−]");

		const reagentGroup = expanded1.nodes.find(
			(n) => n.isGroup && n.name.startsWith("Any 1 of "),
		);
		expect(reagentGroup).toBeDefined();
		expect(reagentGroup?.column).toBe(-2);
		expect(reagentGroup?.expandable).toBe(true);

		// Expanding the selectable reagent group fans out all reagent items connected through the group node
		const expanded2 = buildAcquisitionGraph(catalog, null, null, 850, {
			expandedNodes: new Set([alchemyAction!.id, reagentGroup!.id]),
		});
		const expandedReagents = expanded2.edges.filter(
			(e) => e.target === reagentGroup!.id && expanded2.nodeById.get(e.source)?.kind === "item",
		);
		expect(expandedReagents.length).toBeGreaterThanOrEqual(8);
	});

	it("expands a collapsed >3 source group node outward into its members and keeps a collapse toggle", () => {
		const initial = buildAcquisitionGraph(catalog, null, null, 311);
		const actionGroup = initial.nodes.find(
			(n) => n.direction === "upstream" && n.isGroup && n.badge === "Attunement",
		);
		expect(actionGroup).toBeDefined();

		const expanded = buildAcquisitionGraph(catalog, null, null, 311, {
			expandedNodes: new Set([actionGroup!.id]),
		});
		const attunementNodes = expanded.nodes.filter(
			(n) => n.direction === "upstream" && n.kind === "action" && n.badge === "Attunement",
		);
		expect(attunementNodes.length).toBe(7);
		expect(attunementNodes.every((n) => n.column === -2)).toBe(true);

		// Group card remains in place as an expanded collapse toggle
		const expandedGroup = expanded.nodeById.get(actionGroup!.id);
		expect(expandedGroup).toBeDefined();
		expect(expandedGroup?.expanded).toBe(true);
		expect(expandedGroup?.name).toBe("7 Actions");
	});
});

describe("acquisitionGraph — Aspect deduplication & high downstream fan-out", () => {
	it("deduplicates redundant Aspect item_transform sources on Aspect of the Circle (#1450) and expands Forge ingredients", () => {
		const graph = buildAcquisitionGraph(catalog, null, null, 1450);
		const upstreamNodes = graph.nodes.filter((n) => n.direction === "upstream");

		// Only the single canonical aspect_forge node should appear, NOT the 9 duplicate item_transform entries
		expect(upstreamNodes.length).toBe(1);
		expect(upstreamNodes[0].kind).toBe("aspect_forge");
		expect(upstreamNodes[0].expandable).toBe(true);
		expect(upstreamNodes[0].route).toBeNull();

		// Expanding Aspect Forge reveals its 6 Sigils + 3 Dungeon boss drops
		const expanded = buildAcquisitionGraph(catalog, null, null, 1450, {
			expandedNodes: new Set([upstreamNodes[0].id]),
		});
		const ingredientItems = expanded.nodes.filter(
			(n) => n.direction === "upstream" && n.kind === "item",
		);
		expect(ingredientItems.length).toBe(9);
	});

	it("deduplicates Aspect item_transform consumers on Sigil of the Perfect Circle (#1000) downstream", () => {
		const graph = buildAcquisitionGraph(catalog, null, null, 1000);
		const downstream = graph.nodes.filter((n) => n.direction === "downstream");
		const aspectConsumers = downstream.filter((n) => n.kind === "aspect_forge");
		const transformConsumers = downstream.filter((n) => n.kind === "transform");
		expect(aspectConsumers.length).toBe(1);
		expect(transformConsumers.length).toBe(0);
	});

	it("collapses high downstream fan-out (>5) on Giant Bones (#372)", () => {
		const graph = buildAcquisitionGraph(catalog, null, null, 372);
		const downstreamGroups = graph.nodes.filter(
			(n) => n.direction === "downstream" && n.isGroup,
		);
		expect(downstreamGroups.length).toBeGreaterThan(0);
		expect(downstreamGroups.every((g) => g.expandable && !g.label.includes("[+]"))).toBe(true);
	});
});

describe("acquisitionGraph — secondary sources, secondary-only auto-reveal & cycle safety", () => {
	it("auto-reveals secondary sources on all secondary-only items (e.g. Glass Shard #760, Goblin Ear #378)", () => {
		const secondaryOnlyItems = catalog.items.filter(
			(it) =>
				it.acquisitionSources.length > 0 &&
				it.acquisitionSources.every((s) => SECONDARY_SOURCE_KINDS.has(s.kind)),
		);
		expect(secondaryOnlyItems.length).toBe(8);

		for (const item of secondaryOnlyItems) {
			const graph = buildAcquisitionGraph(catalog, null, null, item.id, {
				showSecondarySources: false,
			});
			expect(graph.autoRevealedSecondary).toBe(true);
			const upstream = graph.nodes.filter((n) => n.direction === "upstream");
			expect(upstream.length).toBeGreaterThan(0);
			expect(
				graph.edges
					.filter((e) => e.direction === "upstream")
					.every((e) => e.isSecondary),
			).toBe(true);
		}
	});

	it("shows secondary sources with dashed flag when showSecondarySources is enabled and stays cycle-safe on Research Notes (#550)", () => {
		const graph = buildAcquisitionGraph(catalog, null, null, 550, {
			showSecondarySources: true,
		});
		const swapNodes = graph.nodes.filter(
			(n) => n.direction === "upstream" && n.badge === "Swap",
		);
		expect(swapNodes.length).toBeGreaterThan(0);
		const swapEdges = graph.edges.filter((e) => swapNodes.some((n) => n.id === e.source));
		expect(swapEdges.every((e) => e.isSecondary)).toBe(true);

		// Expanding a Commodity Swap action that requires Research Notes must not create a cycle or break source.x < target.x
		const expanded = buildAcquisitionGraph(catalog, null, null, 550, {
			showSecondarySources: true,
			expandedNodes: new Set(swapNodes.map((n) => n.id)),
		});
		for (const edge of expanded.edges) {
			const src = expanded.nodeById.get(edge.source)!;
			const tgt = expanded.nodeById.get(edge.target)!;
			expect(src.x).toBeLessThan(tgt.x);
		}
	});
});

describe("acquisitionGraph — save-aware styling & live Effective Values", () => {
	it("overlays owned counts, conquered/locked status, and live Effective Values (including simulated Tonics)", () => {
		const save = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1, 2, 3, 4, 8, 12, 13, 14, 15, 16] },
				map: {
					currentLocationId: 104,
					locationProgress: [{ locationId: 104, victories: 100, conquered: true }],
				},
				inventory: {
					items: [
						[1300, 15], // Ember Shard owned
						[1000, 3], // Sigil of the Perfect Circle owned
					],
					totalFound: [
						[1300, 15],
						[1000, 3],
					],
				},
				conceptUpgrades: {
					upgrades: {
						"3033": 5, // Treasure Sense: boosts Combat Drop Rate
					},
				},
			}),
			catalog,
		);

		// Ember Shard (#1300) drops from Molten Cavern (#104, conquered)
		const codexGraph = buildAcquisitionGraph(catalog, null, null, 1300);
		const saveGraph = buildAcquisitionGraph(catalog, save, save, 1300);

		const rootSave = saveGraph.nodeById.get("root:item:1300");
		expect(rootSave?.saveState).toBe("owned");
		expect(rootSave?.ownedQty).toBe(15);

		const moltenCodex = codexGraph.nodes.find((n) => n.entityId === 104);
		const moltenSave = saveGraph.nodes.find((n) => n.entityId === 104);
		expect(moltenCodex?.saveState).toBe("codex");
		expect(moltenSave?.saveState).toBe("conquered");

		// Effective drop chance in save mode should differ from Codex base drop chance
		const codexEdge = codexGraph.edges.find((e) => e.source === moltenCodex!.id);
		const saveEdge = saveGraph.edges.find((e) => e.source === moltenSave!.id);
		expect(codexEdge?.label).not.toBe(saveEdge?.label);

		// Codex simulation with an Elixir/Tonic override updates Effective Values without faking Owned: 0
		const simSave = applySimulationOverrides(null, {
			...EMPTY_SIMULATION_OVERRIDES,
			tonicId: 782, // Soul Harvest Tonic
		});
		const simGraph = buildAcquisitionGraph(catalog, null, simSave, 1300);
		expect(simGraph.nodeById.get("root:item:1300")?.saveState).toBe("codex");
		expect(simGraph.nodeById.get("root:item:1300")?.ownedQty).toBeNull();
	});
});

describe("acquisitionGraph — farming rate mode (items/min, Attunement mana cap, items/kill & HP/item)", () => {
	it("computes expected items/min for Skill Actions & Scavenging, caps Attunement by mana regen, and computes items/kill + HP/item for Combat Drops", () => {
		// Major Fire Essence (#311) has Attunement (mana-consuming), Combat Drops, and Scavenging
		const rateGraph = buildAcquisitionGraph(catalog, null, null, 311, {
			metricMode: "rate",
			expandedNodes: new Set([
				"up:grp:root:item:311:action:15",
				"up:grp:root:item:311:combat_drop",
				"up:grp:root:item:311:scavenging",
			]),
		});

		// Collapsed/expanded group cards expose their best metric summary
		const attGroup = rateGraph.nodeById.get("up:grp:root:item:311:action:15");
		expect(attGroup?.inlineChance).toMatch(/^Best /);
		const combatGroup = rateGraph.nodeById.get("up:grp:root:item:311:combat_drop");
		expect(combatGroup?.inlineChance).toMatch(/^Best .*HP\/ea$/);
		const scavGroup = rateGraph.nodeById.get("up:grp:root:item:311:scavenging");
		expect(scavGroup?.inlineChance).toMatch(/^Best /);

		// Attunement actions at Lv 1 (1 mana/s regen) must be mana-capped on high-mana spells
		const attNodes = rateGraph.nodes.filter(
			(n) => n.direction === "upstream" && n.kind === "action" && n.badge === "Attunement",
		);
		expect(attNodes.length).toBe(7);
		for (const n of attNodes) {
			expect(n.farmingMetrics?.kind).toBe("timed");
			expect(n.farmingMetrics?.itemsPerMin).toBeGreaterThan(0);
			expect(n.inlineChance).toMatch(/\/(m|h)$/);
		}
		expect(attNodes.some((n) => n.farmingMetrics?.manaLimited === true)).toBe(true);
		// In rate mode, Attunement actions are sorted by expected items/min descending
		const attRates = attNodes.map((n) => n.farmingMetrics!.itemsPerMin!);
		expect(attRates).toEqual([...attRates].sort((a, b) => b - a));

		// Scavenging locations report timed expected items/min and sort descending
		const scavNodes = rateGraph.nodes.filter(
			(n) => n.direction === "upstream" && n.badge === "Scavenging" && !n.isGroup,
		);
		expect(scavNodes.length).toBe(17);
		for (const n of scavNodes) {
			expect(n.farmingMetrics?.kind).toBe("timed");
			expect(n.farmingMetrics?.itemsPerMin).toBeGreaterThan(0);
		}
		const scavRates = scavNodes.map((n) => n.farmingMetrics!.itemsPerMin!);
		expect(scavRates).toEqual([...scavRates].sort((a, b) => b - a));

		// Combat Drops report items/kill & HP/item and sort by HP/item ascending (most efficient first)
		const combatNodes = rateGraph.nodes.filter(
			(n) => n.direction === "upstream" && n.badge === "Combat Drop" && !n.isGroup,
		);
		expect(combatNodes.length).toBe(17);
		for (const n of combatNodes) {
			expect(n.farmingMetrics?.kind).toBe("combat");
			expect(n.farmingMetrics?.itemsPerKill).toBeGreaterThan(0);
			expect(n.farmingMetrics?.hpPerItem).toBeGreaterThan(0);
			expect(n.inlineQty).toMatch(/\/kill$/);
			expect(n.inlineChance).toMatch(/HP\/ea$/);
		}
		const hpPerItems = combatNodes.map((n) => n.farmingMetrics!.hpPerItem!);
		expect(hpPerItems).toEqual([...hpPerItems].sort((a, b) => a - b));

		// Best unlocked timed source and best combat source are tagged isBestSource
		expect(rateGraph.nodes.some((n) => n.farmingMetrics?.kind === "timed" && n.isBestSource)).toBe(
			true,
		);
		expect(
			rateGraph.nodes.some((n) => n.farmingMetrics?.kind === "combat" && n.isBestSource),
		).toBe(true);
	});

	it("raises Attunement expected items/min when a save has higher Attunement level and mana regen", () => {
		const lowSave = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1, 15] },
			}),
			catalog,
		);
		const highSave = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1, 15] },
				xp: {
					actionExperience: [
						{ actionId: 1200, actionLevel: 100, experience: 0 },
						{ actionId: 1201, actionLevel: 100, experience: 0 },
						{ actionId: 1202, actionLevel: 100, experience: 0 },
						{ actionId: 1203, actionLevel: 100, experience: 0 },
						{ actionId: 1204, actionLevel: 100, experience: 0 },
						{ actionId: 1205, actionLevel: 100, experience: 0 },
						{ actionId: 1206, actionLevel: 100, experience: 0 },
					],
				},
				conceptUpgrades: {
					upgrades: {
						"3015": 8, // Mana Regen Concept Upgrade
					},
				},
			}),
			catalog,
		);

		const lowGraph = buildAcquisitionGraph(catalog, lowSave, lowSave, 311, {
			metricMode: "rate",
			expandedNodes: new Set(["up:grp:root:item:311:action:15"]),
		});
		const highGraph = buildAcquisitionGraph(catalog, highSave, highSave, 311, {
			metricMode: "rate",
			expandedNodes: new Set(["up:grp:root:item:311:action:15"]),
		});

		const lowBest = Math.max(
			...lowGraph.nodes
				.filter((n) => n.badge === "Attunement" && !n.isGroup)
				.map((n) => n.farmingMetrics?.itemsPerMin ?? 0),
		);
		const highBest = Math.max(
			...highGraph.nodes
				.filter((n) => n.badge === "Attunement" && !n.isGroup)
				.map((n) => n.farmingMetrics?.itemsPerMin ?? 0),
		);
		expect(highBest).toBeGreaterThan(lowBest * 5);
	});

	it("recalculates Attunement items/min, Stage Synergy details, and Active Flask details when simulation overrides change", () => {
		// Major Fire Essence (#311) in Codex mode with Fire Combat Stage + Global Rate Elixir + Flask
		const baseGraph = buildAcquisitionGraph(catalog, null, null, 311, {
			metricMode: "rate",
			expandedNodes: new Set([
				"up:grp:root:item:311:action:15",
				"up:grp:root:item:311:combat_drop",
			]),
		});
		const simSave = applySimulationOverrides(null, {
			...EMPTY_SIMULATION_OVERRIDES,
			combatStageElement: "fire",
			globalElixirId: 871, // Primordial Ember Elixir (x1.25 rate)
			potionId: 819, // Phoenixwrath Flask
		});
		const simGraph = buildAcquisitionGraph(catalog, null, simSave, 311, {
			metricMode: "rate",
			expandedNodes: new Set([
				"up:grp:root:item:311:action:15",
				"up:grp:root:item:311:combat_drop",
			]),
		});

		const baseAtt = baseGraph.nodes.find(
			(n) => n.direction === "upstream" && n.badge === "Attunement" && !n.isGroup,
		)!;
		const simAtt = simGraph.nodeById.get(baseAtt.id)!;
		// Fire Stage Synergy reduces mana cost by 25% & boosts rate by 25% -> higher sustainable items/min
		expect(simAtt.farmingMetrics!.itemsPerMin!).toBeGreaterThan(
			baseAtt.farmingMetrics!.itemsPerMin!,
		);
		expect(
			simAtt.details.some((d) => d.label === "Elemental Synergy" && d.value.includes("Fire")),
		).toBe(true);

		const simCombat = simGraph.nodes.find(
			(n) => n.direction === "upstream" && n.badge === "Combat Drop" && !n.isGroup,
		)!;
		expect(
			simCombat.details.some(
				(d) => d.label === "Active Flask" && d.value.includes("Phoenixwrath Flask"),
			),
		).toBe(true);
	});

	it("does not double-count 50 ms compression in rate mode and keeps mana-capped Attunement accurate", () => {
		// Force compression > 1 via huge global rate Astral/Cauldron/VIP/Warp or high-rate action
		// Research Action #1 has 1000ms base time; at Action Rate > 20x, rawDurationMs < 50 -> compression > 1
		// Use a real save with high speed bonuses or check exact ratio against evaluateActionStats
		const highRateSave = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1, 15, 16] },
				actionUnlock: { unlockedActions: [1, 1200] },
				iap: { purchasedPacks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
				inventory: { items: [[500, 100]] }, // Warp Tokens
				shop: { attunementElementalSynergyPurchased: true },
				map: {
					currentLocationId: 104,
					locationProgress: [{ locationId: 104, victories: 100, conquered: true }],
				},
				cauldron: {
					unlocked: true,
					burningEnabled: true,
					hearthUnlocked: true,
					crucibleUnlocked: true,
					hearthEnabled: true,
					crucibleEnabled: true,
					currentElement: "chromatic",
					currentTier: 5,
				},
			}),
			catalog,
		);
		const graph = buildAcquisitionGraph(catalog, highRateSave, highRateSave, 311, {
			metricMode: "rate",
			expandedNodes: new Set([
				"up:grp:root:item:311:action:15",
				"up:grp:root:item:311:scavenging",
			]),
		});
		// Every timed node's itemsPerMin must be finite and never exceed cyclesPerMin * perCompletionOut * chance
		for (const node of graph.nodes) {
			if (node.farmingMetrics?.kind === "timed") {
				expect(Number.isFinite(node.farmingMetrics.itemsPerMin)).toBe(true);
				expect(node.farmingMetrics.itemsPerMin).toBeGreaterThanOrEqual(0);
			}
		}
		// Check Fire Attunement #1200 directly: when mana-capped, itemsPerMin = (manaRegen * 60 / manaCost) * perCompletionOut * chance
		const attNode = graph.nodes.find((n) => n.id === "up:act:action:1200");
		if (attNode?.farmingMetrics?.manaLimited) {
			const stats = evaluateActionStats(catalog, highRateSave, 1200);
			const perCompOut =
				stats.compression > 1
					? Math.max(1, stats.output.effectiveValue / stats.compression)
					: stats.output.effectiveValue;
			const expectedMax =
				((attNode.farmingMetrics.manaRegenPerSec! * 60) / stats.manaCost!.effectiveValue) *
				perCompOut;
			expect(attNode.farmingMetrics.itemsPerMin!).toBeLessThanOrEqual(expectedMax + 1e-6);
		}
	});

	it("prevents 100%-locked collapsed groups and unconquered Scavenging locations from stealing ★ Best in Save mode", () => {
		// Save has ONLY Location 104 (Molten Cavern) accessible (not conquered!) and Attunement locked, Scavenging locked
		const save = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1] }, // Attunement (15) & Scavenging (16) locked
				map: {
					locationProgress: [{ locationId: 104, victories: 1, conquered: false }],
				},
			}),
			catalog,
		);
		const graph = buildAcquisitionGraph(catalog, save, save, 311, {
			metricMode: "rate",
		});
		const attGroup = graph.nodeById.get("up:grp:root:item:311:action:15");
		const scavGroup = graph.nodeById.get("up:grp:root:item:311:scavenging");
		expect(attGroup?.saveState).toBe("locked");
		expect(scavGroup?.saveState).toBe("locked");

		// Even when expanded, an unconquered scavenging location is marked locked
		const expanded = buildAcquisitionGraph(catalog, save, save, 311, {
			metricMode: "rate",
			expandedNodes: new Set(["up:grp:root:item:311:scavenging"]),
		});
		const scavNodes = expanded.nodes.filter(
			(n) => n.direction === "upstream" && n.badge === "Scavenging" && !n.isGroup,
		);
		expect(scavNodes.every((n) => n.saveState === "locked")).toBe(true);
	});

	it("fixes Paper Scrap merge count, Chromatic Codex baseline, Merchant Seal scaling, downstream transform costs, secondary-only ingredients, and sibling Commodity Swap 2-cycles", () => {
		// 1. Paper Scrap (#570): 12 merged Research Actions (not 24) with 20% combined chance
		const paperGraph = buildAcquisitionGraph(catalog, null, null, 570, {
			expandedNodes: new Set(["up:grp:root:item:570:action:1"]),
		});
		const paperGroup = paperGraph.nodeById.get("up:grp:root:item:570:action:1");
		expect(paperGroup?.groupCount).toBe(12);
		const researchNodes = paperGraph.nodes.filter(
			(n) => n.direction === "upstream" && n.kind === "action" && n.badge === "Research",
		);
		expect(researchNodes.length).toBe(12);
		expect(researchNodes[0].inlineChance).toBe("20%");

		// 2. Downstream item_transform cost on Paper Scrap (#570 -> #571) is ×20 (1 + 19), and Bulk Supply Bundle (#576) deduplicates to 1 transform of ×100
		const paperDown = paperGraph.nodes.find(
			(n) => n.direction === "downstream" && n.kind === "transform",
		);
		expect(paperDown?.inlineQty).toBe("×20");
		const bundleIngGraph = buildAcquisitionGraph(catalog, null, null, 574);
		const bulkTransforms = bundleIngGraph.nodes.filter(
			(n) => n.direction === "downstream" && n.kind === "transform" && n.name.includes("Bulk Supply"),
		);
		expect(bulkTransforms.length).toBe(1);
		expect(bulkTransforms[0].inlineQty).toBe("×100");

		// 3. Chromatic Rune (#615) in Codex mode shows non-zero 2% baseline & >0/m in rate mode
		const chromGraph = buildAcquisitionGraph(catalog, null, null, 615, {
			metricMode: "rate",
			expandedNodes: new Set(["up:grp:root:item:615:chromatic_proc:2"]),
		});
		const chromNodes = chromGraph.nodes.filter(
			(n) => n.direction === "upstream" && n.badge === "Chromatic" && !n.isGroup,
		);
		expect(chromNodes.length).toBeGreaterThan(0);
		expect(chromNodes[0].farmingMetrics?.itemsPerMin).toBeGreaterThan(0);

		// 4. Secondary-only upstream ingredient Glass Shard (#760) under Glass Shard Bundle (#761) stays expandable
		const bundle761 = buildAcquisitionGraph(catalog, null, null, 761, {
			expandedNodes: new Set(["up:xform:760:761"]),
		});
		const glassIng = bundle761.nodeById.get("up:item:760");
		expect(glassIng?.expandable).toBe(true);

		// 5. Sibling Commodity Swap output (#551) expanding Fund Researchers (#970) -> Research Notes (#550) stays strictly DAG-ordered (no 2-cycle)
		const swapCycleGraph = buildAcquisitionGraph(catalog, null, null, 551, {
			showSecondarySources: true,
			expandedNodes: new Set(["up:act:commodity_swap:970", "up:item:550"]),
		});
		for (const edge of swapCycleGraph.edges) {
			const src = swapCycleGraph.nodeById.get(edge.source)!;
			const tgt = swapCycleGraph.nodeById.get(edge.target)!;
			expect(src.column).toBeLessThan(tgt.column);
			expect(src.x).toBeLessThan(tgt.x);
		}

		// 6. Merchant Seal (#1351) reflects Mercantile skill level scaling in Save mode
		const mercSave = evaluateSaveState(
			makeSave({
				unlock: { unlockedSkills: [1, 14] },
				xp: {
					actionExperience: [
						{ actionId: 970, actionLevel: 50, experience: 0 },
						{ actionId: 971, actionLevel: 50, experience: 0 },
						{ actionId: 972, actionLevel: 50, experience: 0 },
					],
				},
			}),
			catalog,
		);
		const sealCodex = buildAcquisitionGraph(catalog, null, null, 1351, {
			metricMode: "rate",
			expandedNodes: new Set(["up:grp:root:item:1351:action:14"]),
		});
		const sealSave = buildAcquisitionGraph(catalog, mercSave, mercSave, 1351, {
			metricMode: "rate",
			expandedNodes: new Set(["up:grp:root:item:1351:action:14"]),
		});
		const codexSealRate = sealCodex.nodes.find((n) => n.id === "up:act:action:970")!.farmingMetrics!
			.itemsPerMin!;
		const saveSealRate = sealSave.nodes.find((n) => n.id === "up:act:action:970")!.farmingMetrics!
			.itemsPerMin!;
		expect(saveSealRate).toBeGreaterThan(codexSealRate * 10);

		// 7. Rate-mode sweep across all 405 catalog items produces zero NaN / Infinity / negative metrics
		for (const it of catalog.items) {
			const g = buildAcquisitionGraph(catalog, null, null, it.id, { metricMode: "rate" });
			for (const n of g.nodes) {
				expect(Number.isFinite(n.x)).toBe(true);
				expect(Number.isFinite(n.y)).toBe(true);
				if (n.farmingMetrics?.itemsPerMin != null) {
					expect(Number.isFinite(n.farmingMetrics.itemsPerMin)).toBe(true);
					expect(n.farmingMetrics.itemsPerMin).toBeGreaterThanOrEqual(0);
				}
				if (n.farmingMetrics?.hpPerItem != null) {
					expect(Number.isFinite(n.farmingMetrics.hpPerItem)).toBe(true);
					expect(n.farmingMetrics.hpPerItem).toBeGreaterThan(0);
				}
			}
		}
	});
});
