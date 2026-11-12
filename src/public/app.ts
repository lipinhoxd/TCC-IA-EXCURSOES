import type { AppConfig } from '../config/env';
import { ApiError, apiRequest } from '../auth/api';
import type { ApiRequest } from '../auth/api';
import { mountAccess } from '../auth/access';
import { element, footer, header, link } from './components';
import { publicPage } from './pages';
import { mountExcursionAdmin } from '../excursions/admin';

export function mountPublicApp(root: HTMLElement, config: AppConfig, request: ApiRequest = apiRequest): () => void {
  const head = header(config.appName);
  const main = element('main', '', 'container'); main.id = 'conteudo'; main.tabIndex = -1;
  const skip = element('a', 'Pular para o conteúdo', 'skip-link'); skip.href = '#conteudo';
  skip.addEventListener('click', (event) => { event.preventDefault(); main.focus(); });
  root.replaceChildren(skip, head.node, main, footer(config.appName));
  let disposed = false;
  let sessionRevision = 0;
  let route = '';
  function denyAdministrativeView() {
    main.replaceChildren(element('h1', 'Acesso administrativo necessário'),
      element('p', 'Entre com uma conta administrativa autorizada.'), link('Acessar minha conta', 'login', 'text-link'));
  }
  async function refreshSession() {
    const revision = ++sessionRevision;
    try {
      const result = await request('/api/me');
      if (disposed || revision !== sessionRevision) return;
      head.session(result.user ? 'authenticated' : 'guest');
      if (route === 'admin/excursoes' && result.user?.role !== 'admin') denyAdministrativeView();
    } catch (error) {
      if (disposed || revision !== sessionRevision) return;
      head.session(error instanceof ApiError && error.status === 401 ? 'guest' : 'unavailable');
      if (route === 'admin/excursoes' && error instanceof ApiError && [401, 403].includes(error.status)) denyAdministrativeView();
    }
    head.active(route);
  }
  function render(focus = true) {
    route = location.hash === '' || location.hash === '#/' ? '' : location.hash.slice(2);
    head.closeMenu(); main.replaceChildren();
    if (route === 'admin/excursoes') {
      const wrapper = element('div'); main.append(wrapper);
      void mountExcursionAdmin(wrapper);
      document.title = `Gerenciar excursões | ${config.appName}`;
    } else if (['login', 'cadastro', 'perfil'].includes(route)) {
      const title = route === 'cadastro' ? 'Cadastro' : route === 'perfil' ? 'Sua conta' : 'Login';
      const wrapper = element('div', '', 'account-page');
      wrapper.append(element('p', 'SEU ESPAÇO', 'eyebrow'), element('h1', title)); main.append(wrapper);
      void mountAccess(wrapper, request, { initialScreen: route === 'cadastro' ? 'register' : 'login', onSessionChange: () => { if (!disposed) void refreshSession(); } });
      document.title = `${title} | ${config.appName}`;
    } else {
      const page = publicPage(route); main.append(page.content); document.title = `${page.title} | ${config.appName}`;
    }
    head.active(route);
    if (focus) main.focus();
  }
  const onRoute = () => { render(); void refreshSession(); };
  const onFocus = () => { void refreshSession(); };
  window.addEventListener('hashchange', onRoute);
  window.addEventListener('focus', onFocus);
  render(false); void refreshSession();
  return () => { disposed = true; window.removeEventListener('hashchange', onRoute); window.removeEventListener('focus', onFocus); };
}
