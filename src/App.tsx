import { createRouter, defineRoute, defineRoutes } from "@solidjs/router";
import { lazy, Loading } from "solid-js";
import { AppShell } from "./components/AppShell";
import { loadCatalogRuntime } from "./domain/catalogLoader";
import { SessionProvider } from "./state/sessionContext";
import { OverviewView } from "./views/OverviewView";

const loadSkillsView = () =>
	Promise.all([import("./views/SkillsView"), loadCatalogRuntime()]).then(([m]) => m);
const loadItemsView = () =>
	Promise.all([import("./views/ItemsView"), loadCatalogRuntime()]).then(([m]) => m);
const loadItemDetailView = () =>
	Promise.all([import("./views/ItemDetailView"), loadCatalogRuntime()]).then(([m]) => m);
const loadLocationsView = () =>
	Promise.all([import("./views/LocationsView"), loadCatalogRuntime()]).then(([m]) => m);

const SkillsView = lazy(loadSkillsView, { export: "SkillsView" });
const ItemsView = lazy(loadItemsView, { export: "ItemsView" });
const ItemDetailView = lazy(loadItemDetailView, { export: "ItemDetailView" });
const LocationsView = lazy(loadLocationsView, { export: "LocationsView" });

export function preloadRoute(href: string): void {
	if (href.startsWith("/skills")) void loadSkillsView();
	else if (href.startsWith("/items")) void loadItemsView();
	else if (href.startsWith("/locations")) void loadLocationsView();
}

const routes = defineRoutes([
	defineRoute({ path: "/", component: OverviewView }),
	defineRoute({ path: "/skills", component: SkillsView }),
	defineRoute({ path: "/items", component: ItemsView }),
	defineRoute({ path: "/items/:id", component: ItemDetailView }),
	defineRoute({ path: "/locations", component: LocationsView }),
]);

const Router = createRouter({ routes });

export function App() {
	return (
		<SessionProvider>
			<Router>
				{(props) => (
					<AppShell onPrefetchRoute={preloadRoute}>
						<Loading
							fallback={
								<div class="py-12 text-center text-xs text-slate-400">
									Loading view...
								</div>
							}
						>
							{props.children}
						</Loading>
					</AppShell>
				)}
			</Router>
		</SessionProvider>
	);
}
