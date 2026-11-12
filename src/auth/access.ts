import { ApiError, apiRequest } from './api';
import type { ApiRequest, UserProfile } from './api';

type Screen = 'login' | 'register' | 'recovery' | 'reset';
export interface AccessOptions {
  initialScreen?: Screen;
  onSessionChange?: (authenticated: boolean) => void;
}
type Field = { key: string; label: string; type?: string; autocomplete?: string; value?: string; minLength?: number; maxLength?: number };

export async function mountAccess(root: HTMLElement, request: ApiRequest = apiRequest, options: AccessOptions = {}): Promise<void> {
  const section = document.createElement('section');
  section.className = 'access-card';
  section.setAttribute('aria-label', 'Acesso à conta');
  root.append(section);
  let currentUser: UserProfile | undefined;
  let busy = false;

  function message(text: string, error = false): void {
    const area = section.querySelector<HTMLElement>('[role="status"]');
    if (area) { area.textContent = text; area.className = error ? 'error' : 'notice'; }
  }

  function button(label: string, action: () => void): HTMLButtonElement {
    const element = document.createElement('button');
    element.type = 'button'; element.textContent = label;
    element.addEventListener('click', () => { if (!busy) action(); });
    return element;
  }

  function start(title: string): void {
    section.replaceChildren();
    const heading = document.createElement('h2'); heading.textContent = title;
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    section.append(heading, status);
  }

  function form(fields: Field[], submitLabel: string, submit: (values: Record<string, string>) => Promise<void>): void {
    const element = document.createElement('form');
    for (const field of fields) {
      const label = document.createElement('label'); label.textContent = field.label;
      const input = document.createElement('input');
      input.name = field.key; input.type = field.type ?? 'text'; input.required = true;
      input.setAttribute('autocomplete', field.autocomplete ?? 'off');
      input.value = field.value ?? '';
      input.maxLength = field.maxLength ?? 254;
      if (field.minLength) input.minLength = field.minLength;
      label.append(input); element.append(label);
    }
    const send = document.createElement('button'); send.type = 'submit'; send.textContent = submitLabel;
    element.append(send);
    element.addEventListener('submit', (event) => {
      event.preventDefault();
      if (busy || send.disabled) return;
      const values: Record<string, string> = {};
      for (const input of element.querySelectorAll('input')) {
        values[input.name] = input.value;
        if (input.type === 'password' || input.name === 'token') input.value = '';
      }
      busy = true;
      const buttons = [...section.querySelectorAll('button')];
      for (const item of buttons) item.disabled = true;
      message('Aguarde…');
      void submit(values).catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401 && currentUser) {
          currentUser = undefined;
          show('login');
        }
        message(error instanceof Error ? error.message : 'Não foi possível concluir.', true);
      }).finally(() => { busy = false; for (const item of buttons) item.disabled = false; });
    });
    section.append(element);
  }

  const email: Field = { key: 'email', label: 'E-mail', type: 'email', autocomplete: 'username' };
  const password = (creating: boolean): Field => ({ key: 'password', label: creating ? 'Senha (15 a 128 caracteres)' : 'Senha', type: 'password', autocomplete: creating ? 'new-password' : 'current-password', minLength: creating ? 15 : 1, maxLength: 128 });
  const name: Field = { key: 'fullName', label: 'Nome completo', autocomplete: 'name', maxLength: 150 };
  const phone: Field = { key: 'phone', label: 'Telefone/WhatsApp com DDD', type: 'tel', autocomplete: 'tel', maxLength: 30 };

  function show(screen: Screen): void {
    if (!currentUser) options.onSessionChange?.(false);
    const titles = { login: 'Entrar', register: 'Criar conta', recovery: 'Recuperar acesso', reset: 'Definir nova senha' };
    start(titles[screen]);
    if (screen === 'login') {
      form([email, password(false)], 'Entrar', async (values) => {
        const result = await request('/api/auth/login', 'POST', values);
        if (!result.user) throw new Error('Resposta de acesso inválida.');
        currentUser = result.user; profile();
      });
    } else if (screen === 'register') {
      form([name, { key: 'cpf', label: 'CPF', maxLength: 20 }, { key: 'birthDate', label: 'Data de nascimento', type: 'date', autocomplete: 'bday' }, phone, email, password(true)], 'Cadastrar', async (values) => {
        await request('/api/auth/register', 'POST', values);
        show('login'); message('Conta criada. Entre com seu e-mail e senha.');
      });
      const note = document.createElement('p'); note.textContent = 'Cadastro permitido a partir de 18 anos. A validação do telefone não confirma a propriedade do número.';
      section.append(note);
    } else if (screen === 'recovery') {
      form([email], 'Solicitar recuperação', async (values) => {
        const result = await request('/api/auth/recovery', 'POST', values);
        message(result.message ?? 'Solicitação recebida.');
      });
      const note = document.createElement('p'); note.textContent = 'O envio de recuperação ainda não está disponível nesta versão.';
      section.append(note, button('Já tenho um código', () => show('reset')));
    } else {
      form([{ key: 'token', label: 'Código de recuperação', maxLength: 100 }, password(true)], 'Redefinir senha', async (values) => {
        const result = await request('/api/auth/reset', 'POST', values);
        currentUser = undefined; show('login'); message(result.message ?? 'Senha redefinida.');
      });
    }
    const nav = document.createElement('nav'); nav.setAttribute('aria-label', 'Opções de acesso');
    if (screen !== 'login') nav.append(button('Voltar para entrar', () => show('login')));
    if (screen !== 'register') nav.append(button('Criar conta', () => show('register')));
    if (screen !== 'recovery') nav.append(button('Recuperar acesso', () => show('recovery')));
    section.append(nav);
  }

  function profile(): void {
    if (!currentUser) return;
    options.onSessionChange?.(true);
    const user = currentUser;
    start('Meu perfil');
    const details = document.createElement('dl');
    for (const [label, value] of [['E-mail', user.email], ['CPF', user.cpf], ['Nascimento', user.birthDate], ['Perfil', user.role]]) {
      const term = document.createElement('dt'); term.textContent = label ?? '';
      const description = document.createElement('dd'); description.textContent = value ?? '';
      details.append(term, description);
    }
    section.append(details);
    form([{ ...name, value: user.fullName }, { ...phone, value: user.phone }], 'Salvar perfil', async (values) => {
      const result = await request('/api/me', 'PATCH', values);
      if (!result.user) throw new Error('Resposta de perfil inválida.');
      currentUser = result.user; profile(); message('Perfil atualizado.');
    });
    if (user.role === 'admin') section.append(button('Verificar acesso administrativo', () => {
      busy = true;
      void request('/api/admin/access').then(() => message('Acesso administrativo autorizado.'))
        .catch(() => message('Acesso administrativo não autorizado.', true)).finally(() => { busy = false; });
    }));
    section.append(button('Sair', () => {
      busy = true;
      void request('/api/auth/logout', 'POST', {}).then(() => { currentUser = undefined; show('login'); message('Sessão encerrada.'); })
        .catch(() => message('Não foi possível encerrar a sessão. Tente novamente.', true)).finally(() => { busy = false; });
    }));
    if (user.role === 'admin') {
      const manage = document.createElement('a'); manage.href = '#/admin/excursoes';
      manage.textContent = 'Gerenciar excursões'; manage.className = 'text-link'; section.append(manage);
    }
  }

  start('Verificando acesso…');
  try {
    const result = await request('/api/me');
    if (result.user) { currentUser = result.user; profile(); } else show(options.initialScreen ?? 'login');
  } catch (error) {
    show(options.initialScreen ?? 'login');
    if (!(error instanceof ApiError && error.status === 401)) message('Serviço de acesso indisponível. Tente novamente.', true);
  }
}
