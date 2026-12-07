# Campus Open Suite Architecture (9 Clean Modules)

```mermaid
flowchart TB
  subgraph Core["Layer 1 · Core 3D Engine & World Building"]
    AE["packages/art-engine<br/>#768 Glass · PixelPass · GhibliSky · Perf · Occlusion · Snow"]
    WK["packages/world-kits<br/>Arch/Water/Garden/Sports/Prefab Kits · CozyTrees · Vehicles"]
    AV["packages/avatar-studio<br/>128x128 Voxel Rig · 13x30 Outfits · Pedestrians · NPCs"]
  end

  subgraph Contracts["Layer 2 · Zero-Coupling Contracts"]
    CT["packages/contracts<br/>CampusWorldBridge · AuthAdapter · ActivityFeed · CommunityPlugin"]
  end

  subgraph Systems["Layer 3 · Pluggable Campus Systems"]
    MS["packages/map-system<br/>Multi-Map Switcher · 2D/3D POI UI · starter-template"]
    AC["packages/activities-system<br/>3D ActivityPinLayer · Events API · Feishu & ICS/Webhook Adapters"]
    CS["packages/community-system<br/>client/ (Club Hall 4-Surface Editor · AI Architect · Forum · i18n)<br/>server/ (Community/Auth/WS Multiplayer/Moderation/Captcha)"]
    MG["packages/minigames-system<br/>brawler/ · shooter/ · flight/ · patrol-qte/"]
  end

  subgraph Tooling["Layer 4 · Workflow v3.3 & Runnable App"]
    WF["packages/workflow-tools<br/>campus_cli v3.3 · chrome_lock · Gates 1-3 · verify_shot --zone · hygiene_scan"]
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
  AE --> WK
  WF -. "Validates & Audits" .-> MS
```

## Module Dependency Rules
1. **Strict Separation of Concerns**: Rendering (`art-engine`), modeling primitives (`world-kits`), avatar (`avatar-studio`), map/POI (`map-system`), real-world events (`activities-system`), community/multiplayer (`community-system`), mini-games (`minigames-system`), and QA/build automation (`workflow-tools`) each live in an isolated package with its own `package.json`, `README.md`, and public entrypoint.
2. **Zero Hardcoded Secrets or University Brand Assets**: All external credentials (AI LLM, SMTP, Feishu, Cloud Moderation/Captcha) load from local env/config templates in `config/*.example.json`; `packages/workflow-tools/src/hygiene_scan.mjs` mechanically rejects leaked keys, server IPs, private domains, `.db` files, or OS drive paths.
3. **Zero External CDN Runtime Dependencies**: Browser ESM imports resolve cleanly to vendored Three.js in `vendor/three/`.
