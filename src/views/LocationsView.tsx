import { getCatalog } from '../domain/catalog';

export function LocationsView() {
  const catalog = getCatalog();
  return (
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-[#0d1422]/90 p-4">
        <h1 class="font-display text-lg font-bold text-slate-100">Locations</h1>
        <p class="mt-1 text-xs text-slate-400">
          {catalog.locations.length} world hexes and {catalog.locations.filter((l) => l.isDungeon).length} Dungeons extracted in Catalog v{catalog.version}.
        </p>
      </div>
    </div>
  );
}
