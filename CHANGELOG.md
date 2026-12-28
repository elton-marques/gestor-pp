# Changelog

Todas as mudanças relevantes do **Gestor PP** serão documentadas neste arquivo.

## [Em preparação]
- Movido o cartão **Copiar para WhatsApp** para a coluna principal da Escala do Dia (logo abaixo da escala e das missões), equilibrando o layout e eliminando o espaço em branco à esquerda.
- Adicionada confirmação visual imediata ao copiar a escala do dia: o botão muda temporariamente para `✓ Escala copiada!` em verde e exibe uma mensagem de confirmação logo abaixo, visível sem precisar rolar a página.

## [2.12.0] - 2026-12-28
- Adicionada a visão **Matriz (Tabela)** em **Equipe -> Proficiência** (`Por posto` | `Por colaborador` | `Matriz`): tabela completa Colaboradores × Postos com coluna fixa de nomes, células coloridas clicáveis para alterar o nível em 1 toque, filtros (`Todos`, `Falta treinar`, `Nível 1`, `Nível 2`), ordenação (`A–Z` ou `Mais lacunas`) e rodapé com total de cobertura (`Domina`) por posto destacando gargalos (`< 3` pessoas).
- Adicionado o botão **Exportar planilha (.csv)** na Matriz de Proficiência, gerando arquivo compatível com Microsoft Excel PT-BR (UTF-8 com BOM, separador `;`, proteção contra injeção de fórmulas e linha final de totais).

## [2.11.0] - 2026-12-28
- Adicionado o bloco **Auditorias e Missões** na Escala do Dia (janela padrão `13:00 às 15:00`, flexível) com modal dedicado para criar/selecionar nomes de missões, escolher os colaboradores que vão executá-las e definir quem cobre cada posto durante a atividade (com destaque para postos essenciais pendentes de cobertura).
- Adicionado o catálogo personalizável de **Auditorias e Missões** em **Configurações -> Operação** (com salvamento automático ao criar novas missões na Escala do Dia e confirmação obrigatória ao remover).
- Otimizada a mensagem gerada para o WhatsApp: exibe o posto antes do nome (`• *P1:* Nome`), informa a entrada das `07:00 às 16:54` sem repetir o QRF padrão (exibindo QRF apenas quando atípico), inclui o bloco de **Auditorias e Missões** com coberturas, remove repetições de horário/QRF padrão em domingos e feriados e agrupa ausências de forma compacta (`DSR`, `Férias`, `Atestado`, `Outras`) sem expor observações internas de atestados.

## [2.10.0] - 2026-12-28
- Adicionada a visão **Por colaborador** em **Equipe -> Proficiência** (com alternador `Por posto` / `Por colaborador`):
  - Resumo gerencial da equipe mostrando, por colaborador, quantos postos domina, quantos estão em treinamento, quantos não sabe, quantos sem avaliação e quantos preferenciais, com filtros rápidos (`Falta treinar`, `Em treino`, `Não sabe` e `Completos`).
  - Ao clicar em qualquer colaborador (no resumo, pelo seletor rápido ou tocando no nome dentro de `Por posto`), abre o perfil completo com todos os postos operacionais ordenados, indicadores de lacuna, navegação anterior/próximo e edição em 1 clique (`★`, `Domina`, `Treino`, `Não sabe`).
- Corrigida a renderização do seletor corporativo na barra **Abertura 07:00** da Escala do Dia (`value` e `.wrap`).

## [2.9.0] - 2026-12-28
- Adicionada a regra operacional diária **Abertura 07:00** (todos os dias, inclusive domingos e feriados) para procedimentos iniciais e troca de turno dos vigilantes 24h: exige no mínimo **Prevenção Nível 2** ou cargo de **Gestão** (`Encarregado`, `Supervisor`, `Gerente`), cumpre horário `07:00 às 16:54` com QRF `11:30 às 13:00` (1h30), exibe barra dedicada e alerta de pendência na Abertura, permite alternância rápida no modal do posto e reflete automaticamente no quadro de QRF e no texto copiado para WhatsApp.
- Ajustado o layout das linhas de postos na Escala do Dia (coluna de posto mais compacta, área central em linha única com reticências seguras e remoção do ícone de estrela nas sugestões), evitando que nomes maiores quebrem para uma segunda linha.
- Nomes de colaboradores agora são exibidos e importados com capitalização natural em português (ex.: `JOÃO DA SILVA` passa a aparecer como `João da Silva`), reduzindo a poluição visual nas telas e no texto copiado para WhatsApp.
- Adicionado o subdomínio oficial `gestorpp.eltonmarques.com` (mantendo `builder.eltonmarques.com` ativo para compatibilidade).

## [2.8.0] - 2026-12-27
- Aplicativo e projeto renomeados oficialmente para **Gestor PP** em toda a interface, manifesto PWA, Service Worker (`gestor-pp-v2.8.0-r1`), arquivos de backup (`gestor-pp-backup-AAAA-MM-DD.json`), documentos legais e documentação.
- Visual mais minimalista com ícones vetoriais estilo Lucide (100% offline/CSP): botão de posto preferencial agora exibe apenas o ícone de estrela (sem o texto "Pref."), ícones limpos para `+`, `×` e QRF (relógio), e menos texto repetitivo na Escala do Dia e na aba Equipe.

## [2.7.0] - 2026-12-27
- Adicionado suporte a **postos preferenciais** (`postosPreferenciais`, botão `★ Pref.`) na aba Equipe -> Proficiência e no cadastro individual do colaborador, com filtro dedicado `★ Preferencial` e destaque no modal da Escala do Dia.
- Motor de sugestões inteligentes aprimorado: prioriza direcionar cada colaborador aos seus **postos preferenciais** (ex.: retaguarda P6, P7 e P8) antes de sugeri-lo para outros postos que apenas domina, evitando desperdiçar especialistas em postos genéricos.
- Colaboradores operacionais já cadastrados passam a vir automaticamente como `Domina` em todos os postos operacionais exceto `CFTV` e `Self Checkout` (facilitando configurar apenas as exceções), enquanto novos colaboradores adicionados daqui em diante iniciam sem proficiência marcada.
- Cores dos níveis de proficiência padronizadas em azul (`★ Preferencial`), verde (`Domina`), amarelo (`Em treinamento` / `Treino`) e vermelho (`Não sabe`) nos temas claro e escuro.

## [2.6.0] - 2026-12-27
- Implementado sistema de **proficiência por posto** (`Domina`, `Em treinamento` e `Não sabe`) salvo por colaborador na nuvem e sincronizado automaticamente com `habilitadoCftv` para o posto CFTV.
- Adicionada a nova sub-aba **Proficiência** na aba Equipe (marcação em 1 clique por posto + filtro por nível) e seção recolhível de proficiência dentro do cadastro individual do colaborador (com atalho para marcar todos os operacionais exceto CFTV como Domina).
- Motor de **sugestões inteligentes** na Escala do Dia (`gerarSugestoesInteligentesTurno`): prioriza o posto mensal/padrão, cobre faltas automaticamente com colaboradores livres que dominam aquele posto sem conflito de duplicidade e nunca sugere quem está marcado como `Não sabe` ou `Em treinamento`.
- Modal de alocação de cada posto agora organiza candidatos por proficiência (`Sugestão inteligente` -> `Dominam este posto` -> `Em treinamento ou não avaliados` -> recolhido `Ainda não sabem este posto`).
- Tela de login redesenhada em layout corporativo dividido (painel institucional escuro à esquerda no computador e cartão limpo no celular), campos com ícones, botão de mostrar/ocultar senha e textos ajustados.

## [2.5.0] - 2026-12-27
- Adicionado o quadro **QRF do dia** na coluna lateral da Escala do Dia, listando em ordem cronológica os horários de QRF de todos os colaboradores alocados (com destaque para QRF atípico e botão **Alterar** direto).
- Confirmação obrigatória adicionada em todas as ações de remoção e exclusão do aplicativo para evitar cliques acidentais: limpar escala do dia, remover colaborador do posto (na linha e no modal), remover ausências/períodos/trocas (na aba Dia e na aba Equipe), remover definição mensal e remover/restaurar postos em Configurações.

## [2.4.0] - 2026-12-27
- Tela de Configurações reorganizada em 5 abas temáticas (`Conta`, `Operação`, `Aparência`, `Dados` e `Legal e Sobre`) para navegação mais clara e rápida.
- Política de Privacidade (LGPD · Lei nº 13.709/2018) e Termos de Uso totalmente reescritos para refletir o armazenamento em nuvem (Cloudflare D1), proibição de dados pessoais sensíveis (CID, CPF, documentos e diagnósticos), responsabilidade sobre credenciais em equipamentos compartilhados e eliminação definitiva da base.
- Histórico de novidades do aplicativo condensado em linguagem direta voltada aos gestores (sem jargões técnicos internos).
- Botão de reforço nos postos ocupados simplificado de volta para apenas `+`, mantendo o modal de alocação limpo sem edição de horário atípico.
- Terminologia de intervalo atualizada para **QRF** em toda a interface e no texto copiado para WhatsApp, com modal dedicado **QRF** por colaborador pedindo apenas o horário de saída (`HH:MM`) e calculando o retorno automaticamente (`1h30` seg a sáb; `1h10` dom/fer).

## [2.3.0] - 2026-12-27
- Destaque explícito para **reforço em qualquer posto** (`+ Reforço` na linha do posto ocupado), permitindo alocar 2 ou mais colaboradores no mesmo posto livremente quando houver equipe sobrando.
- Adicionado suporte a **horário de intervalo atípico** por colaborador no dia (`Saída` e `Retorno` em `HH:MM`, com sugestão automática de `+1h30` de segunda a sábado e `+1h10` em domingos/feriados), editável tanto ao alocar quanto diretamente em colaboradores já alocados no posto.
- Intervalos atípicos são exibidos em destaque na Escala do Dia e substituem o intervalo padrão automaticamente no texto exportado para WhatsApp.

## [2.2.0] - 2026-12-27
- Postos `P6` e `P8` passaram a ser obrigatórios (essenciais) na Abertura e no Fechamento em dias de semana e sábados, permanecendo opcionais aos domingos e feriados.
- Implementados os horários específicos de domingos e feriados (funcionamento da loja `09:00 às 19:00`, intervalo de `1h10`):
  - Abertura: `08:45 às 18:00` (int. `12:00 às 13:10`) e opção `10:00 às 19:30` (int. `13:10 às 14:20`).
  - Fechamento: escolha individual por colaborador entre `10:00 às 19:30` (int. `13:10 às 14:20`), `10:30 às 20:30` (int. `14:20 às 15:30`) e `11:00 às 20:30` (int. `14:20 às 15:30`).
- Horários individuais de domingos e feriados exibidos na linha de cada posto (com troca rápida dentro do modal) e incluídos automaticamente no texto para WhatsApp.

## [2.1.0] - 2026-12-27
- Atualizados os horários oficiais e intervalos de 1h30 dos turnos: Abertura (`07:45 às 17:40`, intervalo `11:30 às 13:00`), Intermédio (`09:00 às 19:00`, intervalo `13:00 às 14:30`) e Fechamento (`11:00 às 20:54`, intervalo `15:00 às 16:30`).
- Turno Intermédio agora é totalmente opcional (nenhum posto obrigatório) e fica recolhido por padrão na Escala do Dia.
- Corrigida a normalização de acentos no posto Gestão para restringir a seleção exclusivamente a cargos de liderança (Encarregado, Supervisor e Gerente).
- Removido o autopreenchimento automático da Escala do Dia: postos mensais/padrão aparecem como Sugestão em 1 clique (com opção opcional "Aplicar sugestões") e qualquer colaborador disponível do dia pode ser alocado livremente em qualquer turno.
- Folga / Ausentes na Escala do Dia organizados em Atestado, DSR, Férias e Outras, com botão "+ Ausência" direto na tela do dia e nova visão geral de todas as ausências registradas na aba Equipe.

## [2.0.0] - 2026-12-27
- Adicionado banco de dados em nuvem Cloudflare D1 (`escala-builder-db`) com backend Cloudflare Worker em `src/worker.js` no mesmo domínio (`builder.eltonmarques.com/api/*`), com zero chaves ou credenciais no código ou no frontend.
- Implementado login obrigatório com contas individuais (usuário e senha, sem e-mail) gerenciadas pelo Administrador: setup inicial atômico do 1º Admin, criação de gestores com senha provisória e troca obrigatória no 1º acesso, desativação com revogação instantânea de sessões e exclusão segura.
- Segurança de produção: senhas com PBKDF2-SHA256 (100.000 iterações + salt aleatório), sessões em cookie `HttpOnly; Secure; SameSite=Strict`, proteção anti-CSRF por `Origin`, rate-limiting de login em D1 (5 falhas / 15 min) e controle de concorrência otimista (`versao`).
- Sincronização automática entre computador da gestão e celular, mantendo cache local, backup JSON e migração em 1 clique dos colaboradores já cadastrados localmente.
- Corrigido erro `postoGestao is not defined` na inicialização da aba Escala do Dia (`v1.11.0-r2`).

## [1.11.0] - 2026-12-27
- Posto Gestão promovido ao 1º lugar da Escala do Dia (antes de CFTV), obrigatório na Abertura e no Fechamento e restrito apenas a cargos de liderança (Encarregado, Supervisor e Gerente).
- Adicionado aviso verde de confirmação quando todos os postos essenciais do turno estão cobertos (exibindo Escala completa quando toda a equipe do turno já está alocada).
- Postos opcionais sem ocupante agora ficam recolhidos em "Postos opcionais livres (N)" para manter a escala limpa e compacta.
- Aba Semana redesenhada em lista vertical única cronológica (Segunda a Domingo) para leitura natural de cima para baixo, com total de disponíveis, auxiliares, gestores e turnos.
- Clicar em qualquer aba do menu agora fecha modais/popovers abertos, limpa filtros efêmeros e volta ao início da aba sem perder dados salvos.

## [1.10.0] - 2026-12-27
- Interface simplificada com paleta corporativa neutra e silenciosa (remoção do excesso de badges coloridas e caixas aninhadas na Escala do Dia, Folga / Ausentes e Equipe), destacando cor apenas onde há significado operacional.
- Alerta automático de falta de cobertura para os 6 postos essenciais: CFTV, P1, P4, P5, P7 e Self Checkout (aviso no topo do turno e destaque vermelho na linha vaga).
- Coluna de postos ajustada para exibir todos os nomes, incluindo Móvel 1 Não Construção, em uma única linha sem quebra.
- Ordem dos móveis corrigida para exibir Móvel 1 Não Construção antes de Móvel 2 Construção.

## [1.9.0] - 2026-12-27
- Escala do Dia redesenhada para montagem orientada por posto: cada slot (CFTV, P1 a P8, Móveis, Self Checkout e Gestão) abre modal corporativo para alocar pessoas, com filtro padrão de habilitados para CFTV e opção de exceção/treinamento.
- Badges mais limpas com rótulos curtos Nível 1 e Nível 2 em tons sutis próximos, remoção da badge Ajustado, identificação visual colorida para os 10 grupos e faixa DSR exibindo os grupos em folga de escala ao lado de Folga / Ausentes.
- Rótulo do turno corrigido para Intermédio em todo o aplicativo.
- Visão semanal exibe total de disponíveis com detalhamento explícito de Auxiliares e Gestores.
- Aba Equipe agora agrupa os colaboradores por cargo.
- Substituídos todos os seletores nativos (`<select>`, `<input type="date">` e `<input type="month">`) por dropdown, calendário e seletor de mês 100% customizados no padrão visual corporativo.

## [1.8.0] - 2026-12-27
- Separação de Operação e Gestão na contagem de disponíveis em toda a interface: indicadores do topo, chips de turno, cabeçalhos da Escala do Dia, visão Semana, alerta de mínimo operacional e texto do WhatsApp.
- Paleta de cores distinta para cada cargo (Prevenção Nível 1, Prevenção Nível 2, Encarregado, Supervisor e Gerente) e para cada posto (CFTV, P1 a P8, Móvel Geral, Móvel Construção, Móvel Não Construção, Móvel Cinefoto, Self Checkout e Gestão), compatível com tema claro e escuro.
- Adicionadas opções Somente Operação e Somente Gestão no filtro de cargo da aba Dia.

## [1.7.0] - 2026-12-27
- Escala do Dia e texto do WhatsApp agora ordenam os colaboradores por posto dentro de cada turno: CFTV, P1 até P8, Móvel Geral, Móvel Construção, Móvel Não Construção, Móvel Cinefoto, Self Checkout e Gestão.
- Adicionado o posto padrão Gestão (pré-selecionado ao cadastrar Encarregado, Supervisor ou Gerente, mantendo liberdade para assumir qualquer posto operacional quando necessário).
- Adicionada marcação opcional "Habilitado para CFTV" no cadastro do colaborador, com selo visual discreto na Equipe e na Escala do Dia.
- Adicionados filtros por perfil (Todos, Auxiliares e Gestão) e por horário padrão (Abertura, Intermediário, Fechamento e Sem horário) na aba Equipe.

## [1.6.0] - 2026-12-27
- Corrigido o horário de Abertura na Escala do Dia e no WhatsApp para exibir sempre 07:45 às 17:39 (inclusive domingos e feriados), e Fechamento sempre 11:00 às 20:54.
- Folgas normais da escala agora exibem o rótulo DSR no lugar de Folga da escala.
- Aba Equipe totalmente redesenhada com foco em simplicidade para gestores: cabeçalho limpo, apenas 2 botões por colaborador (Ausências e Editar) e modais centralizados com seletores de data, mês e listas totalmente estilizados.
- Removido o modo confuso de Edição rápida e botões redundantes de abrir/fechar formulário.

## [1.5.0] - 2026-12-27
- Adicionados os grupos X, Y e Z exclusivos para Gestão (Encarregado, Supervisor e Gerente), separados dos 7 grupos da Operação (D1 a D4, HP1, HP2 e I1).
- Turno padrão passa a iniciar como Não selecionado para escolha manual pelo supervisor, com rótulo Intermediário (09:00 às 18:54), Abertura (07:45 às 17:39) e Fechamento (11:00 às 20:54).
- Escala diária e WhatsApp simplificados exibindo apenas primeiro e segundo nome e menos informações na tela.
- Importador corrigido para nunca mapear a coluna Setor nem o valor Prevenção de Perdas como posto, com limpeza automática de registros antigos.

## [1.4.0] - 2026-12-27
- Adicionado tipo `atestado` nas ausências e atalhos diretos na aba Equipe para cadastrar Atestado, Férias e Outras ausências (no topo da equipe e por colaborador).
- Nomenclatura dos cargos atualizada para Prevenção Nível 1, Prevenção Nível 2, Encarregado, Supervisor e Gerente.

## [1.3.0] - 2026-12-27
- Novo tema padrão Painel Corporativo Claro (azul cobalto + superfícies brancas com bordas sutis), mantendo tema escuro e automático opcionais.
- Seletores customizados modernos: pílula de data com ícone de calendário e selects estilizados com seta SVG própria.
- Pré-cadastro dos 12 postos da Prevenção de Perdas (CFTV, P1, P4, P5, P6, P7, P8, Móvel Geral, Móvel 1 Não Construção, Móvel 2 Construção, Móvel 3 Cinefoto e Self Checkout) editáveis em Configurações.
- Nomenclatura de cargos ajustada para Auxiliar Nível 1 e Auxiliar Nível 2, remoção dos rótulos Masc/Fem da interface e créditos restaurados para Elton Marques.

## [1.2.0] - 2026-12-27
- Nova identidade visual Console Operacional própria (azul-petróleo escuro + acento âmbar, tema claro de alto contraste, menu lateral no desktop e barra própria no celular).
- Aba Dia com layout em duas colunas no computador (Disponíveis ao lado de Folga / Ausentes) e linhas compactas para conferência rápida com o Excel.
- Importação em lote de colaboradores colando direto do Excel/Google Sheets ou carregando arquivo CSV/TXT, com prévia antes de confirmar.
- Modo Edição rápida na aba Equipe (trocar grupo, cargo e turno direto na linha) e exclusão permanente de colaborador com confirmação.
- Suporte a turno e posto mensais por colaborador (`AAAA-MM`) respeitando prioridade: ajuste do dia > definição do mês > padrão do colaborador.

## [1.1.0] - 2026-12-26
- Adicionados campos de matrícula (opcional) e cargo de Prevenção de Perdas (Auxiliar Nível 1, Auxiliar Nível 2, Encarregado, Supervisor e Gerente), com busca por nome ou matrícula e filtro por cargo.
- Tela Dia reorganizada para consulta rápida de Disponíveis e Folga / Ausentes, mantendo ajustes pontuais de turno/posto recolhidos sob o botão Ajustar.
- Campo de posto renomeado para Posto mensal (opcional) e lista de postos sugeridos recolhida em Configurações.

## [1.0.0] - 2026-12-26
- Lançamento inicial do PWA independente e offline-first para gestão de escala diária em Prevenção de Perdas.
- Separação automática diária entre **Disponíveis**, **Indisponíveis / Ausentes** (com motivo) e **Escala não confirmada para esta data** (respeitando `vigenteAte: 2027-01-03` para D2, D3, HP2 e I1).
- Aba **Dia** com filtros por turno e categoria, ajuste pontual de turno/posto/observação e cópia formatada para WhatsApp.
- Aba **Semana** (segunda a domingo) com contagem por turno, destaque de domingos/feriados e alerta opcional de equipe reduzida.
- Aba **Equipe** com cadastro completo, busca, filtro por grupo, desativação preservando histórico e registro de exceções, períodos consecutivos e troca de folga atômica por colaborador.
- Aba **Configurações** com tema escuro/claro/automático, postos opcionais, mínimo diário opcional, backup JSON atômico com prévia e avisos de privacidade (LGPD).
