# UpexNote — Staging privado `upexnote.upexflow.com` (13/12/2026)

## Objetivo e autorização
Leonardo autorizou em 13/12/2026 staging **privado** na infraestrutura UpexNote já existente, utilizando o DNS `upexnote.upexflow.com`, sem criar serviços ou bancos independentes, preservando a API administrativa, Desktop e dados atuais. Finalidade: permitir QA externo independente no navegador isolado do ChatGPT Work.

## Estado real comprovado (não confundir preparado com publicado)
- **Banco existente**: Docker Swarm `upexflow_upexnote-db`, PostgreSQL 17, database `upexnote`, ~13 MB no início.
- **API existente**: Docker Swarm/EasyPanel `upexflow_upexnote-api`, domínio `api.upexflow.com`, `GET /health` responde HTTP 200 `{"status":"ok","version":"0.2.0"}` antes/depois da migração. Não houve troca da imagem implantada.
- **Backup**: exclusivamente na VPS em `/etc/easypanel/backups/upexnote/upexnote-pre-saas-2026-12-13.dump`, 663.628 bytes, modo 0600. SHA256 `9f2e16d49056217a3463fcafb3304a7a267923f884f773fe7b72c97f10b7be8d`. Verificado `pg_restore -l`; não movido para chat/Drive.
- **Migração real**: Alembic original `0f0c6b96dbd0` + revisão `c13websaas2026`, tabela de versionamento `public.upexnote_saas_alembic_version`. Aplicação transacional precedida de ensaio em ROLLBACK. Resultado: schema `upexnote_saas` com 6 tabelas `web_*`; original `public.users` preservada. Migração considerada E3 técnica, não E5/E6.
- **DNS**: `upexnote.upexflow.com` A record ainda **inexistente** na Hostinger (`ns1.dns-parking.com`, `ns2.dns-parking.com`), confirmado via autoridade e Resolve-DnsName. A API existente resolve em `72.61.2.64`.
- **Traefik/EasyPanel**: domínio atual `api.upexflow.com` na API em porta interna 8000. **Ainda não existe rota para `upexnote.upexflow.com`**. Preservar EasyPanel como fonte de configuração; não editar manualmente `/etc/easypanel/traefik/config/main.yaml`, pois seria serviço não gerenciado/revertido.
- **Role PostgreSQL restrita** `upexnote_saas_app`: criação via Desktop Commander foi interrompida por confirmação de segurança exibida ao usuário e aguarda aprovação. **Não reexecutar nem contornar o bloqueio**. Se aprovada, confirmar read-only existência e que `public.users` não pode ser consultada. Senha nunca em docs/chat/logs.
- **Provedores reais**: credenciais, orçamento e avisos de custo não configurados; **nenhuma operação paga efetuada**.

## Código, branches e integração
- Repo `C:\Dev\upexnote-web`: `feat/saas-mvp-core-20261213` (base `6f89394`, checkpoint anterior `a037c17`).
- Worktree API central `C:\Dev\upexnote-saas-integration`: `feat/saas-unified-api-20261213` (base `f6f0d80`, checkpoint anterior `20b91c2`).
- `ops/assemble_unified_api.py`: copia módulos SaaS canônicos + frontend React `apps/web/dist` para `services/api/app/saas` na worktree central, com SHA256 em `SOURCE-PROVENANCE.json`. Mesmo Dockerfile/processo FastAPI/EasyPanel.
- API central monta SaaS apenas quando `UPEXNOTE_SAAS_ENABLED=true` (padrão false). Host `upexnote.upexflow.com` atende SPA + Web `/api/v1/*`, bloqueia rotas `/v1/*` e `/health` administrativas. Host `api.upexflow.com` continua oferecendo suas rotas `/v1/*` e bloqueia o prefixo Web. Testes locais aprovados.
- Senha extra de entrada HTTP Basic para staging (usuário `workqa` + `UPEXNOTE_SAAS_PREVIEW_PASSWORD` >=24 chars), além do login da própria aplicação.
- Registro público Web em `APP_ENV=production` continua intencionalmente desativado; deve ser preparada conta de QA autorizada por mecanismo seguro, não abrir o cadastro irrestrito.
- Mídia WAV/MP4 enviada ao backend continua bloqueada em produção. Novo caminho `/processing/transcribe-url` aceita **apenas URL HTTPS direta para arquivo público de mídia**, envia a URL à API AssemblyAI que busca mídia na origem; só RAW textual é armazenado no Postgres. Link de página do YouTube não funciona como URL direta. Necessita consentimento explícito e `ASSEMBLYAI_API_KEY`.
- Resumo textual usa OpenAI com `OPENAI_API_KEY`, aviso `UPEXNOTE_SAAS_AI_PRICE_NOTICE`, consentimento explícito; Caderno persiste `notebook.note` com linhagem de `document.preview`.

## Testes executados após alterações (com mocks, sem cobrança)
- SaaS FastAPI: **22 passed**; valida URL, CSRF, consentimento, idempotência, RAW e isolamento.
- API central FastAPI: **16 passed**; inclui proteção Basic e isolamento dos dois hosts.
- Frontend: `npm run build` OK; `npm test`: **2 passed**.
- Browser Playwright `qa/e2e-mvp-core.mjs`: PASS para login local, texto, resumo, Caderno, edição, transcrição URL mockada e upload dev mockado; persistência real em SQLite QA. Nenhum provedor real acionado.
- Browser `qa/e2e-visual-parity.mjs`: **20 estados**, desktop/mobile, sem erros JS ou overflow. Não confundir com homologação humana.
- Nenhum teste demonstrou processo de transcrição real de vídeo; E4/E5/E6 pendentes.

## Ativação segura ainda PENDENTE (realizar em ordem)
1. **Hostinger DNS**: criar apenas registro `A`, nome `upexnote`, valor `72.61.2.64`, TTL 300/auto; **não** alterar `api.upexflow.com` ou domínio raiz. Verificar resolução na autoridade.
2. Confirmar aprovação da segurança do Desktop Commander; validar criação da role `upexnote_saas_app` com acesso apenas às 6 tabelas SaaS e sem acesso a dados administrativos, role sem SUPERUSER/CREATEDB/CREATEROLE.
3. No EasyPanel, **serviço EXISTENTE `upexflow / upexnote-api`**, registrar domínio adicional `upexnote.upexflow.com` com HTTPS e proxy porta `8000`, preservando `api.upexflow.com`. **Sem novo App/DB.** Usar mecanismos nativos EasyPanel.
4. Na configuração do próprio serviço, adicionar/gerenciar segredos (nunca escrever valores em logs/commits/chat): `UPEXNOTE_SAAS_ENABLED=true`, `UPEXNOTE_SAAS_DOMAIN=upexnote.upexflow.com`, `UPEXNOTE_SAAS_DATABASE_URL=postgresql+psycopg://upexnote_saas_app:<SEGREDO>@upexflow_upexnote-db:5432/upexnote`, `UPEXNOTE_SAAS_SESSION_SECRET=<SEGREDO ALEATÓRIO >=32>`, `UPEXNOTE_SAAS_PREVIEW_PASSWORD=<SEGREDO ALEATÓRIO >=24>`; manter segredos administrativos intocados. Exigir imagem contendo módulos e dist da branch de staging, **não usar main desatualizada**.
5. Garantir rollback instantâneo para imagem/ambiente EasyPanel da API anterior; **não** aplicar novas migrações automaticamente na API.
6. Testar API administrativa `api.upexflow.com/health` e `/v1` 200, rotas SaaS admin-host 404, SaaS-host login Basic 401 sem credencial e SPA 200 com credencial, `/v1` 404 no SaaS-host, todas as respostas HTTPS, sem conteúdos privados.
7. Provisionar UMA conta isolada QA sem expor senha no chat, sem liberar registro público; controlar prazo e revogar credenciais de homologação após aceite.
8. Antes de IA paga: definir limite financeiro/quotas, credenciais, consentimento, testes reais com vídeo público sem conteúdo pessoal e resumo; Work registra URL/fonte, erros, fidelidade, Caderno e persistência. A mídia original não transita por UpexFlow.
9. No futuro, preparar publicação E6 somente após E4 testes reais, E5 aceite e auditoria.

## Rollback
- Iniciar pela restauração da imagem anterior no EasyPanel, desabilitar `UPEXNOTE_SAAS_ENABLED`, remover domínio extra do serviço (mantendo domínio administrativo). O schema SaaS pode permanecer isolado sem afetar o restante; **não fazer DROP automático**. Backup `pg_dump` disponível antes da migração; uma restauração completa só com aprovação e plano de downtime.
- Não imprimir senhas em logs ou relatórios.

## Work QA
Relatório recebido `UPEXNOTE-WORK-QA-E2E-2026-12-13.md`: status **BLOQUEADO por falta de URL**. Não repetir inventário nem presumir defeito de produto. Retomar quando HTTPS, Basic, conta QA e fluxos reais estiverem disponíveis.
