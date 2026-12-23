import { render } from 'preact';
import { getLang } from '../core/i18n';
import { loadLanguage } from '../i18n/load';
import { App } from './app';
import './styles.css';

// The plain page written into #app for readers without script (scripts/pages.ts) gives way to the app.
const root = document.getElementById('app')!;
const start = () => {
  root.replaceChildren();
  render(<App />, root);
};
// A page in another language fetches its words first. If they can't be had, the page still works, in English.
if (getLang() === 'en') start();
else loadLanguage(getLang()).then(start, start);
