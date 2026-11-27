# UpexNote Web — Premium

Aplicação **SaaS Web real** do UpexNote, separada do Desktop Personal/Internal e da landing comercial UpexFlow.

> Desenvolvimento inicial na branch `feat/saas-foundation`. **Não há deploy em produção ou homologação comercial.** A baseline Desktop `v0.45.0` permanece intocada.

## Componentes
- `apps/web` — React 19 + TypeScript + Vite, com **tokens, temas e classes CSS copiados diretamente** de `cunha-leo/upexnote` `main` (commit `f6f0d807`), sem usar Tauri. Login replicado visualmente do `LoginGate` Desktop v0.45 (Nord inicial; preferências anteriores preservadas); botões OAuth visíveis porém não operacionais até integrar provedores Web.
- `services/api` — FastAPI, SQLAlchemy, PostgreSQL 17, autenticação por cookie de sessão revogável + CSRF e isolamento de workspace.
- `ops` — infraestrutura local de desenvolvimento, sem publicação na VPS.
- `docs` — contrato de entidades, sincronização e QA.

## Desenvolvimento local
API:
```powershell
cd services/api
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
# Configure DATABASE_URL e SESSION_SECRET locais (nunca commitar)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --env-file .env --port 8001
```
Web:
```powershell
cd apps/web
npm ci
npm run dev
```
Em testes a API usa SQLite isolado; a arquitetura de execução SaaS usa PostgreSQL. O Vite serve Web em localhost:5173 com proxy `/api -> localhost:8001`.

## Migrações versionadas do banco

O schema inicial tem revisão Alembic `0f0c6b96dbd0` e foi testado em SQLite sintético. Antes de iniciar um ambiente PostgreSQL autorizado, configure `DATABASE_URL` localmente e execute em `services/api`:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m alembic check
```

Não apontar comandos de migração à VPS de produção sem backup, controle de acesso e autorização específica.

## Segurança e limites
Nenhum áudio/vídeo é sincronizado ou armazenado. RAW, CLEAN, prévia estruturada e nota são **entidades distintas**; RAW imutável. Nenhuma chamada de STT externa ou geração paga é feita sem consentimento. UI sem dados fictícios. Migração de contas, licença Premium, email verificado e bridge real Desktop↔Web permanecem gates para deploy, não funcionalidades fingidas.

**Fontes:** `R04/SAAS-SINCRONIZACAO-E-PERFORMANCE.md`, `R04/CRITERIOS-DE-ACEITE.md`, `docs/UX_PRODUCT_STANDARD.md`, `docs/NOTEBOOK_ARCHITECTURE.md` do UpexNote Desktop.
