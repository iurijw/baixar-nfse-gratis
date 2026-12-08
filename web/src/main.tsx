import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource/instrument-serif/400-italic.css';
import './styles.css';
import App from './App';
import { guiaDoCaminho } from './guias';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App guia={guiaDoCaminho(location.pathname)} />
  </StrictMode>,
);
