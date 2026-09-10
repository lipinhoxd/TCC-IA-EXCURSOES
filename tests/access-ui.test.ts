import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountAccess } from '../src/auth/access';
import { ApiError } from '../src/auth/api';
import type { ApiRequest, UserProfile } from '../src/auth/api';

const user: UserProfile = { id: 'simulated', fullName: 'Pessoa Simulada', cpf: '00000000191', birthDate: '1990-01-01', phone: '+5511912345678', email: 'simulada@example.invalid', role: 'passenger', status: 'active' };
afterEach(() => document.body.replaceChildren());
function click(label: string): void {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent === label);
  if (!button) throw new Error(`Botão ausente: ${label}`);
  button.click();
}
describe('interface de acesso', () => {
  it('oferece cadastro, login, recuperação e redefinição com campos identificados', async () => {
    const request: ApiRequest = async () => { throw new ApiError(401, 'Autenticação necessária.'); };
    await mountAccess(document.body, request);
    expect(document.querySelector('input[name="password"]')?.getAttribute('type')).toBe('password');
    click('Criar conta');
    expect([...document.querySelectorAll('input')].map((input) => input.name)).toEqual(['fullName', 'cpf', 'birthDate', 'phone', 'email', 'password']);
    expect(document.querySelector('[name="role"]')).toBeNull();
    click('Recuperar acesso'); expect(document.body.textContent).toContain('ainda não está disponível');
    click('Já tenho um código'); expect(document.querySelector('[name="token"]')).not.toBeNull();
  });
  it('envia login, limpa senha e permite atualizar perfil e sair', async () => {
    const request = vi.fn<ApiRequest>().mockRejectedValueOnce(new ApiError(401, 'Autenticação necessária.'))
      .mockResolvedValueOnce({ user }).mockResolvedValueOnce({ user: { ...user, fullName: 'Nome Atualizado' } }).mockResolvedValueOnce({ message: 'Sessão encerrada.' });
    await mountAccess(document.body, request);
    const email = document.querySelector<HTMLInputElement>('[name="email"]')!;
    const password = document.querySelector<HTMLInputElement>('[name="password"]')!;
    email.value = user.email; password.value = 'senha de teste simulada';
    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(password.value).toBe('');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Meu perfil'));
    expect(request).toHaveBeenCalledWith('/api/auth/login', 'POST', { email: user.email, password: 'senha de teste simulada' });
    expect(document.querySelector('[name="email"]')).toBeNull();
    expect(document.body.textContent).not.toContain('Verificar acesso administrativo');
    document.querySelector<HTMLInputElement>('[name="fullName"]')!.value = 'Nome Atualizado';
    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(document.body.textContent).toContain('Perfil atualizado.'));
    click('Sair');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Sessão encerrada.'));
    expect(document.body.textContent).not.toContain(user.cpf);
  });
  it('renderiza dados como texto e exibe falhas sem HTML injetado', async () => {
    const request: ApiRequest = async () => ({ user: { ...user, email: '<img src=x>' } });
    await mountAccess(document.body, request);
    expect(document.body.textContent).toContain('<img src=x>');
    expect(document.querySelector('img')).toBeNull();
  });
  it('bloqueia navegação e envio duplicado enquanto o login está pendente', async () => {
    let complete!: (value: { user: UserProfile }) => void;
    const pending = new Promise<{ user: UserProfile }>((resolve) => { complete = resolve; });
    const request = vi.fn<ApiRequest>().mockRejectedValueOnce(new ApiError(401, 'Autenticação necessária.')).mockImplementationOnce(() => pending);
    await mountAccess(document.body, request);
    const form = document.querySelector('form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    click('Criar conta');
    expect(request).toHaveBeenCalledTimes(2);
    expect(document.querySelector('h2')?.textContent).toBe('Entrar');
    complete({ user });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Meu perfil'));
  });
});
