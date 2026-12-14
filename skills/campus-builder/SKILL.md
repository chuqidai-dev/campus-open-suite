---
name: campus-builder
description: >-
  Hard-locked, zero-hallucination workflow (v4.6) for building high-precision 3D
  watercolor-pixel campuses, classical Chinese-garden waterfronts, and 1:1 multi-floor
  interiors. Combines Official Campus Plan × 4-Source Multi-Season Satellite base fusion
  (Summer/Winter/Autumn/Spring), numbered fixed-point 360° panoramic photo sampling
  (P01..Pn + 1× elevation shots + same-pose cameraPose critique), vector-polygon
  planar-partition compilation, Chinese-garden 6-archetype stylized block-plane waterfronts,
  declarative blueprints + quantitative L1 fidelity-gate (18m/40m close-ups), clean-roofline
  zero-equipment hard lock, solidified CozyTrees v2.0 + zero-gap DoubleSide shadows,
  1:1 lazy-LRU multi-floor interiors, isolated git-worktree AI co-creation sandboxes,
  0.125m micro-XRay, and anti-flicker hard gates.
---

# Campus Builder Skill (Workflow v4.6 · Hard-Locked Golden Path)

Use this skill whenever creating a new 3D campus map, upgrading an existing campus base with multi-season satellite imagery, designing gardens/waterfronts, building 1:1 multi-floor interiors, planning field photo surveys, running zero-code Web 3D AI co-creation sandboxes, or refining roads, plazas, landscapes, or L1 buildings in `campus-open-suite`.

> Detailed visual tokens & formulas live in:
> - [`references/waterfront_and_multisat_paradigm.md`](./references/waterfront_and_multisat_paradigm.md) (6-archetype Chinese-garden waterfronts & 4-season satellite fusion)
> - [`references/interior_and_cocreation_paradigm.md`](./references/interior_and_cocreation_paradigm.md) (multi-floor 1:1 interiors, LRU caching, same-pose photo critique & git-worktree AI co-creation sandbox)

## Absolute Non-Negotiable Redlines
1. **Official Plan × Multi-Season Satellite Base Lock — NEVER Hallucinate Coordinates**:
   - **Official Campus Plan** is the authority for building names, functional zoning, new constructions, gate openings, and intended lawns (zero shadows, zero tree occlusion).
   - **Multi-Season Satellite Imagery** (`Peak Summer` + `Leaf-Off Winter` + `Late Autumn` + `Pure WGS-84 Spring`, aligned `<1.5m` via `multi_sat_base.mjs` with 50% CAD overlay check) calibrates true WGS-84 world meters, exposes leaf-off courtyard paving/footpaths, separates true evergreen conifers from deciduous trees, and extracts multi-scale real canopy sizes.
   - Lock `specs/basemap_lock.json` (`--approve`) and pass 2D overlay alignment BEFORE writing 3D ground/building code. Never use a self-generated `*-minimap-base.jpg` as a basemap.
2. **Fixed-Point 360° Panoramic Photos (`P01..Pn`) + `1×` Shots Over Blurry Walk-Around Video**:
   - For gardens, plazas, waterfronts, and architecture, **NEVER rely on continuous walk-around 360° video as the primary source** (motion blur, high frame redundancy, context dilution, position drift).
   - Instead, plot **8–30 numbered fixed-point static 360° HDR photo stations (`P01..Pn`)** at mutually visible plaza/junction hubs on the locked satellite/plan map (`specs/<id>_pano_points.json` + phone-ready numbered map), and pair every `0`-photo P0 landmark with **1–2 ordinary `1×` rectilinear phone elevation shots** (eliminates wide-angle aspect-ratio distortion).
   - Reserve continuous 360° video (`pano-ingest --video`) strictly for optional rapid street-corridor inventory (long road sign/tree order).
3. **NO Hand-Stacked Ground Slabs or Curbs (Vector Compilation + Unified Satellite Ground)**:
   - Small/medium sites: author all ground layers in a single 2D SVG (`specs/site-plan.svg`) and compile via `compileSitePlanToThree()`.
   - Large multi-hundred-hectare campuses: drive the in-redline base plate via **`createSatBiomeGroundMaterial()` + `applyWorldXZPlanarUV()`** (`campus-sat-ground.js`, pure-CPU `DataTexture` overlaid with the exact `0.30m` `CAMPUS_LAWN_MAT` pixel mosaic + yellow-white flowers, strictly clipped inside `campusBoundary` / `redlinePoly`).
   - Rounded junctions: give driveway/sidewalk/branch corners clean rounded aprons + matching curbs (`campus-rounded-apron.js`), pulling hedges cleanly behind the fillet.
4. **4 Mandatory Shared Landscape Singletons & Zero-Gap Shadow Lock (Template Bloodline Lock)**:
   - Grass / Lawns: **`CAMPUS_LAWN_MAT`** (`0.30m` pixel mosaic + yellow-white flowers) — custom lawn materials are hard-blocked (`exit 1`) by `TEMPLATE_CUSTOM_LAWN_MAT`.
   - Hedges: **`CAMPUS_HEDGE_MAT`** with **`receiveShadow = false`** and **`shadowSide: THREE.DoubleSide`** — hard-blocked by `FLICKER_ERR_FOLIAGE_RECV_SHADOW` and runtime `shadowSideBad`.
   - Trees & Shrubs: **`createCozyTreeGroup`** (`receiveShadow = false`, `shadowSide: THREE.DoubleSide`) — custom specimen bypasses are hard-blocked (`exit 1`) by `TEMPLATE_CUSTOM_SPECIMEN_TREE`.
   - Stylized Ground, Terraces, Flora & Chinese-Garden Waterfronts: **`CAMPUS_ASPHALT_MAT` + `CAMPUS_CURB_GRAY_MAT`**, **`buildStylizedSteppedTerrace()`** (`campus-garden-kit.js`), **`buildChineseGardenWaterfront()`** (`campus-waterfront-kit.js`), plus shared ecosystem kits (`campus-pikmin-flora.js`, `campus-clover-dandelions.js`, `campus-birds.js`) — ad-hoc photorealistic Voronoi/cobble ground textures are hard-blocked by `TEMPLATE_PHOTOREAL_GROUND_TEX`.
   - Curated Foliage Zones: tag handcrafted park/plaza groups with **`group.userData.curatedFoliage = true`**.
5. **Chinese-Garden Waterfront Enclosure Standard (`campus-waterfront-kit.js`)**:
   - **NEVER** wrap an entire pond in monotonous 360° stadium-bleacher steps or scatter tiny glued-on pebble warts.
   - Orchestrate the **6 Classical Chinese-Garden Shoreline Archetypes** (`formal_tiered_quay ≤22%`, `open_minimal_edge 30–42%`, `layered_promontory_cape 22–30%`, `low_water_ledge 14–22%`, `detached_water_reef 2–5 clusters`, `cove_bridge_collar`) using bold `3–5.5m` asymmetric 6-vertex cut-stone planes (`#d4dae2` + `emissive: 0x4e556b @ 0.16`), mitered breathing graphic white foam skirts (`#f0f8ff`, `0.22m` sheer / `0.40–0.46m` reefs), and **`isInsideWaterfrontStructure()`** 100% plant avoidance.
   - **Visual Unity Across Bridges**: Both sides of any bridge spanning connected water MUST share the **exact same** watercolor stone texture, base tint, lavender shadow bounce, and foam style. Always enforce `|offWater| - maxDev ≥ 0.20m` (hides dark basin wall), inner collar stagger `≥ 13cm` (`coplanarV = 0`), and `*_TopCap` naming on turf-capped reefs (`foliageRecvShadow = 0`).
6. **Mandatory Shared Vehicle Templates (Hard-Locked — ZERO Hand-Built Box Cars/Bikes/Scooters)**:
   - Cars: **`createCampusCar(bodyHex, 'sedan' | 'suv' | 'mini')`** + **`finalizeCampusCarRegistry(root, colliders)`**.
   - Bicycles & E-Scooters/E-Motos: **`addCampusBikesBatch(parent, items, { name })`** with exact keys **`{ x, y, z, yaw, color, isScooter }`** + **`finalizeCampusBikeRegistry([root])`**. Hand-built vehicles or misused keys (`rotY`/`kind: 'ebike'`) are hard-blocked (`exit 1`).
7. **Compact Rectangular Diorama & Machine-Readable Redline Polygon**:
   - Define `redlinePoly` / `campusBoundary`. Tightly hug the real campus and immediate perimeter roads/water; **NEVER** build perimeter mountain rings; off-campus surroundings use minimal neutral gray massing only (`castShadow = false`, zero windows/textures/trees/lawns) — hard-blocked by `OFF_CAMPUS_DETAIL_VIOLATION`.
8. **12m/18m Close-Up & 40m Midrange Seam Verification Required**:
   - Passing aerial views is NEVER sufficient. Run `fidelity-gate` (L1 buildings + `--emit-closeup-spec` for 18m face-level & 40m 45° street-seam shots), `road-xray` (0.125m micro-XRay), `flicker_gate` (`coplanarH/V=0, consoleErr=0`), and `verify_shot --audit-seams` (12m close-ups), and inspect rendered PNGs visually before declaring done.
9. **Clean Roofline Hard Lock — ZERO Rooftop Equipment (Zero Exemptions)**:
   - Building roofs MUST keep ONLY architectural structure (main roof deck/tiles, eaves, parapets & coping, architectural skylights, or planted roof terraces).
   - **NEVER** model rooftop equipment or mechanical clutter of any kind — including solar panels, solar water heaters, rooftop AC outdoor units / HVAC chillers / cooling towers, exhaust fans/vents/hoods, rooftop mechanical louver screens, or rooftop equipment rooms/catwalks/maintenance walkways (hard-blocked with `exit 1` by `TEMPLATE_ROOFTOP_EQUIPMENT` in `verify_demo3d.mjs` and `ROOFTOP_EQUIPMENT_FORBIDDEN` in `building_fidelity_gate.mjs`).
10. **Multi-Floor 1:1 Interior & Drop-In Custom Scene Standard**:
    - Mount detailed interiors in isolated world space (`x >= 1200` core, or `x >= 7200` via `custom-scene-registry.js`), render **1 active floor at a time with a 2–3 floor LRU cache**, keep `getGroundY`/`isBlocked` strictly read-only, use differentiated 1F / mid-floor / top-floor stairwells + column-clearance furniture placement, and expose a unified 2D vector floor map (`campus-indoor-map.js`).
11. **Same-Pose Photo Critique & Isolated Git Worktree Co-Creation Sandbox**:
    - For photo-driven refinement, match each field photo's `cameraPose` (`{ x, z, targetX, targetZ, pitchHint }`) to generate side-by-side `[Field Photo | Same-Pose 3D Render]` critique plates.
    - For web-based 3D co-creation (3D screenshot red-pen/blue-arrow annotation → multi-turn AI edits or new drop-in scenes), isolate every task in a dedicated `ai/<taskKey>` git worktree (`worktree_mgr.mjs`) with strict single-building / custom-scene `allowedFiles` whitelist enforcement and before/after visual review before merging.

---

## The 6-Step Hard-Locked Golden Path (v4.6)

### Step 1 · Fuse Official Plan × 4-Season Satellite Base & Verify `<1.5m` Alignment
```bash
# 1) Initialize or import OSM/CAD base (skip if already exists)
node packages/workflow-tools/src/campus_cli.mjs init-map --id=<id> --name="<Campus Name>"

# 2) Download & align 4 multi-season satellite maps (Summer/Winter/Autumn/Spring, 1m/px),
#    emit basemap_lock.json, 4-season 50% CAD alignment plate, 2m biome RLE & multi-season SAT_TREES
node packages/workflow-tools/src/multi_sat_base.mjs --map=<id> --write

# 3) Inspect <id>_sat_4season_align.png (must align <1.5m across all 4 sources)
#    and <id>_sat_foliage_preview.png (verify in-redline lawns & evergreen/deciduous species balance)
#    Cross-check against Official Campus Plan to fix any missing new buildings, names, or vista corridors.
```
For single-orthophoto small sites, lock directly with `basemap-lock --campus=<id> --base-map=... --bounds=... --approve` and freeze the 50m progress grid via `scan-grid --map=<id> --grid=50 --apply`.

### Step 2 · Plan & Capture Fixed-Point 360° Panoramic Photos (`P01..Pn`) + `1×` Landmark Shots
1. Audit missing facades per district (`specs/FACADE_EVIDENCE_LEDGER.md`) and generate a numbered point map (`P01..Pn`) on the locked Summer satellite mosaic (`specs/<id>_pano_points.json` + phone PNG).
2. Field capture: stand still at each `P01..Pn` (1.8–2.0m pole, static 72MP/HDR 360° photo, `EV -0.3`, GPS Link on) and take **1–2 ordinary `1×` phone elevation shots** for every `0`-photo P0 landmark. Record `cameraPose` for side-by-side critique plates.
3. Optional street-corridor sweep only: `node packages/workflow-tools/src/campus_cli.mjs pano-ingest --video="<walk.mp4>" --campus=<id> --stops=20`.

### Step 3 · Author 2D Site Plan (`site-plan.svg`) OR Mount Multi-Season Satellite Ground + Trees
- **Small/Medium Curated Sites**: Author `specs/site-plan.svg` and pass the `<0.2s` 2D overlay gate:
  ```bash
  node packages/workflow-tools/src/campus_cli.mjs compile-site \
    --svg="packages/map-system/maps/<id>/specs/site-plan.svg" \
    --overlay="packages/map-system/maps/<id>/specs/basemap_orthophoto.png" \
    --out-overlay="packages/map-system/maps/<id>/specs/site_overlay_preview.png" \
    --emit-js="packages/map-system/maps/<id>/<id>-site-plan.js" \
    --export-name="<UPPER>_SITE_PLAN" --min-align=0.70 --min-hardscape-iou=0.65
  ```
- **Large Multi-Hectare Campuses**: Mount `createSatBiomeGroundMaterial()` + `applyWorldXZPlanarUV()` (`campus-sat-ground.js`) on the in-redline base plate and feed `SAT_TREES` (deduplicated against hero/avenue trees & vista corridors) into `createCozyTreeGroup()`.

### Step 4 · Build Waterfronts, Flora/Wildlife, Vehicles, Blueprints & 1:1 Interiors
- **Waterfronts & Gardens**: Import `buildChineseGardenWaterfront()` (`campus-waterfront-kit.js`), `campus-pikmin-flora.js`, `campus-clover-dandelions.js`, `campus-birds.js`, and `campus-rounded-apron.js`. Keep bridge-left & bridge-right in one unified visual system.
- **Vehicles**: Reuse `createCampusCar()` and `addCampusBikesBatch()` with world-level `reset*` / `finalize*` registry calls.
- **Buildings**: Author declarative `campus-blueprint/v2` JSON (`validate-blueprint`) or photo-verified L1 zones with **zero rooftop equipment**.
- **Interiors & Drop-In Scenes**: Follow `references/interior_and_cocreation_paradigm.md` (single-floor LRU + `campus-indoor-map.js` + `custom-scene-registry.js`).

### Step 5 · Run All Automated Hard Gates (`fidelity-gate` → `fast-gate` → `road-xray` → `flicker_gate`)
```bash
node packages/workflow-tools/src/campus_cli.mjs fidelity-gate --campus=<id> --emit-closeup-spec="tmp/closeups_<id>.json"
node packages/workflow-tools/src/campus_cli.mjs fast-gate --campus=<id> --format=json
node packages/workflow-tools/src/campus_cli.mjs road-xray --campus=<id>
node packages/workflow-tools/src/flicker_gate.mjs --campus=<id>
# Or all-in-one:
node packages/workflow-tools/src/campus_cli.mjs check --campus=<id> --all-gates
```

### Step 6 · 12m/18m/40m Close-Ups, Same-Pose `P01..Pn` Photo Critique & Ledger Update
```bash
node packages/workflow-tools/src/verify_shot.mjs --campus=<id> --audit-seams --no-hud --out="tmp/seams_<id>"
node packages/workflow-tools/src/verify_shot.mjs --campus=<id> --audit-4d --contact-sheet --no-hud --out="tmp/audit4d_<id>"
node packages/workflow-tools/src/campus_cli.mjs status --map=<id>
```
**Inspect rendered contact sheets and same-pose `P01..Pn` comparison plates visually** before declaring done. If Round 3 still reveals new defects of the same class, stop patching symptoms and fix the upstream 2D plan, satellite mask, or blueprint instead.
