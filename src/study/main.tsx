import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../engine/setup';
import { initAnalytics } from '../analytics';
import { registerOfflineCache } from '../offline';
import { StudyApp } from './StudyApp';
import './study.css';

initAnalytics('study');
registerOfflineCache({ board: true });

createRoot(document.getElementById('study-root')!).render(
  <StrictMode>
    <StudyApp />
  </StrictMode>,
);
