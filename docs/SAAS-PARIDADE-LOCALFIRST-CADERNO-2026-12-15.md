# UpexNote SaaS — Paridade funcional Desktop/Web: Caderno e transcrição

Data: 2026-12-15/16 (America/Sao_Paulo)
Base canônica: Desktop Personal v0.45, `C:\Dev\upexnote\apps\desktop\src\App.tsx`.
Branch SaaS Web: `feat/saas-mvp-core-20261213`.

## Escopo concluído neste checkpoint local

- Transcrever: preserva o painel de execução com etapas, resultado CLEAN no próprio formulário, metadados verificados, e as ações Ver transcript, Criar prévia e Continuar pela Biblioteca.
- Diretório pontual: seletor nativo do Windows para o fluxo de desenvolvimento Local First; RAW e CLEAN gravados pelo worker original.
- Biblioteca: atualização de CLEAN preserva RAW; recuperação da sessão CSRF após HMR e novo token em caso de requisição comprovadamente rejeitada com 403 CSRF.
- Caderno: editor visual `contentEditable`, com renderização do Markdown existente (sem exibir marcas) e persistência do conteúdo em Markdown interoperável.
- Formatação: Negrito, Itálico, Sublinhado, Realce, título H2, parágrafo, listas numeradas e listas com marcadores. Estado ativo fica visível na barra.
- Árvore de cadernos: recolher/reabrir e redimensionar; editor ocupa altura disponível. Suporte a paginação de coleções/notas até o limite explícito de 2.000 registros.
- Versionamento: snapshots `notebook.version` persistidos no backend e restauração no editor (persistência definitiva requer Salvar nota).
- Ligações entre notas e palavras-chave: `notebook.link` e `notebook.keyword` persistidos com validação de origem/target.
- Exportar: ZIP gerado no cliente e baixado pelo navegador, com .docx válido e .md, prompt e camadas selecionáveis: anotações, referências, glossário/palavras-chave, ligações e proveniência.
- Autorizações repetitivas: removidos checkboxes de cada transcrição/geração; o comando explícito de executar é a confirmação, com aviso de potencial envio/custo ainda visível.
- Exportador ZIP carregado somente no clique, para não penalizar a carga inicial da aplicação.

## Validação

- Backend FastAPI (suíte testes): 29 testes aprovados.
- Frontend Vitest: 4 testes aprovados, incluindo perda/renovação de CSRF no desenvolvimento.
- Browser E2E isolado: 20 telas, 0 page errors, com síntese/transcrição simuladas e persistência real no backend local.
- No navegador: formatação salva/reaberta após reload; versões; recolher árvore; ZIP extraído por JSZip, com DOCX contendo `word/document.xml`; camada desmarcada ausente do ZIP.
- O teste de transcrição REAL anterior já foi validado em AssemblyAI/DeepSeek; neste checkpoint os testes UI usam mocks para evitar custos repetidos.

## Operação

- Backend local `127.0.0.1:8001` reiniciado via `ops/start_localfirst_web.ps1`, saúde OK.
- Vite `http://127.0.0.1:5173/` existente, sem necessidade de nova janela; atualizar com Ctrl+F5.
- Reinício gera nova chave de sessão de DESENVOLVIMENTO: será necessário entrar novamente com a conta já criada. Banco local é persistente.
- Credenciais existentes continuam no cofre do Windows. Nunca imprimimos ou transferimos segredos.
- Desktop Personal, Internal, API de administração e VPS produção: NÃO alterados.
- Não houve publicação HTTPS neste checkpoint.

## Diferenças ainda NÃO resolvidas/limites conhecidos

- Importação completa de URLs YouTube/legendas não foi portada; o Web atual limita o fluxo à mídia pública direta.
- Suporte é protótipo visual: backend de tickets ainda não ligado.
- OAuth Google/GitHub não está configurado.
- Alguns recursos especializados do Desktop (editor avançado de anotações com âncoras, consulta de dicionário, idioma EN/ES) ainda precisam de paridade.
- Em hospedagem remota, seletor nativo de pasta do computador cliente não pode executar no servidor; o destino principal é a Biblioteca Web/download autorizado. O seletor do Windows vale para o ambiente Local First.

## Retomada

Continuar na branch acima, sem refazer integração nem alterar Desktop.
Próxima fase: homologar visual e funcionalmente com o utilizador e, em missão separada, publicar o staging privado HTTPS no EasyPanel, com credenciais de VPS próprias, política de sessão, domínio e Basic Auth, sem compartilhar credenciais do Windows.
