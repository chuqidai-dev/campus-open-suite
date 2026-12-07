# Contributing to Campus Art Engine

We welcome contributions from students, artists, and engineers to both the **Core Art & Workflow Engine** and **Open-Source Demo Maps / Pixel Outfits**!

## 1. License, CLA & Contributor Rewards (Read First)

Before submitting a Pull Request or any form of contribution, please review:
1. **[`LICENSE`](./LICENSE)** — Strict **Non-Commercial, ShareAlike & Anti-Monopoly License (v1.0)** (no unauthorized commercial use; no exclusive/official monopoly claims by any institution or vendor).
2. **[`CLA.md`](./CLA.md)** — **Contributor License Agreement (Mandatory)**: You retain full copyright and attribution for your work while granting the project maintainers license for open distribution, unified anti-infringement enforcement, and community-governed sustainability.
   - Please confirm agreement in your PR description (e.g. `I have read and agree to CLA.md`) or via CLA Assistant once enabled.
3. **[`REWARDS.md`](./REWARDS.md)** — **Transparent Contributor Revenue-Sharing & Community Rewards Policy**: Explains how merged contributions earn traceable points and share transparently in any future net revenue.

## 2. Core vs Custom Boundary

| Layer | Paths | Branch Prefix | Rules |
|---|---|---|---|
| **Core Engine** | `demo3d/pixel-*.js`, `demo3d/character.js`, `demo3d/campus-*.js`, `demo3d/zones/campus-*-kit.js`, `tools/*.mjs` | `core/<topic>` | Must remain 100% map-agnostic with zero school-specific coordinates or brand assets |
| **Custom Maps** | `demo3d/maps/<map-id>/` | `map/<id>/<zone>` | Keep map data isolated; never mix Core changes into a map PR |

## 3. Before Opening a PR

1. Follow the art style standards in [docs/ART_STYLE_GUIDE.md](docs/ART_STYLE_GUIDE.md) (for both 3D scenes and `128×128` pixel avatar outfits).
2. Follow the v2.0 modeling workflow in [WORKFLOW.md](WORKFLOW.md) (Layered Freeze → Shift-Left Fast Gate → 4D Convergence).
3. Run the automated verification suite and make sure all gates pass with zero console errors:
   ```bash
   npm run verify
   npm run check
   ```
4. Never commit private reference photos (`raw_assets/`), copyrighted logos/calligraphy, secrets, or files > 8 MB.
