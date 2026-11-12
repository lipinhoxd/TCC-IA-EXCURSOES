import { AuthError } from '../auth/errors.ts';
import { objectInput } from '../auth/validation.ts';
import type { ExcursionFields } from '../../src/excursions/types.ts';

export const TIMEZONE = 'America/Sao_Paulo';
export const fieldNames = ['name', 'description', 'imageUrl', 'eventLocation', 'boardingPoint', 'startDate', 'endDate', 'departureLocal', 'capacity', 'fullPriceCents', 'allowsInstallments', 'secondInstallmentDueDate'];
export const descriptiveFields = ['name', 'description', 'imageUrl'];
const formatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
export function invalid(message: string): never { throw new AuthError(400, message); }
export function localTime(instant: number): string {
  return formatter.format(new Date(instant)).replace(' ', 'T');
}
export function civilDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid('Informe uma data válida.');
  const instant = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(instant) || instant < 0 || new Date(instant).toISOString().slice(0, 10) !== value) invalid('Informe uma data válida a partir de 1970.');
  return value;
}
// Resolve a hora civil pelo fuso IANA, sem depender do fuso da máquina/navegador.
export function instantFor(local: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(local)) invalid('Horário de partida inválido.');
  civilDate(local.slice(0, 10));
  const reference = Date.parse(`${local}Z`);
  if (!Number.isFinite(reference) || new Date(reference).toISOString().slice(0, 19) !== local) invalid('Horário inválido.');
  let instant = reference;
  for (let attempt = 0; attempt < 4; attempt++) {
    const difference = reference - Date.parse(`${localTime(instant)}Z`);
    if (difference === 0) return instant;
    instant += difference;
  }
  return invalid('Horário inexistente no fuso America/Sao_Paulo.');
}
function text(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) invalid(`${label} obrigatório, com até ${max} caracteres.`);
  return value.trim();
}
export function normalizeFields(value: unknown): Partial<ExcursionFields> {
  const input = objectInput(value, fieldNames);
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (['name', 'description', 'eventLocation', 'boardingPoint'].includes(key)) {
      result[key] = text(value, ({ name: 'Nome', description: 'Descrição', eventLocation: 'Local do evento', boardingPoint: 'Ponto de embarque' } as Record<string, string>)[key]!, key === 'description' ? 4000 : 250);
    } else if (key === 'imageUrl') {
      const url = text(value, 'URL da imagem', 2048);
      let parsed: URL;
      try { parsed = new URL(url); } catch { return invalid('URL de imagem inválida.'); }
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com' || parsed.username || parsed.password || parsed.port || !parsed.pathname.includes('/image/upload/')) invalid('Use uma URL HTTPS de imagem do Cloudinary.');
      result[key] = url;
    } else if (key === 'capacity' || key === 'fullPriceCents') {
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) invalid(key === 'capacity' ? 'Capacidade deve ser um inteiro positivo.' : 'Preço deve ser positivo, em centavos inteiros.');
      result[key] = value;
    } else if (key === 'allowsInstallments') {
      if (typeof value !== 'boolean') invalid('Informe se permite duas parcelas.');
      result[key] = value;
    } else if (key === 'departureLocal') {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) invalid('Informe data e horário de partida.');
      instantFor(`${value}:00`); result[key] = value;
    } else result[key] = key === 'secondInstallmentDueDate' && value === null ? null : civilDate(value);
  }
  return result;
}
export function validateComplete(input: ExcursionFields) {
  // Revalida o conjunto, inclusive dependências entre campos em PATCH parcial.
  normalizeFields(input);
  if (fieldNames.some((key) => key !== 'secondInstallmentDueDate' && (input[key as keyof ExcursionFields] === null || input[key as keyof ExcursionFields] === undefined))) invalid('Preencha todos os dados da excursão.');
  const start = instantFor(`${input.startDate}T00:00:00`);
  const end = instantFor(`${input.endDate}T00:00:00`);
  if (end < start) invalid('A data final não pode anteceder a inicial.');
  const departure = instantFor(`${input.departureLocal}:00`);
  if (departure > instantFor(`${input.endDate}T23:59:59`)) invalid('A partida não pode ocorrer após o término do evento.');
  const due = input.secondInstallmentDueDate === null ? null : instantFor(`${input.secondInstallmentDueDate}T23:59:59`);
  if (input.allowsInstallments ? due === null || due >= departure : due !== null) invalid('Duas parcelas exigem vencimento anterior à partida; sem parcelamento, remova o vencimento.');
  return { start, end, departure, due };
}
