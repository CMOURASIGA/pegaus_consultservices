# Pegasus · Multi-LLM workspace (P5)

## Estado
Implementação de branch para homologação. Não é release de produção. A interface usa a identidade da Consult Services e os robôs aprovados na V4, com dados operacionais reais quando disponíveis. Não há créditos, cotas ou conexões fictícias.

## Executar na própria máquina
Pré-requisitos: Node.js e npm nas versões exigidas pelo repositório, Supabase existente e configuração local autenticada. Não iniciar pelo ambiente de produção.

```bash
git fetch origin
git switch --track origin/feat/pegasus-multi-llm
npm ci
npm run dev
```

Se a branch já existir localmente, use git switch feat/pegasus-multi-llm e atualize sem sobrescrever alterações locais. Configure as variáveis da aplicação conforme .env.example e README original. Não copie chaves para o navegador.

## Ativar gateway
Instale e configure o OmniRoute (ou outro servidor local compatível com OpenAI Chat Completions), apenas em loopback. Use IDs exatos dos modelos que o administrador confirmou gratuitos, respeitando termos e limites dos provedores. Não use combos/aliases com fallback interno pago.

```dotenv
PEGASUS_AI_PROVIDER=gateway
PEGASUS_GATEWAY_URL=http://127.0.0.1:20128/v1
PEGASUS_GATEWAY_KEY=
PEGASUS_GATEWAY_FREE_MODELS=
PEGASUS_GATEWAY_CONFIRMED_FREE=false
PEGASUS_GATEWAY_ALLOW_CONTEXT=false
AI_ROUTER_FALLBACK_ENABLED=true
AI_ROUTER_FALLBACK_ALLOW_PAID=false
```

Preencha PEGASUS_GATEWAY_FREE_MODELS com os IDs reais separados por vírgula e confirme a configuração gratuita somente após verificar o próprio gateway e seus provedores. O catálogo não prova preços nem disponibilidade. O adaptador exige que a resposta declare o mesmo ID solicitado; provedores que normalizam IDs precisam de homologação explícita. A validação da resposta ocorre depois da chamada, portanto a proteção contra cobrança no gateway também é indispensável. Não habilite o modo OpenAI pago se quiser custo adicional zero.

Por padrão, o gateway recebe a mensagem atual, instruções do Pegasus e contexto público/sessão; memória, histórico e contexto interno recuperados não são encaminhados. O conteúdo digitado pelo usuário ainda pode sair da máquina. Autorize contexto interno somente após revisar privacidade e retenção dos modelos. Memória e histórico continuam no armazenamento original. Não há migração nesta etapa.

## Funcionalidades
- Home, agentes, catálogo, conversas, relatórios de uso medido e atalhos para áreas existentes.
- Seleção de perfil e modelo por conversa, preservando identidade Pegasus.
- Fallback entre IDs autorizados apenas em modo automático e se configurado; seleção manual não troca silenciosamente.
- Consumo: registros de respostas principais retornadas, por mês UTC, até 1.000 registros; exclui chamadas auxiliares, erros e transcrições. Cotas reais não estão disponíveis.
- Gateway inicialmente de texto. Voz paga bloqueada nesse modo; o modo de voz original continua no runtime legado. Anexos do gateway ainda não suportados.
- Desenvolvimento: assistência consultiva para código, planejamento e revisão. Acesso a arquivos, terminal, Git e execução autônoma depende de um Device Agent homologado. Não foram liberadas novas permissões.

## Homologação
1. Executar os scripts de lint, typecheck e testes do package.json, e o build.
2. Validar login, logout, memória, histórico, tela mobile, tema e navegação.
3. Configurar dois IDs gratuitos confirmados e testar seleção, 429, fallback automático, bloqueio de modelo não autorizado e gateway offline.
4. Conferir no painel do provedor a ausência de cobrança e comparar medição da resposta.
5. Validar condições de privacidade, anexos, voz e execução local antes de habilitar novas capacidades.
