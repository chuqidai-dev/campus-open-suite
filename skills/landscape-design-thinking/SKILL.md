---
name: landscape-design-thinking
description: >-
  Landscape architecture & site-planning workflow for reading campus plans,
  aerial/ground panoramas, and multi-season satellite imagery to design authentic,
  spatially coherent 3D outdoor spaces (axes, figure-ground hierarchy, unified paving
  families, seamless road/drop-off topology, massed planting architecture, and
  same-angle panorama verification).
---

# Landscape Design Thinking Skill

Use this skill whenever designing, auditing, or upgrading campus plazas, axial promenades, circular/crescent drop-offs, courtyards, parks, planting layouts, or road-to-building transitions. Pair with [`skills/campus-builder/SKILL.md`](../campus-builder/SKILL.md) and [`docs/LANDSCAPE_HARD_RULES.md`](../../docs/LANDSCAPE_HARD_RULES.md) for technical engine and compliance hard locks.

## Core Discipline: Think Like a Landscape Architect Before Touching Code

### 1. Evidence Triad First (Never Design From Satellite Alone)
Before moving a single vertex, open **all three** real sources for the target zone (kept strictly on your local machine — never committed to git) and write a 4-line site memo:
1. **Top-down satellite (leaf-off winter preferred)** → exact world geometry, alignments, axis angle, widths, parking bays.
2. **Aerial oblique panorama (drone / elevated views)** → true paving color/material (pale concrete vs dark asphalt vs granite!), spatial enclosure, canopy massing vs open gathering lawns, curb transitions.
3. **Ground eye-level panorama** → human scale, stepped pedestals, low clipped hedges, lighting rhythm, tree species silhouette (e.g., royal palms vs banyans vs ginkgo).

If archived local reference panoramas exist in your gitignored `raw_assets/<id>/`, **inspect them before coding**. Never guess material or planting details when a photo of that exact spot is sitting on disk.

### 2. Plan-Reading Grammar (5 Layers)
Decompose every site plan into 5 distinct layers:
1. **Figure-Ground & Open Space**: Distinguish **positive civic voids** (gathering squares, ceremonial lawns meant to stay OPEN for sightlines and events) from **structured circulation** and **framed edges**. Never drop isolated benches, tree-pits, or flowerbed boxes in the middle of an open ceremonial square unless confirmed in photos.
2. **Axis, Symmetry, Nodes & 4-Line Master-Axis Parallel Lock**: Locate the primary architectural datum (portico center + dominant block azimuth `θ_master` reported by `auditCorridorParallelism` in `logic_gate.mjs`). Never carry over `1.5°–9.0°` OSM crowd-traced skew between adjacent roads, long building facades (plus attached stair towers/porticoes), courtyard slab edges, campus boundary fences, or adjacent outer arterials — lock all 4 parallel lines to the single `θ_master` and derive paired lawns, courtyard slabs, allees, and bollards parametrically from that axis instead of hand-typing slightly trapezoidal corners.
3. **Hardscape Material Hierarchy**:
   - Use **one unified muted paving family** for civic plazas, ceremonial walks, wing forecourts, and **light-concrete crescent drop-off/parking bays** (subtle low-contrast joints — never stark white bathroom-grid tiles!).
   - Reserve **dark asphalt** strictly for through vehicular arterial roads.
   - Maintain crisp **granite curb edges** (`getSharedGraniteCurbMat()`) at every lawn-to-paving transition and flush level openings at every pedestrian/vehicular mouth.
4. **Zero Dangling Circulation**:
   - Every curved drive, parking crescent, or promenade **MUST originate and terminate inside a plaza, forecourt, or road junction** — zero floating banana-shaped asphalt strips ending abruptly inside grass.
   - Align vehicular parking cars parametrically along the exact curve tangent (`CatmullRomCurve3.getPointAt` / `getTangentAt`) sharing the single control-point constant with the drive geometry.
5. **Planting Architecture (Structure → Massing → Specimen)**:
   - **Structure first**: Continuous canopy *allees* (列植行道树, e.g., tall rhythmic palms or ginkgos along ceremonial axes) and dense mature framing groves wrapping outer plaza edges for spatial enclosure (围合感).
   - **Massing second**: Low continuous clipped hedges (`BoxGeometry + CAMPUS_HEDGE_MAT`, `receiveShadow=false`) hugging lawn borders, pedestals, and building bases. **Never scatter lone meatball shrub clusters randomly across open grass.**
   - **Accent third**: Formal parterre flowerbeds (`placeFormalFlowerBed`) strictly at confirmed ceremonial thresholds, gates, or monument bases — never slapped awkwardly sideways on plain plaza edges.
   - **Evidence-Only Signature Species Lock**: Never default to planting `weeping_willow`, `bamboo`, `palm`, or `oil_pine` simply because there is a lake or garden — ONLY plant signature species after verifying in real ground/street-view/aerial photos that those exact species exist there; otherwise default to regular regional broadleaf trees (`huai`/`ginkgo`/`sycamore`) and standard evergreen shrubs.
   - **Clear Vistas**: Add `vistaClearZones` over open ceremonial plazas and drop-off drives (`add_whitebox_exclude.mjs --vista=...`) so auto-generated `SAT_TREES` do not punch holes through sunlit gathering space.

### 3. Human-Scale Details (Verify Against Ground Panorama)
- **Flagpoles & Monuments**: Match real pedestal geometry (e.g., chamfered/octagonal 3-tier granite steps) + backing hedge + grounded clearance.
- **Canopy Silhouettes**: Give tall palms and specimen trees faithful proportions and rhythmic 6–7m spacing using unified `CozyTrees v2.0` (`createCozyTreeGroup`).
- **Elevation Discipline**: Stagger overlapping slab tops by ≥25–40mm cleanly (e.g., road `0.20`, civic stone `0.25`, lawn `0.26`, stepped pedestal `0.30+`) with zero coplanar overlap and zero curb gaps.

### 4. Mandatory Verification Matrix & Fast 1-Pass Road-XRay Triage
Never sign off a landscape refinement until you visually inspect **3 pairs** side by side:
1. `[Winter Satellite Crop | 3D Top-Down]` → geometry, symmetry, zero stubs, zero stray trees inside open plazas.
2. `[Real Aerial Panorama | 3D 3/4 Oblique]` → paving color/tone unity, crescent drive continuity, canopy enclosure, openness of ceremonial plaza, **and 45° along-street 4-line parallelism check (`facade ↔ courtyard edge ↔ carriageway ↔ fence/outer road` zero tapering wedges)**.
3. `[Real Ground Panorama | 3D Eye-Level]` → pedestal/hedge/tree silhouette, human scale, curb & seam cleanliness.

**Fast 1-Pass Road-XRay Triage (Never Whack-a-Mole One Defect Per Round)**:
- Run `road-xray --isolated` with all streaming/deferred zones flushed (`flushAllDeferredZones()`) and inspect **22m Junction Work Orders (`junctionTickets`) + per-defect culprit mesh names (`culprits`)** first.
- Bucket all defects in 2 minutes and fix the whole batch in ONE pass before re-scanning: **(A) Material/Naming false positives** (explicit semantic `.name` on shared dark-brick/road/curb materials, `userData.campusTreeAux` on tree-pit soil, clean names on bollards/turnstiles/boom-arms/cars, never reuse curb material for buried sidewalk pedestals); **(B) Entrance landing closure** (`≥2.4m` granite pedestrian forecourt where a courtyard drive meets a main doorway); **(C) True dead-end stubs** (connect per winter satellite, remove, or convert to `2.6m` filleted footway); **(D) Generator/contour upgrades** (`≥3` similar curb breaks/protrusions → `0.125m` real-asphalt contour auto-punching + inner-aligned sidewalks at `pos + dir*0.125`, or 2D planar-partition `campus-site-compiler.js`).

Plus all automated gates (`npm run verify`, `npm run hygiene`, `flicker_gate.mjs`, `road_xray_gate.mjs`, building accessibility `≤5.0m`, `CONSOLE_ERRORS: 0`).
