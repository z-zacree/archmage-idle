import { Dialog } from '@kobalte/core/dialog';
import { createSignal, For, Show } from 'solid-js';
import { MAX_SNAPSHOTS } from '../domain/session';
import { useSession } from '../state/sessionContext';
import { Icon } from './Icons';

export function SaveImportDialog() {
  const session = useSession();
  const [pasteText, setPasteText] = createSignal('');
  const [customName, setCustomName] = createSignal('');
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [dragging, setDragging] = createSignal(false);
  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [editingName, setEditingName] = createSignal('');

  const handleOpenChange = (open: boolean) => {
    session.setImportDialogOpen(open);
    if (!open) {
      setErrorMsg(null);
      setEditingId(null);
    }
  };

  const submitSaveText = (text: string) => {
    setErrorMsg(null);
    const res = session.importSaveText(text, customName() || undefined);
    if (res.ok) {
      setPasteText('');
      setCustomName('');
      session.setImportDialogOpen(false);
    } else {
      setErrorMsg(res.error);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    submitSaveText(text);
  };

  return (
    <Dialog open={session.importDialogOpen()} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay class="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs" />
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4">
          <Dialog.Content class="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700/90 bg-[#0d1424] p-5 text-slate-100 shadow-2xl">
            <div class="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <Dialog.Title class="font-display text-base font-bold text-slate-50">
                  Import Save &amp; Manage Save Snapshots
                </Dialog.Title>
                <Dialog.Description class="mt-0.5 text-xs text-slate-400">
                  Decoded 100% locally in your browser. Standard mode only (up to {MAX_SNAPSHOTS} deduplicated snapshots).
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
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void handleFile(e.dataTransfer?.files?.[0]);
                }}
                class={[
                  'flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-4 text-center transition',
                  dragging()
                    ? 'border-amber-400 bg-amber-400/10 text-amber-200'
                    : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500 hover:bg-slate-900',
                ]}
              >
                <Icon name="upload" class="h-5 w-5 text-amber-300" />
                <span class="text-xs font-medium">
                  Drop an exported <code class="font-mono text-amber-200">.txt</code> save file here, or click to browse
                </span>
                <input
                  type="file"
                  accept=".txt,.json,text/plain,application/json"
                  data-testid="save-file-input"
                  class="sr-only"
                  onChange={(e) => {
                    void handleFile(e.currentTarget.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
              </label>

              {/* Paste AT1 string */}
              <div class="space-y-2">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <label for="at1-paste-box" class="text-xs font-medium text-slate-300">
                    Or paste <code class="font-mono text-amber-200">AT1:</code> save string
                  </label>
                  <input
                    type="text"
                    placeholder="Optional snapshot label (e.g. Pre-Dungeon Push)"
                    value={customName()}
                    onInput={(e) => setCustomName(e.currentTarget.value)}
                    class="w-64 rounded-md border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                  />
                </div>
                <textarea
                  id="at1-paste-box"
                  data-testid="save-paste-input"
                  rows={3}
                  placeholder="AT1:..."
                  value={pasteText()}
                  onInput={(e) => setPasteText(e.currentTarget.value)}
                  class="w-full rounded-lg border border-slate-700 bg-slate-950/90 p-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-amber-400/60 focus:outline-none"
                />
                <Show when={errorMsg()}>
                  {(msg) => (
                    <div
                      data-testid="save-import-error"
                      role="alert"
                      class="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
                    >
                      <Icon name="warning" class="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <span>{msg()}</span>
                    </div>
                  )}
                </Show>
                <div class="flex justify-end">
                  <button
                    type="button"
                    data-testid="save-import-submit"
                    onClick={() => submitSaveText(pasteText())}
                    class="inline-flex items-center gap-1.5 rounded-md border border-amber-400/40 bg-amber-400/15 px-3.5 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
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
                      Save Snapshots ({session.snapshots().length}/{MAX_SNAPSHOTS})
                    </span>
                  </h3>
                  <Show when={session.activeSave() !== null}>
                    <button
                      type="button"
                      onClick={() => session.clearActiveSave()}
                      class="text-[11px] text-slate-400 hover:text-amber-200 hover:underline"
                    >
                      Return to Codex Mode
                    </button>
                  </Show>
                </div>

                <Show
                  when={session.snapshots().length > 0}
                  fallback={
                    <p class="rounded-lg border border-slate-800/80 bg-slate-900/40 px-3 py-3 text-center text-xs text-slate-500">
                      No Save Snapshots stored yet. Import a Standard-mode save above to begin tracking progress.
                    </p>
                  }
                >
                  <div class="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    <For each={session.snapshots()}>
                      {(snap) => {
                        const isActive = () => session.activeSnapshotId() === snap.id;
                        const isEditing = () => editingId() === snap.id;

                        return (
                          <div
                            data-testid="snapshot-row"
                            class={[
                              'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs',
                              isActive()
                                ? 'border-emerald-500/40 bg-emerald-500/10'
                                : 'border-slate-800 bg-slate-900/60',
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
                                      session.renameSnapshot(snap.id, editingName());
                                      setEditingId(null);
                                    }}
                                  >
                                    <input
                                      type="text"
                                      value={editingName()}
                                      onInput={(e) => setEditingName(e.currentTarget.value)}
                                      class="w-48 rounded border border-slate-600 bg-slate-950 px-2 py-0.5 text-xs text-slate-100"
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
                                  <span class="truncate font-medium text-slate-100">{snap.name}</span>
                                  <Show when={isActive()}>
                                    <span class="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                      Active
                                    </span>
                                  </Show>
                                </div>
                              </Show>
                              <div class="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                                {snap.summary.completionPercent.toFixed(1)}% · Skill Σ{' '}
                                {snap.summary.sumSkillLevels} · {snap.summary.conqueredLocations}/64 Hex ·{' '}
                                {snap.summary.gold.toLocaleString()}g · v{snap.summary.gameVersion}
                              </div>
                            </div>

                            <div class="flex items-center gap-1">
                              <button
                                type="button"
                                data-testid="snapshot-restore-btn"
                                disabled={isActive()}
                                onClick={() => {
                                  session.restoreSnapshot(snap.id);
                                  session.setImportDialogOpen(false);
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
                                <Icon name="edit" class="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete snapshot"
                                onClick={() => session.deleteSnapshot(snap.id)}
                                class="rounded p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                              >
                                <Icon name="trash" class="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      }}
                    </For>
                  </div>
                </Show>
              </div>
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog>
  );
}
