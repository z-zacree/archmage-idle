import { render } from "@solidjs/web";
import { App } from "./App";
import { loadCatalogRuntime } from "./domain/catalogLoader";
import { parsePersistedSession, STORAGE_KEY } from "./domain/sessionStorage";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("#root element missing");

function hasActivePersistedSave(): boolean {
	try {
		const raw = window.localStorage.getItem(STORAGE_KEY);
		if (!raw) return false;
		const persisted = parsePersistedSession(raw);
		return (
			persisted.activeSnapshotId !== null &&
			persisted.snapshots.some((s) => s.id === persisted.activeSnapshotId)
		);
	} catch {
		return false;
	}
}

if (hasActivePersistedSave()) {
	void loadCatalogRuntime().then(() => render(() => <App />, root));
} else {
	render(() => <App />, root);
}
