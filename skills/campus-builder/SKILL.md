---
name: campus-builder
description: >-
  Hard-locked, zero-hallucination workflow (v5.1) for building high-precision 3D
  watercolor-pixel campuses, classical Chinese-garden waterfronts, and 1:1 multi-floor
  interiors. Combines the Two-Step Campus Build Flow (① Foundation Base -> ② L1 Landmark
  Sculpting), Official Campus Plan × 4-Source Multi-Season Satellite fusion, Landscape Design
  Thinking, archetype & entrance-aware L1 fidelity-gate (building|gate|pavilion|monument +
  2.1m eye-level entrance & 18m/40m close-ups), main-entrance first-priority hard lock,
  360° uninterrupted under-bridge/path Chinese-garden banks + zero-grass-slope deepPit,
  clean-roofline & compliance desensitization hard lock (Gate 2C), shared interior-kit +
  proximity auto-doors, CozyTrees v2.0 + Layer-7 shadow proxies + HLOD, 0.125m micro-XRay,
  and anti-flicker hard gates.
---

# Campus Builder Skill (Workflow v5.1 · Hard-Locked Golden Path)

Use this skill whenever creating a new 3D campus map, upgrading an existing campus base with multi-season satellite imagery, designing gardens/waterfronts, building 1:1 multi-floor interiors, planning field photo surveys, or refining roads, plazas, landscapes, or L1 buildings in `campus-open-suite`.

> Companion single-source guides inside this repo:
> - [`docs/TWO_STEP_WORKFLOW.md`](../../docs/TWO_STEP_WORKFLOW.md) (Two-Step Campus Flow `① Build Foundation Base → ② Sculpt Individual Landmarks` + Pitfall Ledger)
> - [`docs/LANDSCAPE_HARD_RULES.md`](../../docs/LANDSCAPE_HARD_RULES.md) (9 Landscape & Road Hard Rules + Human-Scale Sidewalk Grading)
> - [`skills/landscape-design-thinking/SKILL.md`](../landscape-design-thinking/SKILL.md) (Landscape architect 3-source evidence & 5-layer site-reading grammar)
> - [`references/waterfront_and_multisat_paradigm.md`](./references/waterfront_and_multisat_paradigm.md) (6-archetype Chinese-garden waterfronts & 4-season satellite fusion)
> - [`references/interior_and_cocreation_paradigm.md`](./references/interior_and_cocreation_paradigm.md) (multi-floor 1:1 interiors, LRU caching, same-pose photo critique & git-worktree AI co-creation sandbox)

## Absolute Non-Negotiable Redlines
1. **Two-Step Sequence Lock (`① Build Foundation Base → ② Sculpt Landmarks`) + Master-Axis Parallel Lock**:
   - NEVER jump into L1 facade carving or furniture scattering on an unaligned, dangling-road, or unapproved campus base. Lock the basemap (`<2m`), clean old ghosts, **run `auditCorridorParallelism` (`logic_gate.mjs`) to eliminate `1.5°–9.0°` OSM skew across roads, long building facades, courtyard edges, and boundary fences**, enforce `≤5.0m` building accessibility, and compile clean lawns BEFORE sculpting landmarks.
   - If you discover skewed foundations, wedge-pinched corridors, dead-end stubs, or overlapping ghost meshes while sculpting a building, STOP and fix the foundation base first.
2. **Official Plan × Multi-Season Satellite Base Lock — NEVER Hallucinate Coordinates**:
   - Every map MUST pass an approved external basemap lock (`basemap_lock.json`, `<1.5–2.0m` error; self-generated `*-minimap-base.*` files are rejected!) AND either:
     - **Small/medium sites**: `specs/site-plan.svg` compiled via `compile-site --overlay=<basemap> --min-align=0.70 --min-hardscape-iou=0.65` (generates `site_overlay_lock.json` with `sha256` hash lock); OR
     - **Large campuses**: 4-source multi-season satellite fusion (`multi_sat_base.mjs`: Summer / Winter leaf-off / Autumn / Spring) + NCC alignment (`auto_align_basemaps.mjs`) + shared runtime base world (`packages/map-system/src/base-world/`).
   - **Never** invent plazas, walkways, rivers, or buildings from imagination. Blind spots MUST be marked `L3` (unverified — do not fabricate).
3. **2D Planar-Partition & Single-Source Shared Paving / Water / Lawns**:
   - Compile outdoor hardscapes via `compileSitePlanToThree()` (`site-plan/v1` + Site Compiler v2), `buildBooleanFilletedFootwayNetwork()` (`campus-ruler-paths.js`), or `createSatBiomeGroundMaterial()` (`campus-sat-ground.js`).
   - Roads use `CAMPUS_ASPHALT_MAT` + `CAMPUS_CURB_GRAY_MAT` + `getSharedGraniteCurbMat()`; driveway/branch fillets use `campus-rounded-apron.js`; lawns use `CAMPUS_LAWN_MAT`; hedges use `BoxGeometry + CAMPUS_HEDGE_MAT` (`receiveShadow = false`).
   - **NEVER** break a real asphalt road with stone slabs just to hide road markings — suppress markings inside the intersection/forecourt box instead.
4. **Classical Chinese-Garden 6-Archetype Block-Plane Waterfronts (360° Uninterrupted Under-Bridge/Path & Zero-Grass-Slope Deep Pit)**:
   - Build organic ponds/lakes/canals with `campus-waterfront-kit.js` (`buildContinuousChineseGardenBank` with `maxTopYAt` full-polygon cap guard so stone banks run 360° uninterrupted underneath roads, stone causeways, bridges, and timber decks without gaps; plus `buildStylizedSteppedTerrace`, `buildLayeredStoneCoping`, `buildStylizedBoulders`, `buildOverhangingStoneSteps`, `buildTimberBoardwalkDeck`, `buildWaterfrontPlazaRetainingWall`) and `campus-water-shader.js` / `campus-aquatic-plants.js`.
   - Pass `options.chineseGardenWaterIds` into `buildCampusBaseWorld()` to activate `GARDEN_BASIN_LAND_PROFILE` + `wb.deepPit` steep-drop underwater depth tinting so lawns terminate cleanly behind the stone coping (`+0.04m`) with zero submerged green grass ramps.
5. **Solidified Foliage, CozyTrees v2.0, Layer-7 Shadow Proxies & Living Flora**:
   - All trees and shrubs MUST use unified `createCozyTreeGroup()` (`campus-cozy-trees.js` — supports `broadleaf`, `magnolia`, `cypress`, `cedar`, `cedar_tall`, `oil_pine`, `shrub`) with `receiveShadow = false` and `shadowSide: THREE.DoubleSide`, paired with Layer-7 low-poly shadow proxies to keep draw/shadow triangles lean.
   - Use `campus-universal-flora.js`, `campus-pikmin-flora.js`, `campus-clover-dandelions.js`, and `campus-birds.js` for wildflowers, blowable dandelions, 3D clover, and watercolor birds.
   - **NEVER** bypass `CozyTrees` with `_campus3to2Patched = 'custom_specimen'`, and **NEVER** fake ivy/vines with squashed green spheres (omit non-template elements cleanly).
6. **Unified Vehicle Templates & Clean API**:
   - Cars MUST use `createCampusCar(hex, 'sedan' | 'suv' | 'mini')` (`campus-cars.js`, spatial-grid detail LOD); bikes and e-scooters MUST use `addCampusBikesBatch(parent, [{ x, y, z, yaw, color, isScooter }])` (`campus-bikes.js`). Never use `rotY` or `kind: 'ebike'` or hand-built box vehicles.
7. **Compact Rectangular Diorama — ZERO Perimeter Mountain Rings & Unified Backdrop Gray**:
   - Define `redlinePoly` / `campusBoundary`. Tightly hug the real campus and immediate perimeter roads/water; **NEVER** build perimeter mountain rings; off-campus surroundings use unified soft backdrop gray only (`color: 0xbec8d2`, `emissive: 0xcdd8e3`, `emissiveIntensity: 0.17` day / `0` night, `roughness: 0.94`, `castShadow = false`, `receiveShadow = false`, zero windows/textures/trees/lawns) — hard-blocked by `OFF_CAMPUS_DETAIL_VIOLATION`.
8. **Archetype & Entrance-Aware Fidelity Gate + 2.1m Entrance / 12m / 18m / 40m Close-Up Verification**:
   - Automated gates ONLY enforce the engineering hygiene floor — they NEVER prove visual likeness! Never stuff fake windows onto windowless gates/archways/monuments to chase scores.
   - Run `fidelity-gate` (`--archetype=auto|building|gate|pavilion|monument`, plus `--emit-closeup-spec` which auto-emits **2.1m eye-level 10.5m main-entrance**, 18m face-level & 40m 45° street-seam shots), `road-xray` (0.125m micro-XRay), `flicker_gate` (`coplanarH/V=0, consoleErr=0`), and `verify_shot --audit-seams`, and inspect rendered PNGs visually side by side with real references before declaring done.
9. **Main Entrance First-Priority Architectural Hard Lock (Every L1 Building's #1 Ground Focus)**:
   - Because players roam at `1.7m` eye level, every L1 building's main entrance (and wing/unit entrances) MUST be authored as a dedicated flagship architectural sub-module — NEVER an afterthought of two thin sticks + a flat slab + a blank glass box:
     - **Road-to-Facade Setback Pre-Check**: Measure exact clearance to `plan.roads` BEFORE drafting any portico. When clearance `< 3.5m`, **MUST build a 1F recessed entrance loggia + overhead cantilevered skylight canopy (`y >= 3.4m`)** with ZERO ground steps/columns/cheek-walls encroaching on roads or sidewalks; outward-projecting porticos are allowed ONLY when clearance `>= 3.5m`.
     - **Zero Obstructions, Zero Clipping & Zero Submerged Steps**: Steps MUST start strictly above local plaza/sidewalk elevation (`Y_PLAZA` / `Y_SIDEWALK = 0.300m`, zero buried steps, zero raised dark nosing bars mimicking horizontal barricades). Keep the central doorway span 100% clear of columns, center handrails, lamps, or sunken bikes (declare ceremonial forecourts in `plan.noParkingZones`, enforced by `campus-ambient-life.js`). Stop wing walls, 1F plinths, and back-wall 1F windows cleanly clear of entrance doors (zero pillar-through-door, plinth-through-door, or window-through-door clipping). Place side handrails ONLY cleanly along outer cheek walls with exact tangent slope.
     - **Entrance 4-Piece Architectural Floor**: Every L1 entrance MUST include: (a) sculpted portico columns/portal surround aligned with 2F pilasters & beams, (b) recessed multi-panel framed glass double doors with bright transoms, mullions & vertical pull handles (100% compliant: zero text/card-readers/cameras), (c) continuous 1F arcade/terrace floor deck + architectural skylight/ribbed canopy or recessed ceiling soffit (zero hollow black under-door voids), and (d) seamless curbed granite apron/walkway connecting straight to the nearest plaza, courtyard path, or road sidewalk (zero grass-locked dead-end doors).
     - **Mandatory `y = 2.0–2.1m` Eye-Level `10m` Close-Up**: Every L1 building verification MUST capture and visually pass a `y = 2.0–2.1m` doorway close-up.
10. **Clean Roofline & Clean Exterior Hard Lock — ZERO Rooftop or Residual Utility Equipment (Zero Exemptions)**:
   - Building roofs MUST keep ONLY architectural structure (main roof deck/tiles, eaves, parapets & coping, architectural skylights, or planted roof terraces).
   - **NEVER** model rooftop equipment or mechanical clutter of any kind — including solar panels, solar water heaters, rooftop AC outdoor units / HVAC chillers / cooling towers, exhaust fans/vents/hoods, rooftop mechanical louver screens, or rooftop equipment rooms/catwalks/maintenance walkways; and on exteriors NEVER model standalone utility/substation houses, doorway card-reader boxes, outdoor industrial tank cages, exterior exhaust chimneys/ducts, or ground commercial chiller pads (hard-blocked with `exit 1` by `TEMPLATE_ROOFTOP_EQUIPMENT` / `TEMPLATE_COMPLIANCE_SENSITIVE` in `verify_demo3d.mjs` and `ROOFTOP_EQUIPMENT_FORBIDDEN` in `building_fidelity_gate.mjs`).
11. **Multi-Floor 1:1 Interior, Shared Interior Kit, Proximity Auto-Doors & Zero Real Room-Number Leakage**:
    - **Shared Interior Kit (`packages/world-kits/src/interior-kit/`)**: Reuse `interior-materials.js`, `interior-wall-compiler.js`, and `interior-props.js` — uniform full wall height per floor (camera-facing exteriors use full-height glazed `addCurtainWallRun`), warm beige wall-top caps **`0xe4ddd0`** (dark/black caps hard-blocked by `TEMPLATE_INTERIOR_DARK_WALL_CAP`), compact neutral plinth **`0x5c6670`** (`makeUniformPlinthShape(..., 0.28)`), CAD 90°/135°/45° mitered corners (zero cylinder bumps), and shared props (**zero** hydrants, extinguishers, cameras, power cabinets, or utility shafts).
    - Mount detailed interiors in isolated world space (`x >= 1200` core, or `x >= 7200` via `custom-scene-registry.js`), render **1 active floor at a time with a 2–3 floor LRU cache**, keep `getGroundY`/`isBlocked` strictly read-only, use differentiated 1F / mid-floor / top-floor stairwells + column-clearance furniture placement, and expose a unified 2D vector floor map (`campus-indoor-map.js`).
    - **NO Black Blocks / Glowing Portal Pads Under Feet**: NEVER place black squares, dark doormat blocks, glowing bars, or text portal mats on the floor at any enterable doorway or stair landing (hard-blocked by `TEMPLATE_PORTAL_FLOOR_PAD`).
    - **Universal Proximity Auto-Opening Doors**: EVERY enterable building entrance (exterior + interior exit) with doors MUST animate open smoothly on player approach (`userData.dynamic = true`, sliding or swinging open via `packages/world-kits/src/campus-auto-door.js`, with a warm vestibule behind exterior doors).
    - **ZERO Fabricated Room Signs & ZERO Real Room Numbers / Admin Department Names**: Keep indoor plaques text-free (geometric blank boards / neutral hall labels only) and NEVER hardcode or leak real room numbers (`101`, `305`, `1301`, etc.) or specific administrative office/job titles into source code, 2D floorplans, POIs, or NPC lines (`PRIVACY_INTERIOR_ROOM_NUMBER` hard-blocked; backed by `sanitizeIndoorPlan` in `campus-indoor-map.js`).
12. **Automatic Compliance Desensitization, Zero-Text Signage & Clean Source Comments Hard Lock (Zero Exemptions — Even When Visible in Field Photos)**:
    - **Zero Logos / IP / Privacy Leaks**: NEVER model third-party commercial brands/logos, real university/department crests (replace with minimal abstract dual concentric rings), calligraphy/serif copyrighted fonts (use neutral sans-serif ONLY for main campus gate & main building names), political leader inscriptions/signatures, QR codes, or real phone numbers.
    - **Zero-Text Road Signs & Signage Boards**: ALL road signs, traffic signs, directional signs, bulletin/notice boards, shop signs, transit signs, and indoor plaques/posters/menus MUST have **zero text** — preserve posts, frames, color bands, and abstract geometric placeholder bars only.
    - **Zero Indoor/Outdoor Surveillance & Fire/Utility Exposure**: NEVER model indoor or outdoor CCTV/dome/bullet cameras, face-recognition terminals, doorway card-reader boxes, fire hydrants, extinguisher boxes, evacuation maps, fire pump adapters, electrical/meter cabinets, electrical distribution/equipment/server rooms, standalone utility houses, outdoor tank/chiller cages, or pipe shafts (flush-seal recesses).
    - **Zero Photo-Filename or Sensitive-Trace Comments in Model `.js` Source**: NEVER leave external photo/video filenames (`.jpg/.png/.webp/.mp4`, `Camera_XHS_*`, `IMG_*`, `raw_assets/`) or security/fire/evacuation-map/substation/brand/phone/real-room-number provenance notes in model `.js` comments. Hard-enforced by `compliance_rules.mjs` inside `verify_demo3d.mjs` (`TEMPLATE_COMPLIANCE_SENSITIVE`) and `building_fidelity_gate.mjs` (`COMPLIANCE_SENSITIVE_FORBIDDEN`).
13. **Same-Pose Photo Critique & Isolated Git Worktree Co-Creation Sandbox**:
    - Keep all reference photos strictly on your local disk (`raw_assets/` is gitignored — NEVER commit or upload real photos).
    - Match each field photo's `cameraPose` (`{ x, z, targetX, targetZ, pitchHint }`) to generate side-by-side `[Field Photo | Same-Pose 3D Render]` critique plates, and isolate multi-turn AI edits inside dedicated `ai/<taskKey>` git worktrees (`worktree_mgr.mjs`) with strict single-building `allowedFiles` whitelists.

---

## The 6-Step Hard-Locked Golden Path (v5.1)

### Step 1 · Fuse Official Plan × 4-Season Satellite Base & Verify `<1.5–2.0m` Alignment (`① Foundation Base`)
```bash
node packages/workflow-tools/src/multi_sat_base.mjs --map=<id> --write
node packages/workflow-tools/src/auto_align_basemaps.mjs --ids=<id> --apply
```
For single-orthophoto small sites, lock directly with `basemap-lock --campus=<id> --base-map=<path> --approve`. Inspect the aligned 50% overlay PNG before writing any 3D code.

### Step 2 · Plan & Capture Fixed-Point 360° Panoramic Photos (`P01..Pn`) + `1×` Landmark Shots (Local Only)
1. Audit missing facades per district (`specs/FACADE_EVIDENCE_LEDGER.md`) and generate a numbered point map (`P01..Pn`) on the locked satellite mosaic (`specs/<id>_pano_points.json`).
2. Field capture: stand still at each `P01..Pn` (1.8–2.0m pole, static HDR 360° photo, `EV -0.3`, GPS Link on) and take **1–2 ordinary `1×` phone elevation shots** for every `0`-photo P0 landmark. Keep all photos local in gitignored `raw_assets/<id>/`.
3. Optional street-corridor sweep only: `node packages/workflow-tools/src/campus_cli.mjs pano-ingest --video="<walk.mp4>" --campus=<id> --stops=20`.

### Step 3 · Author 2D Site Plan (`site-plan.svg`) OR Shared Base World (`maps/_shared` / `base-world`)
- **Small/Medium Curated Sites**: Author `specs/site-plan.svg` and pass the `<0.2s` 2D overlay gate:
  ```bash
  node packages/workflow-tools/src/campus_cli.mjs compile-site --svg=packages/map-system/maps/<id>/specs/site-plan.svg --overlay=packages/map-system/maps/<id>/specs/basemap_orthophoto.png --out-overlay=tmp/overlay.png --min-align=0.70 --min-hardscape-iou=0.65
  ```
- **Large Multi-Hectare Campuses**: Use `packages/map-system/src/base-world/` (`buildCampusBaseWorld`, `campus-roads-builder.js`, `campus-block-lawns.js`, `campus-road-scale.js`) + `campus-sat-ground.js` + `campus-ruler-paths.js`, and use `add_whitebox_exclude.mjs` whenever replacing a whitebox building with an L1 sculpted zone.

### Step 4 · Sculpt L1 Landmarks, Entrances, Waterfronts, Flora/Wildlife, Vehicles & 1:1 Interiors (`② Landmark Sculpting`)
- Measure real elevation proportions AND road-to-facade entrance clearance BEFORE coding (aspect ratio, bay rhythm, crown/roof proportion, entrance setback `<3.5m` → 1F recessed loggia + overhead skylight canopy, 4-layer ground profile, and 360° hidden corners).
- Reuse `campus-waterfront-kit.js`, `campus-water-shader.js`, `campus-aquatic-plants.js`, `campus-cozy-trees.js`, `campus-universal-flora.js`, `campus-pikmin-flora.js`, `campus-clover-dandelions.js`, `campus-birds.js`, `campus-rounded-apron.js`, `campus-cars.js`, `campus-bikes.js`, `campus-auto-door.js`, `interior-kit/`, and `campus-blueprint-builder.js`.
- Verify every facade/skylight glass material sets `_isWindowGlass = true` / `_isSkylightGlass = true`, every roof & exterior is 100% equipment-free, and every comment/sign/interior passes `compliance_rules.mjs`.

### Step 5 · Run All Automated Hard Gates (`fidelity-gate` → `fast-gate` → `hygiene` → `road-xray` → `flicker_gate`)
```bash
node packages/workflow-tools/src/campus_cli.mjs fidelity-gate --campus=<id> [--archetype=auto|building|gate|pavilion|monument] --emit-closeup-spec=tmp/closeups.json
node packages/workflow-tools/src/campus_cli.mjs fast-gate --campus=<id> --stage=3bc
node packages/workflow-tools/src/hygiene_scan.mjs
node packages/workflow-tools/src/campus_cli.mjs check --campus=<id> --all-gates
```

### Step 6 · 2.1m Entrance / 12m / 18m / 40m Close-Ups, Same-Pose `P01..Pn` Photo Critique & Ledger Update
```bash
node packages/workflow-tools/src/verify_shot.mjs --campus=<id> --spec-file=tmp/closeups.json --no-hud --no-snow --out="tmp/closeups_<id>"
node packages/workflow-tools/src/verify_shot.mjs --campus=<id> --audit-seams --no-hud --out="tmp/seams_<id>"
node packages/workflow-tools/src/verify_shot.mjs --campus=<id> --audit-4d --contact-sheet --no-hud --out="tmp/audit4d_<id>"
node packages/workflow-tools/src/campus_cli.mjs status --map=<id>
```
**Inspect rendered contact sheets and side-by-side real-vs-3D comparison plates visually** (ideally with an independent reviewer context) before declaring done. If Round 3 still reveals new defects of the same class, stop patching symptoms and fix the upstream 2D plan, base-world compiler, or blueprint instead.
