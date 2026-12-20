import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import App from './App';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('The showcase root element is missing.');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
