import { mountApp } from './app/mount';
import { readAppConfig } from './config/env';
import './styles.css';

const root = document.querySelector<HTMLElement>('#app');

if (!root) {
  throw new Error('Elemento de montagem #app não encontrado.');
}

mountApp(root, readAppConfig(import.meta.env));
