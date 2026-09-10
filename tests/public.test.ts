import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountPublicApp } from '../src/public/app';
import { ApiError } from '../src/auth/api';
import type { ApiRequest, UserProfile } from '../src/auth/api';

let dispose: (() => void) | undefined;
const guest: ApiRequest = async () => { throw new ApiError(401, 'Autenticação necessária.'); };
const user: UserProfile = { id: 'simulated', fullName: 'Pessoa Simulada', cpf: '00000000191', birthDate: '1990-01-01', phone: '+5511912345678', email: 'simulada@example.invalid', role: 'passenger', status: 'active' };
function navigate(route: string) {
  history.replaceState(null, '', `#/${route}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
async function mount(request = guest) {
  history.replaceState(null, '', '#/');
  dispose = mountPublicApp(document.body, { appName: 'Plataforma de Excursões' }, request);
  await vi.waitFor(() => expect(document.querySelector('.account-actions a')).not.toBeNull());
}
afterEach(() => { dispose?.(); document.body.replaceChildren(); history.replaceState(null, '', '/'); });

describe('estrutura pública', () => {
  it('renderiza Home resumida, identidade, seções, navegação e rodapé', async () => {
    await mount();
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    expect(document.querySelector('header .brand')?.textContent).toContain('Plataforma de Excursões');
    expect(document.querySelectorAll('main > div > section')).toHaveLength(5);
    expect(document.querySelectorAll('footer')).toHaveLength(1);
    expect([...document.querySelectorAll('.nav-links a')].map((node) => node.textContent)).toEqual(['Home', 'Excursões', 'Sobre', 'Como funciona', 'Contato']);
    expect(document.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('#/');
    expect(document.body.textContent).toContain('Ainda não há excursões');
    expect(document.querySelector('form')).toBeNull();
  });
  it.each([
    ['excursoes', 'Excursões'], ['sobre', 'Sobre a plataforma'],
    ['como-funciona', 'Como funciona'], ['contato', 'Contato'],
  ])('navega para %s, atualiza título, foco e link ativo', async (route, title) => {
    await mount(); navigate(route!);
    expect(document.querySelector('h1')?.textContent).toBe(title);
    expect(document.title).toContain('Plataforma de Excursões');
    expect(document.activeElement?.tagName).toBe('MAIN');
    expect(document.querySelector('.nav-links [aria-current="page"]')?.getAttribute('href')).toBe(`#/${route}`);
  });
  it('suporta link direto, retorno e página desconhecida', async () => {
    history.replaceState(null, '', '#/sobre');
    dispose = mountPublicApp(document.body, { appName: 'Teste' }, guest);
    expect(document.querySelector('h1')?.textContent).toBe('Sobre a plataforma');
    navigate('desconhecida'); expect(document.body.textContent).toContain('Este caminho não está disponível');
    navigate(''); expect(document.querySelector('.hero')).not.toBeNull();
  });
  it('abre/fecha menu e devolve foco no Escape; salto chega ao conteúdo', async () => {
    await mount();
    const toggle = document.querySelector<HTMLButtonElement>('.menu-toggle')!;
    toggle.click(); expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(toggle.getAttribute('aria-expanded')).toBe('false'); expect(document.activeElement).toBe(toggle);
    toggle.click(); navigate('contato'); expect(toggle.getAttribute('aria-expanded')).toBe('false');
    document.querySelector<HTMLAnchorElement>('.skip-link')!.click(); expect(document.activeElement?.id).toBe('conteudo');
  });
  it('não apresenta contatos inventados ou controles funcionais de reserva', async () => {
    await mount(); navigate('contato');
    expect(document.querySelector('a[href^="mailto:"],a[href^="tel:"],form')).toBeNull();
    expect(document.body.textContent).toContain('Os canais oficiais ainda não foram definidos');
    navigate('excursoes'); expect(document.querySelector('main button, main form')).toBeNull();
    expect(document.body.textContent).not.toMatch(/R\$|\d{2}\/\d{2}\/\d{4}/);
  });
  it('preserva foco no acesso quando a sessão é revalidada sem mudar', async () => {
    const request = vi.fn<ApiRequest>(guest);
    await mount(request);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    const login = document.querySelector<HTMLAnchorElement>('.account-actions a[href="#/login"]')!;
    login.focus();
    window.dispatchEvent(new Event('focus'));
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(document.activeElement).toBe(login);
    expect(login.isConnected).toBe(true);
  });
  it('mantém foco no botão do menu ao selecionar a página já aberta', async () => {
    await mount();
    const toggle = document.querySelector<HTMLButtonElement>('.menu-toggle')!;
    toggle.click();
    const home = document.querySelector<HTMLAnchorElement>('.nav-links a')!;
    // A rota já está aberta; evite a navegação assíncrona do jsdom após o cleanup.
    home.addEventListener('click', (event) => event.preventDefault(), { once: true });
    home.focus(); home.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);
  });
  it('mantém páginas públicas quando a API está indisponível', async () => {
    await mount(async () => { throw new ApiError(0, 'Sem conexão'); });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Acesso temporariamente indisponível'));
    navigate('sobre'); expect(document.querySelector('h1')?.textContent).toBe('Sobre a plataforma');
  });
  it('exibe somente ação de perfil no cabeçalho autenticado sem dados pessoais', async () => {
    await mount(async () => ({ user }));
    await vi.waitFor(() => expect(document.querySelector('.account-actions')?.textContent).toBe('Meu perfil'));
    expect(document.querySelector('header')?.textContent).not.toContain(user.fullName);
    expect(document.body.textContent).not.toMatch(/00000000191|simulada@example.invalid|5511912345678/);
  });
  it('abre Cadastro e Login existentes nos estados corretos', async () => {
    await mount(); navigate('cadastro');
    await vi.waitFor(() => expect(document.querySelector('.access-card h2')?.textContent).toBe('Criar conta'));
    expect(document.querySelector('[name="cpf"]')).not.toBeNull();
    navigate('login');
    await vi.waitFor(() => expect(document.querySelector('.access-card h2')?.textContent).toBe('Entrar'));
    expect(document.querySelector('[name="cpf"]')).toBeNull();
  });
  it('atualiza cabeçalho após login/logout existentes', async () => {
    let authenticated = false;
    const request: ApiRequest = async (path) => {
      if (path === '/api/auth/login') { authenticated = true; return { user }; }
      if (path === '/api/auth/logout') { authenticated = false; return { message: 'Sessão encerrada.' }; }
      if (!authenticated) throw new ApiError(401, 'Autenticação necessária.');
      return { user };
    };
    await mount(request); navigate('login');
    await vi.waitFor(() => expect(document.querySelector('form')).not.toBeNull());
    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(document.querySelector('.account-actions')?.textContent).toBe('Meu perfil'));
    [...document.querySelectorAll('button')].find((button) => button.textContent === 'Sair')!.click();
    await vi.waitFor(() => expect(document.querySelector('.account-actions')?.textContent).toContain('Login'));
  });
  it('trata nome configurável como texto', async () => {
    dispose = mountPublicApp(document.body, { appName: '<img src=x>' }, guest);
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('.brand')?.textContent).toContain('<img src=x>');
  });
});
