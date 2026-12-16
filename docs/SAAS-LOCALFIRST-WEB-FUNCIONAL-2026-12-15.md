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
- **Guardar em (opcional — só desta vez):** o botão **Escolher...** abre um diálogo nativo do Windows pelo backend local autenticado. O destino escolhido passa somente para a execução corrente e é aplicado ao worker Desktop como `--dest`/override pontual; RAW e CLEAN são gravados diretamente na pasta escolhida, sem subpastas. O destino padrão salvo nas Definições não é alterado.
- Removidos o botão inventado **Importar texto RAW** e o fluxo equivocado de **exportar cópia RAW pelo Edge**. O auxiliar `apps/web/src/lib/localExport.ts` foi excluído.
- Antes de chamar um provedor pago, o backend valida que a pasta escolhida existe e aceita gravação. O seletor nativo é exclusivo do modo Windows/localhost; não é disponibilizado na VPS.

## Persistência e inicialização

- Quatro contas existentes foram copiadas de forma consistente do SQLite temporário para `%LOCALAPPDATA%\UpexNote\Web\local_web.sqlite3`. `PRAGMA integrity_check=ok`. Nenhum registro de conta existente foi removido.
- Backend local executando na porta `8001` e Vite na `5173`. A API só escuta `127.0.0.1`, não a rede pública.
- Inicializador auditável: `ops/start_localfirst_web.ps1`. Ele utiliza o banco durável e o cofre Windows e recusa iniciar se a porta já estiver ocupada. Uma reinicialização da API revoga a sessão Web anterior, mas não exclui contas, transcrições ou notas.
- Nenhum serviço novo no EasyPanel, nenhuma migração ou cópia de credencial para produção. O domínio `https://upexnote.upexflow.com` **continua não publicado funcionalmente**, por depender de segredos, isolamento HTTPS/login privado e homologação específica da VPS.

## Evidências funcionais

1. `pytest tests -q`: **27 passed** (um aviso de biblioteca), incluindo autenticação/CSRF, picker, destino pontual, RAW/CLEAN e rejeição de destino inválido antes da cobrança.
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
- A escolha pontual de pasta é nativa do Windows e grava RAW+CLEAN; não existe exportação de cópia RAW por seletor do Edge. Grandes vídeos acima de 1 GB requerem melhoria de transporte ou uso do Desktop.
- Não houve transcrição de vídeos pessoais, apenas voz sintética, e nenhum gasto de IA real veio de conteúdo confidencial.

## Retomada da experiência

1. Atualizar `http://127.0.0.1:5173/` (Ctrl+F5).
2. Entrar novamente com a conta já criada; a sessão antiga pode expirar após a troca da API.
3. Selecionar vídeo/áudio; em **Guardar em (opcional — só desta vez)** clicar **Escolher...** e escolher uma pasta existente. Confirmar AssemblyAI, marcar consentimento e transcrever. O RAW e CLEAN serão gravados diretamente nessa pasta, e o campo retornará a vazio para a próxima operação.
4. Abrir Biblioteca, selecionar RAW/CLEAN, gerar prévia com DeepSeek, salvar no Caderno, recarregar e conferir persistência.
5. **Não é necessário modificar a pasta padrão**: a seleção pontual prevalece independentemente da unidade `G:`. Se deixar o campo vazio, vale a pasta padrão do Desktop ou o fallback existente quando ela estiver indisponível.

## Correção do seletor pontual — homologação de 15/12/2026 (noite)

- O comportamento foi confirmado diretamente em `C:\Dev\upexnote\apps\desktop\src\App.tsx`, função `chooseDest()`, e em `services/worker/transcription/paths.py`, função `transcript_path()`: `--dest` grava RAW e CLEAN diretamente na pasta escolhida, sem alterar as Definições.
- Diálogo nativo `tkinter.filedialog.askdirectory` (Windows) aberto realmente com título **Guardar o transcript em…**; uma pasta foi selecionada e a ação retornou `cancelled=false`. Não foi usado o seletor de diretórios do Edge.
- Teste pago **AssemblyAI real**, com voz inteiramente sintética e pasta temporária: `REAL_SELECTED_FOLDER_TEST=PASS`, **2 arquivos** (`__raw.txt` e `__clean.txt`), **0 subpastas**, **210 caracteres RAW** e **210 CLEAN**; preferência padrão do Desktop permaneceu byte-a-byte inalterada. Pasta temporária de teste eliminada.
- Testes API: **27 passed**, incluindo picker com CSRF, transmissão do caminho escolhido (percent-encoded em cabeçalho próprio) ao subprocesso local, persistência RAW/CLEAN, idempotência e rejeição de pasta inexistente antes da chamada paga.
- Build Web e Vitest aprovados. `qa/e2e-visual-parity.mjs`: **20/20 estados aprovados, PAGE_ERRORS=0**; picker simulado na fronteira HTTP para testar a UI, caminho único encaminhado na transcrição e campo limpo após concluir. `qa/e2e-mvp-core.mjs`: `MVP_BROWSER_QA_PASS` atualizado para transcrição de áudio sintético em vez de importar RAW.
- O teste do diálogo Windows foi real; a validação Playwright do botão usou o endpoint interceptado, portanto **não afirmar** que houve seleção do diálogo Windows através do Playwright em uma única jornada. As duas partes foram verificadas separadamente, além da transcrição real ao destino.
- API local recarregada via `ops/start_localfirst_web.ps1` com endereço `127.0.0.1:8001`; proxy Vite `127.0.0.1:5173/api/v1/health` respondeu 200. Reinicialização invalida sessão em memória, mas preserva o banco SQLite durável e contas existentes.
