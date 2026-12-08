# AGENTS.md — Open-Source 3D Campus / Virtual Map Toolkit AI Rules Template (v3.4 Model-Agnostic & Controllable)

> Copy this file to your workspace root as `AGENTS.md` when using ANY AI coding agent (**DeepSeek / Qwen / GPT / Claude / Gemini / Cursor / Cline / Windsurf**) to build your own 3D campus or virtual map. All commands are cross-platform and use relative paths.
>
> **Single-Source Reference Docs (inside this repo)**:
> - Full v3.4 Model-Agnostic & Controllable Modeling Methodology & 6 Stage Playcards: `WORKFLOW.md`
> - Atomic Model-Agnostic Step Prompts (≤1,500 tokens/step for DeepSeek/Cursor/Claude/Gemini): `docs/prompts/README.md`
> - Declarative Building Blueprint Recipes (`campus-blueprint/v1`): `packages/world-kits/blueprints/README.md`
> - Full-Stack Art Style Guide (3D Scene / Buildings / Water / `#768` Physical Glass + 3-Time-of-Day Rule / 128×128 Pixel Avatars & Clothing): `docs/ART_STYLE_GUIDE.md`
> - Monorepo Architecture: `docs/ARCHITECTURE.md`

## 1. Core vs Custom Boundary (Strict Separation)
- **Core Toolkit (`core/<topic>` branch)**: `demo3d/main.js`, `demo3d/pixel-*.js`, `demo3d/character.js`, `demo3d/zones/campus-(arch|garden|water|sports|prefab)-kit.js`, `demo3d/zones/campus-material-presets.js`, `tools/*.mjs`. Keep 100% map-agnostic.
- **Custom Map (`map/<id>/<zone>` branch)**: `demo3d/maps/<id>/` only. Never mix Core changes into a Custom map branch.
- **Private Raw Assets (NEVER commit)**: `raw_assets/<id>/` (gitignored).

## 2. Unified Task Routing (Pick Your Track First)
Run `node tools/campus_cli.mjs route --task=<tweak|zone|expand|parallel|new>` before starting:
- **`tweak` (L0 Fast, ≤1m)**: Color/material/copy/single-prop tweak → edit directly → `node tools/campus_cli.mjs fast-gate --files=<file>`.
- **`zone` (L1 Focused, 2–4m)**: Single building/plaza refinement → query evidence (`audit --query`) → L1 pre-code breakdown card → edit standalone file → `fast-gate` → independent Reviewer `verify_shot --compare-ref` 5-dim critique → local `flicker_gate.mjs` → `devlog`.
- **`expand` (L2 Incremental)**: New district/major landscape pass → local `audit` (**CP1**) → incremental CAD + `zoneContracts` freeze (`shard-zones` + `fast-gate --stage=2`) → **3A Skeleton Freeze (CP2)** → 3B/3C → Author-vs-Reviewer + `iterate` 2–3 rounds (**CP3**) → `check --all-gates` → `devlog`.
- **`parallel` (L2 Large-Area Parallel High-Precision — ★ Recommended v3.0)**: Semantic zone partitioning + L1/L2/L3 tiering (**CP1**) → freeze `<id>-plan.js` (`zoneContracts`) + `campus_cli shard-zones --map=<id> --zones="..." --apply` → **3A Skeleton Freeze (CP2)** → **N parallel Workers each owning 1 standalone `zones/<id>-<zone>.js`** → **Author-vs-Reviewer (`verify_shot --compare-ref` 5-dim critique)** + cross-zone `iterate --contact-sheet` (**CP3**) → `check --all-gates`.
- **`new` (L2 Full)**: Brand-new campus/map → full Stage 0 → 1(**CP1**) → 2(`shard-zones`) → 3A(**CP2**) → 3B/3C parallel → 4 Author-vs-Reviewer(**CP3**) → 5 → 6.

## 3. Core v3.4 Methodology Rules (Model-Agnostic × Spatial Progress Ledger × Zero-Deviation Lock)
0. **Spatial Grid First & Mandatory Progress Table (`scan-grid` → `status`)**:
   - **Step 1 for ANY new or expanded area**: Run `node packages/workflow-tools/src/campus_cli.mjs scan-grid --map=<id> --grid=50 --apply` to freeze the coordinate grid (`specs/world_manifest.json` + `specs/GRID_OVERVIEW.svg`) and register every building & landscape entity BEFORE writing 3D geometry.
   - **Mandatory Progress Table Every Iteration**: Before starting and right after finishing any optimization pass, run `node packages/workflow-tools/src/campus_cli.mjs status --map=<id>` (outputs `specs/WORLD_STATUS.md` or `--format=json`) and show the machine-verified `S0–S5 (0%–100%)` completion table to the user. NEVER self-report fake percentages; NEVER touch entities marked `🔒` (`S5 100%`).
   - **Model-Agnostic Blueprint & JSON Repair Loop (for DeepSeek / Qwen / Text-Only LLMs)**: Prefer declarative JSON blueprints (`packages/world-kits/blueprints/*.blueprint.json` + `buildBuildingFromBlueprint()`) validated via `campus_cli validate-blueprint --file=... --format=json`, and use `campus_cli fast-gate --campus=<id> --stage=3bc --format=json` to consume structured machine fix tickets without needing vision capabilities.
   - **Zero-Autonomy-Deviation Lock**: AI agents MUST NEVER invent shortcuts, merge zones to "save time", skip `scan-grid`, skip `shard-zones`, skip any facade sub-block, leave empty boilerplate groups, skip `CP1/CP2/CP3`, or bypass independent `--compare-ref` review sign-off. Any deviation from the prescribed route requires explicit user approval first.
1. **Layered Freeze (Do NOT Build Everything in One Giant Pass)**:
   - **Stage 2 (2D Topology & Single-Source Contract Freeze)**: Lock `<id>-plan.js` (≥14-pt organic water, ≥12-pt organic lawns, roads, `R≥3.5m` rounded corners, arch/drive endpoints, crosswalks, elevation stack with `≥25–30mm` layer gaps), scaffold parallel/incremental modules via `campus_cli shard-zones --mode=<full|incremental> --apply` (which auto-maintains single-source-of-truth `specs/zone_contracts.json` + auto-wired `zones/<id>-zone-registry.js`, read directly by `logic_gate.mjs` and `verify_shot.mjs --zone`), and pass `fast-gate --stage=2`.
   - **Stage 3A (Skeleton Freeze → CP2)**: Build ground slabs, roads/corners (`fillCornerPocket: true`), water banks, and plain building massing/openings ONLY. **DO NOT place a single tree, lamp, bench, or flowerbed until 3A passes `fast-gate --stage=3a` and CP2!**
2. **Quantitative Semantic-Zone Sharding (Full + Incremental) & Mandatory 6 Per-Facade Sub-Blocks**:
   - **Macro Sharding (`campus_cli shard-zones`)**: **`L1` = 1 core building (or `≤2` tightly coupled landmark blocks) + its immediate `15–30m` courtyard/apron/landscape = 1 standalone `zones/<id>-<zone>.js`** (`maxSpan ≤ 180m`); **`L2` = `≤3–4` homogeneous buildings + courtyard landscape** (`maxSpan ≤ 220m`); **`ENV` = cross-zone trunk roads, main water bodies, perimeter walls & base terrain ONLY**. Full-campus builds (`--mode=full`) enforce at least **1 building shard per `~35,000 m²`**; legacy campuses extracting 1–3 buildings at a time use **`--mode=incremental`** (preserves existing contracts, auto-updates `zone-registry.js`, while strictly enforcing per-shard span, 6 facades, and review sign-off).
   - **Micro Per-Facade Sub-Blocks (No Skipped Walls or Empty Shells!)**: Every building zone file MUST implement all **6 explicit sub-block functions** (`buildFacade_South`, `buildFacade_North`, `buildFacade_East`, `buildFacade_West`, `buildRoof_And_Parapet`, `buildLocal_Landscape`) with substantive geometry and fill all 6 rows in `specs/<zone>_breakdown.md`. `fast-gate --stage=3bc` automatically blocks `MISSING_FACADE_SUBBLOCK`, `EMPTY_FACADE_STUB`, `EMPTY_FACADE_BODY`, and `UNFILLED_FACADE_BREAKDOWN_CARD`!
   - Strict file-ownership locking: Workers cannot touch `<id>-plan.js`, `<id>-materials.js`, `<id>-world.js`, `main.js`, or sibling zones.
3. **Unified Physical Architectural Glass Rule (`#764`–`#768` · `createCampusGlassEnvBaker` + Sky-Above/Building-Below Optics)**:
   - Tag ALL facade window/curtain-wall materials with `mat.userData._isWindowGlass = true` (`uGlassMode=1`) and skylights/canopies/glass pyramids with `mat.userData._isSkylightGlass = true` (`uGlassMode=2`).
   - This automatically hooks into **progressive 1-face/frame `128×128` Mipmap cube-map baking** (6 frames, ~1.2ms/face, zero GPU TDR, 0 runtime DrawCalls) + **`rayHitY` sightline split** (**sky/clouds above × stepped opposite building skyline, horizontal spandrel/window bands & tree silhouettes below** with single-pane micro-tilt & `fwidth()` zero-flicker anti-aliasing) + **back-shade decoupling** (shaded stone darkens while glass still reflects bright sky) + **3-class auto-routing** (high-saturation coated blue `0x1b6eb8`, neutral clear/silver-gray, deep dark recessed) + **3-Time-of-Day Law**: **Day** full sky-over-building reflection; **Sunset** warm glow + cool shadow + early lit warm windows; **Night** `reflTimeGate = 0` (0ms skip rebake, zero reflection → deep quiet blue windows + warm golden glow).
4. **Author-vs-Reviewer Separation, Auto 4-Facade Shooting & Review Sign-Off Gate (Stage 4 → CP3)**:
   - The Reviewer inspecting an L1 zone MUST be a separate context from the authoring Worker.
   - Auto-capture all 4 exterior facades + 90° top view directly from `specs/zone_contracts.json` via `node tools/verify_shot.mjs --campus=<id> --zone=<zone-id> --no-hud --no-snow --contact-sheet` (auto-disables building X-Ray occlusion via `--no-occlusion`) and generate `[REAL REF | 3D RENDER]` side-by-side comparison plates via `--compare-ref="<real-photo>"`.
   - Complete and sign Section II of `specs/<zone>_breakdown.md` and pass **`node tools/campus_cli.mjs fast-gate --campus=<id> --stage=review`** (mechanically blocks missing reviewer signature, unfinished rows, `FAIL` verdicts, or missing `*_compare.png` plates).
   - **`logic_gate.mjs v2.9` anti-hallucination rule**: `baseIntegrityScore` and all-green automated gates ONLY certify the **zero-hard-BUG floor**; they NEVER prove L1 architectural fidelity! All headless Chrome gates share `tools/chrome_lock.mjs` mutex to prevent CDP collisions.
5. **Shift-Left Fast Gates (Machine First, Eyes Second)**:
   - Always run `node tools/campus_cli.mjs fast-gate --campus=<id> [--files=...]` (≤10s syntax + static CAD/topology/dead-end check) BEFORE taking visual screenshots.
6. **3-Tier Evidence Ledger & Stop-Guessing Rule**:
   - Stage 1 (`audit`) classifies zones into **`L1` Verified Photo** (100% faithful; parallel sculpted zone + side-by-side `--compare-ref` review), **`L2` Map/Satellite Inferred** (exact footprints + 5 shared visual standards), and **`L3` Blind Spot** (**DO NOT fabricate speculative fancy buildings**; fix hard geometry BUGs only + give operator a Missing-Photo Checklist).
   - Always dual-track tag (`bodyTrack` + `envTrack`, zero `ENV_NEGLECT_WARN`) and stop at **CP1** for user approval before coding.
7. **4-Dimensional Convergence, 3-Round Circuit Breaker & Heavy Gates (Stage 4–6)**:
   - Run `node tools/campus_cli.mjs iterate --campus=<id> --round=<1|2|3> --contact-sheet` (auto fast-gate → 4D shots: 90° ortho top, ≤20m joint/seam microscopy, 1.7m eye-level walkthrough, day/sunset/night lighting + `contact_sheet.png` + `ROUND_<N>_CHECKLIST.md`).
   - Classify findings into **single-point data error** vs **method/pattern error** (`≥2` occurrences → fix the shared method, NEVER hand-patch). **If Round 3 still yields new defects of the same class, trip the circuit breaker and revisit Stage 2/3A upstream!**
   - Stage 5–6: Run `campus_cli check --campus=<id> --all-gates`, log verified & explicit unverified items via `campus_cli devlog`, up-shift new defect classes (**upstream constraint > fast-gate rule > manual checklist**), and preview via `campus_cli publish-git --msg="..."` (dry-run first; NEVER `--push` unless explicitly asked).

## 4. Hard Safety Rules
- Never delete original user reference assets (quarantine to `_excluded/` only).
- Never commit secrets (`*-config.json`, `.env`), databases (`db/`), build artifacts (`dist/`), or raw media (`raw_assets/`, `video_keyframes/`, files > 8 MB).
- Never claim "verified" or "should work" without running actual commands and reporting real output.
