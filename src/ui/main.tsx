import { render } from 'preact';
import { App } from './app';
import './styles.css';

// The plain page written into #app for readers without script (scripts/pages.ts) gives way to the app.
const root = document.getElementById('app')!;
root.replaceChildren();
render(<App />, root);
