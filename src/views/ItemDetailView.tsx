import { useParams } from '@solidjs/router';
import { getCatalog } from '../domain/catalog';

export function ItemDetailView() {
  const params = useParams<{ id: string }>();
  const catalog = getCatalog();
  const item = () => catalog.itemById.get(Number(params.id));

  return (
    <div class="space-y-4">
      <div class="rounded-xl border border-slate-800 bg-[#0d1422]/90 p-4">
        <h1 class="font-display text-lg font-bold text-slate-100">
          {item()?.name ?? 'Item Not Found'}
        </h1>
      </div>
    </div>
  );
}
