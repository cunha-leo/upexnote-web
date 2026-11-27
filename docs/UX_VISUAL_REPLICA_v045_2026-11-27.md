# UpexNote Premium Web — Espelho visual Desktop v0.45
**Data:** 27/11/2026
**Escopo:** réplica visual sem implantação pública, partindo da baseline Desktop Personal homologada.
**Branch:** `fix/web-desktop-parity` no repositório privado `cunha-leo/upexnote-web`.
**Referência de código:** `C:\\Dev\\upexnote\\apps\\desktop\\src\\App.tsx` e `App.css`, Desktop `main` em `f6f0d80`, **não alterada**.
**Referência visual:** capturas reais da v0.45 fornecidas pelo proprietário em 27/11/2026 nesta conversa.

## Contrato da fase visual
1. **Espelhar:** sidebar expandida e recolhida, barra de título, tema Nord e demais paletas, tipografia, proporções, cartões, campos, badges, prévias, modais, estados abertos, painéis de Caderno e navegação.
2. **Sem reinterpretar** produto ou criar outro dashboard inspirado. Preservar LoginGate já aprovado provisoriamente.
3. **Separar simulação de operação:** interações ilustrativas (prévia gerada, modal Guardar, Suporte, seleção visual de STT) não enviam informação à API e deixam claro que não estão integradas. Transcrever via STT/YouTube ainda não executa. Não armazenar segredos ou mídia.
4. **Manter funcionalidade existente:** login de desenvolvimento, importação RAW textual, CLEAN manual, Caderno e notas, anotações/referências/glossário existentes, tema e exportação MD.
5. Sem alterações Desktop, main, Recorder, VPS, domínio, banco produtivo ou integração LIFE.

## Matriz de espelhamento

| Componente | Estado visual Web | Limite funcional |
|---|---|---|
| Sidebar expandida, recolhida, Suporte, Aparência e perfil | Replicado | Suporte apenas demonstrativo |
| Transcrever e importação YouTube, seletor Provedor/Modelo, destino | Replicado | Sem upload de áudio/vídeo nem STT/URL |
| Biblioteca, KPIs, tabela de motores e lista de transcrições | Replicado | KPIs reais; métricas indisponíveis exibidas como — |
| Detalhe RAW/CLEAN, badges, ações e edição | Replicado | Edição CLEAN e exclusão lógica reais |
| Compositor de prévia com motor/modelo/perfil, estado de geração | Replicado | Geração **ilustrativa**, sem chamada de IA |
| Documento estruturado com blocos, objetivo, tópicos, risco, contexto, trecho e glossário | Replicado | Blocos sintéticos apenas no exemplo; dados reais exibidos sem inventar análise |
| Modal Salvar no Caderno e criação de destino | Replicado | Não persiste documento nem cria coleção a partir do modal |
| Caderno em três regiões, árvore, ações de nota e toolbar | Replicado visualmente | Editor usa Markdown; renderização de leitura segura, não editor rico nativo |
| Painel direito: anotações, referências, ligações, glossário, exportação e versões | Replicado visualmente | Links/backlinks, histórico e ZIP/DOCX pendentes |
| Definições: 12 temas, tipografia, credenciais e onde guardar | Replicado visualmente | Só Segoe/Inter utilizáveis; cofre BYOK/armazenamento local indisponíveis |
| Login de desenvolvimento | **Preservado** | OAuth Google/GitHub ainda indisponível |

## Evidências e QA
- Suite `apps/web/qa/e2e-visual-parity.mjs`: 20 capturas em `apps/web/qa/results/v045-*.png`, incluindo duas modalidades de sidebar, gerador de prévia, documento, modal e seis abas do Caderno.
- Compilação `npm run build`, `npm test`, testes API `pytest -q`, regressão E2E canônica e login.
- Comparação humana posterior das capturas contra os screenshots enviados; **não classificar como homologado com base em builds ou testes automatizados**.
- A suíte visual emprega contas e transcrições sintéticas em API local. É proibido reusar os dados reais que aparecem nas capturas.

## Pendências intencionais (próxima fase, fora da réplica)
- Editor rico e âncoras de comentário, proveniência e versões reais.
- Prévia estruturada por IA de produção, BYOK seguro, tokens, custo e métricas STT.
- Ingestão de YouTube e áudio/vídeo, Recorder Desktop, sincronização Desktop↔Web, OAuth, PostgreSQL 17 real e staging.
- Paridade visual final a ser homologada pelo proprietário, tela a tela.

**Estado:** Implementação visual em branch de desenvolvimento; não é release de produto nem SaaS comercial operacional.

## Correção de fidelidade visual solicitada — 27/11/2026
Comparação direta com cinco capturas da v0.45 e da Web:
- a galeria de 12 temas usa agora largura compacta próxima à do Desktop, com **8+4** em janela de 1478px e menu recolhido (cartões ~159px); a versão anterior forçava quatro cartões esticados.
- Definições contém apenas as quatro secções de origem: Aparência, Tipografia, Chaves e credenciais, Transcrições — Onde guardar.
- Retirada a secção inventada **Conta Web**; retirada a acção inventada de aplicar tipografia; a lista de chaves segue a v0.45 Personal e termina em **Groq API Key**, não em OrcaRouter.
- O cartão de armazenamento recupera o texto original, a etiqueta de modo local, o campo de pasta, os dois botões, as duas opções e as notas explicativas. É **réplica visual**; o browser não escreve na pasta nem envia telemetria.
- Evidência automatizada: `qa/e2e-visual-parity.mjs` valida contagem (12 cartões, 8 por linha, 4 secções, 2 opções) e grava `v045-18-armazenamento.png` e `v045-18-credenciais.png` para inspeção humana.
Não se deve tratar a equivalência visual como homologação do proprietário.
