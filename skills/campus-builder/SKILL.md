---
name: campus-builder
description: Hard-locked, zero-hallucination workflow (v4.2) for building high-precision 3D watercolor-pixel campuses using 2D basemap alignment locks, vector-polygon planar-partition compilation, declarative building blueprints, 0.125m micro-XRay, anti-flicker, and automatic 12m seam close-up audits.
---

# Campus Builder Skill (Workflow v4.2 · Hard-Locked Golden Path)

Use this skill whenever creating a new 3D campus map, expanding a district, or refining roads, plazas, landscapes, or L1 buildings in `campus-open-suite`.

## Absolute Non-Negotiable Redlines
1. **Basemap First — NEVER Hallucinate Coordinates**: You MUST lock a real external orthophoto / CAD master plan (`basemap-lock --approve`) and pass 2D translucent overlay alignment (`compile-site --overlay=<basemap> --min-align=0.70 --min-hardscape-iou=0.65`) BEFORE writing 3D ground or building code. Never use a self-generated `*-minimap-base.jpg` as a basemap.
2. **NO Hand-Stacked Ground Slabs or Curbs**: All campus terrain, roads, sidewalks, plazas, brick inlays, auto-curbs, and hedges MUST be authored in a single layered 2D SVG (`specs/site-plan.svg`) and compiled via `compileSitePlanToThree()` (Site Compiler v2 — 6-layer vector polygons + shared singleton materials). Never hand-stack overlapping `addBox` / `buildProfiledRibbonGeo` slabs for new maps.
3. **4 Mandatory Shared Landscape Singletons (Template Bloodline Lock)**:
   - Grass / Lawns: **`CAMPUS_LAWN_MAT`** (`0.30m` pixel mosaic + yellow-white flowers) — custom lawn materials are hard-blocked (`exit 1`) by `TEMPLATE_CUSTOM_LAWN_MAT`.
   - Hedges: **`CAMPUS_HEDGE_MAT`** with **`receiveShadow = false`** — hard-blocked by `FLICKER_ERR_FOLIAGE_RECV_SHADOW`.
   - Trees: **`createCozyTreeGroup` / `createCampusPixelCanopyGeometry`** (`receiveShadow = false`).
   - Roads & Curbs: **`CAMPUS_ASPHALT_MAT` + `CAMPUS_CURB_GRAY_MAT`** (automatically bound by `compileSitePlanToThree`).
4. **Mandatory Shared Vehicle Templates (Hard-Locked — ZERO Hand-Built Box Cars/Bikes/Scooters)**:
   - **Cars (`campus-cars.js`)**: ALL parked or drivable cars MUST call **`createCampusCar(bodyHex, kind)`** using the 3 fixed unified templates (`kind`: `'sedan'` | `'suv'` | `'mini'`, palette `CAMPUS_CAR_PALETTE`, wheels touch `y = 0`, front faces `+Z`), positioned at exact pavement `y` with `car.rotation.y = yaw`, and finalized once at world assembly via **`finalizeCampusCarRegistry(root, colliders)`** (instant 9-InstancedMesh batching + `KeyF` drivable interaction + collider sync).
   - **Bicycles & E-Scooters / E-Motos (`campus-bikes.js`)**: ALL bicycles and electric scooters/mopeds MUST call **`addCampusBikesBatch(parent, items, { name })`** and finalize via **`finalizeCampusBikeRegistry([root])`**. Every item MUST use exact keys **`{ x, y, z, yaw, color, isScooter }`** (`isScooter: false` = 26" campus bicycle; `isScooter: true` = wide-tire electric scooter / e-moto; NEVER pass legacy `rotY` or `kind: 'ebike'`). Seat strictly on hardscape (`plaza` / `sidewalk` / `parking`), `≥ 0.75m` clear of hedges and curbs.
   - **Hard-Blocked (`exit 1`)**: Hand-assembling cars, bicycles, e-scooters, or motorcycles from `THREE.BoxGeometry` / `THREE.CylinderGeometry` is blocked by **`TEMPLATE_HANDMADE_VEHICLE`**; passing wrong keys (`rotY` / `kind: 'ebike'`) into `addCampusBikesBatch` is blocked by **`TEMPLATE_VEHICLE_API_MISUSE`**.
5. **Compact Rectangular Diorama Standard**: Map bounds tightly hug the real campus and immediate perimeter roads/water only. **NEVER** build perimeter mountain rings (`TEMPLATE_PERIMETER_MOUNTAIN` hard-blocked) or oversized empty borders; off-campus surroundings use minimal neutral gray massing only (zero off-campus trees/lawns).
6. **12m Close-Up Seam Verification Required**: Passing 40m–150m aerial views is NEVER sufficient. You MUST run `road-xray` (0.125m micro-XRay), `flicker_gate` (`coplanarH/V=0, consoleErr=0`), and `verify_shot --audit-seams` (auto 12m close-up contact sheet) and visually inspect the rendered images before declaring done.

---

## The 5-Step Hard-Locked Golden Path

### Step 1 · Lock External Basemap & Coordinate Grid
```bash
# 1) Initialize map (skip if already exists)
node packages/workflow-tools/src/campus_cli.mjs init-map --id=<id> --name="<Campus Name>"

# 2) Lock real external orthophoto / CAD master plan (writes sha256 specs/basemap_lock.json)
node packages/workflow-tools/src/campus_cli.mjs basemap-lock \
  --campus=<id> \
  --base-map="packages/map-system/maps/<id>/specs/basemap_orthophoto.png" \
  --bounds=minX,maxX,minZ,maxZ \
  --approve

# 3) Freeze 50m spatial progress ledger
node packages/workflow-tools/src/campus_cli.mjs scan-grid --map=<id> --grid=50 --apply

# 4) Optional · 360° Panoramic Walk-Around Video Ingest (zero blind spots!)
# Track A (instant <10s): 4-way rectilinear de-warp + auto nadir head-crop + loop overview sheet
# Track B (--sfm, best with raw 4K/5.7K 360° MP4 + COLMAP 4.2): rigid 4-cam 360° rig + loop-closure 3D trajectory & Sim(2) anchors
node packages/workflow-tools/src/campus_cli.mjs pano-ingest \
  --video="<360_walk.mp4>" --campus=<id> --stops=20 [--sfm --anchors="t0:x0,z0;t1:x1,z1"]
```

### Step 2 · Author 2D Layered `site-plan.svg` & Pass `<0.2s` Basemap Overlay Gate
Author all ground layers in `packages/map-system/maps/<id>/specs/site-plan.svg` (`1 SVG unit = 1 meter`, layers: `lawn`, `sidewalk`, `asphalt`, `parking`, `marking_yellow`, `marking_white`, `plaza`, `plaza_brick`, `water`, `hedge`), then compile and validate against the locked basemap:
```bash
node packages/workflow-tools/src/campus_cli.mjs compile-site \
  --svg="packages/map-system/maps/<id>/specs/site-plan.svg" \
  --overlay="packages/map-system/maps/<id>/specs/basemap_orthophoto.png" \
  --out-overlay="packages/map-system/maps/<id>/specs/site_overlay_preview.png" \
  --emit-js="packages/map-system/maps/<id>/<id>-site-plan.js" \
  --export-name="<UPPER>_SITE_PLAN" \
  --min-align=0.70 \
  --min-hardscape-iou=0.65
```
- **Inspect `site_overlay_preview.png`** immediately (red = invented SVG walkway/plaza; blue = missed basemap hardscape). Fix SVG until `outdoorHardscapeIoU >= 0.65` and visually aligned before writing any 3D code.
- This writes `specs/site_overlay_lock.json` (`sourceSha256` + `basemapSha256` + auto-extracted `seamHotspots`). If you later edit `site-plan.svg` without re-running `compile-site --overlay`, `fast-gate` will hard-fail with `SITE_SVG_HASH_STALE`.

### Step 3 · Compile 3D Site (v2 Vector Materials) & Author Declarative Building Blueprints
- In `<id>-surroundings.js`, call **`compileSitePlanToThree(group, SITE_PLAN, { baseY: 0.04, curbWidth: 0.36, extrudeHedges: true, cutoutWater: true })`** and seat all prefabs at the returned `elevations.walk` (`0.100m`).
- For parked/interactive vehicles in `<id>-surroundings.js` & `<id>-world.js`, **ALWAYS** reuse the unified templates (see `starter-surroundings.js` & `starter-world.js`):
  - Cars: `const car = createCampusCar(CAMPUS_CAR_PALETTE[i], 'sedan' | 'suv' | 'mini'); car.position.set(x, y, z); car.rotation.y = yaw; group.add(car);`
  - Bikes & E-Scooters/E-Motos: `addCampusBikesBatch(group, [{ x, y, z, yaw, color, isScooter: false | true }], { name: '<Id>_Vehicles' });`
  - World assembly (`<id>-world.js`): call `resetCampusCarRegistry(); resetCampusBikeRegistry();` before building, then `finalizeCampusCarRegistry(root, colliders); finalizeCampusBikeRegistry([root]);` after building.
- For buildings, prefer declarative `campus-blueprint/v2` JSON (`specs/blueprints/*.blueprint.json` + `buildBuildingFromBlueprint()`) with `footprint.baseY = elevations.walk` (`0.10m`) and validate every blueprint:
```bash
node packages/workflow-tools/src/campus_cli.mjs validate-blueprint \
  --file="packages/map-system/maps/<id>/specs/blueprints/<building>.blueprint.json" --format=json
```
- For bespoke L1 landmark photos: extract a concise photo feature checklist (massing, bay rhythm, primary/secondary wall palette, `#768` glass tier, roof silhouette) before coding, and review side-by-side via `verify_shot --compare-ref`.

### Step 4 · Run All Automated Hard Gates (`fast-gate` → `road-xray` → `flicker_gate`)
```bash
# 1) Syntax, imports, template bloodline locks, CAD logic, AND sha256 basemap/overlay lock freshness
node packages/workflow-tools/src/campus_cli.mjs fast-gate --campus=<id> --format=json

# 2) Live 3D 0.125m sub-meter curb/paving micro-XRay (catches curb horns, trapped grass slivers, protruding paving corners)
node packages/workflow-tools/src/campus_cli.mjs road-xray --campus=<id>

# 3) Live 3D anti-flicker gate (coplanarH=0, coplanarV=0, foliageRecvShadow=0, badTex=0, reflGlass=0, CONSOLE_ERRORS=0)
node packages/workflow-tools/src/flicker_gate.mjs --campus=<id>
```
Or run everything in one command:
```bash
node packages/workflow-tools/src/campus_cli.mjs check --campus=<id> --all-gates
```

### Step 5 · Auto 12m Seam Close-Ups, Side-by-Side Photo Critique & Ledger Update
```bash
# 1) Auto-capture 6 x 12m close-ups of highest-risk curb corners, plaza joints, brick seams & water edges + contact sheet
node packages/workflow-tools/src/verify_shot.mjs --campus=<id> --audit-seams --no-hud --out="tmp/seams_<id>"

# 2) 4D overview + L1 building side-by-side comparison (when reference photos exist)
node packages/workflow-tools/src/verify_shot.mjs --campus=<id> --audit-4d --contact-sheet --no-hud --out="tmp/audit4d_<id>"

# 3) Refresh machine progress ledger (NEVER self-report unverified percentages)
node packages/workflow-tools/src/campus_cli.mjs status --map=<id>
```
**Inspect `contact_sheet.png` from `--audit-seams` with your own eyes** before reporting completion. If Round 3 still reveals new defects of the same class, stop patching symptoms and fix the upstream `site-plan.svg` or blueprint instead.
