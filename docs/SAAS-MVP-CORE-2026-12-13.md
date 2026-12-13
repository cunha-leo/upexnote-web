# UpexNote SaaS MVP — checkpoint de engenharia 13/12/2026

## Missão autorizada
Retomar internamente o SaaS com três frentes: transcrição, resumo estruturado e Caderno, reutilizando FastAPI e PostgreSQL UpexNote existentes; sem novo contêiner/serviço/banco, sem alterar o Desktop Personal/Internal instalado, sem push/deploy/IA paga.

**Branches isoladas:**
- Web: C:\Dev\upexnote-web, feat/saas-mvp-core-20261213, base 6f89394.
- API existente: worktree C:\Dev\upexnote-saas-integration, feat/saas-unified-api-20261213, base Desktop main f6f0d80.
- Desktop branch de Recorder em C:\Dev\upexnote não modificada.

## Implementação E1/E2/E3
- Web importa texto RAW no fluxo anterior e agora dispõe de processamento STT e resumo opcionais via módulo app.processing, sem credenciais no browser. OpenAI é **o primeiro adaptador funcional**, não exclusão da compatibilidade futura com motores Desktop.
- Requisições custosas são explícitas e só habilitadas com OPENAI_API_KEY e UPEXNOTE_SAAS_AI_PRICE_NOTICE no backend. O aviso de preço definido pelo operador aparece antes do consentimento; custo real ainda não é metrificado e não deve ser inventado.
- Resumo real usa texto RAW ou CLEAN autorizado, preserva RAW imutável, persiste document.preview derivado, vinculado à transcrição. O Caderno cria coleção e nota independente com source_id do documento e edição/exportação Markdown básicas.
- API com workspace, sessão HttpOnly, CSRF, idempotência, limite de texto, restrições de mídia, validação de linhagem e erros que não expõem credenciais.
- Audiovisual Web via request em memória existe só para desenvolvimento/QA; **bloqueado integralmente no ambiente production**, pois a regra histórica proíbe originais transitando pela VPS. Nenhum WAV/MP4 persistido e nenhum envio real foi executado. Não autorizar a liberação desta via por flag; a decisão depende de arquitetura aprovada para transporte direto/compatível.
- Módulos Web espelhados na FastAPI administrativa existente, montados em '/', após as rotas /v1, ativação UPEXNOTE_SAAS_ENABLED por padrão false. Sem novo processo.
- Reaproveitamento do mesmo PostgreSQL, com schema dedicado upexnote_saas. Alembic 0f0c6b96dbd0 -> c13websaas2026; esquema não aplicado em banco real, apenas SQLite QA. **Não executar upgrade em produção sem backup/rollback, autorização e checagem de permissões/esquemas.**
- Script ops/assemble_unified_api.py sincroniza cinco arquivos de código canônico Web para o módulo app/saas da API existente, incluindo manifesto SHA256. A integração fica isolada em worktree.

## Provas observadas
- pytest API Web: 10/10 passando em SQLite sintético, inclusive não chamar provedores sem consentimento, CSRF, idempotência, isolamento entre workspaces, RAW preservado, resumo->nota e origens válidas.
- npm run build e npm test: aprovados, 2 testes unitários.
- Alembic upgrade head + check em SQLite de QA: aprovados.
- Playwright qa/e2e-mvp-core.mjs: PASS para importação RAW, consentimento, interceptação de STT/resumo, persistência por API local e salvamento Caderno. **Provider interceptado, não chamado.**
- Playwright qa/e2e-visual-parity.mjs: 20 estados, mobile 390 e desktop 1478, 12 temas 8+4, 4 seções de Definições, sem erros JS nem overflow. Capturas em apps/web/qa/results/ ignoradas no Git.
- FastAPI unificada: /v1 administrativo 200, /api/v1/health Web 200, registro público Web produção 403, testada sem conexão com banco real.

## Bloqueios para "MVP comercial funcional" E4–E6
1. Resolver transporte STT que evite originais atravessarem a VPS, com política explícita, consentimento, limites, descarte e teste real do provedor; restrição em production permanece.
2. Validar modelo de preço, orçamento, gestão de credenciais, antiabuso e faturamento antes de chamadas reais/públicas. Não usar secrets em front nem repositório.
3. Testar schema/migrações PostgreSQL **real** em staging isolado com backup e permissões mínimas, de forma compatível com banco UpexNote atual; nenhuma alteração na VPS.
4. Integrar contas/licenças comerciais; a rota de cadastro público está desabilitada intencionalmente em produção. Revisar sessões, rate limiting, quotas, proteção multi-tenant/CSRF, retenção e observabilidade.
5. QA visual com proprietário e comparação de telas Desktop; testes de navegador E3 não substituem E5.
6. Validar STT real, diarização quando suportada, modelos e tempos; validar resumo real e transparência de custos, Caderno e exportação; observar direitos/autorização de gravação.
7. Produção, domínio, smoke, telemetria restrita e docs.upexflow.com dependem de autorização de publicação; nenhum deploy, push ou merge foi feito.

## Como retomar
1. Leia AGENTS.md de ambos os repositórios e START-ATUAL.md no Recovery. Confronte Git real.
2. Web: C:\Dev\upexnote-web branch feat/saas-mvp-core-20261213, pasta services/api e apps/web. API central: worktree isolado acima.
3. Reexecutar 'python ops/assemble_unified_api.py C:/Dev/upexnote-saas-integration/services/api' ao mudar código Web no backend.
4. Testar: Web services/api/.venv/Scripts/python.exe -m pytest tests -q; apps/web npm.cmd run build, npm.cmd test; Alembic somente DB sintético.
5. Não integrar automaticamente ao Desktop Recorder, main, VPS ou banco real. Não gerar novo Recovery FULL sem necessidade autorizada.

**Escala:** E1 implementação concluída na branch; E2 testes técnicos aprovados; E3 QA sintético aprovado; E4 testes reais ausentes; E5 aceite humano não obtido; E6 sem publicação.
