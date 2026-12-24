import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { OfflineBanner } from './components/AppStatus.jsx';
import { consumeReloadFlag, reloadForNewBuild } from './lib/utils/chunkReload.js';
import { BookingProvider } from './lib/context/BookingProvider.jsx';
import { CatalogueProvider } from './lib/context/CatalogueProvider.jsx';
import { WishlistProvider } from './lib/context/WishlistProvider.jsx';
import { TripsProvider } from './lib/context/TripsProvider.jsx';
import { AuthProvider } from './lib/context/AuthProvider.jsx';
import './styles.css';
import './styles/mobile-app.css';

// Remove the one-time "reloaded for a new build" flag from the URL before the router reads it.
consumeReloadFlag();
// Vite reports a lazy page file (or its CSS) that is gone after a deploy: reload once to get the new build.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewBuild()) event.preventDefault();
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <OfflineBanner />
      <BrowserRouter>
        <AuthProvider>
          <CatalogueProvider>
            <BookingProvider>
              <WishlistProvider>
                <TripsProvider>
                  <App />
                </TripsProvider>
              </WishlistProvider>
            </BookingProvider>
          </CatalogueProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
