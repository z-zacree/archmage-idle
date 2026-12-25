import type { Catalog } from "./catalog";
import type {
	CompanionSession,
	createCompanionSession,
	SaveDecodeError,
	SnapshotLimitError,
} from "./session";

export interface CatalogRuntime {
	catalog: Catalog;
	createCompanionSession: typeof createCompanionSession;
	SaveDecodeError: typeof SaveDecodeError;
	SnapshotLimitError: typeof SnapshotLimitError;
}

export type { CompanionSession };

let loadedRuntime: CatalogRuntime | null = null;
let pendingLoad: Promise<CatalogRuntime> | null = null;

export function getLoadedRuntime(): CatalogRuntime | null {
	return loadedRuntime;
}

export function loadCatalogRuntime(): Promise<CatalogRuntime> {
	if (loadedRuntime) return Promise.resolve(loadedRuntime);
	if (!pendingLoad) {
		pendingLoad = Promise.all([import("./catalog"), import("./session")]).then(
			([catalogMod, sessionMod]) => {
				loadedRuntime = {
					catalog: catalogMod.getCatalog(),
					createCompanionSession: sessionMod.createCompanionSession,
					SaveDecodeError: sessionMod.SaveDecodeError,
					SnapshotLimitError: sessionMod.SnapshotLimitError,
				};
				return loadedRuntime;
			},
		);
	}
	return pendingLoad;
}

export function preloadCatalogRuntime(): void {
	void loadCatalogRuntime();
}
