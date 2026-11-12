import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountExcursionAdmin, priceInput } from '../src/excursions/admin';
import { ApiError } from '../src/auth/api';
import { mountAccess } from '../src/auth/access';
import { mountPublicApp } from '../src/public/app';
import type { AdminExcursion, ExcursionRequest } from '../src/excursions/types';

const trip: AdminExcursion = {
  id: 'simulated', name: 'Excursão simulada', description: 'Descrição simulada',
  imageUrl: 'https://res.cloudinary.com/simulated/image/upload/test.jpg', eventLocation: 'Local simulado',
  boardingPoint: 'Ponto simulado', startDate: '2030-06-15', endDate: '2030-06-16', departureLocal: '2030-06-15T06:00',
  capacity: 30, fullPriceCents: 10001, allowsInstallments: true, secondInstallmentDueDate: '2030-06-14',
  timezone: 'America/Sao_Paulo', status: 'draft', updatedAt: 1000, commercialEditable: true,
};
afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); });
function click(label: string) {
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent === label);
  if (!button) throw new Error(`Botão ausente: ${label}`); button.click();
}
function submit() { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
function input(name: string) { return document.querySelector<HTMLInputElement>(`[name="${name}"]`)!; }
function fill() {
  for (const [name, value] of Object.entries(trip)) {
    const control = document.querySelector<HTMLInputElement>(`[name="${name}"]`);
    if (control && control.type !== 'checkbox') control.value = name === 'fullPriceCents' ? '100,01' : String(value);
  }
}
async function openEditor(request: ExcursionRequest) {
  await mountExcursionAdmin(document.body, request); click('Editar Excursão simulada');
  await vi.waitFor(() => expect(document.querySelector('form')).not.toBeNull());
}
describe('interface administrativa', () => {
  it.each([401, 403])('nega dados e formulário com status %s', async (status) => {
    await mountExcursionAdmin(document.body, async () => { throw new ApiError(status, 'Acesso não permitido.'); });
    expect(document.querySelector('form')).toBeNull(); expect(document.body.textContent).toContain('Acesso não permitido');
    expect(document.querySelector('a')?.getAttribute('href')).toBe('#/login');
  });
  it('exibe carregamento, erro e estado vazio sem cadastro falso', async () => {
    let resolve!: (value: { excursions: [] }) => void;
    const mounted = mountExcursionAdmin(document.body, () => new Promise((done) => { resolve = done; }));
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(document.querySelector('form')).toBeNull(); resolve({ excursions: [] }); await mounted;
    expect(document.body.textContent).toContain('Nenhuma excursão cadastrada');
    document.body.replaceChildren();
    await mountExcursionAdmin(document.body, async () => { throw new ApiError(0, 'Sem conexão'); });
    expect(document.body.textContent).toContain('Sem conexão');
  });
  it('cadastra integral em centavos sem status e impede envio duplicado', async () => {
    let resolve!: (value: { excursion: AdminExcursion }) => void;
    const request = vi.fn<ExcursionRequest>().mockResolvedValueOnce({ excursions: [] })
      .mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    await mountExcursionAdmin(document.body, request); click('Cadastrar excursão'); fill();
    expect(input('secondInstallmentDueDate').disabled).toBe(true);
    submit(); submit();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]).toEqual(['/api/admin/excursions', 'POST', {
      name: trip.name, description: trip.description, imageUrl: trip.imageUrl, eventLocation: trip.eventLocation,
      boardingPoint: trip.boardingPoint, startDate: trip.startDate, endDate: trip.endDate, departureLocal: trip.departureLocal,
      capacity: 30, fullPriceCents: 10001, allowsInstallments: false, secondInstallmentDueDate: null,
    }]);
    resolve({ excursion: { ...trip, allowsInstallments: false, secondInstallmentDueDate: null } });
    await vi.waitFor(() => expect(document.body.textContent).toContain('Excursão cadastrada como Rascunho'));
  });
  it('preenche edição, envia versão e limpa prazo ao desativar 50/50', async () => {
    const request = vi.fn<ExcursionRequest>().mockResolvedValueOnce({ excursions: [trip] }).mockResolvedValueOnce({ excursion: trip })
      .mockResolvedValueOnce({ excursion: { ...trip, updatedAt: 1001, allowsInstallments: false, secondInstallmentDueDate: null } });
    await openEditor(request);
    expect(input('fullPriceCents').value).toBe('100,01'); expect(input('allowsInstallments').checked).toBe(true);
    input('allowsInstallments').click(); submit();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Alterações salvas'));
    expect(request.mock.calls[2]?.[2]).toMatchObject({ expectedUpdatedAt: 1000, allowsInstallments: false, secondInstallmentDueDate: null });
  });
  it('envia somente apresentação quando campos comerciais estão bloqueados', async () => {
    const locked = { ...trip, commercialEditable: false };
    const request = vi.fn<ExcursionRequest>().mockResolvedValueOnce({ excursions: [trip] }).mockResolvedValueOnce({ excursion: locked }).mockResolvedValueOnce({ excursion: locked });
    await openEditor(request); expect(input('capacity').disabled).toBe(true);
    input('name').value = 'Nome atualizado';
    submit(); await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
    expect(request.mock.calls[2]?.[2]).toEqual({ expectedUpdatedAt: 1000, name: 'Nome atualizado' });
  });
  it.each([400, 409])('mantém dados digitados após rejeição %s', async (status) => {
    const request = vi.fn<ExcursionRequest>().mockResolvedValueOnce({ excursions: [trip] }).mockResolvedValueOnce({ excursion: trip })
      .mockRejectedValueOnce(new ApiError(status, 'Não foi possível salvar.'));
    await openEditor(request); input('name').value = 'Rascunho local'; submit();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Não foi possível salvar'));
    expect(input('name').value).toBe('Rascunho local'); expect(document.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(false);
  });
  it('remove dados administrativos se sessão expira no salvamento', async () => {
    const request = vi.fn<ExcursionRequest>().mockResolvedValueOnce({ excursions: [trip] }).mockResolvedValueOnce({ excursion: trip })
      .mockRejectedValueOnce(new ApiError(401, 'Autenticação necessária.'));
    await openEditor(request); input('name').value = 'Novo nome'; submit();
    await vi.waitFor(() => expect(document.querySelector('form')).toBeNull());
    expect(document.body.textContent).not.toContain(trip.description);
  });
  it('trata registro inexistente e nome como texto sem executar HTML', async () => {
    const request = vi.fn<ExcursionRequest>().mockResolvedValueOnce({ excursions: [{ ...trip, name: '<img src=x onerror=alert(1)>' }] })
      .mockRejectedValueOnce(new ApiError(404, 'Excursão não encontrada.'));
    await mountExcursionAdmin(document.body, request); expect(document.querySelector('img')).toBeNull();
    click('Editar <img src=x onerror=alert(1)>');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Excursão não encontrada'));
  });
  it('não remonta conteúdo após sair durante carregamento', async () => {
    let resolve!: (value: { excursions: [] }) => void;
    const mounted = mountExcursionAdmin(document.body, () => new Promise((done) => { resolve = done; }));
    document.body.replaceChildren(); resolve({ excursions: [] }); await mounted;
    expect(document.body.childElementCount).toBe(0);
  });
  it('preserva campos legados ausentes ao editar somente o nome', async () => {
    const legacy = { ...trip, imageUrl: null, startDate: null, endDate: null, departureLocal: null, eventLocation: null, boardingPoint: null, timezone: null, description: '', fullPriceCents: 0, allowsInstallments: false, secondInstallmentDueDate: null };
    const request = vi.fn<ExcursionRequest>().mockResolvedValueOnce({ excursions: [trip] }).mockResolvedValueOnce({ excursion: legacy }).mockResolvedValueOnce({ excursion: { ...legacy, name: 'Nome novo' } });
    await openEditor(request); input('name').value = 'Nome novo'; submit();
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
    expect(request.mock.calls[2]?.[2]).toEqual({ expectedUpdatedAt: 1000, name: 'Nome novo' });
  });
  it('limpa área administrativa quando sessão revogada é revalidada no foco', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ excursions: [trip] }), { status: 200 })));
    history.replaceState(null, '', '#/admin/excursoes');
    let authenticated = true;
    const dispose = mountPublicApp(document.body, { appName: 'Teste' }, async () => {
      if (!authenticated) throw new ApiError(401, 'Autenticação necessária.');
      return { user: { id: 'admin', fullName: 'Simulado', cpf: '00000000191', birthDate: '1990-01-01', phone: '+5511912345678', email: 'test@example.invalid', role: 'admin', status: 'active' } };
    });
    try {
      await vi.waitFor(() => expect(document.body.textContent).toContain('Editar Excursão simulada'));
      authenticated = false; window.dispatchEvent(new Event('focus'));
      await vi.waitFor(() => expect(document.body.textContent).toContain('Acesso administrativo necessário'));
      expect(document.body.textContent).not.toContain(trip.name);
    } finally { dispose(); history.replaceState(null, '', '/'); }
  });
  it.each(['admin', 'passenger'] as const)('link pelo perfil somente para admin: %s', async (role) => {
    await mountAccess(document.body, async () => ({ user: { id: 'test', fullName: 'Simulado', cpf: '00000000191', birthDate: '1990-01-01', phone: '+5511912345678', email: 'test@example.invalid', role, status: 'active' } }));
    expect(Boolean(document.querySelector('a[href="#/admin/excursoes"]'))).toBe(role === 'admin');
  });
  it('converte BRL sem perda de precisão e rejeita formatos ambíguos', () => {
    expect(priceInput('100,01')).toBe(10001); expect(priceInput('90071992547409.91')).toBe(Number.MAX_SAFE_INTEGER);
    for (const value of ['0', '-1', '1.001', '1.000,00', '1e2', 'NaN', '90071992547409.92']) expect(() => priceInput(value)).toThrow();
  });
});
