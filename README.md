# Kingdoms & Conquests

A procedural, low-poly turn-based strategy game built with Vite, Three.js, and vanilla JavaScript. Choose from 15 tribes, build a 12×12–25×25 realm, and play against up to three AI rivals. All game art, faction textures, map geometry, and icons are generated locally; no remote assets are required.

## Run locally

```sh
npm install
npm run dev
```

Vite serves on port 5173. Choose your tribe, map size, fog setting, and rivals in the New Game screen. Select units and tiles, use the action bar to build or train, research shared and tribal technologies, and use Diplomacy to manage war and peace.

## Controls

- Tap/click a tile to select it, a highlighted cyan tile to move, or a highlighted red tile to attack.
- Drag to pan, pinch or use the mouse wheel to zoom.
- Fog of War reveals land around friendly units and buildings; No Fog reveals the entire map.
- Use **Diplomacy** to declare war or offer peace and optional gold tribute.
- World art and faction patterns are generated from Three.js geometry and Canvas textures; the install icon is inline SVG. The game needs no remote images, models, or fonts.

## Android debug APK

The **Build Android APK** workflow installs the pinned Capacitor 7 toolchain, builds the web app, and uploads a landscape-locked debug APK as the `app-debug` artifact.
