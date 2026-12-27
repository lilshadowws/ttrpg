import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import '@/app/setup';
import { applyComfort } from '@/core/comfort';
import { reloadWhenOutdated, startOffline } from '@/core/offline';
import '@/styles/index.css';

applyComfort();
reloadWhenOutdated();
startOffline();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
