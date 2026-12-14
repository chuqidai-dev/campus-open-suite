# Multi-Floor 1:1 Interior Modeling & Zero-Code AI Co-Creation Paradigm (v4.6)

This reference extends `SKILL.md` with two production-verified modeling workflows distilled from real 6–7 floor libraries, dormitories, underground shopping arcades, and web-based 3D co-creation sandboxes.

---

## Part 1 · Multi-Floor 1:1 Interior Modeling Standard

### 1. Coordinate Isolation & Lazy Single-Floor LRU Caching
- **Never** instantiate all 6–7 floors of a detailed building in the main outdoor scene simultaneously (causes severe DrawCall spikes, wall Z-fighting with exterior shells, and mobile OOM).
- Mount every standalone multi-floor interior at an **isolated world offset** (`x >= 1200` for core interiors; `x >= 7200` with `300m` spacing for drop-in custom interiors via `custom-scene-registry.js`).
- Keep **only the active floor visible** and retain at most **2–3 recently visited floors in an LRU cache** (floor switch latency drops to `18–35ms`, and DrawCalls stay under `140–220` per floor even with 800+ seats and full bookshelf matrices).
- **Read-Only Collision / Elevation Queries**: `getGroundY(x, z, curY)` and `isBlocked(x, z, curY)` MUST remain strictly pure/read-only. Never mutate or switch the active floor inside a physics or remote-player ground query (prevents 60Hz camera jitter when multiplayer avatars stand on different floors).

### 2. True Architectural Plan Alignment & Column-Clearance Solver
- Treat official floor plans / seat reservation maps (rotated to unified True North) as the single geometric source of truth rather than schematic fire-escape sketches.
- Use a **structural-column clearance solver** when placing dense desks, bookshelves, and sofas so zero furniture intersects structural columns, and always compute collision boxes along the local parent chain (never rely on stale `matrixWorld` during build time).
- **Differentiated Stairwells by Floor Role**:
  - `1F`: Ascending flight + sealed under-stair enclosure (never a hollow hole below).
  - `2F .. (N-1)F`: Clear ascending & descending flights separated by a solid mid-landing core wall so the upper flight never blocks the downstairs opening.
  - `Top Floor (NF)`: Descending flight + flush top floor slab + L-shaped guardrail sealing the unused upward shaft.
- **Unified Vector Indoor Minimap (`campus-indoor-map.js`)**: Every multi-floor interior exposes floor polygons, rooms, stairs, elevators, and POI labels to a shared 2D indoor minimap + floor-switcher overlay.

---

## Part 2 · Same-Pose Photo Critique & Zero-Code AI Co-Creation Sandbox

### 1. Same-Pose Side-by-Side Critique Loop (`cameraPose`)
- Record `{ x, z, targetX, targetZ, pitchHint }` for every field photo or 720° panorama frame in the asset catalog.
- Render the 3D scene from the **exact matching camera pose** and stitch `[Field Photo | Same-Pose 3D Render]` side-by-side critique plates.
- Fix structural proportions, facade rhythm, paving geometry, and material hues until side-by-side discrepancies drop to zero.

### 2. Web 3D Screenshot Annotation → Isolated Git Worktree AI Sandbox
Instead of requiring every campus contributor to manually write Three.js code and open raw PRs:
1. **3D Viewport Capture & Annotation**: Inside the browser co-creation studio, capture a synchronous 3D frame + exact `[pos, target]` camera coordinates, then draw **red-pen highlights and blue directional arrows** directly on the frame (or upload up to 4 reference floor plans/photos for a new scene).
2. **Per-Building / Per-Scene Whitelist Lock (`worktree_mgr.mjs`)**:
   - Allocate a dedicated `ai/<sessionKey>` git branch and isolated worktree per co-creation session.
   - Enforce `inspectFilesSafety(files, { allowedFiles })`: editing an existing landmark is strictly locked to its own `allowedFiles` list; creating a new scene (`new_interior` / `new_outdoor` / `new_standalone`) is strictly locked to `custom-scenes/<slug>.js` + `custom-scene-registry.js`.
   - Any attempt to modify core engine files, secrets, `db/`, or protected zones is automatically hard-blocked (`needs_human`).
3. **Visual Before/After Review & Atomic Merge Queue**:
   - After passing `verify_demo3d` (including Clean Roofline Hard Lock) and `flicker_gate`, upload the same-pose **Before vs After** 3D renders back to the studio conversation.
   - Once the contributor and reviewer approve, the branch enters the release queue and merges atomically with `--no-ff` (instant rollback on any conflict).
