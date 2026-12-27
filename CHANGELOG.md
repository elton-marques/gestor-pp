# Changelog

Todas as mudanças relevantes do **Escala Builder** serão documentadas neste arquivo.

## [Em preparação]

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
