# Pegasus P5.1 - homologação sem Supabase
Modo de desenvolvimento local, isolado da autenticação existente. Não requer credenciais, Supabase, Docker ou banco externo. Não habilita produção, Vercel, rede pública ou dispositivos remotos. Execute exclusivamente em 127.0.0.1.

Na raiz do repositório, branch feat/pegasus-multi-llm:
```powershell
git pull --ff-only
npm ci
```
Crie ou edite apps/web/.env.local (preserve backup de configurações antigas se existirem):
```dotenv
PEGASUS_STORAGE_MODE=local
PEGASUS_AI_PROVIDER=fake
OPENAI_API_KEY=
PEGASUS_GATEWAY_CONFIRMED_FREE=false
PEGASUS_GATEWAY_ALLOW_CONTEXT=false
AI_ROUTER_FALLBACK_ENABLED=false
AI_ROUTER_FALLBACK_ALLOW_PAID=false
```
Não inclua placeholders Supabase ou SUPABASE_SERVICE_ROLE_KEY vazia no modo local. Inicie:
```powershell
npm run dev --workspace @pegasus/web -- --hostname 127.0.0.1
```
Acesse http://127.0.0.1:3000/local . Use sempre a mesma origem e porta. Não use localhost alternadamente, pois o armazenamento é separado por origem.
O healthcheck tradicional pode reportar Supabase degradado, o que é esperado sem o banco.
## O que testar
Home V4, agentes, catálogo, conversa simulada, seleção de perfil/modelo, histórico, cadastro e edição de memória e tarefas, conclusão/reabertura, anotações textuais, aprovações simuladas, tema, backup/importação JSON e reset. O navegador guarda dados em pegasus.local.workspace.v1. Não são criptografados, não há login nem MFA no modo local. A voz local testa leitura via síntese do navegador, não transcrição do microfone. Arquivos são anotações/referências, não upload binário. Aprovar não executa ações. Não há terminal ou acesso a repositórios.
## LLMs reais (opcional)
O servidor local pode usar o gateway existente conforme P5_LOCAL_SETUP_AND_VALIDATION.md. O modo OpenAI pago é bloqueado neste workspace. Use somente IDs exatos verificados gratuitos, gateway com fallback pago desabilitado e sem credenciais no browser. Histórico/memória recuperados só seguem ao modelo externo quando PEGASUS_GATEWAY_ALLOW_CONTEXT=true. A mensagem atual pode sair da máquina; não use dados sensíveis. Não foi homologada a conexão real.
## Retorno ao Supabase
Exporte o JSON em Configurações. Pare o servidor, remova PEGASUS_STORAGE_MODE=local, configure o novo Supabase e restaure a estrutura original conforme migrations revisadas e documentação. A conversão/importação dos registros locais precisará de um migrador explícito; não é automática. Nenhum banco foi criado ou alterado nesta etapa.
