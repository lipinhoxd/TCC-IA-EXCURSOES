import { mountPublicApp } from './public/app';
import { readAppConfig } from './config/env';
import './styles.css';

const root = document.querySelector<HTMLElement>('#app');

if (!root) {
  throw new Error('Elemento de montagem #app não encontrado.');
}

const dispose = mountPublicApp(root, readAppConfig(import.meta.env));
if (import.meta.hot) import.meta.hot.dispose(dispose);
