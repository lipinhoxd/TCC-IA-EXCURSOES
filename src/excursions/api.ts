import { ApiError } from '../auth/api';
import type { ExcursionRequest, ExcursionResult } from './types';

export const excursionRequest: ExcursionRequest = async (path, method = 'GET', body) => {
  const options: RequestInit = { method, credentials: 'same-origin', cache: 'no-store' };
  if (body) {
    options.headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'excursion-web' };
    options.body = JSON.stringify(body);
  }
  let response: Response;
  try { response = await fetch(path, options); }
  catch { throw new ApiError(0, 'Não foi possível conectar. Tente novamente.'); }
  let result: ExcursionResult;
  try { result = await response.json() as ExcursionResult; }
  catch { throw new ApiError(response.status, 'Serviço indisponível. Tente novamente.'); }
  if (!response.ok) throw new ApiError(response.status, result.message ?? 'Não foi possível concluir.');
  return result;
};
