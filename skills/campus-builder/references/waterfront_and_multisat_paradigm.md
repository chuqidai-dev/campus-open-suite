# Reference: Multi-Season Satellite Calibration, Fixed-Point Pano Survey & Chinese-Garden Waterfront Paradigm

## 1. Official Campus Plan × 4-Source Multi-Season Satellite Calibration Laws

| Base Layer | Primary Source of Truth | Calibration / Anti-Error Partner | Key Rule |
|---|---|---|---|
| **Building Inventory, Names & Zoning** | Official Campus Plan (shadow-free, tree-free, latest names) | Multi-season satellite corrects ~2–4° decorative rotation & corner stretch | Always cross-check OSM against the Official Plan to catch missing new buildings & real names |
| **World-Meter Geometry & Road Centerlines** | Pure WGS-84 Satellite (`Bing` / `Esri`) + OSM | Leaf-off Winter Satellite (`Amap z18`, `wgs2gcj`) exposes hidden footpaths under summer canopies | Require `<1.5m` alignment on the 4-panel 50% CAD overlay plate before extracting any pixels |
| **In-Redline Lawns vs. Hardscape** | Official Plan Green Intent + Peak Summer Satellite (`Tencent`) | Leaf-off Winter bright-gray filter (`wLum > 132 && wSat < 22 && wExg < 4`) prevents summer tree shadows from turning paved plazas green | Strictly clip to `campusBoundary` / `redlinePoly`; off-campus stays neutral gray (`0` lawns, `0` trees) |
| **Real Tree Canopies & Species** | 4-Season Fusion (`Summer` canopy area + `Winter` evergreen + `Autumn` gold/red + `<10m` water willow) | Official Plan vista clear zones (ceremonial lawns/axes stay open) | Evergreen check MUST rely strictly on leaf-off winter imagery (`wExg > 15 && wLum < 96`, `>=6/25` cells), never green-tinted spring imagery |

## 2. Fixed-Point 360° Panoramic Photo Survey (`P01..Pn`) vs. Video

- **Why Fixed-Point Photos Win for AI Reconstruction**:
  1. Static 72MP/HDR frames eliminate motion blur, video compression smearing, and continuous pose drift.
  2. 8–30 curated stations fit cleanly inside visual reasoning context for cross-view triangulation (`P3` east vs. `P5` west) instead of diluting attention across 60+ redundant video frames.
  3. Each numbered station `P01..Pn` has an exact `(wx, wz, lat, lon)` in `specs/<id>_pano_points.json`, enabling exact same-pose 3D verification (`verify_shot`).
- **Field Capture Checklist**:
  - Pole height `1.8–2.0m`, stand still 1s, `EV -0.3`, Phone GPS Link ON, shoot in `P01 → Pn` order.
  - At every `0`-photo P0 landmark, add **1–2 ordinary `1×` phone rectilinear elevation photos** (locks true width/height proportion free of 360° wide-angle foreshortening).

## 3. Chinese-Garden Waterfront Enclosure × Stylized Block-Plane Paradigm (`campus-waterfront-kit.js`)

### 3.1 Five Stylized Visual Grammar Rules
1. **Unified Sculpted Cut-Stone Planes**: `3–5.5m` asymmetric 6-vertex polygons (`makeAsymmetricSlabPoly`), explicit planar face normals, zero noisy rubble piles.
2. **Warm Sunlit Stone × Cool Lavender Shadow Bounce**: Stone base `#d4dae2` + watercolor 3-band stone texture + `emissive: 0x4e556b, emissiveIntensity: 0.16`.
3. **Turf-Capped Faceted Cliffs & Micro-Reefs**: Crisp `CAMPUS_LAWN_MAT` top caps on elevated ledges/islets, mesh named `*_TopCap` (never `Grass`/`Leaf`/`Reef` on `receiveShadow = true`).
4. **Mitered Breathing Graphic White Foam Aprons**: Seamless corner-mitered flat `#f0f8ff` (`opacity: 0.88`, `y = WATER_Y + 0.017`) — `0.20–0.24m` along sheer rims, `0.38–0.46m` sweeping graphic halos around detached water stones & micro-reefs.
5. **≤5% Minimalist Accents + 100% Plant Avoidance**: Sparse lily pads, cove cattails, waterfowl, and `NearestFilter` flat-graphic cascades; every aquatic plant MUST call `isInsideWaterfrontStructure(x, z, pad)`.

### 3.2 Six Classical Shoreline Archetypes & Lake Budget
| Archetype | Classical Inspiration | Lake Share Budget | Anti-Flicker / Geometry Lock |
|---|---|---|---|
| **① Formal Tiered Quays** | Humble Administrator's Garden main hall quay | **≤ 22%** | 2–3 formal steps ONLY at ceremonial entry/hall bays — NEVER 360° |
| **② Open Minimal Rim + Keystroke Stones** | Quiet mirror-water open banks (`计白当黑`) | **30%–42%** | Continuous low rim with `|offWater| - maxDev ≥ 0.20m` (hides dark basin wall) |
| **③ Layered Promontory Capes** | Lion Grove Garden layered stone capes | **22%–30%** | 3–4 staggered asymmetric cut-stone slabs descending into water |
| **④ Low Water-Skimming Ledges** | Water-level viewing & duck-feeding slabs | **14%–22%** | Flat broad slabs `18–38cm` above `WATER_Y` |
| **⑤ Detached Water Reefs / Moss Micro-Reefs** | Floating scholar stones (`石浮碧水`) | **2–5 clusters** | `0.4–1.8m` offshore, `0.40–0.46m` mitered breathing foam apron |
| **⑥ Cove / Bridge Double-Collar** | Bridge neck enclosing main lake vs. quiet cove | **1–2 nodes** | Same stone palette on BOTH sides of bridge; collar inner edge offset `≥ 13cm` (`coplanarV = 0`) |
