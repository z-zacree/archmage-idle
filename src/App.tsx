import { createRouter, defineRoute, defineRoutes } from "@solidjs/router";
import { lazy, Loading } from "solid-js";
import { AppShell } from "./components/AppShell";
import { SessionProvider } from "./state/sessionContext";
import { OverviewView } from "./views/OverviewView";

const SkillsView = lazy(() => import("./views/SkillsView"), { export: "SkillsView" });
const ItemsView = lazy(() => import("./views/ItemsView"), { export: "ItemsView" });
const ItemDetailView = lazy(() => import("./views/ItemDetailView"), { export: "ItemDetailView" });
const LocationsView = lazy(() => import("./views/LocationsView"), { export: "LocationsView" });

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
					<AppShell>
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
