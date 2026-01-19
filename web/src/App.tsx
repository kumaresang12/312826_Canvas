import React from 'react';

import AppRouter from './router';
import './styles/index.css';
import './styles/app.scss';

/**
 * Main App Component
 * Initializes the router and global styles
 */
const App: React.FC = () => {
  return <AppRouter />;
};

export default App;
