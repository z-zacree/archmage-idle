# ADR 0002: Solid 2, Kobalte 2, Tailwind CSS v4, and Sigma.js v4 UI Stack

- **Status**: Accepted
- **Date**: 2026-12-06

## Context

The companion tool needs high-density tabular data views (13 **Skills** with game-familiar layouts, 405 **Items**, 64 **Locations**), instant search/filtering, accessible **Stat Breakdown** popovers, and a deterministic interactive **Acquisition Graph** canvas without frame jitter or copyrighted game art.

## Decision

1. **Frontend Framework & Routing**: Use **Solid 2** (`solid-js@^2`, `@solidjs/web@^2`, `@solidjs/vite-plugin@^3`, `@solidjs/babel-plugin@^2`) with **`@solidjs/router@^2`** and **Vite 8** for fine-grained reactivity and fast static builds.
2. **Accessible Primitives & Styling**: Use **`@kobalte/core@^2`** for accessible popovers (**Stat Breakdown**), dialogs (save import / snapshot management), tabs, and toggles, styled with **Tailwind CSS v4** in a dark-first **Arcane Observatory** aesthetic (deep obsidian/slate surfaces, refined gold + elemental Fire/Ice/Lightning/Chromatic accents, `tabular-nums`, optimized for 720–960 px split-screen and wide desktop).
3. **Custom Acquisition Graph Renderer**: Use **`sigma@^4`** + **`graphology`** with a **deterministic left-to-right layered DAG layout** (zero physics jitter), zoom/pan/fit controls, hover path highlighting, save-aware unlocked/owned node styling, collapsible selectable-input / high-fan-in group nodes (combat **Locations** ordered by combat difficulty ascending in v1), and click-to-navigate. Downstream `"Used In"` consumers render in a dedicated side panel rather than crowding the canvas.
4. **Copyright-Safe Visuals**: Use crisp custom inline SVG icons paired with elemental and category color coding rather than redistributing copyrighted Steam sprite sheets (and avoiding Solid 1.x icon packages such as `lucide-solid` that conflict with `solid-js@^2`).

## Consequences

- Fine-grained signals keep filtering 405 items and recalculating live **Effective Values** instantaneous.
- Sigma.js WebGL rendering scales smoothly even when expanding full-tree graphs while remaining completely deterministic and jitter-free.
- Because Solid 2 is a modern major release, package compatibility is verified at install time and locked via `package-lock.json`.
