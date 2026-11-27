# UpexNote Web — implementação inicial R04 / continuidade

**Data:** 26/11/2026

**Repositório:** privado `cunha-leo/upexnote-web`, branch `feat/saas-foundation`.

**Estado:** código funcional em desenvolvimento, sem implantação em produção, sem homologação de UX final, sem migração do Desktop.
**Fonte Desktop:** `cunha-leo/upexnote` `main` / `f6f0d807` (Personal v0.45.0). Branch Recorder `feat/desktop-recorder` / `43171b6` preservada, fora do escopo SaaS.

## Autoria, fontes e limites

Esta implementação respeita a arquitetura de produto, dados, fluxo RAW→CLEAN→Preview→Caderno, experiência visual local-first e estratégia SaaS desenhadas por Leonardo. A engenharia foi executada com assistência de IA. O código da aplicação Web é **independente** da landing comercial `modules/upexnote-web` no Hub UpexFlow.

Referências consultadas diretamente:
- `UPEXNOTE-LATEST.zip:R04/SAAS-SINCRONIZACAO-E-PERFORMANCE.md`;
- `R04/DECISOES-E-PENDENCIAS.md`, `R04/CRITERIOS-DE-ACEITE.md`;
- `R03.1/visual/UpexNote_Documentacao_Funcional_Visual_v1.0_FINAL.docx` (capítulos 1–23; a documentação visual histórica não substitui o código v0.45);
- Desktop `docs/UX_PRODUCT_STANDARD.md`, `docs/NOTEBOOK_ARCHITECTURE.md`, `apps/desktop/src/App.tsx` e `App.css`;
- Desktop `services/worker/transcription/db.py` (tabelas `transcriptions`, `transcript_texts`, `documents.structured_documents`, `notebooks.collections`, `notebooks.notes`, `note_contents`, `note_sources`).

## Resultado entregue nesta fatia

- Repositório separado privado no GitHub, projeto local `C:\Dev\upexnote-web`, branch de trabalho.
- React19 + Vite7 + TypeScript; paletas e tokens CSS da `main` Desktop v0.45 copiados literalmente; 12 temas, densidades compacta/confortável, escala de fonte. Login Web alinhado em 26/11/2026 ao `LoginGate` real da v0.45 (logomarca, cartão, ícones Google/GitHub, separador, campos, olho para senha, botão e texto institucional). Nord como tema inicial quando não há preferência Web anterior; tema persistido sempre prevalece. OAuth social **desabilitado** até integração real, sem simular login.
- Navegação lateral com Transcrever, Biblioteca, Cadernos e Definições; layouts responsivos e estados de erro, vazio, carga. Não há administração interna exposta.
- API FastAPI/SQLAlchemy desenhada para PostgreSQL, `/api/v1`; login com Argon2, cookie HttpOnly/SameSite=Strict/Secure em produção, revogação de sessão, CSRF em operações mutáveis, autorização por membro de workspace em consultas.
- Entidades `transcript.raw`, `transcript.clean`, `document.preview`, `notebook.collection`, `notebook.note` e futuras entidades do Caderno; IDs UUID estáveis; `source_id` e `parent_id`, dados em tabelas `web_knowledge_entities`; RAW não pode ser atualizado. A API preserva cada camada como objeto distinto.
- Biblioteca com paginação keyset e busca limitada; detalhe da origem RAW, CLEAN derivado separado e leitor de prévia estruturada se recebida.
- Criação/edição básica de notas e Cadernos; revisão otimista e erro 409 ao detectar edição concorrente; exclusão lógica (tombstone), histórico `web_change_log`, operações idempotentes `operation_id`, API `/changes?after=<cursor>`.
- Cache em memória por sessão/conta e chave de workspace (@tanstack/react-query), `staleTime=30s` e delta polling econômico de 30s, invalidação ao logout e troca de conta. Preferências visuais locais, **sem cache persistente de texto pessoal no navegador**.
- Desenvolvimento: importação deliberada de RAW de texto (.txt/.md ou colar). Áudio/vídeo não podem ser enviados à VPS; STT via Web não está habilitado.

## Mapeamento de domínios — versão inicial (não é migração 1:1 automática)

| Domínio v0.45 Desktop | Web knowledge kind | Condição |
|---|---|---|
| `transcriptions` + `transcript_texts.raw_text` | `transcript.raw` | RAW imutável, ID de origem determinístico na futura bridge |
| `transcript_texts.clean_text` | `transcript.clean` | objeto separado, `source_id` RAW |
| `documents.structured_documents` + blocos | `document.preview` | prévia só-leitura, lin. para transcrição, sem sobrescrever RAW/CLEAN |
| `notebooks.collections` | `notebook.collection` | hierarquia via `parent_id`, `attributes.kind` |
| `notebooks.notes` + `note_contents` | `notebook.note` | conteúdo editável independente, `source_id` de documento quando aplicável |
| `notebooks.annotations` etc | kinds específicos `notebook.*` | endpoints genéricos; editor enriquecido ainda não portado |
| paths, WAV, vídeo, credenciais | **nenhum** | nunca sincronizar nem armazenar na UpexFlow |

**ID**: o Desktop usa IDs inteiros; Web exige UUID para entidades. Bridge exigirá tabela de correspondência `(desktop_installation, local_table, local_id) -> canonical_uuid` e operação idempotente por identidade de instalação; não criar novo UUID a cada sync.

## Segurança — gates antes de produção

1. Produção exige PostgreSQL, `SESSION_SECRET` forte, TLS, cookie `Secure`, migrations aplicadas com backup/rollback, configuração com proxy HTTPS; não publicar login de desenvolvimento.
2. Integração com identidade Premium, licenciamento e migração/autorização de contas existentes; cadastro em desenvolvimento **não** equivale a licença comercial.
3. A política de proibição de `attributes` com path/chave é uma defesa parcial; precisa de allowlist por tipo de entidade e inspeção de payload antes de produção.
4. Validação de relações `source_id/parent_id` por tipo (clean→raw, preview→raw/clean, notes→collection), exclusões descendentes, referências e limites de profundidade.
5. Migrations Alembic e política de retenção/backup/expurgo, contratos de auditoria, rate limiting login, proteção CSRF/origem e testes de carga.
6. Real PostgreSQL, testes multi-tenant adversariais e review de segurança antes de deploy.

## Critérios R04 — avaliação honesta

- S01, S02, S03 **parciais**: endpoints Web e contratos prontos; **a bridge Desktop SQLite↔SaaS ainda não existe**, portanto não afirmar sync bilateral operacional.
- S04 **parcial validado**: isolamento por workspace em testes; troca de conta limpa cache; falta teste de produção e carga multi-tenant.
- S05 **parcial validado**: paginação + memory cache implementados; benchmark real de latência ainda pendente.
- S06 **implementado por desenho e por testes da API**: nenhum upload de original; política operacional/limpeza de Web STT ainda por definir.
- S07 **pendente**: 100s de sessões não testadas.
- **Caderno rico:** editor textual inicial apenas, não equivalente ao editor visual completo Desktop v0.45. Portar fluxo rico em fatias sem refazer UX.
- **Sem mocks de dados de usuário na UI**: somente QA em banco local sintético isolado.

## Checkpoint de continuidade

Para avançar: 1) inspeção visual em Edge/Chrome (resoluções 1440 e 390, 12 temas); 2) testes API E2E login, RAW/CLEAN, Caderno, logout, reconexão; 3) Postgres17 real em Docker local ou staging autorizado; 4) validar a migração Alembic inicial `0f0c6b96dbd0` em PostgreSQL real; 5) bridge Desktop outbox/checkpoint e conflitos; 6) paridade dos componentes avançados do Caderno e Structured Preview; 7) gates segurança/identidade Premium; 8) teste S01–S07 e performance.

**Sem alteração** da main Desktop, da branch Recorder, da VPS ou do Recovery R04 original.
## Correção de desvio de UX — 27/11/2026

**Situação:** a primeira interface Web foi considerada incompatível com a visão do Desktop pelo proprietário. **Retiradas as declarações anteriores de paridade visual interna**: tokens CSS e testes de propriedades não demonstram equivalência estrutural.

**Fonte de autoridade:** código real da `main` Desktop Personal v0.45 (classes `.sidebar`, `.card`, `.lib-pane`, `.stat-grid`, `.lib-list`, `.nb-workspace`, `.theme-grid`, `.type-preview`). O DOCX de documentação visual do Recovery contém 65 screenshots de uma versão histórica e é usado **apenas como apoio**, não como substituição do código v0.45.

**Branch isolada:** `fix/web-desktop-parity` sobre `feat/saas-foundation`, sem alteração do Desktop/Recorder/main e sem deploy. LoginGate aprovado preservado.

**Reestruturação efetivamente feita, não somente CSS:**
- Shell reproduz título e navegação anterior/próxima, menu lateral, rodapé Aparência/Recolher/perfil, com recolhimento automático ao abrir Cadernos.
- Transcrever: painel vertical e sequência de campos do Desktop; sem cartão hero, sem colunas publicitárias. O botão STT fica desativado, pois não existe processamento Web aprovado; importação RAW textual permanece operante em área expansível.
- Biblioteca: indicadores simples, busca e lista de itens (em vez de tabela genérica), detalhe e prévia com composição derivada do Desktop. Resumo API protegido por workspace retorna contagens reais e **null** para métricas de custo/duração indisponíveis; não inventar números.
- Cadernos: árvore hierárquica, editor central, painel lateral com seis abas e divisórias redimensionáveis. Editor atual é Markdown **e não** o editor rico completo do Desktop; algumas abas já operam sobre entidades genéricas, âncoras/versões completas ainda pendentes.
- Definições: estrutura Aparência → Tipografia → Conta/Credenciais, galeria `theme-card` com os 12 temas originais, densidade, tamanho e peso. O Web só tem fontes Segoe/Inter habilitadas neste incremento e não recebe API Keys em browser.
- CSS de compatibilidade explícito `desktop-parity.css`; `workspace-refinement.css` da Web anterior não é importado. Login original não foi reescrito.

**Gates reais:** inspeção comparativa do proprietário para cada tela; paridade de editor, opções de STT, prévia estruturada, credenciais BYOK, conta Premium e sincronização real seguem abertos. **Nunca declarar Homologado com base apenas em screenshot automatizado**.

## Continuidade visual v0.45 — 27/11/2026
O pedido do proprietário passou a ser **espelhamento visual 1:1 primeiro**, e integração depois.
A réplica de 20 estados do Desktop está implementada na branch `fix/web-desktop-parity`.
Consulte `docs/UX_VISUAL_REPLICA_v045_2026-11-27.md` para fronteiras de simulação,
e `apps/web/qa/e2e-visual-parity.mjs` para percursos em Edge com dados sintéticos.
Esta entrega **não** significa que as telas foram homologadas pelo proprietário ou
que os fluxos de prévia, suporte, STT e modais estejam integrados ao backend.
