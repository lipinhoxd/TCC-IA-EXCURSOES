export interface AppConfig {
  readonly appName: string;
}

// Apenas configuração pública explicitamente selecionada é usada pela aplicação.
export function readAppConfig(env: { VITE_APP_NAME?: string }): AppConfig {
  return Object.freeze({
    appName: env.VITE_APP_NAME?.trim() || 'Plataforma de Excursões',
  });
}
