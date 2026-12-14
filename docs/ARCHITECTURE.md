# Campus Open Suite Architecture (9 Clean Modules · v1.3.0 / Workflow v4.6)

```mermaid
flowchart TB
  subgraph Core["Layer 1 · Core 3D Engine & World Building"]
    AE["packages/art-engine<br/>#768 Glass · PixelPass · GhibliSky · Perf · Occlusion · Snow"]
    WK["packages/world-kits<br/>Site Compiler v2 · 6-Archetype Waterfronts · Sat Ground · CozyTrees v2<br/>Pikmin Flora & Dandelions · Birds · Rounded Aprons · Vehicles · Blueprints v2"]
    AV["packages/avatar-studio<br/>8-Slot 128x128 Wardrobe · Drop-In Outfits · Emote VFX · Pedestrians<br/>NPCs · Web 3D AI Co-Creation Studio & Release Queue"]
  end

  subgraph Contracts["Layer 2 · Zero-Coupling Contracts"]
    CT["packages/contracts<br/>CampusWorldBridge · AuthAdapter · ActivityFeed · CommunityPlugin"]
  end

  subgraph Systems["Layer 3 · Pluggable Campus Systems"]
    MS["packages/map-system<br/>Multi-Map Switcher · 2D/3D POI UI · Multi-Floor Indoor Map<br/>Drop-In Custom Scene Registry · starter-template"]
    AC["packages/activities-system<br/>3D ActivityPinLayer · Events API · Purified Feishu & ICS/Webhook Adapters"]
    CS["packages/community-system<br/>client/ (Cozy Full-Screen Deco · 18 Themes · Pomodoro Study v2.2 · 119 Solar Badges · i18n)<br/>server/ (Community/Study/Deco/Auth/WS Multiplayer/Moderation/Captcha)"]
    MG["packages/minigames-system<br/>brawler/ · shooter/ (Non-Violent Cat-and-Mouse Chase) · patrol-qte/"]
  end

  subgraph Tooling["Layer 4 · Workflow v4.6 & Runnable App"]
    WF["packages/workflow-tools<br/>campus_cli v4.6 · multi_sat_base · fidelity-gate · Clean Roofline Lock<br/>0.125m Micro-XRay · worktree_mgr Sandbox · verify_shot · hygiene_scan"]
    APP["apps/demo-campus<br/>Zero-Config Runnable Web Showcase"]
  end

  APP --> CT
  MS --> CT
  AC --> CT
  CS --> CT
  MG --> AE
  APP --> AE
  APP --> AV
  APP --> MS
  APP --> AC
  WK --> AE
  WF -. "Validates & Audits" .-> MS
```

## Module Dependency Rules
1. **Strict Separation of Concerns**: Rendering (`art-engine`, 0 upward deps), modeling primitives (`world-kits`), avatar & co-creation studio (`avatar-studio`), map/indoor/custom-scene registry (`map-system`), real-world events (`activities-system`), community/deco/study/multiplayer (`community-system`), mini-games (`minigames-system`), and QA/workflow automation (`workflow-tools`) each live in an isolated package with its own `package.json`, `README.md`, and public entrypoint.
2. **Zero Hardcoded Secrets or University Brand Assets**: All external credentials (AI LLM, SMTP, Feishu, Cloud Moderation/Captcha) load from local env/config templates in `config/*.example.json`; `packages/workflow-tools/src/hygiene_scan.mjs` mechanically rejects leaked keys, server IPs, private domains, `.db` files, OS drive paths, and upward cross-package imports (`ARCH_LAYER_VIOLATION`).
3. **Zero External CDN Runtime Dependencies**: Browser ESM imports resolve cleanly to vendored Three.js in `vendor/three/`.
