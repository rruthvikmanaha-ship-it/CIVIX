import { APIProvider } from '@vis.gl/react-google-maps';
import { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { CivixProvider } from './context/CivixContext.tsx';
import { I18nProvider } from './context/I18nContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import './index.css';

// Tier 1 global Google Maps quota / billing listener
declare global {
  interface Window {
    gm_authFailure?: () => void;
    __civixGmpConsolePatched?: boolean;
  }
}

window.gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

if (!window.__civixGmpConsolePatched) {
  window.__civixGmpConsolePatched = true;
  const origError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    try {
      const text = args
        .map((a) => (typeof a === 'string' ? a : a instanceof Error ? a.message : ''))
        .join(' ');
      if (
        text.includes('OverQuotaMapError') ||
        text.includes('QuotaExceededError') ||
        text.includes('BillingNotEnabledMapError') ||
        text.includes('RESOURCE_EXHAUSTED')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    } catch {
      // Ignore inspector error
    }
    origError(...args);
  };
}

const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';

function MapsWrapper({ children }: { children: ReactNode }) {
  if (!mapsApiKey) return <>{children}</>;
  return (
    <APIProvider apiKey={mapsApiKey} language="en">
      {children}
    </APIProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <ThemeProvider>
      <I18nProvider>
        <MapsWrapper>
          <CivixProvider>
            <App />
          </CivixProvider>
        </MapsWrapper>
      </I18nProvider>
    </ThemeProvider>
  </ErrorBoundary>
);
