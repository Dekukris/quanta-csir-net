import './lib/olderBrowsers';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import './styles/index.css';
import App from './App';
import { takeIncoming } from './lib/incoming';

await takeIncoming();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
