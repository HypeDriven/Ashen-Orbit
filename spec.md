# Righteous Republic

A space combat and exploration game with solo campaigns, cooperative missions and an authoritative shared universe. Players choose a faction, manage their ship’s hull and equipment, fight, mine, trade and progress through the available sectors. The gameplay and network contracts remain defined by the existing simulation modules and README.

<!-- display-localization:start -->

### Display language

Authored UI text, canvas labels, selector options and composed messages resolve through the packaged string catalog. Message keys are stable hashes, so long story passages fit the runtime’s string-key limit. Display translation preserves simulation and protocol values, interpolated player names and entered text. The source English catalog is shipped; additional languages are available only when their entire catalog has validated translations.

The language panel opens with F2, saves the player’s choice and offers Automatic to follow the account or device language. Packaged script fonts apply to both native and browser text. Touch button labels follow the selected language immediately, including changes during play.

<!-- display-localization:end -->

<!-- regional-localization:start -->

### Regional interface languages

The string tables include complete regional variants for `en-SG`, `en-HK`, `en-BQ`, `fr-BE`, `de-BE`, `de-BR`, `es-CO`, `de-IT`, `fr-IT`, `es-CL`, `es-AR`, `es-EC`. These reuse the corresponding existing translations in their language family. The runtime can resolve the exact regional tag. Language selection is available from the game’s Options panel or F2 and is saved per player in `ui.language`. Changes apply during play. Additional national, regional and indigenous language packs are only shipped once every English message has a translation with intact placeholders and markup. Complete additional language tables: `nl-BE`, `nl-NL`, `ja-JP`, `zh-SG`, `ms-SG`, `ta-SG`, `zh-HK`, `yue-HK`, `fi-FI`, `sv-FI`, `ru-FI`, `et-EE`, `ru-EE`, `id-ID`, `vi-VN`, `da-DE`, `lb-BE`, `co-FR`, `eu-FR`, `ca-FR`, `oc-FR`, `sl-IT`, `fur-IT`, `ca-IT`, `oc-IT`, `ca-ES`, `eu-ES`, `gl-ES`, `su-ID`, `bew-ID`, `km-VN`.

<!-- regional-localization:end -->

## Engine 1.58.0

Browser play uses the StarHermit 1.58.0 web runtime with WebGPU and a WebGL 2 fallback. Packaging creates block-compressed runtime textures while retaining original image fallbacks.

Browser rendering uses the engine's asynchronous pipeline creation so newly encountered materials do not stall the page. Native play retains the engine's synchronous pipeline behavior.

On engine 1.53.0 and later, browser play through WebGL 2 compiles a frame's shader programs together and holds that frame until they are linked, blends skinned meshes in one pass, reuses the window pass's depth, and uses a hardware WebGL 2 context when WebGPU's adapter is software.

Host API minor 58 enables the engine's Auto and Custom graphics modes. Auto uses GPU timings where available and holds resolution through hitches that reducing the render scale cannot fix. Slow devices retain the automatic resolution and quality budget at the lowest graphics levels. Flight uses a 2D renderer and has no scene-color readers, shadow maps, or 3D post-processing.

## Shared frontier operations

Dock at a surviving friendly base to trade with its local goods market. Prices and stock differ across sectors and react to transactions. The hold is limited to 24 units and keeps its cargo through a refit. Mined ore can be sold, and imported cargo or mined ore sold in the goal sector counts as a community delivery. Private relay cores are legal for the Rebellion. Republic station scans warn pilots, then seize the cores and charge a fine if they remain inside the ring or are destroyed there.

The hangar preserves each purchased hull's role and fitted mounts. Select a hull while docked, then undock to fly it. The solo campaign and shared frontier retain the active hull and the other fitted ships in their respective saves.

A faction squadron keeps a named roster across logins. Commanders can assign officers, and both roles can plant and upgrade a corporation hub at a relay their faction controls. A hub can spend five power on an ore array and threat beacon. The ore array changes which mineral appears in new rocks. A threat beacon opens a three-wave site for squadron pilots, with salvage on completion. A rival pilot can breach a stocked skyhook by staying visible and below 110 m/s inside its hold radius for six uninterrupted seconds. Nearby defenders receive a raid warning and can contest it.

A wing holds up to three pilots. Pilots can share a live hostile lock through Operations or H. An eligible bounty is divided among current wing pilots. Timed faction contracts alternate between deliveries and relay control. Rival relay jams and destroyed supply carriers score for the undermining faction. A winning faction gets more patrols in that sector until the result is displaced. The sector chart shows the number of rich rocks and wrecks tagged by the pilot's faction. Select a count to browse that sector's finds, then select a find to track it in flight. Marks record the coordinates at discovery and remain in the current shared world.

## Solo campaign pacing

Each uncleared solo sector opens with two weakened raiders about 450 m from the start. Further single raiders arrive from 45 seconds and then every 20 seconds while fewer than two hostiles are within 900 m, up to 16 hostiles in the sector; the boss sector has none. The hull regenerates at 8 per second within 285 m of the ring. Enemy bases sit closer to the ring (760 m plus 90 m per depth level). Each destroyed ship drops four extra salvage pieces. The nearest objective shows a pulsing ring, and gained scrap appears as a large floating +N number above the ship. On narrow screens the touch buttons are larger and spaced so BOOST, MINE, CLOAK and FIRE do not overlap.
