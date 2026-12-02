# RepoAtlas catalog decisions

This log records choices about adding favorite repositories to the map on `DEV-3`. The [starter catalog migration plan](./RepoAtlas_Starter_Catalog_Migration_Plan.md) covers the six-region cutover and removal of the placeholder repositories.

## Programms

### Decisions

- **First region:** Programms. Keep this spelling for the decision log.
- **Source list:** Use ArtemIyX’s GitHub starred list named **Tools (Programms)**. A fresh check on 2026-12-02 showed 11 entries, including nine external repositories. Keep entries owned by `ArtemIyX` for a separate list. [GitHub source list](https://github.com/stars/ArtemIyX/lists/tools-programms)

### Source snapshot

The nine external entries are recorded in GitHub’s displayed order. The proposed group column helps review them before choosing map placement.

| Repository | What it is | Proposed group |
| --- | --- | --- |
| [Masterjx9/OpenPostings](https://github.com/Masterjx9/OpenPostings) | Applicant tracking and job posting aggregator | Applications and utilities |
| [CactusCata/CURConvertor](https://github.com/CactusCata/CURConvertor) | Converts PNG images into Windows cursor files | Applications and utilities |
| [massgravel/Microsoft-Activation-Scripts](https://github.com/massgravel/Microsoft-Activation-Scripts) | Windows and Office activation utilities | Applications and utilities |
| [EpicGames/lore](https://github.com/EpicGames/lore) | Version control system | Developer tools |
| [catchorg/Catch2](https://github.com/catchorg/Catch2) | C++ unit testing framework | Developer tools |
| [protocolbuffers/protobuf](https://github.com/protocolbuffers/protobuf) | Data serialization libraries and compiler | Developer tools |
| [wolfpld/tracy](https://github.com/wolfpld/tracy) | CPU and GPU profiler | Developer tools. Already in RepoAtlas as `tracy` under Development tooling. |
| [4sval/FModel](https://github.com/4sval/FModel) | Viewer for Unreal Engine game assets | Applications and utilities |
| [Cracko298/UE4-AES-Key-Extracting-Guide](https://github.com/Cracko298/UE4-AES-Key-Extracting-Guide) | Documentation about Unreal Engine archives | Documentation. Review whether guides belong in Programms. |

### Open decisions

- **Region boundary.** Decide whether to include all external entries or place developer tools and documentation in their own regions. Catch2, Protocol Buffers, and the Unreal Engine guide are examples to review.
- **Tracy placement.** If the whole list becomes Programms, decide whether to move the existing Tracy entry or keep Development tooling as its primary region and add Programms as a secondary category.

## Web UI

### Decisions

- **Web UI** includes external projects for web interfaces, UI rendering, and supporting runtimes or graphics libraries. Projects owned by `ArtemIyX` are reserved for a separate list.
- A fresh check on 2026-12-02 showed 16 repositories, seven owned and nine external. The table records the nine external entries. [GitHub Web User Interface list](https://github.com/stars/ArtemIyX/lists/web-user-interface)

### Source snapshot

| Repository | What it contributes |
| --- | --- |
| [quickjs-ng/quickjs](https://github.com/quickjs-ng/quickjs) | Embeddable JavaScript runtime |
| [google/skia](https://github.com/google/skia) | 2D graphics and text rendering |
| [DioxusLabs/blitz](https://github.com/DioxusLabs/blitz) | HTML and CSS rendering engine |
| [mikke89/RmlUi](https://github.com/mikke89/RmlUi) | HTML and CSS-inspired UI library |
| [affineui/affineui](https://github.com/affineui/affineui) | GPU-accelerated HTML renderer |
| [pocket-nexus/pocketjs](https://github.com/pocket-nexus/pocketjs) | JavaScript components rendered to native pixels |
| [n0madic/pagecore](https://github.com/n0madic/pagecore) | Embeddable web engine with offscreen rendering |
| [wlejon/bro](https://github.com/wlejon/bro) | HTML, CSS, and JavaScript engine for desktop apps and games |
| [onecoolx/agave](https://github.com/onecoolx/agave) | Embedded browser for microcontrollers and IoT |

### Open decision

- Decide whether Web UI should also absorb relevant repositories already in Frontend frameworks and Rendering and visualization. Existing catalog entries can be reviewed during migration.

## Vibe Coding

### Source snapshot

The public list showed 13 repositories on 2026-12-02. The table records the 12 external entries in GitHub’s displayed order. `ArtemIyX/rust-skills` is reserved for the separate list of own projects. [GitHub Vibe Coding list](https://github.com/stars/ArtemIyX/lists/vibe-coding)

| Repository | What it contributes | Proposed group |
| --- | --- | --- |
| [mattpocock/skills](https://github.com/mattpocock/skills) | Reusable engineering skills for coding agents | Agent skills |
| [partme-ai/full-stack-skills](https://github.com/partme-ai/full-stack-skills) | Cross-platform collection of full-stack development skills | Agent skills |
| [github/gh-aw](https://github.com/github/gh-aw) | Agentic workflows for GitHub Actions | Agents and automation |
| [gptme/gptme](https://github.com/gptme/gptme) | Terminal agent with local tools | Agents and automation |
| [salviz/openai-mcp-server](https://github.com/salviz/openai-mcp-server) | MCP server for using OpenAI APIs | Plugins and integrations |
| [hashgraph-online/awesome-codex-plugins](https://github.com/hashgraph-online/awesome-codex-plugins) | Directory of Codex and ChatGPT plugins and skills | Plugins and integrations |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | Agent guidance for keeping code changes small | Agent skills |
| [Graphify-Labs/graphify](https://github.com/Graphify-Labs/graphify) | Builds a queryable graph from code and project documents | Codebase exploration |
| [EpicGames/unreal-engine-skills-for-claude-code-plugin](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin) | Unreal Engine skills packaged for Claude Code | Unreal Engine skills |
| [RichradsY/token-efficient-subagent-decomposition](https://github.com/RichradsY/token-efficient-subagent-decomposition) | Skill for splitting agent work and writing concise handoffs | Agent skills |
| [VoltAgent/awesome-codex-subagents](https://github.com/VoltAgent/awesome-codex-subagents) | Collection of specialized Codex subagents | Agents and automation |
| [mrSutivu/Unreal-Engine-5-C-Expert-Skills](https://github.com/mrSutivu/Unreal-Engine-5-C-Expert-Skills) | Agent skills for Unreal Engine 5 C++ development | Unreal Engine skills |

### Open decision

- Decide whether Vibe Coding should be one region with tags for skills, plugins, and automation, or whether the Unreal Engine entries should go in a separate Unreal Engine region.

## Random cool stuff

### Source snapshot

The public **Liked Repo** list showed 12 repositories on 2026-12-02. The table records the nine external entries in GitHub’s displayed order. This list captures projects liked for different reasons, so the proposed tags describe each entry without assigning it a permanent region. None of the nine are already recorded in Programms, Web UI, or Vibe Coding. [GitHub Liked Repo list](https://github.com/stars/ArtemIyX/lists/liked-repo)

| Repository | What it is | Proposed tags |
| --- | --- | --- |
| [techarthub/ue5-grid-material](https://github.com/techarthub/ue5-grid-material) | Procedural world-space grid material for blocking out levels | Unreal Engine, materials |
| [tdlib/td](https://github.com/tdlib/td) | Cross-platform library for building Telegram clients | Telegram, client libraries |
| [nhoral/KenshiCoop](https://github.com/nhoral/KenshiCoop) | Co-op project for Kenshi | Game modding, multiplayer |
| [EllyKher/PainterlyShaderMaterialUE5](https://github.com/EllyKher/PainterlyShaderMaterialUE5) | Unreal Engine project files for a painterly shader tutorial | Unreal Engine, shaders |
| [toeverything/AFFiNE](https://github.com/toeverything/AFFiNE) | Workspace for notes, whiteboards, and project planning | Productivity, knowledge management |
| [Auburn/FastSIMD](https://github.com/Auburn/FastSIMD) | Portable SIMD wrapper for x86, ARM, and WebAssembly | Libraries, performance |
| [SmartlyDressedGames/U3-SDK](https://github.com/SmartlyDressedGames/U3-SDK) | Source code for Unturned | Games, game development |
| [toyxyz/toyxyz_RGBMocap](https://github.com/toyxyz/toyxyz_RGBMocap) | Video motion capture, humanoid retargeting, and FBX/VMD export | Motion capture, animation |
| [stormie-labs/RayLink-Launcher](https://github.com/stormie-labs/RayLink-Launcher) | Co-op launcher for S.T.A.L.K.E.R. Anomaly and G.A.M.M.A. | Game modding, multiplayer |

### Open decision

- Decide whether to keep this as a mixed region or place individual projects in more specific regions as those are defined.

## Featured Plugins (Thirdparty)

### Source snapshot

A fresh check of both GitHub pages on 2026-12-02 returned 44 distinct repositories. The table records the 41 external entries in GitHub’s displayed order. The three entries owned by `ArtemIyX` are reserved for the separate list of own projects. No external entry duplicates a repository already in this log. [GitHub page 1](https://github.com/stars/ArtemIyX/lists/featured-plugins-thirdparty) · [GitHub page 2](https://github.com/stars/ArtemIyX/lists/featured-plugins-thirdparty?page=2)

| Repository | What it is | Proposed group |
| --- | --- | --- |
| [claitz/UEProjectUtility](https://github.com/claitz/UEProjectUtility) | Renames and cleans Unreal C++ projects | Editor and workflows |
| [colory-games/UEPlugin-AccessVariableByName](https://github.com/colory-games/UEPlugin-AccessVariableByName) | Reads and writes Unreal variables by name | Runtime utilities |
| [PixelIndieDev/Vertex-Lighting-Plugin-For-Unreal-Engine-5](https://github.com/PixelIndieDev/Vertex-Lighting-Plugin-For-Unreal-Engine-5) | Vertex lighting for Unreal Engine | Rendering and animation |
| [bartlomiejwolk/GraphPlotter](https://github.com/bartlomiejwolk/GraphPlotter) | Debug graph plotting in Unreal | Editor and workflows |
| [h2ogit/UE5-ServerWebSocket](https://github.com/h2ogit/UE5-ServerWebSocket) | WebSocket server for Unreal Engine | Networking and data |
| [TheEmidee/UESVONavigation](https://github.com/TheEmidee/UESVONavigation) | Sparse voxel octree navigation in 3D | AI and navigation |
| [aSurgingRiver/WebView](https://github.com/aSurgingRiver/WebView) | CEF-based browser integration for Unreal | UI and web |
| [EdyJ/blender-to-unity-fbx-exporter](https://github.com/EdyJ/blender-to-unity-fbx-exporter) | Blender FBX export with Unity coordinate and scale conventions | Companion tools |
| [Rakudaiii/RKDCommonMaps](https://github.com/Rakudaiii/RKDCommonMaps) | Project purpose to verify | Unclassified |
| [Ciberusps/UHLBehaviorTree](https://github.com/Ciberusps/UHLBehaviorTree) | Additional Unreal Behavior Tree nodes | AI and navigation |
| [Ciberusps/UHLStateTree](https://github.com/Ciberusps/UHLStateTree) | Additional nodes for StateTree-based AI | AI and navigation |
| [landelare/ue5coro](https://github.com/landelare/ue5coro) | C++ coroutines integrated with Unreal | Runtime utilities |
| [JanSeliv/PoolManager](https://github.com/JanSeliv/PoolManager) | Object pooling for Unreal | Runtime utilities |
| [getnamo/ZipUtility-Unreal](https://github.com/getnamo/ZipUtility-Unreal) | Archive utilities for Unreal using 7-Zip | Runtime utilities |
| [jmgomez/NimForUE](https://github.com/jmgomez/NimForUE) | Nim integration with Unreal and Blueprints | Runtime utilities |
| [getnamo/GlobalEventSystem-Unreal](https://github.com/getnamo/GlobalEventSystem-Unreal) | Internal event messaging for loosely coupled systems | Runtime utilities |
| [ElgSoft/ElgEditorScripting](https://github.com/ElgSoft/ElgEditorScripting) | Additional scripting functions for Editor Utility Widgets | Editor and workflows |
| [darbycostello/Nav3D](https://github.com/darbycostello/Nav3D) | Sparse voxel octree pathfinding for Unreal | AI and navigation |
| [DoubleDeez/MDMetaDataEditor](https://github.com/DoubleDeez/MDMetaDataEditor) | Editor for Blueprint property and function metadata | Editor and workflows |
| [zompi2/UE4EasyLocalizationTool](https://github.com/zompi2/UE4EasyLocalizationTool) | Imports CSV translations into Unreal localization files | Editor and workflows |
| [XIYBHK/SKELOT5.6](https://github.com/XIYBHK/SKELOT5.6) | Instanced rendering for skeletal meshes | Rendering and animation |
| [aquanox/SubsystemBrowserPlugin](https://github.com/aquanox/SubsystemBrowserPlugin) | Editor panel to inspect Unreal subsystems | Editor and workflows |
| [god23bin/EasyBatchRenamer](https://github.com/god23bin/EasyBatchRenamer) | Batch renaming for assets and actors | Editor and workflows |
| [SanderMertens/flecs](https://github.com/SanderMertens/flecs) | C and C++ entity component system library | Companion libraries |
| [AmrHamedDev/BoidsSimulation](https://github.com/AmrHamedDev/BoidsSimulation) | Boids flocking simulation | AI and navigation |
| [AmrHamedDev/SUSS](https://github.com/AmrHamedDev/SUSS) | Utility AI subsystem for Unreal Engine | AI and navigation |
| [AmrHamedDev/PanelsManager](https://github.com/AmrHamedDev/PanelsManager) | UI panel management inspired by Lyra | UI and web |
| [JGameEngine/UE-Protobuf-Plugin](https://github.com/JGameEngine/UE-Protobuf-Plugin) | Protocol Buffers integration for Unreal | Networking and data |
| [DarkestLink-Dev/UE-LinkProtobuf](https://github.com/DarkestLink-Dev/UE-LinkProtobuf) | Cross-platform Protocol Buffers integration for Unreal | Networking and data |
| [UnrealDirective/DirectiveUtilities](https://github.com/UnrealDirective/DirectiveUtilities) | General Unreal developer utilities | Runtime utilities |
| [whlee503/ue5-gpu-driven-culling](https://github.com/whlee503/ue5-gpu-driven-culling) | GPU-driven frustum and occlusion culling example | Rendering and animation |
| [Mountea-Framework/MounteaInteractionSystem](https://github.com/Mountea-Framework/MounteaInteractionSystem) | Component-based interactions between actors | Gameplay and physics |
| [gregorik/PSO-Autopilot](https://github.com/gregorik/PSO-Autopilot) | Asynchronous shader compilation and pipeline warm-up | Rendering and animation |
| [AnastasisMarinos/UE5-PSX-Game-Template](https://github.com/AnastasisMarinos/UE5-PSX-Game-Template) | Retro game template with movement, inventory, and presentation | Templates and examples |
| [sinanata/unreal-umg-design-system](https://github.com/sinanata/unreal-umg-design-system) | UMG design tokens, widgets, icons, and themes | UI and web |
| [MagForceSeven/Starfire](https://github.com/MagForceSeven/Starfire) | Collection of Unreal Engine plugins | Plugin collections |
| [Stalker72742/TextureToolkit](https://github.com/Stalker72742/TextureToolkit) | Editor tools for resizing, channel packing, and Paper2D atlases | Editor and workflows |
| [alattanzio/Box3DUnreal](https://github.com/alattanzio/Box3DUnreal) | Box3D physics integration for Unreal | Gameplay and physics |
| [NicholasGrigoriev/box3d-unreal](https://github.com/NicholasGrigoriev/box3d-unreal) | Separate Box3D integration for Unreal with prediction and rollback | Gameplay and physics |
| [AlisaNya/SimpleRichText](https://github.com/AlisaNya/SimpleRichText) | Rich-text widget with a per-segment editor | UI and web |
| [strayTrain/SimpleEventSubsystemPlugin](https://github.com/strayTrain/SimpleEventSubsystemPlugin) | In-process event subsystem with struct payloads | Runtime utilities |

### Open decisions

- Decide whether to use one Unreal Engine plugins region with tags or split it into smaller regions. Keep native plugins distinct from companion tools, libraries, and templates when reviewing placement.
- Keep both Box3D integrations and both Unreal Protocol Buffers plugins as separate candidates. The Protocol Buffers integrations can link to the upstream `protocolbuffers/protobuf` entry in Programms. WebView is also a candidate for a link to Web UI.

## Own Unreal Engine plugins

### Source snapshot

Both pages of the public list returned 40 distinct repositories on 2026-12-02, all under `ArtemIyX`. The table follows GitHub’s displayed order. This is the dedicated source list for these projects, separate from the external plugin collection. It includes a companion application, CefHost. [GitHub page 1](https://github.com/stars/ArtemIyX/lists/own-unreal-engine-plugins) · [GitHub page 2](https://github.com/stars/ArtemIyX/lists/own-unreal-engine-plugins?page=2)

| Repository | What it is | Proposed group |
| --- | --- | --- |
| [DataSerializerUnreal](https://github.com/ArtemIyX/DataSerializerUnreal) | Serialization utilities with Blueprint support | Data and configuration |
| [EasySettingsUnreal](https://github.com/ArtemIyX/EasySettingsUnreal) | Game settings system | Data and configuration |
| [ReplicatedObjectUnreal](https://github.com/ArtemIyX/ReplicatedObjectUnreal) | Replicated UObject support | Networking |
| [AdvancedAssetUnreal](https://github.com/ArtemIyX/AdvancedAssetUnreal) | Data asset extensions | Data and configuration |
| [BlueprintCompileUnreal](https://github.com/ArtemIyX/BlueprintCompileUnreal) | Bulk compiles project Blueprints | Editor and workflows |
| [AdvancedLoggerUnreal](https://github.com/ArtemIyX/AdvancedLoggerUnreal) | Logging utilities | Runtime utilities |
| [BlueprintSubsystemsUnreal](https://github.com/ArtemIyX/BlueprintSubsystemsUnreal) | Blueprint-based subsystems | Runtime utilities |
| [AsyncBlueprintsUnreal](https://github.com/ArtemIyX/AsyncBlueprintsUnreal) | Asynchronous Blueprint utilities | Runtime utilities |
| [AdvancedMovementUnreal](https://github.com/ArtemIyX/AdvancedMovementUnreal) | Expanded movement component functionality | Gameplay and movement |
| [AbilitySystemUnreal](https://github.com/ArtemIyX/AbilitySystemUnreal) | Lightweight ability system | Gameplay and movement |
| [OverlayTrackerUnreal](https://github.com/ArtemIyX/OverlayTrackerUnreal) | Projects world-space tracking widgets into screen space | UI and web |
| [UtilityAIUnreal](https://github.com/ArtemIyX/UtilityAIUnreal) | Utility-based AI framework | AI and navigation |
| [ParallelBehaviorUnreal](https://github.com/ArtemIyX/ParallelBehaviorUnreal) | Runs independent Behavior Trees on one AI controller with separate blackboards | AI and navigation |
| [ConfigForgeUnreal](https://github.com/ArtemIyX/ConfigForgeUnreal) | Creates, edits, and exports Unreal configuration properties | Data and configuration |
| [FragmentedInventoryUnreal](https://github.com/ArtemIyX/FragmentedInventoryUnreal) | Inventory system based on item fragments | Gameplay and movement |
| [AimOffsetMakerUnreal](https://github.com/ArtemIyX/AimOffsetMakerUnreal) | Creates Aim Offset poses from animation frames | Animation tools |
| [EngineIconUnreal](https://github.com/ArtemIyX/EngineIconUnreal) | Changes the Unreal Editor application icon | Editor and workflows |
| [TextureResizerUnreal](https://github.com/ArtemIyX/TextureResizerUnreal) | Batch resizing for source texture assets | Editor and workflows |
| [TexturePackerUnreal](https://github.com/ArtemIyX/TexturePackerUnreal) | Texture channel packing and unpacking | Editor and workflows |
| [AssetBundlerUnreal](https://github.com/ArtemIyX/AssetBundlerUnreal) | Bundles skeletal meshes with selected related assets | Editor and workflows |
| [SKELOT](https://github.com/ArtemIyX/SKELOT) | Instanced rendering for skeletal meshes | Rendering |
| [flECSUnreal](https://github.com/ArtemIyX/flECSUnreal) | Entity component system integration with Unreal | Runtime utilities |
| [NotifyMoverUnreal](https://github.com/ArtemIyX/NotifyMoverUnreal) | Moves selected animation notifies between tracks | Animation tools |
| [WebUserInterfaceUnreal](https://github.com/ArtemIyX/WebUserInterfaceUnreal) | CEF-based Unreal web UI plugin | UI and web |
| [CefHost](https://github.com/ArtemIyX/CefHost) | CEF host application for offscreen rendering | UI and web |
| [FastNoiseUnreal](https://github.com/ArtemIyX/FastNoiseUnreal) | Fast noise library for Unreal | Rendering and procedural tools |
| [RealtimeMeshUnreal](https://github.com/ArtemIyX/RealtimeMeshUnreal) | Alternative to Unreal’s Procedural Mesh Component | Rendering and procedural tools |
| [OptimizedSkeletalMesh](https://github.com/ArtemIyX/OptimizedSkeletalMesh) | Renders many animated skeletal meshes with fewer per-entity components | Rendering |
| [LocFlowUnreal](https://github.com/ArtemIyX/LocFlowUnreal) | CSV import and export for String Table translations | Editor and workflows |
| [CursorMasterUnreal](https://github.com/ArtemIyX/CursorMasterUnreal) | Cursor management tools | UI and web |
| [MeleeMasterUnreal](https://github.com/ArtemIyX/MeleeMasterUnreal) | Lightweight melee system for games | Gameplay and movement |
| [ActorPoolUnreal](https://github.com/ArtemIyX/ActorPoolUnreal) | Reuses actors through pooling | Runtime utilities |
| [BlueprintExtendedTypesUnreal](https://github.com/ArtemIyX/BlueprintExtendedTypesUnreal) | Exposes additional native numeric types to Blueprints | Runtime utilities |
| [SignalHubUnreal](https://github.com/ArtemIyX/SignalHubUnreal) | Signal routing for C++ and Blueprints | Runtime utilities |
| [AffineUnreal](https://github.com/ArtemIyX/AffineUnreal) | AffineUI HTML and CSS renderer for Unreal | UI and web |
| [NativeWebUnreal](https://github.com/ArtemIyX/NativeWebUnreal) | Embeds HTML, CSS, and JavaScript interfaces in Unreal viewports | UI and web |
| [QuickJSUnreal](https://github.com/ArtemIyX/QuickJSUnreal) | Embeds the QuickJS-NG JavaScript runtime in Unreal | UI and web |
| [Box3DUnreal](https://github.com/ArtemIyX/Box3DUnreal) | Box3D physics integration with prediction and rollback support | Gameplay and physics |
| [VoxelLandUnreal](https://github.com/ArtemIyX/VoxelLandUnreal) | Graph-driven voxel terrain with editor previews and chunk streaming | Rendering and procedural tools |
| [CustomNavigationUnreal](https://github.com/ArtemIyX/CustomNavigationUnreal) | Builds Recast navigation meshes asynchronously from custom geometry | AI and navigation |

### Cross-list decisions

- Record WebUserInterfaceUnreal, CefHost, AffineUnreal, NativeWebUnreal, and QuickJSUnreal here once. They also appear in the GitHub Web UI source list and can keep a Web UI tag or relationship.
- Suggested links to the external plugin catalog include the Box3D integrations, SKELOT variants, and Flecs. Verify exact upstream or fork relationships before labeling them.
- Decide later whether to use one dedicated region with tags or several regions for this list.

## Other own projects deferred

Keep Aven and other projects owned by `ArtemIyX` outside the dedicated Unreal Engine list for later review. The Liked Repo entries reserved there are `UnrealWebView`, `SnatchTube`, and `ZoneEconomySim`. The Featured Plugins entries reserved there are `AnimReplicatedRagdoll`, `UltralightUE`, and `SimpleRichText`. There is no My repos region in the current plan. RepoAtlas itself remains a possible future addition. [GitHub Aven list](https://github.com/stars/ArtemIyX/lists/aven)
