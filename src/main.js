import './style.css';
import { GameState } from './gameState.js';
import { GameWorld } from './world.js';
import { AssetManager } from './assets/AssetManager.js';
import { createControls } from './controls.js';
import { createUI } from './ui.js';

async function startGame() {
  const container = document.querySelector('#scene');
  const state = new GameState();
  const assets = await AssetManager.load();
  const world = new GameWorld(container, state, assets);
  createUI(state, world);
  createControls(world, (x, z) => state.select(x, z), container);

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register('/service-worker.js').catch((error) => {
      console.error('Service worker registration failed:', error);
    });
  }
}

startGame();
