import './style.css';
import { GameState } from './gameState.js';
import { GameWorld } from './world.js';
import { AssetManager } from './assets/AssetManager.js';
import { createControls } from './controls.js';
import { createUI } from './ui.js';

async function startGame() {
  const container = document.querySelector('#scene');
  const loadingScreen = document.querySelector('#loading-screen');
  const loadingMessage = document.querySelector('#loading-message');
  const progressBar = document.querySelector('#loading-progress-bar');
  const progressTrack = document.querySelector('.loading-track');
  const progressLabel = document.querySelector('#loading-percent');
  const state = new GameState();
  try {
    const assets = await AssetManager.load(({ loaded, total, progress }) => {
      const percent = Math.round(progress * 100);
      progressBar.style.width = `${percent}%`;
      progressTrack.setAttribute('aria-valuenow', String(percent));
      progressLabel.textContent = `${percent}%`;
      loadingMessage.textContent = `Loading models and terrain textures… ${loaded} of ${total}`;
    });
    const world = new GameWorld(container, state, assets);
    createUI(state, world);
    createControls(world, (x, z) => state.select(x, z), container);
    loadingScreen.classList.add('loading-complete');
    loadingScreen.setAttribute('aria-hidden', 'true');

    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('/service-worker.js').catch((error) => {
        console.error('Service worker registration failed:', error);
      });
    }
  } catch (error) {
    console.error('Game asset loading failed:', error);
    loadingScreen.classList.add('loading-error');
    loadingMessage.textContent = 'The game could not load its assets. Refresh to try again.';
  }
}

startGame();
