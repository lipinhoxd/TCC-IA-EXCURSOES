import { afterEach, describe, expect, it } from 'vitest';
import { mountApp } from '../src/app/mount';
import { readAppConfig } from '../src/config/env';

afterEach(() => {
  document.body.replaceChildren();
  document.title = '';
});

describe('configuração pública', () => {
  it.each([undefined, '', '   '])('usa valor padrão para nome ausente ou vazio: %s', (name) => {
    const env = name === undefined ? {} : { VITE_APP_NAME: name };
    expect(readAppConfig(env).appName).toBe('Plataforma de Excursões');
  });

  it('normaliza o nome configurado', () => {
    expect(readAppConfig({ VITE_APP_NAME: '  Ambiente experimental  ' }).appName)
      .toBe('Ambiente experimental');
  });
});

describe('inicialização da interface', () => {
  it('monta a página e o título com a configuração pública', () => {
    const root = document.createElement('div');
    document.body.append(root);
    mountApp(root, readAppConfig({}));
    expect(root.querySelector('main h1')?.textContent).toBe('Plataforma de Excursões');
    expect(document.title).toBe('Plataforma de Excursões');
    expect(root.querySelector('p')?.textContent).toBe('Aplicação em desenvolvimento.');
  });

  it('trata conteúdo configurável como texto, sem interpretar HTML', () => {
    const root = document.createElement('div');
    const name = '<img src=x onerror=alert(1)>';
    mountApp(root, { appName: name });
    expect(root.querySelector('h1')?.textContent).toBe(name);
    expect(root.querySelector('img')).toBeNull();
  });
});
