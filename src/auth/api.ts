export interface UserProfile {
  id: string; fullName: string; cpf: string; birthDate: string; phone: string;
  email: string; role: 'passenger' | 'admin'; status: string;
}
export interface ApiResult { user?: UserProfile; message?: string; allowed?: boolean }
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
export type ApiRequest = (path: string, method?: string, body?: Record<string, string>) => Promise<ApiResult>;

export const apiRequest: ApiRequest = async (path, method = 'GET', body) => {
  const options: RequestInit = { method, credentials: 'same-origin', cache: 'no-store' };
  if (body) {
    options.headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'excursion-web' };
    options.body = JSON.stringify(body);
  }
  let response: Response;
  try { response = await fetch(path, options); }
  catch { throw new ApiError(0, 'Não foi possível conectar. Tente novamente.'); }
  let result: ApiResult;
  try { result = await response.json() as ApiResult; }
  catch { throw new ApiError(response.status, 'Serviço indisponível. Tente novamente.'); }
  if (!response.ok) throw new ApiError(response.status, result.message ?? 'Não foi possível concluir.');
  return result;
};
