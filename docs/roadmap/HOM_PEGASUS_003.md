# HOM-PEGASUS-003 | Interface e gateway local
Referência: HOM-PEGASUS-002, 18/18 casos aprovados pelo usuário em 02/12/2026, em modo simulado. Não significa aprovação de segurança. Preservar a estrutura LocalStorage v1 e o backup; não publicar dados pessoais de teste no GitHub.
## Reteste focal
- RT-01: menu recolher/expandir, largura desktop 72/224 px, persistência após F5; mobile independente.
- RT-02: conversação longa sem deslocar o compositor; avatar por resposta, Enter/Shift+Enter, histórico recolhível.
- RT-03: cadastro, edição, exclusão e cancelamento no drawer; filtros de tarefas, situação e prioridade; pendências sem duplicidade.
- RT-04: relatórios reais versus simulados, por agente e tokens apenas quando medidos.
- RT-05: voz por leitura do navegador e Home em 390 px.
- RT-06: integração em modo fake, gateway indisponível deve ser exibido como não confirmado; nenhuma chamada de inferência.
- RT-07: instalação do OmniRoute por guia oficial, autenticação local, desabilitar fallback pago e combos; consultar /models.
- RT-08: configurar apenas IDs exatos verificados gratuitos, ativar modo gateway, testar dois modelos individualmente com texto fictício e verificar o modelo retornado e o painel do provedor.
- RT-09: testar indisponibilidade e rejeição de IDs não autorizados, sem fallback pago; registrar tokens medidos e ausência de cobrança no provedor.
- RT-10: preservar os dados existentes e importar backup v1 de teste (exportar antes de substituir).
## Preparação OmniRoute
Guia: https://github.com/cheaper-inference/OmniRoute/wiki/Quick-Start . Instalação Windows: npm install -g omniroute; omniroute. Restrinja o serviço à máquina local, proteja o dashboard e gere chave local. Não habilite túnel público. Verifique termos e cotas diretamente nos provedores; catálogo anunciado não equivale a gratuidade.
Em apps/web/.env.local, manter PEGASUS_STORAGE_MODE=local e PEGASUS_AI_PROVIDER=fake até validar os IDs. Configure PEGASUS_GATEWAY_URL=http://127.0.0.1:20128/v1 e a chave PEGASUS_GATEWAY_KEY apenas no servidor. Use Integrações > Testar conexão.
Após verificar dois IDs realmente gratuitos, configure PEGASUS_AI_PROVIDER=gateway, PEGASUS_GATEWAY_FREE_MODELS com os IDs separados por vírgula, PEGASUS_GATEWAY_CONFIRMED_FREE=true, PEGASUS_GATEWAY_ALLOW_CONTEXT=false, AI_ROUTER_FALLBACK_ENABLED=false e AI_ROUTER_FALLBACK_ALLOW_PAID=false. Reinicie. O gateway deve proibir fallback pago também. A mensagem atual pode sair da máquina. Não use dados confidenciais.
## Pendências de aceite
Auditoria Next.js/Zod, logo oficial (não confundir texto institucional com logo), conteúdo exato do alerta Next.js na máquina do usuário, inferência real, execução local de código e arquivos, transcrição. Não considerar esses itens aprovados antes das evidências.
