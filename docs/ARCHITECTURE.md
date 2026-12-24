# Campus Open Suite Architecture (9 Clean Modules · v1.5.0 / Workflow v5.0)

```mermaid
flowchart TB
  subgraph Core["Layer 1 · Core 3D Engine & World Building"]
    AE["packages/art-engine<br/>#768 Glass · PixelPass · GhibliSky · First-Person · HLOD & LOD · Perf · Occlusion · Weather/Snow"]
    WK["packages/world-kits<br/>Site Compiler v2 · 6-Archetype Waterfronts & Water Shader · Interior Kit & Auto-Door<br/>2D Boolean Ruler Paths · CozyTrees v2 (Layer-7 Shadow Proxy) · Universal Flora & Birds · Vehicles · Blueprints v2"]
    AV["packages/avatar-studio<br/>FaceDNA v3 Sculpting & DIY UI · Articulated Bone Rig · Local MC Skin Decoder<br/>8-Slot 128x128 Wardrobe · Drop-In Outfits · Emote VFX · Pedestrians & Generic Seat Interact"]
  end

  subgraph Contracts["Layer 2 · Zero-Coupling Contracts"]
    CT["packages/contracts<br/>CampusWorldBridge · AuthAdapter · ActivityFeed · CommunityPlugin"]
  end

  subgraph Systems["Layer 3 · Pluggable Campus Systems"]
    MS["packages/map-system<br/>Shared Stage 3A Base World · Multi-Map Switcher · 2D/3D POI UI<br/>Sanitized Multi-Floor Indoor Map · Drop-In Custom Scene Registry · starter-template"]
    AC["packages/activities-system<br/>3D ActivityPinLayer · Events API · Purified Feishu & ICS/Webhook Adapters"]
    CS["packages/community-system<br/>client/ (Cozy Full-Screen Deco · 18 Themes · Pomodoro Study v2.2 · 119 Solar Badges · i18n)<br/>server/ (Community/Study/Deco/Auth/WS Multiplayer/Moderation/Captcha)"]
    MG["packages/minigames-system<br/>plugins/ (Drop-In Plugin Standard + starter-campus-quiz) · brawler/ · shooter/ (Cat-and-Mouse) · patrol-qte/"]
  end

  subgraph Tooling["Layer 4 · Workflow v5.0 & Runnable App"]
    WF["packages/workflow-tools<br/>campus_cli v5.0 · build_campus_base · auto_align_basemaps · compliance_rules (Gate 2C)<br/>Archetype fidelity-gate · 0.125m Micro-XRay · worktree_mgr · verify_shot · hygiene_scan (43 Tests)"]
    APP["apps/demo-campus<br/>Zero-Config Runnable Web Showcase (3D / First-Person + FaceDNA v3 Wardrobe)"]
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
