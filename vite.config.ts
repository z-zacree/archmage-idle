import { readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";

const VIRTUAL_OVERVIEW_ID = "virtual:catalog-overview";
const RESOLVED_VIRTUAL_OVERVIEW_ID = "\0" + VIRTUAL_OVERVIEW_ID;

interface RawSkill {
	id: number;
	name: string;
	color: string;
	unlock?: { prerequisiteSkillId?: number | null } | null;
	milestones: unknown[];
}

interface RawCatalog {
	version: string;
	skills: RawSkill[];
	actions: { hiddenFromActionLists?: boolean }[];
	items: unknown[];
	locations: { isDungeon?: boolean }[];
}

function sortSkillsByProgression(skills: RawSkill[]): RawSkill[] {
	const byPrereq = new Map<number | null, RawSkill[]>();
	for (const skill of skills) {
		const prereq = skill.unlock?.prerequisiteSkillId ?? null;
		const bucket = byPrereq.get(prereq) ?? [];
		bucket.push(skill);
		byPrereq.set(prereq, bucket);
	}
	for (const bucket of byPrereq.values()) {
		bucket.sort((a, b) => a.id - b.id);
	}
	const ordered: RawSkill[] = [];
	const visited = new Set<number>();
	const queue: RawSkill[] = [...(byPrereq.get(null) ?? [])];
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

function catalogOverviewPlugin(): Plugin {
	const catalogFile = path.resolve(import.meta.dirname, "src/data/catalog-3.2.6.json");
	return {
		name: "catalog-overview-virtual",
		resolveId(id) {
			if (id === VIRTUAL_OVERVIEW_ID) return RESOLVED_VIRTUAL_OVERVIEW_ID;
			return null;
		},
		load(id) {
			if (id !== RESOLVED_VIRTUAL_OVERVIEW_ID) return null;
			this.addWatchFile(catalogFile);
			const raw = JSON.parse(readFileSync(catalogFile, "utf8")) as RawCatalog;
			const orderedSkills = sortSkillsByProgression(raw.skills);
			const overview = {
				version: raw.version,
				visibleActionCount: raw.actions.filter((a) => !a.hiddenFromActionLists).length,
				totalMilestones: raw.skills.reduce((sum, s) => sum + s.milestones.length, 0),
				itemCount: raw.items.length,
				locationCount: raw.locations.length,
				dungeonCount: raw.locations.filter((l) => l.isDungeon).length,
				skills: orderedSkills.map((s) => ({
					id: s.id,
					name: s.name,
					color: s.color,
				})),
			};
			return `export const catalogOverview = ${JSON.stringify(overview)};`;
		},
	};
}

export default defineConfig({
	plugins: [catalogOverviewPlugin(), tailwindcss(), solid()],
	server: { port: 5173, strictPort: true },
	json: { stringify: true },
	build: {
		target: "es2022",
		chunkSizeWarningLimit: 900,
		rolldownOptions: {
			output: {
				codeSplitting: {
					groups: [
						{ name: "catalog", test: /src[\\/]data[\\/]catalog-/ },
						{ name: "solid", test: /node_modules[\\/](solid-js|@solidjs[\\/])/ },
						{
							name: "kobalte",
							test: /node_modules[\\/](@kobalte|@floating-ui|@solid-primitives|@internationalized)/,
						},
					],
				},
			},
		},
	},
});
