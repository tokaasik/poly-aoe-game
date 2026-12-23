# Kingdoms & Conquests

A low-poly turn-based strategy game built with Vite, Three.js, and vanilla JavaScript. Choose from 15 tribes, build a 12×12–25×25 realm, and play against up to three AI rivals. Terrain and props load from local Kenney GLB assets; no remote assets are required.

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
- Use **Diplomacy** to negotiate peace, establish embassies, or declare war. Breaking a treaty temporarily prevents your units from acting.
- Grow cities by harvesting resources, earn Stars from cities and trade, and unlock units and buildings in the five-branch technology tree.
- The game uses a single Stars currency and local GLB models; it needs no remote images, models, or fonts.

## Android debug APK

The **Build Android APK** workflow installs the pinned Capacitor 7 toolchain, builds the web app, and uploads a landscape-locked debug APK as the `app-debug` artifact.
