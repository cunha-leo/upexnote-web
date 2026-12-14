# UpexNote SaaS — Pré-homologação técnica sem navegador
**Data:** 14/12/2026, horário de Brasília
**Escopo:** testes automatizados, código, integração e endpoints HTTP/DNS sem navegador nem operação do Edge.
**Projeto:** UpexNote SaaS Web. Não confundir com landing comercial.

## Bases verificadas
- Web: `C:\Dev\upexnote-web`, branch `feat/saas-mvp-core-20261213`, commit de entrada `6fc057d`.
- API integrada: `C:\Dev\upexnote-saas-integration`, branch `feat/saas-unified-api-20261213`, commit `c6e0a03`.
- Ambos worktrees estavam limpos antes da auditoria. Nenhuma mudança de código, deploy, credencial, banco remoto ou configuração do EasyPanel.
- Fonte operacional: `SAAS-STAGING-UPEXNOTE-UPEXFLOW-COM-2026-12-13.md`, `SAAS-STAGING-DELTA-2026-12-13-PRODUCT05.md` e `AGENTS.md` dos dois repositórios.

## Execuções e resultados
| Verificação | Evidência | Resultado |
| --- | --- | --- |
| Pytest SaaS Web | `services/api/.venv/Scripts/python.exe -m pytest tests -q` | 22 PASS, 1 aviso |
| Pytest API integrada | `services/api/.venv/Scripts/python.exe -m pytest tests -q` | 16 PASS |
| Vitest Web | `apps/web/npm.cmd test` | 2 PASS |
| Build Web | `apps/web/npm.cmd run build` | PASS, TypeScript/Vite |
| Alembic em SQLite QA temporário | `upgrade head` e `check` | PASS, sem drift, arquivo temporário removido |
| Paridade de código | cinco módulos canônicos Web versus integração SaaS da API | 5/5 hashes SHA256 iguais |
| Paridade de estáticos | `apps/web/dist` versus `app/saas/static` | 10/10 arquivos presentes e hashes iguais |
| DNS | autoridade Hostinger e resolvedor público | Registro A do subdomínio resolve corretamente |
| API administrativa | `api.upexflow.com/health` e `/v1` | 200; TLS válido |
| Staging externo | `upexnote.upexflow.com` | TLS não confiável; diagnóstico inseguro retorna 404 (rota ainda ausente) |

## Prova isolada do limite entre hosts
Executado `TestClient` em memória com credenciais **sintéticas** e PostgreSQL fictício indisponível; nenhuma conexão ou cobrança real.
- `api.upexflow.com/v1`: 200 (esperado).
- `upexnote.upexflow.com/` sem HTTP Basic: 401 (esperado).
- `upexnote.upexflow.com/` com Basic sintético válido: 200 (esperado).
- `upexnote.upexflow.com/v1` com Basic válido: 404 (esperado).
- Cadastro SaaS em modo production: 403 (esperado).
- **Achado SEC-01:** `/v1` com `Host: unknown.upexflow.invalid` retorna 200; host padrão `testserver` também retorna 200. Falta negação explícita de hosts não previstos no middleware quando SaaS está habilitado. Isto é prova em teste isolado, **não prova exposição pelo proxy público**, cujo roteamento não foi ensaiado nesta auditoria.

## Controles observados no código
- Sessões Web individualizadas, hashes Argon2, cookies HttpOnly/Strict/Secure em production, CSRF em mutações.
- Escopo de workspace por `Membership`; testes de negação cruzada 404.
- RAW textual imutável em updates; CLEAN, prévia e Caderno persistidos separadamente com linhagem.
- Em production, o endpoint de upload de áudio/vídeo pelo backend permanece bloqueado; a alternativa por URL direta HTTPS pública depende de AssemblyAI, consentimento e preço visível.
- Tokens de IA só são consultados no backend; `cost_notice` bloqueia chamadas quando não configurado.
- Não foi comprovado controle operacional de orçamento, rate-limit/quotas por conta ou mecanismo de criação da conta QA de production. Esses itens são gates de liberação, não defeitos funcionais reproduzidos.

## Pendências antes de liberar ao ChatGPT Work
1. **SEC-01:** negar hosts desconhecidos explicitamente no middleware da API unificada e acrescentar teste de regressão. Confirmar também roteamento exclusivo do proxy.
2. **Ambiente privado:** configurar as cinco variáveis `UPEXNOTE_SAAS_*` de forma segura, sem alterar as 20 variáveis administrativas já existentes; não usar senha `postgres` para o SaaS.
3. **Banco:** validar autenticação efetiva da API com `upexnote_saas_app` e permissões do schema no PostgreSQL real. O histórico confirma role e senha configuradas, mas o casamento entre senha do Windows e senha vigente no PostgreSQL ainda não foi provado.
4. **EasyPanel:** configurar porta 8000 e HTTPS válido em `upexnote.upexflow.com` como domínio adicional; preservar `api.upexflow.com` e rollback. O produto não está publicado no endereço de homologação.
5. **QA privado:** criar conta de homologação sem habilitar cadastro público e entregar credenciais por canal seguro.
6. **IA real:** somente após definição explícita de política de custo, limites, consentimento, credenciais e mídia pública de teste autorizada. Testar STT URL/AssemblyAI, resumo/OpenAI e persistência de Caderno com Work.
7. **Aceite E5 e liberação comercial E6:** permanecem posteriores à homologação funcional real.

## Interpretação
- **PASS:** regressões locais, build, integridade dos bundles, API administrativa atual, Alembic sintético.
- **RISCO IDENTIFICADO:** aceitação de host desconhecido pela camada FastAPI (SEC-01).
- **NÃO TESTADO:** PostgreSQL real com credencial SaaS, HTTPS de homologação válido, QA real via Work, STT/síntese pagos, rate limit/billing e aceite comercial.
- **Não houve navegador:** nenhuma aba/janela Edge aberta, nenhuma automação gráfica executada e nenhum Playwright executado nesta rodada.
- **Sem alteração de produção:** nenhum serviço, DNS, database remoto, credencial, secret ou integração externa foi modificado.
- O relatório local foi preparado para continuidade; sincronização com docs.upexflow.com não realizada sem autorização e conexão específica.
