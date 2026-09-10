import { mountApp } from './app/mount';
import { readAppConfig } from './config/env';
import './styles.css';
import { mountAccess } from './auth/access';

const root = document.querySelector<HTMLElement>('#app');

if (!root) {
  throw new Error('Elemento de montagem #app não encontrado.');
}

mountApp(root, readAppConfig(import.meta.env));
void mountAccess(root.querySelector('main') ?? root);
