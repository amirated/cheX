/**
 * The privacy page: the usual page analytics, plus the button that switches analytics off (or
 * back on) for this browser.
 */
import './pageAnalytics';
import { analyticsAvailable, analyticsOff, setAnalyticsOff } from './analytics';

const status = document.getElementById('analytics-status');
const toggle = document.getElementById('analytics-toggle') as HTMLButtonElement | null;

function render(): void {
  if (!status || !toggle) return;
  const off = analyticsOff();
  const dnt = navigator.doNotTrack === '1';
  status.textContent = !analyticsAvailable
    ? 'Analytics is not running on this copy of the site.'
    : off
      ? 'Analytics is off for this browser. Nothing is sent, and PostHog’s data has been removed from it.'
      : dnt
        ? 'Your browser sends Do Not Track, so analytics is already off.'
        : 'Analytics is on for this browser.';
  toggle.textContent = off ? 'Turn analytics back on' : 'Turn analytics off';
  // .btn sets display, which would override the hidden attribute.
  toggle.style.display = !analyticsAvailable || (dnt && !off) ? 'none' : '';
}

toggle?.addEventListener('click', () => {
  const turningOff = !analyticsOff();
  setAnalyticsOff(turningOff);
  // Reload so a running PostHog stops (or starts) cleanly; the status line explains the result.
  location.reload();
});

render();
