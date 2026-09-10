# Fundação técnica — AGT-001

Aplicação web mínima em TypeScript. Exibe apenas o nome da aplicação e uma mensagem
de desenvolvimento. A AGT-002 acrescenta persistência SQLite exclusiva do Node.js,
sem API HTTP ou funcionalidades de negócio. Consulte [Persistência](./persistencia.md)
para criar o banco, entender o modelo e conhecer seus limites.

## Executar localmente

Pré-requisitos: Node.js 24.20.0 ou superior da série 24 e npm 11.
Na raiz do repositório:

```powershell
npm ci
npm run dev
```

Acesse http://127.0.0.1:5173. Encerre com `Ctrl+C`. A porta é fixa: se estiver
ocupada, libere-a ou informe outra com `npm run dev -- --port 5174`.

Não é necessário criar `.env` para iniciar. Para personalizar o nome público:

```powershell
Copy-Item .env.example .env.local
```

Edite `VITE_APP_NAME` em `.env.local` e reinicie o servidor. Em produção, a alteração
requer um novo build. O nome ausente, vazio ou composto por espaços usa o padrão.
As variáveis `VITE_*` são públicas e podem ser incorporadas ao JavaScript entregue
ao navegador. Nunca use esse prefixo para segredos. Nenhuma credencial é necessária
nesta etapa. Arquivos `.env` e suas variantes locais são ignorados pelo Git; somente
`.env.example` pode ser versionado. Isso não substitui revisão antes de um commit.

## Verificações e build

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

`npm run check` reúne lint, testes e build (que inclui a verificação de tipos).
`npm run test:watch` executa testes continuamente durante desenvolvimento.
O lint não permite avisos. Os testes usam Vitest e DOM simulado por jsdom.
O TypeScript verifica código, testes e configuração do Vite sem emitir arquivos.

O build gera `dist/`, ignorado pelo Git. `preview` disponibiliza esse build em
http://127.0.0.1:4173 para verificação local e não é um servidor de produção.
Os servidores locais escutam somente em `127.0.0.1` por padrão.

## Organização e evolução

- `src/main.ts`: ponto de entrada e montagem da aplicação.
- `src/app/`: composição da interface inicial.
- `src/config/`: leitura da configuração pública.
- `src/styles.css`: estilos básicos da página.
- `tests/`: testes técnicos automatizados, sem casos de negócio.
- `server/db/`: conexão SQLite, transações e migrations; não importado pelo frontend.
- `docs/`: instruções técnicas e relatório desta entrega.
- `TCC/`: documentação experimental existente, preservada.

O arquivo `package-lock.json` fixa a árvore de dependências; use `npm ci` para
reproduzir a instalação. Dependências de ferramentas são de desenvolvimento.
Não há dependências de execução da aplicação no navegador. A persistência usa
`node:sqlite`, incluído no Node.js, sem pacote adicional.

Novos módulos devem ser introduzidos conforme as atividades autorizadas, mantendo
separação entre interface e configuração. A persistência utiliza SQLite e SQL
parametrizado sem ORM. Framework de interface, API, autenticação, hospedagem e
integrações dependem dos requisitos das próximas atividades e da supervisão humana.

O caminho `README.md` na raiz já existia como diretório e foi preservado; por isso
as instruções estão neste arquivo.

## Referências técnicas consultadas

- [Vite: início](https://vite.dev/guide/)
- [Vite: variáveis de ambiente](https://vite.dev/guide/env-and-mode)
- [Vitest: início](https://main.vitest.dev/guide/)
- [typescript-eslint: configuração](https://typescript-eslint.io/getting-started/)
