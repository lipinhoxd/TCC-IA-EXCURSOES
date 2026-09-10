import type { AppConfig } from '../config/env';

export function mountApp(root: HTMLElement, config: AppConfig): void {
  const main = document.createElement('main');
  main.className = 'foundation';

  const heading = document.createElement('h1');
  heading.textContent = config.appName;

  const message = document.createElement('p');
  message.textContent = 'Aplicação em desenvolvimento.';

  main.append(heading, message);
  root.replaceChildren(main);
  document.title = config.appName;
}
