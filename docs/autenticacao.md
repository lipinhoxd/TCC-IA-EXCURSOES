# Cadastro, autenticação e acesso

A AGT-003 mantém TypeScript 6.0.3, Vite 8.3.0 e SQLite 3.53.4 sobre Node 24.20.0.
Nenhuma dependência npm foi adicionada. A API usa `node:http`, `node:crypto` e a
camada de persistência existente. Frontend e API são processos separados em
desenvolvimento, apresentados ao navegador na mesma origem pelo proxy `/api`.

## Executar e verificar

```powershell
npm run db:migrate
npm run dev:api
```

Em outro terminal, execute `npm run dev` e abra http://127.0.0.1:5173.
`npm run start:api` inicia a mesma API sem monitoramento de arquivos. A API também
verifica/aplica migrations na inicialização. O build compila o frontend e verifica
tipos de todo o projeto; o servidor executa TypeScript diretamente pelo Node 24.

`APP_ORIGIN` aceita origem exata, sem caminho, query ou barra final. O padrão local
é `http://127.0.0.1:5173`. `.env.local` é opcional; variáveis existentes no ambiente
têm precedência. Mudar para `localhost` ou preview exige ajustar a origem da API.
`DATABASE_PATH` continua exclusivo do servidor, com o padrão já existente.

Para produção, a API exige `NODE_ENV=production` e `APP_ORIGIN=https://...` explícito.
Ela continua em loopback na porta 3001 e pressupõe um proxy HTTPS confiável que
sirva o build e encaminhe `/api` na mesma origem. Não foi implantado proxy, TLS,
servidor estático de produção ou serviço externo nesta atividade. Não publicar o
servidor Vite de desenvolvimento. Cabeçalhos CSP para o HTML e demais políticas do
host estático deverão ser configurados na implantação; a API já envia seus próprios
cabeçalhos restritivos, `no-store`, `nosniff`, `no-referrer` e proteção de framing.

## API

Todas as respostas são JSON e não retornam senha, hash ou token de sessão no corpo.
Mutações exigem `Content-Type: application/json`, `Origin` exatamente igual à origem
configurada e `X-Requested-With: excursion-web`. Não há CORS permissivo. Requisições
com `Sec-Fetch-Site: cross-site` são rejeitadas. O proxy deve preservar `Origin`.

| Método e caminho | Entrada / comportamento |
| --- | --- |
| `POST /api/auth/register` | `fullName`, `cpf`, `birthDate`, `phone`, `email`, `password`; cria passageiro ativo; não inicia sessão automaticamente |
| `POST /api/auth/login` | `email`, `password`; credenciais válidas criam cookie de sessão |
| `POST /api/auth/logout` | `{}`; invalida a sessão no banco e remove o cookie; operação idempotente |
| `GET /api/me` | Sessão obrigatória; retorna exclusivamente o próprio perfil |
| `PATCH /api/me` | Sessão obrigatória; apenas `fullName` e/ou `phone` |
| `GET /api/admin/access` | Sessão ativa e papel `admin` verificados no servidor; apenas confirmação de acesso, sem painel administrativo |
| `POST /api/auth/recovery` | `email`; resposta genérica 202 para conta elegível/inexistente; entrega ainda indisponível |
| `POST /api/auth/reset` | `token`, `password`; redefine senha com token interno válido |

Campos extras são rejeitados em cadastro, login, perfil e recuperação/redefinição.
Nenhum ID recebido do cliente determina o usuário de um perfil. CPF, nascimento,
e-mail, papel, estado, ID e senha não são editáveis pelo endpoint de perfil. A troca
de e-mail, por ser identificador de login/recuperação e exigir confirmação de posse,
ficou fora deste endpoint. Não existe promoção pública a administrador. Para testar
administrador, a suíte altera o papel diretamente apenas no seu banco isolado.
O provisionamento operacional de administradores permanece uma tarefa confiável
a definir; não há conta ou senha padrão, seed administrativo ou endpoint de promoção.

## Validação

- Nome obrigatório, até 150 caracteres, letras Unicode, acentos, espaços e pontuação
  usual de nomes; espaços normalizados. Não se exige artificialmente sobrenome ou
  quantidade de palavras.
- CPF com remoção de pontuação usual, exatamente 11 dígitos, rejeição de sequências
  repetidas e validação dos dois dígitos verificadores. A unicidade continua no banco.
- Nascimento válido e idade mínima de 18 calculada por ano/mês/dia no fuso
  `America/Sao_Paulo`. Para 29 de fevereiro, o limite é atingido em 1º de março em
  ano não bissexto; o comportamento tem teste explícito.
- Telefone aceita DDD brasileiro válido mais fixo de oito dígitos iniciado em 2–5
  ou celular de nove dígitos iniciado em 9. Normaliza para `+55DDDnumero`; aceita
  pontuação usual, sem códigos de operadora, ramais ou números não geográficos.
  Não verifica titularidade, existência operacional ou WhatsApp.
- E-mail: remove espaços externos e converte para minúsculas, valida formato ASCII
  com domínio pontuado e limites de tamanho. Não remove pontos nem sufixos `+tag`.
  Endereços internacionais SMTPUTF8, local-part entre aspas e alguns formatos RFC
  incomuns não são suportados; nenhum serviço de validação externa é consultado.
  A caixa do local-part é tratada como insensível por decisão técnica consistente
  com a unicidade `NOCASE` existente. Contas preexistentes fora dessa normalização
  não são modificadas automaticamente.

## Senhas e sessões

Scrypt assíncrono: `N=131072`, `r=8`, `p=1`, salt criptográfico aleatório de 16 bytes
por senha e chave derivada de 64 bytes. O formato armazena algoritmo, parâmetros,
salt e hash. Comparação usa `timingSafeEqual`. Conta inexistente ou hash incompatível
também executa um scrypt fictício; erro de login não distingue conta, senha e estado.
Nenhum log recebe requisições, senhas, cookies, dados de perfil ou mensagens SQL.

Mínimo de 15 caracteres por segurança na ausência de MFA; máximo de 128 caracteres
e 512 bytes, sem truncamento, mudança de caixa ou remoção de espaços da senha.
Não há exigência de símbolos, números, maiúsculas ou troca periódica. O servidor
conta pontos de código Unicode; os limites nativos de formulários HTML contam
unidades UTF-16. O piso de 15 e os parâmetros do hash seguem referências OWASP
citadas abaixo e são decisões técnicas para revisão humana, não regras comerciais.
Não foi adicionada consulta externa de senhas comprometidas nem MFA.

No máximo dois hashes simultâneos por processo, limitando memória (~128 MiB por
hash, limite do scrypt 160 MiB). Excesso retorna 503, sem fila ilimitada. O servidor
também limita corpos JSON a 16 KiB, cabeçalhos, tempo de conexão e requisições em voo.

Sessão: token aleatório de 32 bytes (256 bits), codificado em base64url; banco guarda
somente SHA-256 do token. Cookie `HttpOnly`, `SameSite=Strict`, `Path=/`, validade
máxima de oito horas. Quando a origem é HTTPS, usa `Secure` e nome com prefixo
`__Host-`, sem `Domain`. HTTP só é permitido no modo local. Não há localStorage ou
sessionStorage para autenticação. A sessão expira também após 30 minutos de
inatividade; o servidor valida ambos os prazos e consulta estado/papel atuais.
Novo login renova o identificador e revoga a sessão anterior apresentada.

Logout remove a sessão; troca de senha, estado ou papel revoga sessões e tokens
de recuperação via trigger. A atualização de senha na recuperação e a invalidação
acontecem na mesma transação. Senhas alteradas enquanto um login calcula hash são
revalidadas antes da emissão de sessão. Sessões persistem entre reinícios enquanto
válidas; registros vencidos são limpos em novos logins.

Rate limiting em memória e por endereço do socket: 20 logins, 10 cadastros,
5 pedidos de recuperação e 10 redefinições por 15 minutos; mais 300 requisições
totais por minuto. Chaves são digests mantidos temporariamente, sem logs. Há limite
de cardinalidade; reinício limpa contadores. `X-Forwarded-For` público é ignorado.
Atrás do proxy local todos os navegadores compartilham o limite do proxy; é uma
proteção conservadora adequada ao experimento local. Implantação multiusuário deve
definir proxy confiável e limites por identidade/origem sem confiar em headers
arbitrários. Não foi implementado bloqueio permanente de contas.

## Recuperação desacoplada

Token imprevisível de 32 bytes, hash SHA-256 na tabela, validade de 20 minutos e
um pedido vigente por usuário. Novo pedido substitui o anterior. Consumo e troca
de senha são transacionais: somente uma redefinição concorrente pode concluir.
Token vencido, alterado, usado ou de conta inativa é rejeitado. Não há login
automático após redefinição; todas as sessões são invalidadas.

`RecoveryDelivery` é uma porta interna síncrona confiável; a API de produção não
instancia provedor. Um adaptador futuro deve encaminhar a mensagem a um canal
autorizado, idealmente mediante enfileiramento apropriado, sem logs de tokens e sem
criar endpoint público de inspeção. Os testes usam um coletor privado em memória.
Se a entrega síncrona falhar, o token é removido e a resposta permanece genérica.
O contrato síncrono não deve ser implementado com Promise sem adaptação explícita.

Sem provedor, o pedido registra token não recuperável pelo frontend e expira
normalmente; **o usuário não consegue completar recuperação por entrega real nesta
versão**. A interface informa a indisponibilidade do envio. Nenhum token é devolvido
pela rota de pedido nem escrito em arquivo/log. O formulário de redefinição recebe
um código via entrada, enviado no corpo JSON; não utiliza query string ou URL.
O serviço não implementa perguntas de segurança ou formas alternativas de contornar
a entrega. Contas elegíveis e inexistentes recebem a mesma resposta, com piso comum
de atraso de 150 ms na API; isso não é garantia matemática de tempo constante.

## Migration, auditoria e testes

`002_auth.sql` adiciona `auth_sessions`, `password_reset_tokens`, índices e o trigger
de invalidação. `001_initial.sql` permanece intacta. Não há alteração de hashes ou
promoção de contas preexistentes. As tabelas se relacionam a `users`; a estrutura de
auditoria existente registra cadastro, sessão, edição de perfil, pedido e conclusão
de recuperação, na transação correspondente, sem payload de dados pessoais ou segredos.

`npm run check` executa lint, testes, tipos e build. Os testes preservados da AGT-002
foram adaptados para tolerar tabelas adicionais e testar rollback sobre todo o
histórico atual, sem remover as garantias anteriores. Novos testes cobrem domínio,
rotas HTTP em socket real e interface em jsdom. Bancos e dados de teste são isolados
e simulados; algoritmos e parâmetros criptográficos não são reduzidos para testar.
Não houve teste de penetração, inspeção em navegador real ou implantação pública.

Referências consultadas:

- [OWASP: armazenamento de senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP: autenticação e comprimento mínimo](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP: recuperação de acesso](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
- [OWASP: proteção CSRF por origem/cabeçalho](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [Anatel: nono dígito](https://www.gov.br/anatel/pt-br/regulado/numeracao/codigos-nacionais/nono-digito)
