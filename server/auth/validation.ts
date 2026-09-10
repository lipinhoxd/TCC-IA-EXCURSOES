import { AuthError } from './errors.ts';

function invalid(message: string): never { throw new AuthError(400, message); }

export function objectInput(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid('Informe um objeto JSON.');
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some((key) => !allowed.includes(key))) invalid('Campo não permitido.');
  return input;
}

function text(value: unknown, label: string, max = 254): string {
  if (typeof value !== 'string' || value.length > max || !value.trim()) invalid(`${label} obrigatório ou inválido.`);
  return value.trim();
}

export function normalizeName(value: unknown): string {
  const name = text(value, 'Nome completo', 150).replace(/\s+/gu, ' ');
  if (!/^\p{L}[\p{L}\p{M}'’ .-]*$/u.test(name)) invalid('Informe o nome completo.');
  return name;
}

export function normalizeCpf(value: unknown): string {
  const raw = text(value, 'CPF', 20);
  if (!/^[\d.\-\s]+$/.test(raw)) invalid('CPF inválido.');
  const cpf = raw.replace(/\D/g, '');
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) invalid('CPF inválido.');
  for (const length of [9, 10]) {
    let sum = 0;
    for (let index = 0; index < length; index++) sum += Number(cpf[index]) * (length + 1 - index);
    const digit = (sum * 10) % 11 % 10;
    if (digit !== Number(cpf[length])) invalid('CPF inválido.');
  }
  return cpf;
}

export function normalizeEmail(value: unknown): string {
  const email = text(value, 'E-mail').toLowerCase();
  const [local, domain, extra] = email.split('@');
  if (!local || !domain || extra !== undefined || local.length > 64 ||
    !/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    invalid('E-mail inválido.');
  }
  const labels = domain.split('.');
  if (labels.length < 2 || labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    !/^[a-z]{2,63}$/.test(labels.at(-1) ?? '')) invalid('E-mail inválido.');
  return email;
}

const areaCodes = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));

export function normalizePhone(value: unknown): string {
  const raw = text(value, 'Telefone', 30);
  if (!/^\+?[\d\s()-]+$/.test(raw)) invalid('Telefone inválido.');
  let digits = raw.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) digits = digits.slice(2);
  else if (raw.startsWith('+')) invalid('Informe um telefone brasileiro.');
  const subscriber = digits.slice(2);
  if (!areaCodes.has(digits.slice(0, 2)) || !/^(?:[2-5]\d{7}|9\d{8})$/.test(subscriber) || /^(\d)\1+$/.test(subscriber)) {
    invalid('Informe DDD e telefone brasileiro válido.');
  }
  return `+55${digits}`;
}

export function birthDate(value: unknown, now = Date.now()): string {
  const date = text(value, 'Data de nascimento', 10);
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    invalid('Data de nascimento inválida.');
  }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
  let age = Number(today.slice(0, 4)) - Number(date.slice(0, 4));
  if (today.slice(5) < date.slice(5)) age--;
  if (date > today || age < 18) invalid('O cadastro exige idade mínima de 18 anos.');
  return date;
}

export function passwordInput(value: unknown, creating = true): string {
  if (typeof value !== 'string' || Buffer.byteLength(value, 'utf8') > 512 ||
    [...value].length > 128 || [...value].length < (creating ? 15 : 1)) {
    invalid(creating ? 'Use uma senha de 15 a 128 caracteres (até 512 bytes).' : 'Credenciais inválidas.');
  }
  return value; // Nunca aparar, transformar ou truncar senhas silenciosamente.
}

export function registrationInput(value: unknown, now: number) {
  const input = objectInput(value, ['fullName', 'cpf', 'birthDate', 'phone', 'email', 'password']);
  return {
    fullName: normalizeName(input.fullName), cpf: normalizeCpf(input.cpf),
    birthDate: birthDate(input.birthDate, now), phone: normalizePhone(input.phone),
    email: normalizeEmail(input.email), password: passwordInput(input.password),
  };
}
