import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { unlockAudio } from './feedback/sound';
import './index.css';

// Browsers start audio suspended until the user interacts; the first tap/key unlocks it.
for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, unlockAudio, { capture: true, passive: true });

const mount = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

// First visit: index.html shows the landing page and starts the game only when the player
// taps Play (it fires `voltchess:play`). Room links and returning players start straight away.
if (document.documentElement.classList.contains('landing')) window.addEventListener('voltchess:play', mount, { once: true });
else mount();
