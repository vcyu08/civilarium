import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { isGreybox } from './greybox.ts';

const root = document.getElementById('app');
if (!root) throw new Error('the page has no #app');
// The greybox build keeps its saves apart from any other game in this browser.
createRoot(root).render(isGreybox(location.search) ? <App database="civilarium-greybox" opening="greybox" /> : <App />);
