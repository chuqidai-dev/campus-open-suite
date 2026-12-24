# AGENTS.md — Open-Source 3D Campus / Virtual Map Toolkit AI Rules Template (v5.0 Two-Step Workflow · Compliance-First · Landscape Thinking · HLOD & First-Person)

> Copy this file to your workspace root as `AGENTS.md` (and load `skills/campus-builder/SKILL.md` + `skills/landscape-design-thinking/SKILL.md`) when using ANY AI coding agent (**Claude / Gemini / Codex / GPT / DeepSeek / Qwen / Cursor / Cline / Windsurf**). All commands are cross-platform and use relative paths.
>
> **Single-Source Reference Docs (inside this repo)**:
> - Two-Step Campus Workflow (`① Build Foundation Base → ② Sculpt Landmarks` + Pitfall Ledger): [`docs/TWO_STEP_WORKFLOW.md`](./docs/TWO_STEP_WORKFLOW.md)
> - Landscape & Road Hard Rules (9 High-Risk Blind Spots + Human-Scale Sidewalk Grading): [`docs/LANDSCAPE_HARD_RULES.md`](./docs/LANDSCAPE_HARD_RULES.md)
> - Executable AI Skills (★ Start Here): [`skills/campus-builder/SKILL.md`](./skills/campus-builder/SKILL.md) · [`skills/landscape-design-thinking/SKILL.md`](./skills/landscape-design-thinking/SKILL.md)
> - AI Co-Creation Quickstart (4 Plug-and-Play Drop-In Directories): [`docs/AI_COCREATE_QUICKSTART.md`](./docs/AI_COCREATE_QUICKSTART.md)
> - Full Modeling Methodology & Playcards: [`WORKFLOW.md`](./WORKFLOW.md)
> - Atomic Model-Agnostic Step Prompts (≤1,500 tokens/step): [`docs/prompts/README.md`](./docs/prompts/README.md)
> - Declarative Building Blueprint Recipes (`campus-blueprint/v2`): [`packages/world-kits/blueprints/README.md`](./packages/world-kits/blueprints/README.md)
> - Full-Stack Art Style Guide (3D Scene / `#768` Physical Glass / 1:1 Interiors / FaceDNA v3 & 128×128 Avatars): [`docs/ART_STYLE_GUIDE.md`](./docs/ART_STYLE_GUIDE.md)
> - Monorepo Architecture: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)

## 0. v5.0 Core Discipline: Reality-First 4-Step Loop ("Machines Guard Hygiene; Comparison Plates Guard Likeness")

> **Iron Rule**: Passing `fidelity-gate` / `logic_gate` / `verify` ONLY certifies the engineering hygiene floor — it NEVER proves real-world architectural likeness. NEVER stuff fake windows or fake vines onto windowless stone gates, pavilions, or monuments to inflate gate scores!

1. **Step 1 · Lock Complete Local Evidence**: Gather full front elevation, oblique, rear/aerial, and 3× detail views + multi-season (leaf-off winter preferred) satellite imagery on your local disk (`raw_assets/` is gitignored — NEVER commit photos). Mark blind spots honestly as `L3` (no fabrication). Omit elements that low-poly watercolor templates cannot represent cleanly (e.g., climbing ivy/vines — never fake them with flattened green spheres).
2. **Step 2 · Silhouette & Road 4-Question Check (Before Styling)**:
   - ① Does portal / bay count match full-elevation reference photos?
   - ② Do aspect ratio, crown/roof typology, and symmetry match?
   - ③ Are road/forecourt materials, elevation steps (`≥25mm`), and continuity authentic? (**Never break a real asphalt road with stone slabs to hide markings** — suppress markings inside the forecourt box instead.)
   - ④ Are there zero fabricated parts (fake windows/vines) and zero missing signature elements?
3. **Step 3 · Ten Mechanical Hard Locks (Zero-Whack-a-Mole)**:
   - **Two-Step Sequence Lock**: Complete `① Foundation Base` (`basemap-lock <2m`, clean old ghosts, road/court axes, `≤5.0m` building accessibility, clean lawns) BEFORE `② Landmark Sculpting`.
   - **Basemap & 2D Overlay `sha256` Lock + 4-Season Satellite Fusion**: `multi_sat_base.mjs` + `auto_align_basemaps.mjs` + `basemap-lock --approve` (rejects self-generated `*-minimap-base.*`) + `compile-site --overlay=<basemap> --min-align=0.70 --min-hardscape-iou=0.65`.
   - **Site Compiler v2 & Shared Base World**: Author small/medium outdoor hardscapes in `specs/site-plan.svg` (`compileSitePlanToThree()`), or use `packages/map-system/src/base-world/` (`buildCampusBaseWorld`, `campus-roads-builder.js`, `campus-block-lawns.js`, `campus-road-scale.js`) + `campus-ruler-paths.js` + `campus-sat-ground.js` + `campus-rounded-apron.js` + `campus-waterfront-kit.js`.
   - **Template Bloodline, Shared Vehicles, Clean Roofline & Compact Diorama Static Lock (`verify_demo3d.mjs`)**: Hard-blocks (`exit 1`) custom lawn materials (`TEMPLATE_CUSTOM_LAWN_MAT`), foliage self-shadows (`FLICKER_ERR_FOLIAGE_RECV_SHADOW`), specular clearcoat glass (`FLICKER_ERR_SPECULAR_GLASS`), perimeter mountain rings (`TEMPLATE_PERIMETER_MOUNTAIN`), hand-built vehicles (`TEMPLATE_HANDMADE_VEHICLE`), invalid `addCampusBikesBatch` keys (`TEMPLATE_VEHICLE_API_MISUSE`), custom specimen tree bypasses (`TEMPLATE_CUSTOM_SPECIMEN_TREE`), photorealistic ground textures (`TEMPLATE_PHOTOREAL_GROUND_TEX`), hand-built aquatic plants (`TEMPLATE_HANDMADE_AQUATIC`), floor portal pads (`TEMPLATE_PORTAL_FLOOR_PAD`), dark interior wall caps (`TEMPLATE_INTERIOR_DARK_WALL_CAP`), and **all rooftop/outdoor mechanical equipment clutter** (`TEMPLATE_ROOFTOP_EQUIPMENT`).
   - **Automatic Compliance & Desensitization Hard Lock (`compliance_rules.mjs` · Gate 2C)**: Even when visible in field photos, automatically strip third-party commercial logos/brands, real school crests (use abstract dual concentric rings), calligraphy/serif copyrighted fonts (neutral sans-serif ONLY on main gate & main building names), QR codes, real phone numbers, ALL text on road/traffic/notice/shop/indoor signs (keep geometric blank boards), ALL indoor/outdoor cameras/card-readers/fire-hydrants/extinguishers/evacuation-maps/electrical-boxes/utility-houses/pipe-shafts, ALL real room numbers & admin titles in interiors, and ALL external photo/video filenames or sensitive provenance notes in model `.js` comments (`TEMPLATE_COMPLIANCE_SENSITIVE` / `COMPLIANCE_SENSITIVE_FORBIDDEN`).
   - **Archetype-Aware L1 Building Fidelity Gate (`campus_cli fidelity-gate`)**: Supports `--archetype=auto|building|gate|pavilion|monument` (non-window archetypes are graded on 4-layer craft `piers/crown/grounding/craftDetail` instead of window mullions) + Gate F `ROOFTOP_EQUIPMENT_FORBIDDEN` + Gate G `COMPLIANCE_SENSITIVE_FORBIDDEN` + `--emit-closeup-spec` (18m face-level & 40m 45° street-seam shots).
   - **0.125m Sub-Meter Micro-XRay + Full Anti-Flicker (`road-xray` + `flicker_gate`)**: Scans live 3D geometry for curb horns, breaks, paving protrusion, `coplanarH/V=0`, `foliageRecvShadow=0`, `shadowSideBad=0`, `reflGlass=0`, `OFF_CAMPUS_DETAIL_VIOLATION`, and `CONSOLE_ERRORS=0`.
   - **Multi-Floor 1:1 Interior Kit & Proximity Auto-Doors**: Reuse `packages/world-kits/src/interior-kit/` (warm beige wall caps `0xe4ddd0`, neutral plinth `0x5c6670` + `0.28m`, CAD mitered corners) and `campus-auto-door.js` (smooth approach auto-opening doors with warm vestibule; zero floor portal pads). Mount at isolated coords (`x >= 1200` / `x >= 7200`), 1 active floor + 2–3 floor LRU cache, unified 2D vector floor map (`campus-indoor-map.js` with `sanitizeIndoorPlan`).
   - **Zero-Visual-Loss Rendering Performance**: Layer-7 low-poly tree shadow proxies (`campus-cozy-trees.js`), parked car detail spatial-grid LOD (`campus-cars.js`), PC HLOD (`campus-hlod.js`), and sub-pixel micro-detail distance culling (`campus-lod.js`).
   - **Isolated Git Worktree Co-Creation Sandbox (`worktree_mgr.mjs`)**: Multi-turn AI edits run inside isolated `ai/<taskKey>` worktrees with strict single-building / custom-scene `allowedFiles` whitelists.
4. **Step 4 · Same-Pose Comparison Plate & Independent Review (Honest Reporting)**:
   - Capture multi-angle renders + `[REAL REF | 3D RENDER]` side-by-side plates (`verify_shot.mjs --compare-ref`), and review new/refactored L1 landmarks in an independent reviewer context. Trip the circuit breaker at Round 3 if the same defect class keeps recurring.
   - If multi-angle visual review was skipped or GPU capture aborted, explicitly report **Unverified** — NEVER declare `PASS`.

## 1. Core vs Custom Boundary (Strict Separation)
- **Core Toolkit (`core/<topic>` branch)**: `packages/art-engine/`, `packages/world-kits/`, `packages/avatar-studio/`, `packages/contracts/`, `packages/workflow-tools/`. Keep 100% map-agnostic and obey layered dependency boundaries enforced by `hygiene_scan.mjs`.
- **Custom Map / Plug-and-Play Drop-Ins (`map/<id>/<zone>` branch)**:
  - Maps: `packages/map-system/maps/<id>/` (`npm run init-map`)
  - Minigames: `packages/minigames-system/plugins/<id>/` (`npm run init-game`)
  - Outfits: `packages/avatar-studio/outfits/<id>.json`
- **Private Raw Assets (NEVER commit)**: `raw_assets/<id>/` (gitignored).

## 2. Unified Task Routing (Pick Your Track First)
Run `node packages/workflow-tools/src/campus_cli.mjs route --task=<tweak|zone|expand|parallel|new>` before starting:
- **`tweak` (L0 Fast, ≤1m)**: Color/material/copy/single-prop tweak → edit directly → `npm run fast-gate -- --files=<file>`.
- **`zone` (L1 Focused, 2–4m)**: Single building/plaza refinement → lock local evidence & measure proportions → edit standalone shard → `fidelity-gate` + `fast-gate` + `hygiene` → independent Reviewer `verify_shot --compare-ref` 5-dim critique → local `flicker_gate.mjs` → `devlog`.
- **`expand` (L2 Incremental)**: New district/major landscape pass → `① Foundation Base` lock (**CP1/CP2**) → `② Landmark Sculpting` → Author-vs-Reviewer + `iterate` 2–3 rounds (**CP3**) → `check --all-gates` → `devlog`.
- **`parallel` (L2 Large-Area Parallel High-Precision — ★ Recommended)**: Semantic zone partitioning + L1/L2/L3 tiering (**CP1**) → freeze `<id>-plan.js` + `shard-zones --apply` → `① Foundation Base` freeze (**CP2**) → N parallel Workers each owning 1 standalone `zones/<id>-<zone>.js` → independent Author-vs-Reviewer + `iterate --contact-sheet` (**CP3**) → `check --all-gates`.
- **`new` (L2 Full)**: Brand-new campus/map → full `① Foundation Base` → `② Landmark Sculpting` → `check --all-gates` → `devlog`.

## 3. Shared Singletons & Model-Agnostic Discipline
- **Spatial Grid First & Progress Ledger**: `scan-grid --map=<id> --apply` → `status --map=<id>` (`S0–S5 0%–100%`). Never self-report fake percentages; never touch `🔒 S5 100%` locked entities.
- **Physical Architectural Glass (`#764`–`#768`)**: Tag all facade glass with `mat.userData._isWindowGlass = true` and skylights/canopies with `mat.userData._isSkylightGlass = true` (zero buried glass inside walls; tri-time Day/Sunset/Night law with `reflTimeGate = 0` at night).
- **Compact Pure Diorama & Unified Backdrop Gray**: Off-campus massing uses `CAMPUS_BACKDROP_GRAY_SPEC` (`0xbec8d2` + `emissive: 0xcdd8e3`, `emissiveIntensity: 0.17` day / `0` night, `castShadow = false`, `receiveShadow = false`), zero off-campus trees/lawns/mountains.
- **First-Person & 3D Camera Modes**: Use `createFirstPersonController` (`packages/art-engine/src/campus-first-person.js`) with clean `3D / 第一人称` toggle, Pointer Lock + drag fallback, `Alt` ±135° free-look, local head/silhouette hide, and gait-phase bobbing.

## 4. Hard Safety Rules
- Never delete original user reference assets (quarantine to `_excluded/` only).
- Never commit secrets (`*-config.json`, `.env`), databases (`db/`), build artifacts (`dist/`), hardcoded OS paths, private domains, or raw media (`raw_assets/`, `video_keyframes/`, files > 8 MB). Always pass `npm run hygiene`.
- Never claim "verified" or "should work" without running actual commands and reporting real output.
- Never `git push` without explicit user confirmation.
