import { Dialog } from "@kobalte/core/dialog";
import { createSignal, For, Show } from "solid-js";
import { MAX_SNAPSHOTS } from "../domain/session";
import { useSession } from "../state/sessionContext";
import { AccountPurchasesPanel } from "./AccountPurchasesPopover";
import { Icon } from "./Icons";
import { GoldAmount } from "./ui/GoldAmount";

export function SaveImportDialog() {
	const session = useSession();
	const [pasteText, setPasteText] = createSignal("");
	const [customName, setCustomName] = createSignal("");
	const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
	const [dragging, setDragging] = createSignal(false);
	const [editingId, setEditingId] = createSignal<string | null>(null);
	const [editingName, setEditingName] = createSignal("");

	const isAtSnapshotLimit = () => session.snapshots().length >= MAX_SNAPSHOTS;
	const lastSnapshot = () => {
		const list = session.snapshots();
		return list.length > 0 ? list[list.length - 1] : null;
	};

	const handleOpenChange = (open: boolean) => {
		session.setImportDialogOpen(open);
		if (!open) {
			setErrorMsg(null);
			setEditingId(null);
		}
	};

	const submitSaveText = (text: string) => {
		if (isAtSnapshotLimit()) {
			setErrorMsg(
				`Snapshot limit reached (${MAX_SNAPSHOTS}/${MAX_SNAPSHOTS}). Delete an existing save before importing a new one.`,
			);
			return;
		}
		setErrorMsg(null);
		const res = session.importSaveText(text, customName() || undefined);
		if (res.ok) {
			setPasteText("");
			setCustomName("");
			session.setImportDialogOpen(false);
		} else {
			setErrorMsg(res.error);
		}
	};

	const handleFile = async (file: File | undefined) => {
		if (!file) return;
		if (isAtSnapshotLimit()) {
			setErrorMsg(
				`Snapshot limit reached (${MAX_SNAPSHOTS}/${MAX_SNAPSHOTS}). Delete an existing save before importing a new one.`,
			);
			return;
		}
		try {
			const text = await file.text();
			submitSaveText(text);
		} catch {
			setErrorMsg("Failed to read the selected save file.");
		}
	};

	const deleteLastSnapshot = () => {
		const oldest = lastSnapshot();
		if (!oldest) return;
		session.deleteSnapshot(oldest.id);
		setErrorMsg(null);
	};

	return (
		<Dialog open={session.importDialogOpen()} onOpenChange={handleOpenChange}>
			<Dialog.Portal>
				<Dialog.Overlay class="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs" />
				<div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
					<Dialog.Content class="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700/90 bg-[#0d1424] p-4 text-slate-100 shadow-2xl sm:p-5">
						<div class="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
							<div>
								<Dialog.Title class="font-display text-base font-bold text-slate-50">
									Import Save &amp; Manage Save Snapshots
								</Dialog.Title>
								<Dialog.Description class="mt-0.5 text-xs text-slate-400">
									Decoded 100% locally in your browser. Standard mode only (up to{" "}
									{MAX_SNAPSHOTS} deduplicated snapshots).
								</Dialog.Description>
							</div>
							<Dialog.CloseButton
								data-testid="close-import-dialog"
								aria-label="Close dialog"
								class="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-slate-100"
							>
								<Icon name="close" class="h-4 w-4" />
							</Dialog.CloseButton>
						</div>

						<div class="mt-4 space-y-4">
							{/* Drag & Drop .txt file or browse */}
							<label
								onDragOver={(e) => {
									e.preventDefault();
									if (!isAtSnapshotLimit()) setDragging(true);
								}}
								onDragLeave={() => setDragging(false)}
								onDrop={(e) => {
									e.preventDefault();
									setDragging(false);
									void handleFile(e.dataTransfer?.files?.[0]);
								}}
								class={[
									"flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-4 text-center transition",
									isAtSnapshotLimit()
										? "cursor-not-allowed border-slate-800 bg-slate-900/40 text-slate-500 opacity-60"
										: dragging()
											? "cursor-pointer border-amber-400 bg-amber-400/10 text-amber-200"
											: "cursor-pointer border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500 hover:bg-slate-900",
								]}
							>
								<Icon name="upload" class="h-5 w-5 text-amber-300" />
								<span class="text-xs font-medium">
									Drop an exported{" "}
									<code class="font-mono text-amber-200">.txt</code> save file
									here, or click to browse
								</span>
								<input
									type="file"
									accept=".txt,.json,text/plain,application/json"
									data-testid="save-file-input"
									disabled={isAtSnapshotLimit()}
									class="sr-only"
									onChange={(e) => {
										void handleFile(e.currentTarget.files?.[0]);
										e.currentTarget.value = "";
									}}
								/>
							</label>

							{/* Paste AT1/AT2 string */}
							<div class="space-y-2">
								<div class="flex flex-wrap items-center justify-between gap-2">
									<label
										for="at1-paste-box"
										class="text-xs font-medium text-slate-300"
									>
										Or paste{" "}
										<code class="font-mono text-amber-200">AT1:</code> /{" "}
										<code class="font-mono text-amber-200">AT2:</code> save
										string
									</label>
									<input
										type="text"
										placeholder="Optional snapshot label (e.g. Pre-Dungeon Push)"
										value={customName()}
										onInput={(e) => setCustomName(e.currentTarget.value)}
										class="w-full rounded-md border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none sm:w-64"
									/>
								</div>
								<textarea
									id="at1-paste-box"
									data-testid="save-paste-input"
									rows={3}
									placeholder="AT1:... or AT2:..."
									value={pasteText()}
									onInput={(e) => setPasteText(e.currentTarget.value)}
									class="w-full rounded-lg border border-slate-700 bg-slate-950/90 p-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400/60 focus:outline-none"
								/>
								<Show when={isAtSnapshotLimit() || errorMsg()}>
									<div
										data-testid="save-import-error"
										role="alert"
										class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
									>
										<div class="flex min-w-0 flex-1 items-start gap-2">
											<Icon
												name="warning"
												class="mt-0.5 h-4 w-4 shrink-0 text-rose-400"
											/>
											<span>
												{isAtSnapshotLimit()
													? `You have reached the ${MAX_SNAPSHOTS}-snapshot limit. Delete one of your existing saves before importing a new one.`
													: errorMsg()}
											</span>
										</div>
										<Show when={isAtSnapshotLimit() && lastSnapshot()}>
											{(oldest) => (
												<button
													type="button"
													data-testid="delete-last-snapshot-btn"
													title={`Delete "${oldest().name}"`}
													onClick={deleteLastSnapshot}
													class="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-rose-400/50 bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 transition hover:bg-rose-500/35"
												>
													<Icon name="trash" class="h-3 w-3" />
													<span>Delete Last Save</span>
												</button>
											)}
										</Show>
									</div>
								</Show>
								<div class="flex justify-end">
									<button
										type="button"
										data-testid="save-import-submit"
										disabled={isAtSnapshotLimit()}
										onClick={() => submitSaveText(pasteText())}
										class="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-400/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25 disabled:cursor-not-allowed disabled:opacity-45"
									>
										<Icon name="check" class="h-3.5 w-3.5" />
										<span>Decode &amp; Load Save</span>
									</button>
								</div>
							</div>

							{/* Stored Save Snapshots */}
							<div class="border-t border-slate-800 pt-3">
								<div class="mb-2 flex items-center justify-between">
									<h3 class="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-300 uppercase">
										<Icon name="history" class="h-3.5 w-3.5 text-sky-400" />
										<span>
											Save Snapshots ({session.snapshots().length}/
											{MAX_SNAPSHOTS})
										</span>
									</h3>
									<Show when={session.activeSave() !== null}>
										<button
											type="button"
											data-testid="dialog-clear-active-save-btn"
											onClick={() => {
												session.clearActiveSave();
												session.setImportDialogOpen(false);
											}}
											class="cursor-pointer text-[11px] text-slate-400 hover:text-amber-200 hover:underline"
										>
											Return to Codex Mode
										</button>
									</Show>
								</div>

								<Show
									when={session.snapshots().length > 0}
									fallback={
										<p class="rounded-lg border border-slate-800/80 bg-slate-900/40 px-3 py-3 text-center text-xs text-slate-500">
											No Save Snapshots stored yet. Import a Standard-mode
											save above to begin tracking progress.
										</p>
									}
								>
									<div class="max-h-56 space-y-1.5 overflow-y-auto pr-1">
										<For each={session.snapshots()}>
											{(snap) => {
												const isActive = () =>
													session.activeSnapshotId() === snap.id;
												const isEditing = () => editingId() === snap.id;

												return (
													<div
														data-testid="snapshot-row"
														class={[
															"flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs",
															isActive()
																? "border-emerald-500/40 bg-emerald-500/10"
																: "border-slate-800 bg-slate-900/60",
														]}
													>
														<div class="min-w-0 flex-1">
															<Show
																when={!isEditing()}
																fallback={
																	<form
																		class="flex items-center gap-1.5"
																		onSubmit={(e) => {
																			e.preventDefault();
																			session.renameSnapshot(
																				snap.id,
																				editingName(),
																			);
																			setEditingId(null);
																		}}
																	>
																		<input
																			type="text"
																			value={editingName()}
																			onInput={(e) =>
																				setEditingName(
																					e.currentTarget
																						.value,
																				)
																			}
																			class="min-w-0 flex-1 rounded border border-slate-600 bg-slate-950 px-2 py-0.5 text-xs text-slate-100 sm:w-48 sm:flex-none"
																		/>
																		<button
																			type="submit"
																			class="rounded bg-amber-400/20 px-2 py-0.5 text-[11px] text-amber-200"
																		>
																			Save
																		</button>
																	</form>
																}
															>
																<div class="flex items-center gap-2">
																	<span class="truncate font-medium text-slate-100">
																		{snap.name}
																	</span>
																	<Show when={isActive()}>
																		<span class="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
																			Active
																		</span>
																	</Show>
																</div>
															</Show>
															<div class="mt-0.5 flex flex-wrap items-center gap-x-1 font-mono text-[11px] text-slate-400 tabular-nums">
																<span>
																	{snap.summary.completionPercent.toFixed(
																		1,
																	)}
																	% · Skill Σ{" "}
																	{snap.summary.sumSkillLevels} ·{" "}
																	{snap.summary.conqueredLocations}
																	/
																	{
																		session.catalog.locations
																			.length
																	}{" "}
																	Hex ·
																</span>
																<GoldAmount
																	amount={snap.summary.gold}
																	class="text-amber-300/90"
																	iconClass="h-3 w-3 shrink-0"
																/>
																<span>
																	· v{snap.summary.gameVersion}
																</span>
															</div>
														</div>

														<div class="flex items-center gap-1">
															<button
																type="button"
																data-testid="snapshot-restore-btn"
																disabled={isActive()}
																onClick={() => {
																	session.restoreSnapshot(
																		snap.id,
																	);
																	session.setImportDialogOpen(
																		false,
																	);
																}}
																class="rounded border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-amber-400/40 hover:text-amber-200 disabled:cursor-default disabled:opacity-40"
															>
																Restore
															</button>
															<button
																type="button"
																aria-label="Rename snapshot"
																onClick={() => {
																	setEditingId(snap.id);
																	setEditingName(snap.name);
																}}
																class="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
															>
																<Icon
																	name="edit"
																	class="h-3.5 w-3.5"
																/>
															</button>
															<button
																type="button"
																aria-label="Delete snapshot"
																onClick={() =>
																	session.deleteSnapshot(snap.id)
																}
																class="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
															>
																<Icon
																	name="trash"
																	class="h-3.5 w-3.5"
																/>
															</button>
														</div>
													</div>
												);
											}}
										</For>
									</div>
								</Show>
							</div>

							{/* Account Purchases (VIP 1-5 & IAP Packs — accessible on mobile & desktop) */}
							<details
								data-testid="dialog-account-purchases"
								class="rounded-lg border border-slate-800 bg-slate-900/40"
							>
								<summary class="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-slate-200 select-none hover:text-amber-200">
									<span class="flex items-center gap-1.5">
										<Icon name="sparkle" class="h-3.5 w-3.5 text-amber-300" />
										<span>Account Purchases (VIP 1–5 &amp; Packs)</span>
									</span>
									<span class="font-mono text-[10px] text-amber-300/90 tabular-nums">
										{session.accountPurchases().length > 0
											? `${session.accountPurchases().length} enabled`
											: "Configure"}
									</span>
								</summary>
								<div class="border-t border-slate-800/80 p-3">
									<AccountPurchasesPanel testIdPrefix="dialog-account" />
								</div>
							</details>
						</div>
					</Dialog.Content>
				</div>
			</Dialog.Portal>
		</Dialog>
	);
}
