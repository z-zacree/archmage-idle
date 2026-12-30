import { Popover } from "@kobalte/core/popover";
import { createMemo, createSignal, For, Show } from "solid-js";
import { IAP_PACK_IDS, VIP_RANK_IDS } from "../domain/ids";
import { useSession } from "../state/sessionContext";
import { Icon } from "./Icons";

interface VipRankMeta {
	tier: number;
	id: number;
	name: string;
	summary: string;
}

const VIP_RANK_META: readonly VipRankMeta[] = [
	{
		tier: 1,
		id: IAP_PACK_IDS.VIP_1,
		name: "Apprentice Patron",
		summary: "×1.10 Unlock Discount · +10% Epiphany · ×6 Field Research",
	},
	{
		tier: 2,
		id: IAP_PACK_IDS.VIP_2,
		name: "Adept Patron",
		summary: "×1.10 Sale Price · ×1.10 Bazaar Speed",
	},
	{
		tier: 3,
		id: IAP_PACK_IDS.VIP_3,
		name: "Mage Patron",
		summary: "×1.10 Output · ×1.10 Wizard XP",
	},
	{
		tier: 4,
		id: IAP_PACK_IDS.VIP_4,
		name: "Grandmage Patron",
		summary: "×1.10 Experience Gain · ×2 Rune Duration",
	},
	{
		tier: 5,
		id: IAP_PACK_IDS.VIP_5,
		name: "Archmage Patron",
		summary: "×1.10 Action Rate · Diplomacy Dist-3 (+5%)",
	},
];

interface IapPackMeta {
	id: number;
	name: string;
	effect: string;
}

const ACCOUNT_IAP_META: readonly IapPackMeta[] = [
	{
		id: IAP_PACK_IDS.AD_REMOVER,
		name: "Remove Ads + XP Boost",
		effect: "×1.50 Experience Gain",
	},
	{
		id: IAP_PACK_IDS.VIP_PLUS_1,
		name: "Animus Augment",
		effect: "×1.10 Animus XP & Output",
	},
	{
		id: IAP_PACK_IDS.VIP_PLUS_2,
		name: "VIP+ 1: Chromatic Crafting",
		effect: "Early & ×2 Chromatic Runes",
	},
	{
		id: IAP_PACK_IDS.VIP_PLUS_3,
		name: "VIP+ 3: Container Preservation",
		effect: "Preserve containers",
	},
	{
		id: IAP_PACK_IDS.VIP_PLUS_4,
		name: "VIP+ 4: Academy Rotation",
		effect: "Auto-rotate Academy",
	},
	{
		id: IAP_PACK_IDS.VIP_PLUS_5,
		name: "VIP+ 5: Early Spillover",
		effect: "Early Action XP Spillover",
	},
];

function computeHighestVipTier(packIds: ReadonlySet<number>): number {
	let highest = 0;
	for (let i = 0; i < VIP_RANK_IDS.length; i++) {
		if (packIds.has(VIP_RANK_IDS[i])) highest = i + 1;
	}
	return highest;
}

export function AccountPurchasesPanel(props: { testIdPrefix?: string }) {
	const session = useSession();
	const prefix = () => props.testIdPrefix ?? "account";

	const manualSet = createMemo(() => new Set<number>(session.accountPurchases()));
	const saveSet = createMemo(() => new Set<number>(session.savePurchasedPacks()));
	const effectiveSet = createMemo(() => {
		const merged = new Set<number>(saveSet());
		for (const id of manualSet()) merged.add(id);
		return merged;
	});

	const vipTier = createMemo(() => computeHighestVipTier(effectiveSet()));
	const activeVipRanks = createMemo(() =>
		VIP_RANK_META.filter((r) => effectiveSet().has(r.id)),
	);
	const hasManualSelection = () => session.accountPurchases().length > 0;

	return (
		<div class="space-y-3 text-xs text-slate-200">
			<div class="flex items-start justify-between gap-2">
				<p class="text-[11px] leading-relaxed text-slate-400">
					VIP 1–5 are account-level in Archmage Idle and omitted from exported saves.
					Selections are saved locally and applied to loaded Save Snapshots.
				</p>
				<Show when={hasManualSelection()}>
					<button
						type="button"
						data-testid={`${prefix()}-purchases-clear`}
						onClick={() => session.clearAccountPurchases()}
						class="shrink-0 cursor-pointer rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
					>
						Clear
					</button>
				</Show>
			</div>

			{/* VIP Rank 0..5 segmented selector */}
			<div class="space-y-1.5">
				<div class="flex items-center justify-between">
					<span class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
						VIP Rank (Cumulative)
					</span>
					<span
						data-testid={`${prefix()}-vip-tier-label`}
						class="font-mono text-[10px] text-amber-300 tabular-nums"
					>
						{vipTier() > 0 ? `VIP ${vipTier()}` : "None"}
					</span>
				</div>
				<div class="grid grid-cols-6 gap-1">
					<For each={[0, 1, 2, 3, 4, 5]}>
						{(tier) => {
							const active = () => vipTier() === tier;
							const included = () => tier > 0 && tier <= vipTier();
							return (
								<button
									type="button"
									data-testid={`${prefix()}-vip-tier-${tier}`}
									aria-pressed={active() ? "true" : "false"}
									onClick={() => session.setVipTier(tier)}
									class={[
										"cursor-pointer rounded-md border px-1.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition",
										active()
											? "border-amber-400/60 bg-amber-400/20 text-amber-200"
											: included()
												? "border-amber-400/25 bg-amber-400/8 text-amber-300/85 hover:border-amber-400/45"
												: "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200",
									]}
								>
									{tier === 0 ? "Off" : `V${tier}`}
								</button>
							);
						}}
					</For>
				</div>
				<Show when={activeVipRanks().length > 0}>
					<div class="space-y-0.5 rounded-md border border-amber-400/20 bg-amber-400/6 px-2 py-1.5 text-[10px] text-slate-300">
						<For each={activeVipRanks()}>
							{(rank) => (
								<div class="flex items-baseline gap-1.5">
									<span class="shrink-0 font-mono font-semibold text-amber-300">
										VIP {rank.tier}:
									</span>
									<span class="text-slate-300">{rank.summary}</span>
								</div>
							)}
						</For>
					</div>
				</Show>
			</div>

			{/* IAP & VIP+ Packs */}
			<div class="space-y-1.5 border-t border-slate-800/90 pt-2.5">
				<div class="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
					IAP &amp; VIP+ Packs
				</div>
				<div class="space-y-1">
					<For each={ACCOUNT_IAP_META}>
						{(pack) => {
							const inSave = () => saveSet().has(pack.id);
							const inManual = () => manualSet().has(pack.id);
							const active = () => inSave() || inManual();
							return (
								<button
									type="button"
									data-testid={`${prefix()}-pack-${pack.id}`}
									aria-pressed={active() ? "true" : "false"}
									disabled={inSave()}
									onClick={() => session.toggleAccountPurchase(pack.id)}
									class={[
										"flex w-full items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition",
										active()
											? "border-amber-400/40 bg-amber-400/10 text-slate-100"
											: "border-slate-800/80 bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900",
										inSave() ? "cursor-default" : "cursor-pointer",
									]}
								>
									<div class="min-w-0">
										<div class="flex items-center gap-1.5">
											<span class="truncate text-[11px] font-medium">
												{pack.name}
											</span>
											<Show when={inSave()}>
												<span class="shrink-0 rounded bg-emerald-500/20 px-1 py-0.25 text-[9px] font-semibold text-emerald-300">
													Save
												</span>
											</Show>
										</div>
										<div class="text-[10px] text-slate-400">{pack.effect}</div>
									</div>
									<span
										class={[
											"flex h-4 w-4 shrink-0 items-center justify-center rounded border",
											active()
												? "border-amber-400/60 bg-amber-400/20 text-amber-200"
												: "border-slate-700 bg-slate-950/70 text-transparent",
										]}
									>
										<Icon name="check" class="h-3 w-3" />
									</span>
								</button>
							);
						}}
					</For>
				</div>
			</div>

			<Show when={session.activeSave() === null}>
				<div class="rounded border border-slate-800 bg-slate-900/60 px-2 py-1.5 text-[10px] text-slate-400">
					Codex mode always displays unmodified Base Values. Import a Save Snapshot to see
					these bonuses applied.
				</div>
			</Show>
		</div>
	);
}

export function AccountPurchasesPopover() {
	const session = useSession();
	const [open, setOpen] = createSignal(false);

	const effectiveSet = createMemo(() => {
		const merged = new Set<number>(session.savePurchasedPacks());
		for (const id of session.accountPurchases()) merged.add(id);
		return merged;
	});

	const vipTier = createMemo(() => computeHighestVipTier(effectiveSet()));
	const extraPackCount = createMemo(() => {
		const vipSet = new Set<number>(VIP_RANK_IDS);
		let count = 0;
		for (const id of effectiveSet()) {
			if (!vipSet.has(id)) count += 1;
		}
		return count;
	});

	const hasAnyActive = () => vipTier() > 0 || extraPackCount() > 0;

	const triggerLabel = createMemo(() => {
		const v = vipTier();
		const extra = extraPackCount();
		if (v > 0 && extra > 0) return `VIP ${v} +${extra}`;
		if (v > 0) return `VIP ${v}`;
		if (extra > 0) return `Packs (${extra})`;
		return "VIP";
	});

	return (
		<Popover open={open()} onOpenChange={setOpen} placement="bottom-end" gutter={6}>
			<Popover.Trigger
				type="button"
				data-testid="account-purchases-trigger"
				title="Configure account-level VIP ranks & IAP packs"
				class={[
					"inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition focus-visible:ring-1 focus-visible:ring-amber-400/60 focus-visible:outline-none",
					hasAnyActive()
						? "border-amber-400/40 bg-amber-400/12 text-amber-200 hover:bg-amber-400/20"
						: "border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-600 hover:text-slate-100",
				]}
			>
				<Icon name="sparkle" class="h-3 w-3 shrink-0 text-amber-300" />
				<span class="font-mono tabular-nums">{triggerLabel()}</span>
			</Popover.Trigger>

			<Popover.Portal>
				<Popover.Content
					data-testid="account-purchases-popover"
					class="kb-popover-content z-50 w-84 max-w-[calc(100vw-1rem)] max-h-[80dvh] overflow-y-auto rounded-lg border border-slate-700/90 bg-[#0b111f] p-3 text-xs text-slate-200 shadow-2xl"
				>
					<div class="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
						<Popover.Title class="font-semibold text-slate-100">
							Account Purchases (VIP &amp; Packs)
						</Popover.Title>
						<Popover.CloseButton
							aria-label="Close account purchases"
							class="flex h-5 w-5 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
						>
							<Icon name="close" class="h-3.5 w-3.5" />
						</Popover.CloseButton>
					</div>
					<AccountPurchasesPanel testIdPrefix="account" />
				</Popover.Content>
			</Popover.Portal>
		</Popover>
	);
}
