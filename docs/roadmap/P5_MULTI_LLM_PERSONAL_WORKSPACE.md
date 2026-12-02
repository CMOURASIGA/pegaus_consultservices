# Pegasus — Central pessoal multi-LLM
Status: proposta para homologação, 01/12/2026. Base: develop. Não publicar main ou Vercel.
## Objetivo
Evoluir o assistente pessoal operacional existente, não substituí-lo por um chatbot. Uma única identidade Pegasus, memória, contexto, voz, Home, Tasks, Decision Guard e auditoria. Acrescentar central de modelos e desenvolvimento local. Não vincular à Fábrica de Negócios.
## Arquitetura
Interface -> Core -> AI Router -> adapters (OpenAI atual, gateway OmniRoute local compatível com Chat Completions, eventualmente Ollama). Preservar adapter Responses API existente e fake de testes. Separar capacidades, configuração de endpoints, identidade e armazenamento. OpenCode é integração opcional, não dependência da primeira etapa.
## Experiência
Home: presença visual, briefing, pendências e entrada por voz/texto. Menu: Home, Conversas, Modelos, Desenvolvimento, Memória, Tarefas, Configurações. Conversas: seleção Auto ou modelo explícito, indicação do modelo efetivamente usado, anexos, voz, histórico, comparação opcional sem contaminar memória com respostas concorrentes. Modelos: provedor, modalidade, disponibilidade, limite conhecido ou desconhecido, consumo medido, classificação de cobrança. Desenvolvimento: selecionar workspace autorizado, plano, diff, testes e aprovação para ações de impacto; sem shell arbitrário exposto à web. Reutilizar Device Agent e Guard quando homologados. Layout responsivo, temas claro/escuro, foco de teclado, contraste e estados de vazio/erro/carregamento.
## Custo e segurança
Modo gratuito estrito por padrão: somente modelos explicitamente classificados e verificados como gratuitos ou locais. Preço ausente não equivale a zero. Não habilitar fallback pago. Cotas gratuitas não são garantidas; limite desconhecido deve aparecer como desconhecido. API keys exclusivamente server-side, endpoints configurados pelo administrador e restritos (loopback por padrão para gateway local), sem proxy arbitrário. Verificar política de retenção e dados antes de transmitir contexto externo; não enviar secrets. Bloquear acesso a código sensível sem permissão. Preservar autenticação, MFA, RLS, auditoria sanitizada e saída untrusted. Frontend local não implica inferência local; Supabase atual também pode ser remoto.
## Etapas e critérios
1. Protótipo UX isolado com dados explicitamente demonstrativos, sem chamadas reais; homologar aparência e navegação.
2. Adapter Chat Completions e testes mock: sucesso, timeout, cancelamento, 429, resposta vazia e usage. Registrar modelo real, não expor chaves.
3. Integrar configuração server-side, catálogo allowlist, classificação de custo, seleção manual/automática, fallback estritamente gratuito e testes de regressão do provider OpenAI.
4. Integrar telas ao Home/Chat/Voice e persistência existentes sem nova base; validar responsividade, identidade e continuidade de conversa.
5. Homologar localmente com uma conta por provedor, dados sintéticos; validar limites e custo real antes de ampliar.
6. Desenvolvimento local somente após confirmação do Device Agent/Guard: leitura restrita, plano, diff, aprovação, execução auditada; nenhuma publicação automática.
## Bloqueios
PROJECT_STATUS e README não estão sincronizados quanto à presença holográfica e etapas concluídas. Conferir código e human validation antes de alterar fluxos existentes. Não declarar integrações validadas sem teste local. Não mudar produção.
