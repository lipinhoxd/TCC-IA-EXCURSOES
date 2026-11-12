import { ApiError } from '../auth/api';
import { element, link } from '../public/components';
import { excursionRequest } from './api';
import type { AdminExcursion, ExcursionRequest } from './types';

const endpoint = '/api/admin/excursions';
export function priceInput(value: string): number {
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(value)) throw new Error('Informe o preço em reais, sem separador de milhar e com até duas casas decimais.');
  const [whole, fraction = ''] = value.replace(',', '.').split('.');
  const cents = BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents <= 0n || cents > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Preço fora do limite permitido.');
  return Number(cents);
}
function priceText(cents: number): string {
  const value = BigInt(cents); return `${value / 100n},${String(value % 100n).padStart(2, '0')}`;
}
function statusText(status: string): string { return status === 'draft' ? 'Rascunho' : `Estado existente: ${status}`; }

export async function mountExcursionAdmin(root: HTMLElement, request: ExcursionRequest = excursionRequest): Promise<void> {
  const section = element('section', '', 'excursion-admin');
  section.append(element('p', 'ADMINISTRAÇÃO', 'eyebrow'), element('h1', 'Gerenciar excursões'));
  const status = element('p'); status.setAttribute('role', 'status');
  const content = element('div'); section.append(status, content); root.append(section);
  let busy = false;
  function message(text: string, error = false) { status.textContent = text; status.className = error ? 'error' : 'notice'; }
  function fail(error: unknown) {
    if (!section.isConnected) return;
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      content.replaceChildren(link('Acessar minha conta', 'login', 'text-link'));
    } else if (!content.childElementCount) {
      content.append(action('Tentar novamente', () => { void run(list); }));
    }
    message(error instanceof Error ? error.message : 'Não foi possível concluir.', true);
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true; section.setAttribute('aria-busy', 'true'); message('Aguarde…');
    const buttons = [...content.querySelectorAll('button')]; buttons.forEach((button) => { button.disabled = true; });
    try { await action(); } catch (error) { fail(error); }
    finally { busy = false; section.removeAttribute('aria-busy'); buttons.forEach((button) => { button.disabled = false; }); }
  }
  function action(label: string, callback: () => void) {
    const button = element('button', label); button.type = 'button';
    button.addEventListener('click', () => { if (!busy) callback(); }); return button;
  }
  async function list() {
    const result = await request(endpoint);
    if (!section.isConnected) return;
    if (!result.excursions) throw new Error('Resposta administrativa inválida.');
    content.replaceChildren(action('Cadastrar excursão', () => edit()));
    if (!result.excursions.length) content.append(element('p', 'Nenhuma excursão cadastrada.', 'info-note'));
    const items = element('ul', '', 'excursion-list');
    for (const item of result.excursions) {
      const row = element('li'); row.append(element('span', `${item.name} · ${statusText(item.status)}`), action(`Editar ${item.name}`, () => {
        void run(async () => {
          const loaded = await request(`${endpoint}/${encodeURIComponent(item.id)}`);
          if (!loaded.excursion) throw new Error('Excursão não encontrada.');
          if (section.isConnected) edit(loaded.excursion);
        });
      })); items.append(row);
    }
    content.append(items); message('');
  }
  function edit(existing?: AdminExcursion) {
    message(''); content.replaceChildren();
    const title = element('h2', existing ? 'Editar excursão' : 'Cadastrar excursão'); title.tabIndex = -1;
    const form = element('form', '', 'excursion-form');
    const controls = new Map<string, HTMLInputElement | HTMLTextAreaElement>();
    const locked = existing?.commercialEditable === false;
    const fields = [
      ['name', 'Nome da excursão', 'text'], ['imageUrl', 'URL HTTPS da imagem no Cloudinary', 'url'],
      ['description', 'Descrição', 'textarea'], ['eventLocation', 'Local do evento', 'text'],
      ['startDate', 'Data inicial', 'date'], ['endDate', 'Data final', 'date'],
      ['departureLocal', 'Data e horário de partida', 'datetime-local'], ['boardingPoint', 'Ponto de embarque', 'text'],
      ['capacity', 'Capacidade de passageiros', 'number'], ['fullPriceCents', 'Preço integral (R$)', 'text'],
    ];
    for (const [key, labelText, type] of fields) {
      const label = element('label', labelText!);
      const control = type === 'textarea' ? element('textarea') : element('input');
      if (control instanceof HTMLInputElement) {
        control.type = type!;
        if (type === 'number') { control.min = '1'; control.max = String(Number.MAX_SAFE_INTEGER); control.step = '1'; }
        if (key === 'fullPriceCents') control.inputMode = 'decimal';
      }
      control.name = key!; control.required = !existing || (existing[key as keyof AdminExcursion] !== null && existing[key as keyof AdminExcursion] !== '');
      control.maxLength = key === 'description' ? 4000 : key === 'imageUrl' ? 2048 : 250;
      control.value = existing ? key === 'fullPriceCents' ? priceText(existing.fullPriceCents) : String(existing[key as keyof AdminExcursion] ?? '') : '';
      control.disabled = locked && !['name', 'description', 'imageUrl'].includes(key!);
      label.append(control); form.append(label); controls.set(key!, control);
    }
    const payment = element('fieldset'); payment.append(element('legend', 'Modalidades de pagamento'));
    payment.append(element('p', 'Pagamento integral. Opcionalmente, duas parcelas de 50%.'));
    const installmentLabel = element('label', 'Permitir pagamento em duas parcelas (50/50)', 'checkbox-label');
    const installments = element('input'); installments.type = 'checkbox'; installments.name = 'allowsInstallments';
    installments.checked = existing?.allowsInstallments ?? false; installments.disabled = locked;
    installmentLabel.prepend(installments);
    const dueLabel = element('label', 'Data limite da segunda parcela');
    const due = element('input'); due.type = 'date'; due.name = 'secondInstallmentDueDate'; due.value = existing?.secondInstallmentDueDate ?? '';
    dueLabel.append(due);
    const syncDue = () => { due.disabled = locked || !installments.checked; due.required = installments.checked; };
    installments.addEventListener('change', syncDue); syncDue();
    payment.append(installmentLabel, dueLabel, element('p', 'Vencimento às 23:59:59 da data escolhida, antes da partida.'));
    form.append(payment);
    const save = element('button', existing ? 'Salvar alterações' : 'Salvar rascunho'); save.type = 'submit';
    const buttons = element('div', '', 'hero-actions'); buttons.append(save, action('Voltar à lista', () => { void run(list); }));
    form.append(buttons);
    form.addEventListener('submit', (event) => {
      event.preventDefault(); if (busy || !form.reportValidity()) return;
      void run(async () => {
        const body: Record<string, unknown> = {};
        for (const [key, control] of controls) {
          if (control.disabled) continue;
          // PATCH só envia alterações; mantém inclusive campos ausentes/legados intactos.
          if (existing && control.value === (key === 'fullPriceCents' ? priceText(existing.fullPriceCents) : String(existing[key as keyof AdminExcursion] ?? ''))) continue;
          body[key] = key === 'fullPriceCents' ? priceInput(control.value) : key === 'capacity' ? Number(control.value) : control.value;
        }
        if (!locked) {
          if (!existing || installments.checked !== existing.allowsInstallments) body.allowsInstallments = installments.checked;
          const dueDate = installments.checked ? due.value : null;
          if (!existing || dueDate !== existing.secondInstallmentDueDate) body.secondInstallmentDueDate = dueDate;
        }
        if (existing && Object.keys(body).length === 0) { message('Nenhuma alteração para salvar.'); return; }
        if (existing) body.expectedUpdatedAt = existing.updatedAt;
        const result = await request(existing ? `${endpoint}/${encodeURIComponent(existing.id)}` : endpoint, existing ? 'PATCH' : 'POST', body);
        if (!result.excursion) throw new Error('Resposta administrativa inválida. Reabra a lista para conferir o registro.');
        if (!section.isConnected) return;
        edit(result.excursion); message(existing ? 'Alterações salvas.' : 'Excursão cadastrada como Rascunho.');
      });
    });
    content.append(title, element('p', 'Datas e horários no fuso America/Sao_Paulo. O cadastro não publica a excursão.', 'info-note'));
    if (existing) content.append(element('p', `Status: ${statusText(existing.status)}`));
    if (locked) content.append(element('p', 'Condições comerciais e datas bloqueadas. Nesta edição, altere somente nome, imagem e descrição.', 'info-note'));
    if (existing && !existing.timezone) content.append(element('p', 'Registro anterior: dados operacionais ausentes devem ser preenchidos antes de alterar as condições comerciais.', 'info-note'));
    content.append(form); title.focus();
  }
  await run(list);
}
