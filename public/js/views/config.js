/**
 * Tela de Configurações: aviso não oficial, aparência, postos opcionais,
 * alerta de mínimo diário, referência dos 7 grupos de PP, backup JSON,
 * exclusão local, instalação PWA e privacidade (LGPD).
 */

import {
  MAX_POSTO_LENGTH,
  analisarBackupJSON,
  exportarBackupJSON,
} from "../storage.js";
import {
  NOMES_DIAS_SEMANA_CURTOS,
  criarDropdownCorporativo,
  criarEl,
  formatarDataBR,
} from "../ui.js";

export const HISTORICO_VERSOES = Object.freeze([
  {
    versao: "2.3.0",
    data: "27/12/2026",
    itens: [
      "Reforço em qualquer posto: postos ocupados agora exibem o botão + Reforço para alocar duas ou mais pessoas no mesmo posto quando houver equipe sobrando.",
      "Intervalo atípico flexível por colaborador no dia: defina horário de saída e retorno personalizado ao alocar ou diretamente em quem já está no posto (com sugestão automática de retorno em 1h30 de seg a sáb e 1h10 em dom/fer).",
      "Intervalos atípicos aparecem destacados na linha do posto na Escala do Dia e substituem automaticamente o intervalo padrão no texto copiado para WhatsApp.",
    ],
  },
  {
    versao: "2.2.0",
    data: "27/12/2026",
    itens: [
      "Postos P6 e P8 agora são obrigatórios na Abertura e no Fechamento de segunda a sábado (ficando opcionais apenas aos domingos e feriados).",
      "Horários diferenciados para domingos e feriados (loja 09:00 às 19:00, intervalo 1h10): Abertura 08:45 às 18:00 (int. 12:00 às 13:10) e opção 10:00 às 19:30 (int. 13:10 às 14:20); Fechamento com escolha individual entre 10:00 às 19:30 (int. 13:10 às 14:20), 10:30 às 20:30 (int. 14:20 às 15:30) e 11:00 às 20:30 (int. 14:20 às 15:30).",
      "Os horários individuais escolhidos em domingos e feriados aparecem na linha do colaborador na Escala do Dia e entram automaticamente no texto copiado para WhatsApp.",
    ],
  },
  {
    versao: "2.1.0",
    data: "27/12/2026",
    itens: [
      "Horários oficiais e intervalos de 1h30 atualizados: Abertura (07:45 às 17:40 | Int. 11:30 às 13:00), Intermédio (09:00 às 19:00 | Int. 13:00 às 14:30) e Fechamento (11:00 às 20:54 | Int. 15:00 às 16:30).",
      "Intermédio passou a ser totalmente opcional (nenhum posto obrigatório) e fica recolhido por padrão na Escala do Dia.",
      "Corrigido o filtro do posto Gestão: agora lista exclusivamente cargos de liderança (Encarregado, Supervisor e Gerente).",
      "A Escala do Dia agora começa limpa (sem preenchimento automático) e mostra o posto mensal/padrão como Sugestão em 1 clique (ou botão Aplicar sugestões), liberando todos os colaboradores disponíveis para qualquer turno.",
      "Ausências organizadas em Atestado, DSR, Férias e Outras na Escala do Dia, novo botão + Ausência direto na escala e nova visão geral de Ausências na aba Equipe.",
    ],
  },
  {
    versao: "2.0.0",
    data: "27/12/2026",
    itens: [
      "Banco de dados em nuvem com Cloudflare D1 e login obrigatório por usuário e senha (sem necessidade de e-mail), mantendo zero chaves ou tokens expostos no código ou navegador.",
      "Contas individuais gerenciadas pelo Administrador (criar gestor com senha provisória, exigir troca no 1º acesso, ativar/desativar derrubando sessões imediatamente e excluir contas).",
      "Segurança de produção: senhas com PBKDF2-SHA256 (100.000 iterações + salt aleatório), sessões em cookie HttpOnly SameSite=Strict, anti-CSRF (Origin), rate-limit contra força bruta e controle de concorrência otimista.",
      "Sincronização automática entre computador da gestão e celular, com migração em 1 clique da equipe já salva localmente.",
    ],
  },
  {
    versao: "1.11.0",
    data: "27/12/2026",
    itens: [
      "Posto Gestão movido para o 1º lugar da escala (antes de CFTV), obrigatório na Abertura e no Fechamento e restrito exclusivamente a cargos de liderança (Encarregado, Supervisor e Gerente).",
      "Aviso positivo de turno quando todos os postos essenciais estão cobertos (Escala completa ou quantidade restante sem posto).",
      "Postos opcionais livres recolhidos em uma seção discreta Postos opcionais livres (N), deixando a tela limpa e focada nos postos ocupados e essenciais.",
      "Visão Semana redesenhada em lista vertical única de Segunda a Domingo (elimina confusão de colunas lado a lado) com leitura direta de disponíveis, auxiliares, gestores e turnos.",
      "Clicar em qualquer aba do menu agora fecha modais/menus abertos, limpa filtros temporários e retorna ao início da aba sem perder nenhum dado salvo.",
    ],
  },
  {
    versao: "1.10.0",
    data: "27/12/2026",
    itens: [
      "Visual totalmente simplificado com base neutra e limpa (sem excesso de cores e sem cards dentro de cards), deixando a cor reservada para alertas reais, gestão e ações principais.",
      "Alerta automático de cobertura para os 6 postos essenciais que não podem ficar vagos: CFTV, P1, P4, P5, P7 e Self Checkout (destaque vermelho na linha e aviso no topo do turno).",
      "Formatação dos postos ajustada para manter nomes longos como Móvel 1 Não Construção em uma única linha.",
      "Ordem dos postos corrigida: Móvel 1 Não Construção agora aparece antes de Móvel 2 Construção.",
    ],
  },
  {
    versao: "1.9.0",
    data: "27/12/2026",
    itens: [
      "Escala do Dia redesenhada para montar por posto: cada posto (CFTV, P1 a P8, Móveis, Self Checkout e Gestão) exibe quem está alocado e permite clicar para escolher pessoas em um modal corporativo.",
      "No posto CFTV, apenas colaboradores habilitados aparecem por padrão, com opção de exceção/treinamento para alocar outra pessoa e registrar a observação Em treinamento.",
      "Visual mais limpo: badges curtas Nível 1 e Nível 2 com cores suaves e próximas, remoção do selo Ajustado, identificação colorida para cada grupo (D1 a D4, HP1, HP2, I1, X, Y e Z) e grupos em DSR exibidos ao lado de Folga / Ausentes.",
      "Rótulo do turno corrigido para Intermédio em todo o aplicativo.",
      "Visão Semana exibe o total de disponíveis junto com as pílulas Auxiliares e Gestores.",
      "Aba Equipe separada por cargo (Gerente, Supervisor, Encarregado, Prevenção Nível 2 e Prevenção Nível 1).",
      "Todos os menus de seleção, calendário de data e seletor de mês agora são 100% customizados e estilizados no padrão corporativo do app (clicáveis em toda a área).",
    ],
  },
  {
    versao: "1.8.0",
    data: "27/12/2026",
    itens: [
      "Contagem de disponíveis agora separa Operação de Gestão nos indicadores do topo, nos filtros de turno, nos blocos da Escala do Dia, na visão Semana e no texto do WhatsApp.",
      "Cores distintas para cada cargo (Prevenção Nível 1, Prevenção Nível 2, Encarregado, Supervisor e Gerente) e para cada posto (CFTV, P1 a P8, Móveis, Self Checkout e Gestão), nos temas claro e escuro.",
      "Filtro de cargo da Escala do Dia ganhou atalhos Somente Operação e Somente Gestão.",
    ],
  },
  {
    versao: "1.7.0",
    data: "27/12/2026",
    itens: [
      "Escala do Dia e texto do WhatsApp ordenados por posto: CFTV, P1 a P8, Móvel Geral, Móvel Construção, Móvel Não Construção, Móvel Cinefoto, Self Checkout e Gestão.",
      "Novo posto Gestão adicionado à lista padrão para Encarregado, Supervisor e Gerente (com ajuste livre para qualquer posto operacional quando necessário).",
      "Nova marcação opcional Habilitado para CFTV no cadastro do colaborador, facilitando identificar quem pode cobrir o CFTV.",
      "Novos filtros na aba Equipe por perfil (Todos, Auxiliares e Gestão) e por horário padrão (Abertura, Intermediário, Fechamento ou Sem horário definido).",
    ],
  },
  {
    versao: "1.6.0",
    data: "27/12/2026",
    itens: [
      "Horário de Abertura corrigido para 07:45 às 17:39 em todos os dias e folga da escala exibida como DSR.",
      "Aba Equipe redesenhada com foco em simplicidade para gestores: linhas limpas com apenas Ausências e Editar, e modais centralizados para cadastrar colaborador, registrar ausências (Atestado, Férias, Outras e Troca) e importar planilha.",
      "Todos os campos de data, mês e seleção padronizados com componentes estilizados próprios.",
    ],
  },
  {
    versao: "1.5.0",
    data: "27/12/2026",
    itens: [
      "Adicionados os grupos X, Y e Z exclusivos para a Gestão (Encarregado, Supervisor e Gerente), separados dos 7 grupos da Operação (D1 a D4, HP1, HP2 e I1).",
      "Turno padrão agora inicia como Não selecionado para escolha manual pelo supervisor, com rótulo Intermediário (09:00 às 18:54), Abertura (07:45 às 17:39) e Fechamento (11:00 às 20:54).",
      "Escala diária e texto do WhatsApp simplificados com primeiro e segundo nome e menos ruído visual.",
      "Corrigido o importador para nunca preencher o setor Prevenção de Perdas no campo de posto.",
    ],
  },
  {
    versao: "1.4.0",
    data: "27/12/2026",
    itens: [
      "Adicionado tipo Atestado nas ausências e atalhos diretos na aba Equipe para cadastrar Atestado, Férias e Outras ausências.",
      "Cargos renomeados para Prevenção Nível 1, Prevenção Nível 2, Encarregado, Supervisor e Gerente.",
    ],
  },
  {
    versao: "1.3.0",
    data: "27/12/2026",
    itens: [
      "Novo visual Painel Corporativo Claro como padrão (azul cobalto + superfícies brancas), com tema escuro e automático opcionais.",
      "Seletores redesenhados (pílula de data com calendário e listas suspensas estilizadas).",
      "12 postos oficiais da Prevenção de Perdas pré-cadastrados (CFTV, P1, P4, P5, P6, P7, P8, Móvel Geral, Móvel 1 Não Construção, Móvel 2 Construção, Móvel 3 Cinefoto e Self Checkout) com edição livre.",
      "Nomenclatura ajustada para Auxiliar Nível 1 e Auxiliar Nível 2, remoção dos rótulos Masc/Fem da interface e créditos para Elton Marques.",
    ],
  },
  {
    versao: "1.2.0",
    data: "27/12/2026",
    itens: [
      "Nova identidade visual Console Operacional (azul-petróleo escuro + acento âmbar, tema claro de alto contraste, menu lateral no computador e barra própria no celular).",
      "Aba Dia em duas colunas no computador (Disponíveis ao lado de Folga / Ausentes) com linhas compactas para cruzamento rápido com planilhas.",
      "Importação em lote de colaboradores colando direto do Excel ou carregando arquivo CSV/TXT, com prévia antes de aplicar.",
      "Modo Edição rápida na aba Equipe para ajustar grupo, cargo ou turno em um clique, além de exclusão permanente de colaborador com confirmação.",
      "Suporte a turno e posto mensais por colaborador (AAAA-MM) para quem alterna mensalmente.",
    ],
  },
  {
    versao: "1.1.0",
    data: "26/12/2026",
    itens: [
      "Adicionados campos de matrícula (opcional) e cargo de Prevenção de Perdas (Auxiliar Nível 1, Auxiliar Nível 2, Encarregado, Supervisor e Gerente), com busca por matrícula e filtro por cargo.",
      "Tela Dia mais limpa e direta para consultar quem está disponível e quem está de folga, com controles de ajuste pontual recolhidos no botão Ajustar.",
      "Campo de posto renomeado para Posto mensal (opcional) e lista de postos recolhida em Configurações para uso futuro.",
    ],
  },
  {
    versao: "1.0.0",
    data: "26/12/2026",
    itens: [
      "Lançamento inicial do Escala Builder para gestão diária da equipe de Prevenção de Perdas.",
      "Separação automática entre Disponíveis, Indisponíveis / Ausentes e Escala não confirmada (respeitando o limite até 03/01/2027 para D2, D3, HP2 e I1).",
      "Aba Dia com filtros por turno e categoria, ajustes pontuais de turno/posto/observação e texto formatado para WhatsApp.",
      "Aba Semana (segunda a domingo) com quantitativo por turno, destaque de domingos/feriados e alerta configurável de equipe reduzida.",
      "Aba Equipe com cadastro local, desativação preservando histórico e exceções, períodos consecutivos e troca de folga atômica por colaborador.",
      "Tema escuro, claro e automático, postos opcionais e backup JSON atômico com prévia.",
    ],
  },
]);

function criarIconeTemaAnimado() {
  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "tema-icone-svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "20");
  svg.setAttribute("height", "20");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  const grupoSol = document.createElementNS(svgNS, "g");
  grupoSol.setAttribute("class", "tema-icone-sol");
  const solCentro = document.createElementNS(svgNS, "circle");
  solCentro.setAttribute("cx", "12");
  solCentro.setAttribute("cy", "12");
  solCentro.setAttribute("r", "4");
  const solRaios = document.createElementNS(svgNS, "path");
  solRaios.setAttribute(
    "d",
    "M12 2.5v2.2M12 19.3v2.2M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2.5 12h2.2M19.3 12h2.2M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56",
  );
  grupoSol.append(solCentro, solRaios);

  const lua = document.createElementNS(svgNS, "path");
  lua.setAttribute("class", "tema-icone-lua");
  lua.setAttribute("d", "M20.2 14.2A8.5 8.5 0 0 1 9.8 3.8a8.5 8.5 0 1 0 10.4 10.4Z");

  svg.append(grupoSol, lua);
  return criarEl(
    "span",
    { className: "tema-icone-indicador", attrs: { "aria-hidden": "true" } },
    [svg],
  );
}

function descreverCicloGrupo(grupo) {
  if (!grupo || !Array.isArray(grupo.escalas) || grupo.escalas.length === 0) return null;
  const escala = grupo.escalas[grupo.escalas.length - 1];
  return {
    totalSemanas: escala.semanas.length,
    vigenteAte: escala.vigenteAte || null,
    semanas: escala.semanas.map((diasFolga, idx) => ({
      numero: idx + 1,
      folgas:
        diasFolga.length > 0
          ? diasFolga.map((d) => NOMES_DIAS_SEMANA_CURTOS[d - 1]).join(", ")
          : "Sem folga",
    })),
  };
}

export function renderConfig(container, contexto) {
  const {
    gruposConfig,
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    versaoApp,
    estadoConfig,
    usuario = null,
    nuvem = null,
    temaAtual = "claro",
    podeInstalarPWA = false,
    appInstalado = false,
    emModoStandalone = false,
    onAtualizarEstadoConfig,
    onAlterarTema,
    onAdicionarPosto,
    onRemoverPosto,
    onRestaurarPostosPadrao,
    onDefinirMinimoEquipe,
    onImportarBackup,
    onApagarDados,
    onInstalarPWA = null,
    onSincronizarAgora = null,
    onTrocarMinhaSenha = null,
    onSairConta = null,
    onCarregarUsuarios = null,
    onCriarUsuario = null,
    onAtualizarUsuario = null,
    onExcluirUsuario = null,
  } = contexto;

  container.replaceChildren();

  if (estadoConfig.mensagem) {
    container.append(
      criarEl(
        "div",
        {
          className:
            estadoConfig.tipoMensagem === "erro"
              ? "feedback-inline erro"
              : estadoConfig.tipoMensagem === "aviso"
                ? "feedback-inline aviso"
                : "feedback-inline sucesso",
          attrs: { role: "status", "aria-live": "polite" },
        },
        [criarEl("span", { text: estadoConfig.mensagem })],
      ),
    );
  }

  // 0. Minha conta e sincronização na nuvem
  let cardConta = null;
  let cardAdminUsuarios = null;
  if (usuario) {
    const ehAdmin = usuario.papel === "admin";
    const statusTxt = nuvem
      ? nuvem.status === "salvando"
        ? "Salvando na nuvem..."
        : nuvem.status === "offline"
          ? "Sem conexão (cache local ativo)"
          : nuvem.versao > 0
            ? `Sincronizado · v${nuvem.versao}${nuvem.atualizadoPor ? ` · por ${nuvem.atualizadoPor}` : ""}`
            : "Conectado · aguardando primeiro envio"
      : "Conectado";

    const btnSync = criarEl("button", {
      className: "btn btn-secundario btn-compacto",
      text: "Sincronizar agora",
      attrs: { type: "button" },
    });
    btnSync.addEventListener("click", () => {
      if (typeof onSincronizarAgora === "function") onSincronizarAgora();
    });

    const btnSair = criarEl("button", {
      className: "btn btn-perigo btn-compacto",
      text: "Sair da conta",
      attrs: { type: "button" },
    });
    btnSair.addEventListener("click", () => {
      if (typeof onSairConta === "function") onSairConta();
    });

    const inputSenhaAtual = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "cfg-senha-atual",
        type: "password",
        autocomplete: "current-password",
        placeholder: "Senha atual",
        required: "",
      },
    });
    const inputNovaSenha = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "cfg-senha-nova",
        type: "password",
        minlength: "8",
        maxlength: "128",
        autocomplete: "new-password",
        placeholder: "Nova senha (mínimo 8 caracteres)",
        required: "",
      },
    });
    const inputConfSenha = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "cfg-senha-conf",
        type: "password",
        minlength: "8",
        maxlength: "128",
        autocomplete: "new-password",
        placeholder: "Confirmar nova senha",
        required: "",
      },
    });

    const formTrocarSenha = criarEl("form", { className: "formulario bloco-espacado" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Senha atual", attrs: { for: "cfg-senha-atual" } }),
        inputSenhaAtual,
      ]),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", { className: "campo-rotulo", text: "Nova senha", attrs: { for: "cfg-senha-nova" } }),
          inputNovaSenha,
        ]),
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", { className: "campo-rotulo", text: "Confirmar", attrs: { for: "cfg-senha-conf" } }),
          inputConfSenha,
        ]),
      ]),
      criarEl("div", { className: "acoes-linha" }, [
        criarEl("button", {
          className: "btn btn-primario btn-compacto",
          text: "Salvar nova senha",
          attrs: { type: "submit" },
        }),
      ]),
    ]);
    formTrocarSenha.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (typeof onTrocarMinhaSenha === "function") {
        onTrocarMinhaSenha({
          senhaAtual: inputSenhaAtual.value,
          novaSenha: inputNovaSenha.value,
          confirmarSenha: inputConfSenha.value,
        });
      }
    });

    cardConta = criarEl("section", { className: "card" }, [
      criarEl("div", { className: "secao-cabecalho" }, [
        criarEl("div", {}, [
          criarEl("h2", { className: "titulo-secao", text: "Minha conta e nuvem" }),
          criarEl("p", {
            className: "campo-ajuda",
            text: `${usuario.nomeExibicao} (@${usuario.username}) · ${ehAdmin ? "Administrador" : "Gestor"}`,
          }),
        ]),
        criarEl("div", { className: "acoes-linha" }, [btnSync, btnSair]),
      ]),
      criarEl("p", { className: "texto-suave", text: statusTxt }),
      criarEl("details", { className: "acordeao-legal" }, [
        criarEl("summary", { className: "acordeao-titulo", text: "Alterar minha senha" }),
        formTrocarSenha,
      ]),
    ]);

    if (ehAdmin) {
      const listaUsuarios = Array.isArray(estadoConfig.usuarios) ? estadoConfig.usuarios : null;

      const inputNovoNome = criarEl("input", {
        className: "campo-input",
        attrs: {
          id: "cfg-usr-nome",
          type: "text",
          maxlength: "60",
          placeholder: "Ex.: Supervisor João",
          required: "",
        },
      });
      const inputNovoUser = criarEl("input", {
        className: "campo-input",
        attrs: {
          id: "cfg-usr-login",
          type: "text",
          maxlength: "32",
          placeholder: "Ex.: joao.pp",
          required: "",
        },
      });
      const inputNovaSenhaTemp = criarEl("input", {
        className: "campo-input",
        attrs: {
          id: "cfg-usr-senha",
          type: "password",
          minlength: "8",
          maxlength: "128",
          autocomplete: "new-password",
          placeholder: "Senha provisória (mín. 8 caracteres)",
          required: "",
        },
      });
      const dropPapel = criarDropdownCorporativo({
        id: "cfg-usr-papel",
        ariaLabel: "Perfil de acesso",
        larguraTotal: true,
        value: "gestor",
        opcoes: [
          { valor: "gestor", rotulo: "Gestor (edita escala e equipe)" },
          { valor: "admin", rotulo: "Administrador (gerencia contas e dados)" },
        ],
      });

      const formNovoUsuario = criarEl("form", { className: "formulario bloco-espacado" }, [
        criarEl("div", { className: "grade-duas-colunas" }, [
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", { className: "campo-rotulo", text: "Nome de exibição", attrs: { for: "cfg-usr-nome" } }),
            inputNovoNome,
          ]),
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", { className: "campo-rotulo", text: "Usuário de login", attrs: { for: "cfg-usr-login" } }),
            inputNovoUser,
          ]),
        ]),
        criarEl("div", { className: "grade-duas-colunas" }, [
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", { className: "campo-rotulo", text: "Perfil", attrs: { for: "cfg-usr-papel" } }),
            dropPapel.wrap,
          ]),
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", { className: "campo-rotulo", text: "Senha provisória", attrs: { for: "cfg-usr-senha" } }),
            inputNovaSenhaTemp,
          ]),
        ]),
        criarEl("p", {
          className: "campo-ajuda",
          text: "O novo usuário será obrigado a definir uma senha pessoal no primeiro acesso.",
        }),
        criarEl("div", { className: "acoes-linha" }, [
          criarEl("button", {
            className: "btn btn-primario btn-compacto",
            text: "Criar acesso",
            attrs: { type: "submit" },
          }),
        ]),
      ]);
      formNovoUsuario.addEventListener("submit", (evento) => {
        evento.preventDefault();
        if (typeof onCriarUsuario === "function") {
          onCriarUsuario({
            nomeExibicao: inputNovoNome.value,
            username: inputNovoUser.value,
            papel: dropPapel.value,
            senhaTemporaria: inputNovaSenhaTemp.value,
          });
        }
      });

      const btnRecarregarUsr = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Atualizar lista",
        attrs: { type: "button" },
      });
      btnRecarregarUsr.addEventListener("click", () => {
        if (typeof onCarregarUsuarios === "function") onCarregarUsuarios();
      });

      const corpoListaUsr =
        listaUsuarios === null
          ? criarEl("p", { className: "campo-ajuda", text: "Carregando contas cadastradas..." })
          : criarEl(
              "ul",
              { className: "lista-linhas" },
              listaUsuarios.map((u) => {
                const ehProprio = u.id === usuario.id;
                const redefinindo = estadoConfig.redefinindoSenhaUsuarioId === u.id;
                const confirmandoDel = estadoConfig.confirmandoExclusaoUsuarioId === u.id;

                const meta = [
                  `@${u.username}`,
                  u.papel === "admin" ? "Administrador" : "Gestor",
                  u.ativo ? "Ativo" : "Desativado",
                ];
                if (u.trocarSenhaObrigatorio) meta.push("Troca de senha pendente");

                const acoes = [];
                if (!ehProprio) {
                  const btnAtivo = criarEl("button", {
                    className: "btn btn-secundario btn-compacto",
                    text: u.ativo ? "Desativar" : "Reativar",
                    attrs: { type: "button" },
                  });
                  btnAtivo.addEventListener("click", () => {
                    if (typeof onAtualizarUsuario === "function") {
                      onAtualizarUsuario(u.id, { ativo: !u.ativo });
                    }
                  });
                  acoes.push(btnAtivo);

                  const btnRedef = criarEl("button", {
                    className: "btn btn-secundario btn-compacto",
                    text: redefinindo ? "Fechar" : "Redefinir senha",
                    attrs: { type: "button" },
                  });
                  btnRedef.addEventListener("click", () => {
                    onAtualizarEstadoConfig({
                      redefinindoSenhaUsuarioId: redefinindo ? null : u.id,
                      confirmandoExclusaoUsuarioId: null,
                    });
                  });
                  acoes.push(btnRedef);

                  const btnDel = criarEl("button", {
                    className: "btn btn-perigo btn-compacto",
                    text: "Excluir",
                    attrs: { type: "button" },
                  });
                  btnDel.addEventListener("click", () => {
                    onAtualizarEstadoConfig({
                      confirmandoExclusaoUsuarioId: u.id,
                      redefinindoSenhaUsuarioId: null,
                    });
                  });
                  acoes.push(btnDel);
                }

                let blocoExtra = null;
                if (redefinindo) {
                  const inputReset = criarEl("input", {
                    className: "campo-input campo-compacto",
                    attrs: {
                      type: "password",
                      minlength: "8",
                      maxlength: "128",
                      autocomplete: "new-password",
                      placeholder: "Nova senha provisória (mín. 8 chars)",
                      required: "",
                    },
                  });
                  const formReset = criarEl("form", { className: "linha-form-inline bloco-espacado" }, [
                    inputReset,
                    criarEl("button", {
                      className: "btn btn-primario btn-compacto",
                      text: "Aplicar",
                      attrs: { type: "submit" },
                    }),
                  ]);
                  formReset.addEventListener("submit", (evento) => {
                    evento.preventDefault();
                    if (typeof onAtualizarUsuario === "function") {
                      onAtualizarUsuario(u.id, { novaSenhaTemporaria: inputReset.value });
                    }
                  });
                  blocoExtra = formReset;
                } else if (confirmandoDel) {
                  const btnConf = criarEl("button", {
                    className: "btn btn-perigo btn-compacto",
                    text: "Confirmar exclusão",
                    attrs: { type: "button" },
                  });
                  btnConf.addEventListener("click", () => {
                    if (typeof onExcluirUsuario === "function") onExcluirUsuario(u.id);
                  });
                  const btnCanc = criarEl("button", {
                    className: "btn btn-secundario btn-compacto",
                    text: "Cancelar",
                    attrs: { type: "button" },
                  });
                  btnCanc.addEventListener("click", () => {
                    onAtualizarEstadoConfig({ confirmandoExclusaoUsuarioId: null });
                  });
                  blocoExtra = criarEl("div", { className: "caixa-confirmacao perigo bloco-espacado" }, [
                    criarEl("p", {
                      className: "caixa-confirmacao-texto",
                      text: `Excluir permanentemente o acesso de ${u.nomeExibicao} (@${u.username})?`,
                    }),
                    criarEl("div", { className: "acoes-linha" }, [btnCanc, btnConf]),
                  ]);
                }

                return criarEl("li", { className: u.ativo ? "colab-linha" : "colab-linha inativo" }, [
                  criarEl("div", { className: "colab-topo" }, [
                    criarEl("div", { className: "alocacao-resumo-pessoa" }, [
                      criarEl("strong", {
                        className: "alocacao-nome",
                        text: ehProprio ? `${u.nomeExibicao} (você)` : u.nomeExibicao,
                      }),
                      criarEl("p", { className: "colab-meta", text: meta.join(" · ") }),
                    ]),
                    acoes.length > 0
                      ? criarEl("div", { className: "acoes-linha" }, acoes)
                      : null,
                  ]),
                  blocoExtra,
                ]);
              }),
            );

      cardAdminUsuarios = criarEl("section", { className: "card" }, [
        criarEl("div", { className: "secao-cabecalho" }, [
          criarEl("h2", { className: "titulo-secao", text: "Contas da Gestão (Admin)" }),
          btnRecarregarUsr,
        ]),
        criarEl("p", {
          className: "texto-suave",
          text: "Crie acessos individuais para Encarregados, Supervisores e Gerentes sem precisar de e-mail. Ao desativar uma conta, todas as sessões dela são encerradas imediatamente.",
        }),
        corpoListaUsr,
        criarEl("details", { className: "acordeao-legal" }, [
          criarEl("summary", { className: "acordeao-titulo", text: "+ Novo usuário" }),
          formNovoUsuario,
        ]),
      ]);
    }
  }

  // 1. Aviso de ferramenta independente e não oficial
  const cardAvisoNaoOficial = criarEl(
    "section",
    {
      className: "card card-aviso-nao-oficial",
      attrs: { "aria-label": "Aviso de aplicativo independente" },
    },
    [
      criarEl("p", {
        className: "aviso-nao-oficial-titulo",
        text: "Ferramenta independente e não oficial",
      }),
      criarEl("p", {
        className: "aviso-nao-oficial-texto",
        text: "O Escala Builder não tem vínculo oficial com a empresa. Use como apoio para organização diária da equipe de Prevenção de Perdas e confirme sempre na escala oficial em caso de dúvida.",
      }),
    ],
  );

  // 2. Aparência (Claro padrão / Escuro / Automático)
  const opcoesTema = [
    { valor: "claro", rotulo: "Claro" },
    { valor: "escuro", rotulo: "Escuro" },
    { valor: "sistema", rotulo: "Automático" },
  ];

  const botoesTema = [];
  const alternadorTema = criarEl(
    "div",
    {
      className: "cal-alternador alternador-tres",
      attrs: { role: "group", "aria-label": "Tema da interface" },
    },
    opcoesTema.map((op) => {
      const btn = criarEl("button", {
        className: "cal-alternador-btn",
        text: op.rotulo,
        attrs: {
          type: "button",
          "aria-pressed": temaAtual === op.valor ? "true" : "false",
        },
      });
      btn.addEventListener("click", () => {
        for (const b of botoesTema) {
          b.el.setAttribute("aria-pressed", b.valor === op.valor ? "true" : "false");
        }
        if (typeof onAlterarTema === "function") {
          onAlterarTema(op.valor);
        }
      });
      botoesTema.push({ valor: op.valor, el: btn });
      return btn;
    }),
  );

  const cardAparencia = criarEl("section", { className: "card" }, [
    criarEl("div", { className: "aparencia-topo" }, [
      criarEl("h2", { className: "titulo-secao", text: "Aparência" }),
      criarIconeTemaAnimado(),
    ]),
    criarEl("p", {
      className: "texto-suave",
      text: "Escolha o tema claro corporativo (padrão), escuro ou automático conforme o sistema.",
    }),
    criarEl("div", { className: "acoes-linha" }, [alternadorTema]),
  ]);

  // 3. Postos opcionais e alerta da semana
  const postos = dadosLocais.configuracoes?.postos || [];
  const minimoAtual = dadosLocais.configuracoes?.minimoEquipeDia ?? null;

  const inputNovoPosto = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "cfg-novo-posto",
      type: "text",
      maxlength: String(MAX_POSTO_LENGTH),
      placeholder: "Ex.: Portaria, CFTV, Salão, Doca",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });

  const formPosto = criarEl("form", { className: "linha-form-inline" }, [
    inputNovoPosto,
    criarEl("button", {
      className: "btn btn-secundario",
      text: "Adicionar",
      attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
    }),
  ]);
  formPosto.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;
    const valor = inputNovoPosto.value.trim();
    if (!valor) return;
    onAdicionarPosto(valor);
  });

  const listaPostosEl =
    postos.length > 0
      ? criarEl(
          "div",
          { className: "lista-postos-tags" },
          postos.map((posto) => {
            const btnRem = criarEl("button", {
              className: "posto-tag-remover",
              text: "×",
              attrs: {
                type: "button",
                "aria-label": `Remover posto ${posto}`,
                disabled: dadosBloqueados ? "" : undefined,
              },
            });
            btnRem.addEventListener("click", () => {
              onRemoverPosto(posto);
            });
            return criarEl("span", { className: "posto-tag" }, [
              criarEl("span", { text: posto }),
              btnRem,
            ]);
          }),
        )
      : criarEl("p", {
          className: "campo-ajuda",
          text: "Nenhum posto cadastrado. Você pode adicionar sugestões aqui ou digitar livremente na alocação do dia.",
        });

  const inputMinimo = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "cfg-minimo-equipe",
      type: "number",
      min: "1",
      max: "200",
      step: "1",
      value: minimoAtual !== null ? String(minimoAtual) : "",
      placeholder: "Desativado (deixe em branco)",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });

  const formMinimo = criarEl("form", { className: "linha-form-inline" }, [
    inputMinimo,
    criarEl("button", {
      className: "btn btn-secundario",
      text: "Salvar",
      attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
    }),
  ]);
  formMinimo.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;
    const bruto = inputMinimo.value.trim();
    onDefinirMinimoEquipe(bruto === "" ? null : Number(bruto));
  });

  const cardOperacao = criarEl("section", { className: "card" }, [
    criarEl("h2", { className: "titulo-secao", text: "Alerta da semana e postos" }),
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", {
        className: "campo-rotulo",
        text: "Alerta de equipe reduzida na aba Semana (mínimo de disponíveis no dia)",
        attrs: { for: "cfg-minimo-equipe" },
      }),
      formMinimo,
      criarEl("p", {
        className: "campo-ajuda",
        text: "Quando preenchido, dias abertos com menos pessoas disponíveis que esse número ganham destaque na visão semanal.",
      }),
    ]),
    criarEl("details", { className: "acordeao-legal" }, [
      criarEl("summary", {
        className: "acordeao-titulo",
        text: `Postos da Prevenção de Perdas (${postos.length})`,
      }),
      criarEl("p", {
        className: "campo-ajuda bloco-espacado",
        text: "Os postos principais (incluindo Gestão) já vêm cadastrados. Adicione novos postos ou remova conforme a necessidade da loja.",
      }),
      criarEl("div", { className: "campo-grupo bloco-espacado" }, [
        formPosto,
        listaPostosEl,
        dadosLocais.configuracoes?.postosPersonalizados && typeof onRestaurarPostosPadrao === "function"
          ? criarEl("div", { className: "acoes-linha bloco-espacado" }, [
              (() => {
                const btnRest = criarEl("button", {
                  className: "btn btn-secundario btn-compacto",
                  text: "Restaurar postos padrão",
                  attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
                });
                btnRest.addEventListener("click", () => onRestaurarPostosPadrao());
                return btnRest;
              })(),
            ])
          : null,
      ]),
    ]),
  ]);

  // 4. Referência dos 7 grupos de Prevenção de Perdas
  const grupos = Array.isArray(gruposConfig?.grupos) ? gruposConfig.grupos : [];
  const listaGruposRef = criarEl(
    "div",
    { className: "lista-grupos-ref" },
    grupos.map((g) => {
      const ciclo = descreverCicloGrupo(g);
      return criarEl("div", { className: "grupo-ref-item" }, [
        criarEl("div", { className: "grupo-ref-topo" }, [
          criarEl("div", { className: "alocacao-identidade" }, [
            criarEl("strong", { text: `Grupo ${g.nome}` }),
            criarEl("span", {
              className: g.perfil === "gestao" ? "pill-cargo pill-cargo-lider" : "pill-cargo",
              text: g.perfil === "gestao" ? "Gestão" : "Operação",
            }),
          ]),
          criarEl("span", {
            className: ciclo?.vigenteAte ? "pill-parcial" : "pill-completo",
            text: ciclo?.vigenteAte
              ? `Parcial até ${formatarDataBR(ciclo.vigenteAte)}`
              : `Ciclo de ${ciclo?.totalSemanas || 4} semanas`,
          }),
        ]),
        ciclo
          ? criarEl(
              "ul",
              { className: "lista-ciclo" },
              ciclo.semanas.map((s) =>
                criarEl("li", { className: "ciclo-item" }, [
                  criarEl("span", { className: "ciclo-semana", text: `Semana ${s.numero}` }),
                  criarEl("span", { className: "ciclo-folgas", text: s.folgas }),
                ]),
              ),
            )
          : null,
      ]);
    }),
  );

  const cardGruposRef = criarEl("section", { className: "card" }, [
    criarEl("h2", { className: "titulo-secao", text: "Grupos de Prevenção de Perdas" }),
    criarEl("p", {
      className: "texto-suave",
      text: "Operação (7 grupos): D1, D4 e HP1 completos (4 semanas); D2, D3, HP2 e I1 parciais até 03/01/2027. Gestão (3 grupos): X, Y e Z (ciclo de 3 semanas).",
    }),
    criarEl("details", { className: "acordeao-legal" }, [
      criarEl("summary", { className: "acordeao-titulo", text: "Ver ciclos dos 10 grupos" }),
      listaGruposRef,
    ]),
  ]);

  // 5. Backup JSON (Exportar e Importar com prévia atômica)
  const btnExportar = criarEl("button", {
    className: "btn btn-secundario",
    text: "Exportar backup (.json)",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnExportar.addEventListener("click", () => {
    try {
      const conteudo = exportarBackupJSON(dadosLocais);
      const blob = new Blob([conteudo], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `escala-builder-backup-${dataHojeISO}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      onAtualizarEstadoConfig({
        mensagem: "Backup JSON exportado com sucesso.",
        tipoMensagem: "sucesso",
      });
    } catch (erro) {
      onAtualizarEstadoConfig({
        mensagem: erro instanceof Error ? erro.message : "Não foi possível exportar o backup.",
        tipoMensagem: "erro",
      });
    }
  });

  const inputArquivo = criarEl("input", {
    className: "sr-only",
    attrs: { id: "cfg-importar-arquivo", type: "file", accept: "application/json,.json" },
  });
  inputArquivo.addEventListener("change", async () => {
    const arquivo = inputArquivo.files && inputArquivo.files[0];
    if (!arquivo) return;
    try {
      const texto = await arquivo.text();
      inputArquivo.value = "";
      const gruposIds = grupos.map((g) => g.id);
      const analise = analisarBackupJSON(texto, gruposIds);
      if (!analise.ok) {
        onAtualizarEstadoConfig({
          backupPendente: null,
          mensagem: `Backup rejeitado: ${analise.erro}`,
          tipoMensagem: "erro",
        });
        return;
      }
      onAtualizarEstadoConfig({
        backupPendente: {
          textoJSON: texto,
          nomeArquivo: arquivo.name,
          previa: analise.previa,
        },
        mensagem: null,
      });
    } catch {
      inputArquivo.value = "";
      onAtualizarEstadoConfig({
        backupPendente: null,
        mensagem: "Não foi possível ler o arquivo selecionado.",
        tipoMensagem: "erro",
      });
    }
  });

  const labelImportar = criarEl(
    "label",
    { className: "btn btn-secundario", attrs: { for: "cfg-importar-arquivo", tabindex: "0" } },
    [criarEl("span", { text: "Importar backup (.json)" })],
  );
  labelImportar.addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      inputArquivo.click();
    }
  });

  const filhosBackup = [
    criarEl("h2", { className: "titulo-secao", text: "Backup JSON" }),
    criarEl("p", {
      className: "texto-suave",
      text: "Exporte sua equipe, exceções, postos e escalas diárias em um arquivo local ou restaure um backup salvo anteriormente.",
    }),
    criarEl("div", { className: "acoes-linha" }, [btnExportar, labelImportar, inputArquivo]),
  ];

  if (estadoConfig.backupPendente) {
    const { nomeArquivo, previa, textoJSON } = estadoConfig.backupPendente;
    const btnConfirmarImport = criarEl("button", {
      className: "btn btn-primario",
      text: "Confirmar importação",
      attrs: { type: "button" },
    });
    btnConfirmarImport.addEventListener("click", () => {
      onImportarBackup(textoJSON);
    });

    const btnCancelarImport = criarEl("button", {
      className: "btn btn-secundario",
      text: "Cancelar",
      attrs: { type: "button" },
    });
    btnCancelarImport.addEventListener("click", () => {
      onAtualizarEstadoConfig({ backupPendente: null });
    });

    const resumoPrevia =
      `Prévia de "${nomeArquivo}": ${previa.colaboradoresAtivos} colaborador(es) ativo(s)` +
      (previa.colaboradoresInativos > 0 ? ` e ${previa.colaboradoresInativos} inativo(s)` : "") +
      `, ${previa.totalExcecoes} exceção(ões), ${previa.totalDiasEscala} dia(s) com ajustes e ${previa.totalPostos} posto(s). Importar substituirá os dados locais atuais.`;

    filhosBackup.push(
      criarEl(
        "div",
        { className: "caixa-confirmacao", attrs: { role: "region", "aria-label": "Prévia do backup" } },
        [
          criarEl("p", { className: "caixa-confirmacao-texto", text: resumoPrevia }),
          criarEl("div", { className: "acoes-linha" }, [btnCancelarImport, btnConfirmarImport]),
        ],
      ),
    );
  }

  const cardBackup = criarEl("section", { className: "card" }, filhosBackup);

  // 6. Instalar aplicativo
  const filhosInstalar = [
    criarEl("h2", { className: "titulo-secao", text: "Instalar aplicativo" }),
  ];
  if (emModoStandalone) {
    filhosInstalar.push(
      criarEl("p", {
        className: "texto-suave",
        text: "O Escala Builder já está instalado neste aparelho e pronto para uso offline.",
      }),
    );
  } else if (podeInstalarPWA && typeof onInstalarPWA === "function") {
    const btnInstalar = criarEl("button", {
      className: "btn btn-primario",
      text: "Instalar app",
      attrs: { type: "button" },
    });
    btnInstalar.addEventListener("click", onInstalarPWA);
    filhosInstalar.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Instale na tela inicial do aparelho para abrir rápido mesmo sem internet.",
      }),
      criarEl("div", { className: "acoes-linha" }, [btnInstalar]),
    );
  } else if (appInstalado) {
    filhosInstalar.push(
      criarEl("p", {
        className: "texto-suave",
        text: "O Escala Builder já está instalado neste aparelho. Abra direto pela tela inicial.",
      }),
    );
  } else {
    filhosInstalar.push(
      criarEl("p", {
        className: "texto-suave",
        text: 'Android (Chrome): toque no menu do navegador e escolha "Instalar app" ou "Adicionar à tela inicial".',
      }),
      criarEl("p", {
        className: "texto-suave",
        text: 'iPhone (Safari): toque em Compartilhar e depois em "Adicionar à Tela de Início".',
      }),
    );
  }
  const cardInstalar = criarEl("section", { className: "card" }, filhosInstalar);

  // 7. Apagar todos os dados (nuvem + cache local, apenas Admin quando autenticado)
  const podeApagarTudo = !usuario || usuario.papel === "admin";
  const filhosApagar = [
    criarEl("h2", {
      className: "titulo-secao",
      text: usuario ? "Apagar todos os dados da nuvem" : "Apagar todos os dados locais",
    }),
    criarEl("p", {
      className: "texto-suave",
      text: usuario
        ? "Remove permanentemente a equipe cadastrada, exceções, trocas, postos e escalas diárias da nuvem e deste aparelho (mantendo as contas de acesso)."
        : "Remove permanentemente a equipe cadastrada, exceções, trocas, postos e escalas diárias salvas neste navegador.",
    }),
  ];

  if (!podeApagarTudo) {
    filhosApagar.push(
      criarEl("p", {
        className: "campo-ajuda",
        text: "Apenas contas com perfil Administrador podem apagar todos os dados na nuvem.",
      }),
    );
  } else if (estadoConfig.confirmandoLimpeza) {
    const btnConfirmarLimpeza = criarEl("button", {
      className: "btn btn-perigo",
      text: "Sim, apagar tudo",
      attrs: { type: "button" },
    });
    btnConfirmarLimpeza.addEventListener("click", () => {
      onApagarDados();
    });

    const btnCancelarLimpeza = criarEl("button", {
      className: "btn btn-secundario",
      text: "Cancelar",
      attrs: { type: "button" },
    });
    btnCancelarLimpeza.addEventListener("click", () => {
      onAtualizarEstadoConfig({ confirmandoLimpeza: false });
    });

    filhosApagar.push(
      criarEl("div", { className: "caixa-confirmacao", attrs: { role: "alert" } }, [
        criarEl("p", {
          className: "caixa-confirmacao-texto",
          text: "Esta ação não pode ser desfeita. Faça um backup JSON antes se quiser preservar o cadastro da equipe e o histórico.",
        }),
        criarEl("div", { className: "acoes-linha" }, [btnCancelarLimpeza, btnConfirmarLimpeza]),
      ]),
    );
  } else {
    const btnPedirLimpeza = criarEl("button", {
      className: "btn btn-perigo",
      text: usuario ? "Apagar todos os dados" : "Apagar dados locais",
      attrs: { type: "button" },
    });
    btnPedirLimpeza.addEventListener("click", () => {
      onAtualizarEstadoConfig({ confirmandoLimpeza: true, mensagem: null });
    });
    filhosApagar.push(criarEl("div", { className: "acoes-linha" }, [btnPedirLimpeza]));
  }

  const cardApagar = criarEl("section", { className: "card" }, filhosApagar);

  // 8. Sobre, privacidade (LGPD) e histórico de versões
  const detalhesPrivacidade = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", { className: "acordeao-titulo", text: "Privacidade e LGPD" }),
    criarEl("ul", { className: "lista-legal" }, [
      criarEl("li", {
        text: "Os dados da equipe ficam armazenados em banco Cloudflare D1 protegido por login obrigatório individual, com senhas protegidas por PBKDF2-SHA256 e sessões em cookie HttpOnly SameSite=Strict.",
      }),
      criarEl("li", {
        text: "Nenhum nome real de colaborador, chave de API ou credencial faz parte do código-fonte ou do repositório.",
      }),
      criarEl("li", {
        text: "Boas práticas de LGPD: evite registrar CID, diagnósticos médicos, CPF ou documentos sensíveis nos campos de observação, e encerre a sessão ao sair de computadores compartilhados.",
      }),
      criarEl("li", {
        text: "Você pode exportar seus dados em backup JSON ou excluir tudo permanentemente a qualquer momento nesta tela.",
      }),
      criarEl("li", {
        text: "Responsável pelo aplicativo: Elton Marques. Canal de contato disponível em eltonmarques.com para dúvidas ou solicitações.",
      }),
    ]),
  ]);

  const detalhesNovidades = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", { className: "acordeao-titulo", text: "Histórico de versões" }),
    criarEl(
      "div",
      { className: "lista-changelog" },
      HISTORICO_VERSOES.map((entrada) =>
        criarEl("div", { className: "changelog-item" }, [
          criarEl("div", { className: "changelog-cabecalho" }, [
            criarEl("span", { className: "changelog-versao", text: `v${entrada.versao}` }),
            criarEl("span", { className: "changelog-data", text: entrada.data }),
          ]),
          criarEl(
            "ul",
            { className: "lista-legal" },
            entrada.itens.map((txt) => criarEl("li", { text: txt })),
          ),
        ]),
      ),
    ),
  ]);

  const cardSobre = criarEl("section", { className: "card" }, [
    criarEl("h2", { className: "titulo-secao", text: "Sobre e privacidade" }),
    criarEl("p", {
      className: "texto-suave",
      text: "Consulte os cuidados de privacidade (LGPD) e o histórico de versões do Escala Builder.",
    }),
    detalhesPrivacidade,
    detalhesNovidades,
    criarEl("div", { className: "bloco-creditos" }, [
      criarEl("p", { className: "campo-ajuda" }, [
        document.createTextNode(`Escala Builder · Versão ${versaoApp} · Desenvolvido por `),
        criarEl("a", {
          className: "link-discreto",
          text: "Elton Marques",
          attrs: {
            href: "https://eltonmarques.com",
            target: "_blank",
            rel: "noopener noreferrer",
          },
        }),
      ]),
    ]),
  ]);

  const cardsFinais = [
    cardConta,
    cardAdminUsuarios,
    cardAvisoNaoOficial,
    cardAparencia,
    cardOperacao,
    cardGruposRef,
    cardBackup,
    cardInstalar,
    cardApagar,
    cardSobre,
  ].filter(Boolean);

  container.append(...cardsFinais);
}
