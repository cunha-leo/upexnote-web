# UpexNote Web — regras de trabalho
- Projeto SaaS do UpexNote; **não confundir com** `modules/upexnote-web` (landing comercial do Hub UpexFlow).
- Preservar identidade visual, tema, tipografia, navegação e hierarquia do Desktop Personal v0.45.0; derivar de fonte e código canônicos.
- Estrutura: `apps/web` React + TypeScript, `services/api` FastAPI + PostgreSQL, schema isolado no futuro ambiente de produto. Nunca usar acesso SQL/SSH administrativo do Internal no navegador.
- RAW nunca sobrescrito; CLEAN, `document.preview` e `notebook.note` têm ciclos de vida próprios e `source_id` para linhagem. Evitar BLOB áudio/vídeo e caminhos locais na nuvem.
- Autenticação/tenant obrigatórios em todas as consultas. A implementação atual é de desenvolvimento; não usar em público antes do gate de segurança.
- Nunca registrar segredo/API Key, áudio ou transcrições pessoais em código, log, commit ou CI. Sem STT/cobrança automática.
- Respeitar commits e branch; não alterar `C:\Dev\upexnote` nem o branch `main` homologado do Desktop.
- Em alterações de UX/documentação, manter `docs.upexflow.com` em sincronia quando houver procedimento autorizado; sem deploy implícito.
