import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        const notifyWaiting = () => {
          if (registration.waiting && navigator.serviceWorker.controller) {
            window.dispatchEvent(
              new CustomEvent('linguamaster-sw-update', { detail: { registration } })
            );
          }
        };

        notifyWaiting();

        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              window.dispatchEvent(
                new CustomEvent('linguamaster-sw-update', { detail: { registration } })
              );
            }
          });
        });
      })
      .catch(() => {
        // Service worker registration skipped if unsupported
      });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
