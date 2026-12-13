# UpexNote SaaS — Delta de homologação privada (Product UpexNote 05)

**Data:** 13/12/2026 (BRT)  
**Fonte anterior:** `SAAS-STAGING-UPEXNOTE-UPEXFLOW-COM-2026-12-13.md`  
**Regra:** preservar `main`, Desktop, API administrativa e bancos existentes.

## Concluído e verificado
- **DNS Hostinger criado pelo hPanel autenticado:** registro `A` `upexnote.upexflow.com` → `72.61.2.64`, TTL `300`. Mensagem do hPanel: “Registro DNS criado com sucesso”.
- **Resolução autoritativa comprovada:** `ns1.dns-parking.com`, `ns2.dns-parking.com` e `1.1.1.1` retornaram `72.61.2.64`. O Windows pode conservar cache negativo de DNS por algum tempo.
- **PostgreSQL restrito:** resultado final da chamada pendente anterior informou `ROLE_CREATED=True` e `ADMIN_TABLE_ACCESS_DENIED=True`. Verificação visual pelo Postgres Client do EasyPanel mostrou `upexnote_saas_app` com `LOGIN=true`, `SUPERUSER=false`, `CREATEDB=false`, `CREATEROLE=false`. Nenhuma role foi recriada.
- **Repositórios locais limpos:** Web `feat/saas-mvp-core-20261213` @ `e3124c5`; API `feat/saas-unified-api-20261213` @ `c6e0a03`.
- **Branch de integração API publicada no GitHub:** `cunha-leo/upexnote`, `feat/saas-unified-api-20261213`. Nenhuma mudança na `main`.
- **API administrativa atual saudável:** `https://api.upexflow.com/health` respondeu HTTP 200 com `version=0.2.0`.
- **Teste local da API de isolamento:** `tests/test_saas_host.py` executado no virtualenv correto, `2 passed`. A primeira tentativa usou Python global sem dependências e falhou na coleta por ambiente, não por defeito funcional.

## Não executado / bloqueado
- **Nenhum deploy:** EasyPanel `upexflow/upexnote-api` permanece com repositório GitHub `cunha-leo/upexnote`, branch `main`; imagem ativa da API administrativa não foi substituída.
- **Sem domínio roteado nem TLS válido de staging:** teste direto por SNI/HTTPS sem configurar o domínio retornou cadeia de certificado não confiável (situação anterior à criação da rota no EasyPanel). O SaaS não está disponível ao Work.
- **Sem conexão SaaS → role restrita:** a nova senha de staging não foi definida. A tentativa de executar troca interativa de senha protegida foi **bloqueada pelas configurações de segurança da ferramenta**. Nenhuma troca foi executada. **Não tentar contornar, reescrever ou repetir essa operação bloqueada por outro canal**; requer procedimento de credencial expressamente aprovado e suportado.
- **Variáveis privadas, Basic Auth, usuário QA, provedores pagos e cota de IA:** ainda não implantados/ativados.
- **Observação de segurança:** ao inspecionar a interface de variáveis do EasyPanel, valores existentes de segredos administrativos foram expostos na saída interna de uma ferramenta. Não reproduzir esses valores em relatórios, commits, arquivos ou chats; planejar rotação coordenada das credenciais potencialmente expostas sem interromper outros serviços.

## Retomada
1. Regularizar a criação/entrega da credencial `upexnote_saas_app` pelo mecanismo autorizado, com segredo não publicado em chat ou logs.
2. Configurar, **de forma atômica e com preservação integral das variáveis atuais**, `UPEXNOTE_SAAS_ENABLED`, `UPEXNOTE_SAAS_DOMAIN`, `UPEXNOTE_SAAS_DATABASE_URL`, `UPEXNOTE_SAAS_SESSION_SECRET` e `UPEXNOTE_SAAS_PREVIEW_PASSWORD`.
3. Registrar `upexnote.upexflow.com` como domínio HTTPS adicional no **serviço existente** (porta interna 8000). Não editar Traefik manualmente.
4. Selecionar branch da API de staging no EasyPanel, preservar a referência de rollback da imagem anterior, efetuar deploy controlado e verificar `api.upexflow.com/health` e isolamento 401/404/200 entre hosts.
5. Provisionar usuário QA isolado e somente então autorizar orçamentos/consentimentos de AssemblyAI/OpenAI; retomar IMP-01 no Work, sem reiniciar QA.

## Atualização de revalidação — continuação Product 05 (13/12, noite)
- DNS autoritativo segue `72.61.2.64`; administração `https://api.upexflow.com/health` HTTP 200 e `/v1` HTTP 200.
- Staging `https://upexnote.upexflow.com/` retorna HTTP 404: ainda sem roteamento EasyPanel. Não liberar ao Work.
- Testes repetidos: API central `16 passed`, SaaS API `22 passed`, Web Vitest `2 passed`; `npm run build` bem-sucedido.
- E2E local `qa/e2e-mvp-core.mjs`: `MVP_BROWSER_QA_PASS` (persistência na API local, consentimento e provedores IA mockados). Isso não substitui Work E2E com IA real.
- Paridade visual `qa/e2e-visual-parity.mjs`: 20 estados PASS, `PAGE_ERRORS 0`.
- A configuração de credenciais por ferramenta remota permanece bloqueada. **Não contornar o bloqueio**, não aplicar staging antes de possuir senha dedicada segura; não copiar senha administrativa `postgres` para o SaaS.
- Próximo passo assistido: proprietário define credencial exclusiva de `upexnote_saas_app` por mecanismo seguro (ex. console PostgreSQL nativo), não divulga senha no chat; a credencial deve ser colocada diretamente na configuração segura do serviço. Após credenciais e autorização do canal seguro, configurar SaaS + host no EasyPanel em implantação protegida, com rollback e smoke tests.

## Credencial temporária Windows (13/12, noite)
- Gerada senha aleatória de 32 bytes (codificação hexadecimal com 64 caracteres) para a role PostgreSQL `upexnote_saas_app`.
- Armazenada no Windows Credential Manager do perfil `cunha` como credencial genérica `UpexNote.SaaS.PostgreSQL.upexnote_saas_app` (persistência local). Existência confirmada por `cmdkey /list`; valor secreto nunca exibido em chat, arquivos de projeto ou logs.
- **Somente armazenada.** Esta senha ainda **NÃO foi aplicada ao usuário no PostgreSQL**, nem inserida no EasyPanel. Ainda não existe credencial de conexão SaaS funcional.
- Recuperação futura: na conta Windows autorizada, pela API nativa Credential Manager; a UI de Credenciais do Windows pode listar o registro sem revelar o valor. Transferir posteriormente para cofre dedicado e revisar ciclo de vida.
