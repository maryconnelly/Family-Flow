import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import KidsApp from './components/KidsApp.jsx';
import Gate from './components/Gate.jsx';
import './styles.css';

// /kids is the kids-only chore chart for the family tablet; everything else is the full Home Hub.
const kidsOnly = window.location.pathname.replace(/\/+$/, '') === '/kids';
// (The server writes the kids page's name, icon and manifest into its HTML.)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {kidsOnly ? <KidsApp /> : <Gate><App /></Gate>}
  </StrictMode>,
);
