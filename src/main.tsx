import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { applyThemeToCssVariables } from './constants/theme';

// Import Global & Admin CSS
import './styles/index.css';
import './styles/components.css';
import './styles/auth.css';
import './modules/admin/styles/admin.css';

// Apply Theme CSS variables
applyThemeToCssVariables();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
