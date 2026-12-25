declare module "virtual:catalog-overview" {
	export interface CatalogOverviewSkill {
		id: number;
		name: string;
		color: string;
	}

	export interface CatalogOverview {
		version: string;
		visibleActionCount: number;
		totalMilestones: number;
		itemCount: number;
		locationCount: number;
		dungeonCount: number;
		skills: readonly CatalogOverviewSkill[];
	}

	export const catalogOverview: CatalogOverview;
}
