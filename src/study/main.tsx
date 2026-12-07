import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../engine/setup';
import { StudyApp } from './StudyApp';
import './study.css';

createRoot(document.getElementById('study-root')!).render(
  <StrictMode>
    <StudyApp />
  </StrictMode>,
);
