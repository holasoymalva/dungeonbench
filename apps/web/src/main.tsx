import { createRoot } from 'react-dom/client';
import '@fontsource/pixelify-sans/latin-600.css';
import '@fontsource/pixelify-sans/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { App } from './App.js';
createRoot(document.getElementById('root')!).render(<App />);
