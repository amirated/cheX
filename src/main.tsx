import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { unlockAudio } from './feedback/sound';
import { AnalyticsEvent, initAnalytics, track, type PlayCta } from './analytics';
import { registerOfflineCache } from './offline';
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
const params = new URLSearchParams(location.search);
const landing = document.documentElement.classList.contains('landing');
initAnalytics('game');
registerOfflineCache({ board: !landing });
if (landing) {
  track(AnalyticsEvent.LandingViewed, { revisit: params.has('about') });
  window.addEventListener(
    'voltchess:play',
    (e) => {
      track(AnalyticsEvent.PlayClicked, { cta: (e as CustomEvent<PlayCta | undefined>).detail ?? 'unknown' });
      track(AnalyticsEvent.AppOpened, { entry: 'landing' });
      mount();
    },
    { once: true },
  );
} else {
  track(AnalyticsEvent.AppOpened, { entry: params.has('room') ? 'room_link' : params.has('quick') ? 'quick_match_link' : 'returning' });
  mount();
}
