export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function link(label: string, route: string, className = ''): HTMLAnchorElement {
  const node = element('a', label, className);
  node.href = `#/${route}`;
  return node;
}

export const publicRoutes = [
  ['', 'Home'], ['excursoes', 'Excursões'], ['sobre', 'Sobre'],
  ['como-funciona', 'Como funciona'], ['contato', 'Contato'],
] as const;

export function header(appName: string) {
  const node = element('header', '', 'site-header');
  const inner = element('div', '', 'container header-inner');
  const brand = link('', '', 'brand');
  const mark = element('span', '↗', 'brand-mark'); mark.setAttribute('aria-hidden', 'true');
  brand.append(mark, element('span', appName));
  const toggle = element('button', 'Menu', 'menu-toggle');
  toggle.type = 'button'; toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-controls', 'public-navigation');
  const navigation = element('nav', '', 'public-navigation');
  navigation.id = 'public-navigation'; navigation.setAttribute('aria-label', 'Navegação principal');
  const list = element('ul', '', 'nav-links');
  for (const [route, label] of publicRoutes) { const item = element('li'); item.append(link(label, route)); list.append(item); }
  const actions = element('div', '', 'account-actions');
  navigation.append(list, actions); inner.append(brand, toggle, navigation); node.append(inner);
  function closeMenu() { node.dataset.open = 'false'; toggle.setAttribute('aria-expanded', 'false'); }
  closeMenu();
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    node.dataset.open = String(open); toggle.setAttribute('aria-expanded', String(open));
  });
  node.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && node.dataset.open === 'true') { closeMenu(); toggle.focus(); }
  });
  navigation.addEventListener('click', (event) => {
    if ((event.target as Element).closest('a')) {
      if (node.dataset.open === 'true') toggle.focus();
      closeMenu();
    }
  });
  let currentSession: string | undefined;
  function session(state: 'loading' | 'guest' | 'authenticated' | 'unavailable') {
    if (state === currentSession) return;
    currentSession = state;
    actions.replaceChildren();
    if (state === 'authenticated') actions.append(link('Meu perfil', 'perfil', 'button button-small'));
    else {
      actions.append(link('Cadastro', 'cadastro', 'text-link'), link('Login', 'login', 'button button-small'));
      if (state === 'unavailable') actions.append(element('span', 'Acesso temporariamente indisponível', 'session-note'));
    }
  }
  function active(route: string) {
    for (const anchor of navigation.querySelectorAll('a')) {
      if (anchor.getAttribute('href') === `#/${route}`) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    }
  }
  session('loading');
  return { node, session, active, closeMenu };
}

export function footer(appName: string): HTMLElement {
  const node = element('footer', '', 'site-footer');
  const inner = element('div', '', 'container footer-inner');
  const identity = element('div');
  identity.append(element('p', appName, 'footer-brand'), element('p', 'Um espaço para conhecer excursões e organizar sua próxima experiência.'));
  const nav = element('nav'); nav.setAttribute('aria-label', 'Navegação do rodapé');
  for (const [route, label] of publicRoutes) nav.append(link(label, route));
  inner.append(identity, nav, element('p', 'Plataforma experimental · Em desenvolvimento', 'footer-note'));
  node.append(inner); return node;
}

export function intro(eyebrow: string, title: string, description: string): HTMLElement {
  const node = element('div', '', 'page-intro');
  node.append(element('p', eyebrow, 'eyebrow'), element('h1', title), element('p', description, 'lead'));
  return node;
}

export function section(title: string, description?: string): HTMLElement {
  const node = element('section', '', 'page-section');
  node.append(element('h2', title));
  if (description) node.append(element('p', description, 'section-description'));
  return node;
}

export function emptyExcursions(): HTMLElement {
  const node = element('div', '', 'empty-state');
  const icon = element('span', '↗', 'empty-icon'); icon.setAttribute('aria-hidden', 'true');
  node.append(icon, element('h3', 'Novas experiências, em breve'),
    element('p', 'Ainda não há excursões disponíveis para consulta nesta versão. Quando forem publicadas, você poderá conhecê-las aqui.'));
  return node;
}

export function steps(detailed = false): HTMLOListElement {
  const items = [
    ['Consulte as excursões', 'Conheça as opções que serão publicadas e leia as informações de cada experiência.'],
    ['Escolha sua experiência', 'Confira o destino, as datas e as orientações antes de decidir.'],
    ['Realize sua reserva', 'Na etapa de reservas, prevista para uma próxima versão, você poderá solicitar sua participação.'],
    ['Acompanhe a situação', 'O acompanhamento da reserva também será disponibilizado em uma próxima versão.'],
  ];
  const list = element('ol', '', 'steps-grid');
  items.forEach(([title, description], index) => {
    const item = element('li', '', 'step-card');
    const number = element('span', String(index + 1).padStart(2, '0'), 'step-number'); number.setAttribute('aria-hidden', 'true');
    item.append(number, element('h3', title));
    if (detailed) item.append(element('p', description));
    list.append(item);
  });
  return list;
}
