# UpexNote Web — fluxo Local First funcional (checkpoint 15/12/2026)

**Escopo:** tornar o navegador local `http://127.0.0.1:5173/` funcional com os motores do UpexNote Desktop. Não equivale a publicar o SaaS externo na VPS.
**Branch Web:** `feat/saas-mvp-core-20261213` (nenhum merge em `main`).
**Fontes preservadas:** UpexNote Desktop Local First em `C:\Dev\upexnote` e serviço VPS `upexnote-api`, sem modificações nos dois.

## Integração implementada

- Backend FastAPI local `127.0.0.1:8001` com ponte **exclusivamente opt-in** `UPEXNOTE_LOCALFIRST_BRIDGE=true`; inacessível quando `APP_ENV=production`.
- Worker Desktop original `services/worker/transcription/registry.py` e `credentials.py` executado em subprocesso Python isolado. Consulta/uso de credenciais diretamente no **Windows Credential Manager** via `keyring`, sem exibir valores ou copiá-los para a VPS.
- Catálogo de **13 motores STT e 13 motores de formatação**, com indicador de credencial pronta. Motor padrão de STT: AssemblyAI Universal-3.5 Pro; motor padrão de prévia: DeepSeek.
- Upload local para API por streaming até **1 GB**, em arquivo Windows temporário apagado ao fim. Mídia original continua bloqueada na hospedagem de produção.
- RAW e CLEAN criados como entidades distintas (mesmo quando o texto coincidir), com vínculo de origem e persistência.
- Prévia real retorna o documento estruturado JSON de blocos do worker Desktop; renderização Web suporta esse contrato, mantém documento e proveniência. Conversão para Markdown editável no Caderno, sem chamada adicional à IA.
- Definições Web: temas, densidade e tipografia operacionais; status das credenciais e atualização opcional da chave **somente no localhost**, via backend autenticado/CSRF e stdin do worker, sem retorno da chave. Pasta padrão e organização por dia/motor podem ser ajustadas para uma pasta Windows existente.
- A pasta Desktop configurada no drive `G:` está atualmente indisponível na sessão. Ela foi **preservada**; operações Web usam como contingência a pasta visível `C:\Dev\upexnote\storage\transcripts`. A interface informa essa condição e permite configurar um destino válido.
- "Guardar em" no formulário Web utiliza File System Access API do Edge/Chrome para exportar o RAW à pasta escolhida após processar, sem enviar o caminho ao servidor.

## Persistência e inicialização

- Quatro contas existentes foram copiadas de forma consistente do SQLite temporário para `%LOCALAPPDATA%\UpexNote\Web\local_web.sqlite3`. `PRAGMA integrity_check=ok`. Nenhum registro de conta existente foi removido.
- Backend local executando na porta `8001` e Vite na `5173`. A API só escuta `127.0.0.1`, não a rede pública.
- Inicializador auditável: `ops/start_localfirst_web.ps1`. Ele utiliza o banco durável e o cofre Windows e recusa iniciar se a porta já estiver ocupada. Uma reinicialização da API revoga a sessão Web anterior, mas não exclui contas, transcrições ou notas.
- Nenhum serviço novo no EasyPanel, nenhuma migração ou cópia de credencial para produção. O domínio `https://upexnote.upexflow.com` **continua não publicado funcionalmente**, por depender de segredos, isolamento HTTPS/login privado e homologação específica da VPS.

## Evidências funcionais

1. `pytest tests -q`: **25 passed** (um aviso de biblioteca).
2. `npm test`: **2 passed**; `npm run build`: **PASS**.
3. `qa/e2e-visual-parity.mjs`: **20 screens PASS, PAGE_ERRORS 0**.
4. AssemblyAI original: áudio sintético 16 segundos, resultado REAL, ~US$ 0,00093 estimado; sem dados pessoais.
5. DeepSeek original: resposta REAL, JSON com blocos e objetivo.
6. TestClient com APIs reais e SQLite QA descartável: **FULL_LIVE_API_E2E=PASS**; 320 caracteres de RAW, ~US$ 0,001575 para STT, 10 blocos DeepSeek, Caderno persistido/reaberto e RAW imutável.
7. **Navegador Edge headless sem mocks:** `BROWSER_REAL_FLOW=PASS`; login QA → AssemblyAI real → RAW → DeepSeek real (12 blocos renderizados) → salvar no Caderno → recarregar e reabrir. Dois arquivos RAW/CLEAN sintéticos limpos do storage local.
8. Endpoint de troca de credencial: regressão com chave **fictícia e mock**, cobrindo CSRF, nome autorizado e resposta sem segredo. **Nenhuma chave existente foi substituída** durante a homologação.

## Pendências não confundidas com concluído

- Publicação privada na VPS: configurar variáveis SaaS e segredos, ativar `upexnote.upexflow.com` com TLS, bloquear hosts externos e provisionar login QA no banco PostgreSQL `upexnote_saas`.
- OAuth Google/GitHub Web e cofre BYOK remoto multiusuário não estão implementados nesta etapa.
- O File System Access exporta RAW no navegador local; o Desktop também mantém sua própria camada de gravação RAW/CLEAN. Grandes vídeos acima de 1 GB requerem melhoria de transporte ou uso do Desktop.
- Não houve transcrição de vídeos pessoais, apenas voz sintética, e nenhum gasto de IA real veio de conteúdo confidencial.

## Retomada da experiência

1. Atualizar `http://127.0.0.1:5173/` (Ctrl+F5).
2. Entrar novamente com a conta já criada; a sessão antiga pode expirar após a troca da API.
3. Selecionar vídeo/áudio, conferir AssemblyAI, marcar consentimento e transcrever.
4. Abrir Biblioteca, selecionar RAW/CLEAN, gerar prévia com DeepSeek, salvar no Caderno, recarregar e conferir persistência.
5. Se desejar, em Definições, mudar a pasta padrão `G:` para uma pasta Windows realmente disponível; o fallback atual é automático e não alterou a configuração Desktop.
