/**
 * Analytics for the static content pages (Rules, Chess variants): the page view, and which
 * link a reader follows next (for example from the variants guide to the game).
 */
import { AnalyticsEvent, initAnalytics, track } from './analytics';
import { registerOfflineCache } from './offline';

initAnalytics('content');
registerOfflineCache({ board: false });
document.addEventListener('click', (e) => {
  const a = (e.target as Element | null)?.closest?.('a[href]');
  if (!a) return;
  const href = a.getAttribute('href') ?? '';
  if (href.startsWith('/') && !href.startsWith('//')) track(AnalyticsEvent.ContentLinkClicked, { to: href, text: a.textContent?.trim().slice(0, 40) ?? '' }, { leaving: true });
});
