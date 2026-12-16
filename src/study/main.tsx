import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../engine/setup';
import { initAnalytics } from '../analytics';
import { StudyApp } from './StudyApp';
import './study.css';

initAnalytics('study');

createRoot(document.getElementById('study-root')!).render(
  <StrictMode>
    <StudyApp />
  </StrictMode>,
);
