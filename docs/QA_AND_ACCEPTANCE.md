# QA — UpexNote Web R04

## Execução (somente ambientes isolados)
```powershell
cd C:\Dev\upexnote-web\services\api
.\.venv\Scripts\python.exe -m pytest -q
cd C:\Dev\upexnote-web\apps\web
npm.cmd run build
npm.cmd test
```

## Validações
- [x] API 5 testes automatizados: auth + revogação + CSRF, RAW/CLEAN, conflitos, isolamento tenant, paginação/deltas, tombstones, proibição de path local.
- [x] UI Vite/TypeScript compila; 12 temas importados da v0.45 + teste de IDs.
- [x] Browser E2E Edge local com dados sintéticos: login → importar RAW → Biblioteca → CLEAN → Caderno → Definições/Nord → viewport 1440/390 → logout e novo login, 9 verificações aprovadas. Capturas em `apps/web/qa/results/` ignoradas pelo Git.
- [x] Estrutura de login derivada do `LoginGate` Desktop v0.45, com Nord canônico e OAuth desativado de forma explícita, campos de e-mail/senha, mostrar/ocultar e cadastro.
- [x] Correção de proporções Web em 27/11: cartão 440 × 444 px em desktop e fluido em mobile, tipografia inicialmente de 13–20 px, sem rolagem horizontal nas cinco dimensões testadas (1478, 1366, 768, 390 e 320 px). Teste Playwright `apps/web/qa/login-layout.mjs`.
- [x] Refinamento tipográfico alinhado ao CSS do Desktop v0.45: Segoe UI Variable Text, base 400, título 600/17 px, botões e rótulos 500, incluindo OAuth e Entrar; testes Playwright de pesos computados e ausência de overflow em 1478, 1366, 390 e 320 px (`apps/web/qa/login-typography.mjs`). Build, 2 testes unitários e 9 etapas E2E aprovados após o ajuste.
- [x] Login aprovado **provisoriamente** pelo proprietário em 27/11, mantendo possibilidade de refinamentos posteriores. OAuth Google/GitHub segue não operacional no Web.
- [x] Quatro ambientes Web refinados com Segoe UI Variable Text e pesos do Desktop (400 base; 500 ações/rótulos; 600 títulos); camada isolada `workspace-refinement.css` não altera o LoginGate aprovado.
- [x] O CSS `desktop-theme.css` Web é **byte a byte idêntico** a `apps/desktop/src/App.css` da `main` Desktop, SHA-256 `a39e4427f45417e10b8801359c2bb7e94e529d6d08ede2b513ec687386387f1d` (12 paletas canônicas preservadas).
- [x] Playwright `apps/web/qa/workspace-style.mjs`: 36 condições de design em Transcrever/Biblioteca/Cadernos/Definições, cores Nord, tema Claro, entrada sem `type` e viewport móvel, com dados sintéticos.
- [ ] Homologação visual final dos quatro ambientes pelo proprietário após conferir a aplicação local. **Testes técnicos não equivalem a aceite de UX global.**
- [x] Alembic inicial versionado, aplicado em SQLite sintético isolado e verificado sem drift (`upgrade head` e `check`).
- [ ] Aplicar a migração PostgreSQL 17 real em ambiente autorizado, com backup, rollback e integração; Docker local estava indisponível.
- [ ] Bridge Desktop SQLite outbox↔Web API, offline e conflitos S01–S03.
- [ ] Identidade e licença Premium; não usar credenciais reais no QA.
- [ ] Escalabilidade S07 com centenas de sessões e auditoria.
- [ ] Paridade do editor rico Desktop e leitor da prévia por blocos.
- [ ] Aprovação visual e gates de segurança de produção.

## Segurança do teste
Sintéticos `@example.test` apenas, banco local ignorado, sem áudio, sem credenciais reais, sem STT pago, sem acesso VPS. A cópia estática de `App.css` da main v0.45 é a base visual, não uma garantia de paridade pixel-a-pixel.

## Revalidação pós-correção de composição Desktop — 27/11

- [x] Comparação de estrutura com código Desktop `App.tsx`/`App.css` v0.45 e DOCX visual histórico (65 capturas; documentação histórica, não baseline mais recente).
- [x] Testes API de isolamento por workspace para novos indicadores Biblioteca (totais reais, custos ausentes = null).
- [x] Build TypeScript/Vite e navegação Browser em `qa/e2e-parity.mjs`, com dados sintéticos: importar RAW → Biblioteca/indicadores → detalhe/CLEAN → árvore/Caderno/nota → anotação/painel lateral → Aparência/Tipografia, teste viewport estreito.
- [ ] Aceite humano da correspondência estrutural em Transcrever, Biblioteca, Cadernos, Definições (o login continua aprovado provisoriamente).
- [ ] Migrar editor rico completo e painel de versões; STT Web/preview e OAuth ainda indisponíveis.
- [ ] Teste PostgreSQL 17 e bridge Desktop real; sem mudar VPS/prod neste incremento.

## Gate de réplica visual da v0.45 — 27/11/2026
- [x] LoginGate aprovado provisoriamente **preservado sem reescrita**.
- [x] Sidebar expandida/recolhida, Suporte, Transcrever/URL/Provedor, Biblioteca com tabela de motores, detalhe RAW/CLEAN, compositor de prévia, documento visual, modal Salvar no Caderno, Caderno com árvore + editor + seis painéis, Definições completas em composição.
- [x] Playwright `qa/e2e-visual-parity.mjs`: **20/20 estados percorridos**, sem erros de JavaScript, sem scroll horizontal nos viewports testados (1478x960 e 390x844). Capturas ignoradas pelo Git.
- [x] Regressão `qa/e2e.mjs`: **11 estados percorridos**; API `pytest`: **6/6**; frontend unitários **2/2**; build TypeScript/Vite aprovado; login: layout e tipografia aprovados.
- [x] Simulações de IA, Suporte, modal de destino, ZIP/DOCX, credenciais e STT identificadas como não conectadas. Nenhum dado de media ou chave enviado.
- [ ] Aceite de **fidelidade visual** pelo proprietário comparando com as capturas da v0.45. Não afirmar que testes técnicos provam paridade pixel-a-pixel.
- [ ] Etapa futura: funcionalidades reais de edição rica, sincronização, OAuth, PostgreSQL 17 e integração SaaS.

Fonte da matriz: `docs/UX_VISUAL_REPLICA_v045_2026-11-27.md`.
