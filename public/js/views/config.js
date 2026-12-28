/**
 * Tela de Configurações organizada por tópicos:
 * - Conta (minha conta, sincronização na nuvem, senha e gestão de acessos)
 * - Operação (alerta semanal, postos e referência dos grupos de PP)
 * - Aparência (tema claro/escuro/automático e instalação PWA)
 * - Dados (backup JSON com prévia e exclusão definitiva)
 * - Legal e Sobre (aviso não oficial, Política de Privacidade/LGPD, Termos de Uso e novidades)
 */

import {
  MAX_MISSAO_NOME_LENGTH,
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
    versao: "2.12.0",
    data: "28/12/2026",
    itens: [
      "Nova visão Matriz (Tabela) em Equipe -> Proficiência: visualize toda a equipe lado a lado em todos os postos com mapa de cores (★ Preferencial, ✓ Domina, T Treino, ✕ Não sabe), coluna fixa de nomes, linha de cobertura total por posto no rodapé e alteração em 1 clique direto na célula.",
      "Botão Exportar planilha (.csv) pronto para abrir direto no Microsoft Excel em português (com acentos preservados, níveis por posto e totais de cobertura).",
    ],
  },
  {
    versao: "2.11.0",
    data: "28/12/2026",
    itens: [
      "Novo bloco Auditorias e Missões na Escala do Dia (janela padrão 13:00 às 15:00): crie e reutilize nomes de missões/auditorias, escolha quem vai realizar e defina quem cobre cada posto durante a atividade (com alerta quando um posto essencial fica sem cobertura).",
      "Catálogo de Auditorias e Missões editável também em Configurações -> Operação e resumo automático incluído no texto para WhatsApp.",
      "Mensagem do WhatsApp otimizada: mostra o posto antes do nome, remove repetições em domingos/feriados, destaca a entrada das 07:00 sem repetir o QRF padrão e agrupa ausências de forma compacta.",
    ],
  },
  {
    versao: "2.10.0",
    data: "28/12/2026",
    itens: [
      "Nova visão Por colaborador em Equipe -> Proficiência: acompanhe o resumo geral de lacunas de treinamento da equipe (Falta treinar, Em treino, Não sabe e Completos) e toque em qualquer colaborador para ver e ajustar o nível dele em todos os postos de uma só vez.",
      "Na visão Por posto, tocar no nome de qualquer pessoa também abre diretamente o perfil completo de proficiência dela.",
    ],
  },
  {
    versao: "2.9.0",
    data: "28/12/2026",
    itens: [
      "Abertura 07:00 obrigatória todos os dias (inclusive domingos e feriados) para troca de turno dos vigilantes: seletor rápido na Abertura restrito a Prevenção Nível 2 ou Gestão, com horário 07:00 às 16:54, QRF 11:30 às 13:00, alerta de pendência e destaque automático no QRF e no texto para WhatsApp.",
      "Nomes dos colaboradores formatados com capitalização natural em português e sugestões da Escala do Dia ajustadas para caber em linha única sem ícone de estrela.",
      "Novo endereço oficial em gestorpp.eltonmarques.com.",
    ],
  },
  {
    versao: "2.8.0",
    data: "27/12/2026",
    itens: [
      "O aplicativo agora se chama Gestor PP, refletindo sua evolução para um painel completo de gestão da equipe de Prevenção de Perdas.",
      "Visual mais minimalista com ícones vetoriais (estrela limpa para postos preferenciais, relógio para QRF e menos texto repetitivo nas telas).",
    ],
  },
  {
    versao: "2.7.0",
    data: "27/12/2026",
    itens: [
      "Postos preferenciais (★ Pref.): marque os postos onde cada colaborador se sai melhor (como retaguarda P6, P7 e P8) para que as sugestões da Escala do Dia direcionem essa pessoa primeiro para lá.",
      "Equipe já cadastrada preenchida automaticamente como Domina em todos os postos operacionais exceto CFTV e Self Checkout, deixando novos colaboradores sem marcação inicial.",
      "Cores dos níveis de proficiência padronizadas em azul (★ Preferencial), verde (Domina), amarelo (Em treinamento) e vermelho (Não sabe).",
    ],
  },
  {
    versao: "2.6.0",
    data: "27/12/2026",
    itens: [
      "Proficiência em postos (Domina, Em treinamento e Não sabe): avalie rapidamente por posto na nova aba Proficiência dentro de Equipe ou individualmente no cadastro de cada colaborador.",
      "Sugestões inteligentes na Escala do Dia: quando o titular do posto está de folga ou ausente, o app sugere automaticamente quem domina aquele posto sem repetir pessoas e sem sugerir quem ainda não sabe ou está em treinamento.",
      "No modal de alocação de cada posto, quem domina aparece destacado no topo, quem está em treinamento fica identificado e quem ainda não sabe o posto fica recolhido ao final.",
      "Novo visual corporativo da tela de login com painel lateral e botão para mostrar ou ocultar a senha.",
    ],
  },
  {
    versao: "2.5.0",
    data: "27/12/2026",
    itens: [
      "Novo quadro QRF do dia na Escala do Dia mostrando todos os colaboradores alocados agrupados pelo horário de QRF, com ajuste rápido.",
      "Confirmação de segurança obrigatória antes de limpar a escala do dia, remover colaborador do posto, excluir ausências, remover definições mensais ou remover postos.",
    ],
  },
  {
    versao: "2.4.0",
    data: "27/12/2026",
    itens: [
      "Configurações reorganizadas em abas (Conta, Operação, Aparência, Dados e Legal e Sobre) para facilitar a navegação.",
      "Política de Privacidade (LGPD) e Termos de Uso atualizados para refletir o armazenamento em nuvem e boas práticas de proteção de dados.",
      "Histórico de novidades simplificado em linguagem direta para os gestores.",
    ],
  },
  {
    versao: "2.3.0",
    data: "27/12/2026",
    itens: [
      "Reforço livre em qualquer posto: clique no botão + do posto ocupado para alocar duas ou mais pessoas quando houver equipe sobrando.",
      "QRF atípico por colaborador direto na Escala do Dia: basta informar o horário de saída e o retorno é calculado automaticamente (1h30 de segunda a sábado e 1h10 em domingos e feriados).",
      "Código QRF padronizado em toda a escala e no texto copiado para o WhatsApp.",
    ],
  },
  {
    versao: "2.2.0",
    data: "27/12/2026",
    itens: [
      "P6 e P8 passaram a ser obrigatórios na Abertura e no Fechamento de segunda a sábado, ficando opcionais aos domingos e feriados.",
      "Horários próprios para domingos e feriados (loja das 09:00 às 19:00 e QRF de 1h10), com escolha individual de entrada no Fechamento (10:00, 10:30 ou 11:00).",
    ],
  },
  {
    versao: "2.1.0",
    data: "27/12/2026",
    itens: [
      "Horários e QRF oficiais atualizados para Abertura, Intermédio e Fechamento, com o turno Intermédio opcional e recolhido por padrão.",
      "A Escala do Dia começa limpa, exibindo o posto mensal como sugestão em 1 clique e permitindo alocar qualquer disponível em qualquer turno.",
      "Ausências organizadas em Atestado, DSR, Férias e Outras, cadastro rápido (+ Ausência) direto na escala e visão geral de ausências na aba Equipe.",
    ],
  },
  {
    versao: "2.0.0",
    data: "27/12/2026",
    itens: [
      "Sincronização em nuvem com acesso protegido por login individual, mantendo a mesma escala atualizada no computador da gestão e no celular.",
      "Gerenciamento de contas da gestão pelo Administrador (criar acessos, redefinir senhas e desativar usuários).",
    ],
  },
  {
    versao: "1.0.0",
    data: "26/12/2026",
    itens: [
      "Lançamento do Gestor PP para Prevenção de Perdas: escala diária por posto com alertas de cobertura (Gestão, CFTV e postos essenciais), visão semanal, importação da equipe via Excel, controle de ausências/trocas e envio rápido para WhatsApp.",
    ],
  },
]);

const SECOES_CONFIG = Object.freeze([
  { id: "conta", rotulo: "Conta" },
  { id: "operacao", rotulo: "Operação" },
  { id: "aparencia", rotulo: "Aparência" },
  { id: "dados", rotulo: "Dados" },
  { id: "sobre", rotulo: "Legal e Sobre" },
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

function criarBlocoArtigoLegal(titulo, paragrafos) {
  return criarEl("div", { className: "legal-artigo" }, [
    criarEl("h4", { className: "legal-artigo-titulo", text: titulo }),
    ...paragrafos.map((txt) => criarEl("p", { className: "legal-artigo-texto", text: txt })),
  ]);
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
    onAdicionarMissaoCatalogo,
    onRemoverMissaoCatalogo,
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

  const secoesDisponiveis = usuario
    ? SECOES_CONFIG
    : SECOES_CONFIG.filter((s) => s.id !== "conta");

  const secaoAtiva = secoesDisponiveis.some((s) => s.id === estadoConfig.secaoAtiva)
    ? estadoConfig.secaoAtiva
    : secoesDisponiveis[0].id;

  // Cabeçalho com abas de tópicos das Configurações
  const navAbasConfig = criarEl(
    "div",
    {
      className: "config-nav-abas",
      attrs: { role: "tablist", "aria-label": "Categorias de configurações" },
    },
    secoesDisponiveis.map((sec) => {
      const ativo = secaoAtiva === sec.id;
      const btn = criarEl("button", {
        className: ativo ? "config-aba-btn ativo" : "config-aba-btn",
        text: sec.rotulo,
        attrs: {
          type: "button",
          role: "tab",
          "aria-selected": ativo ? "true" : "false",
        },
      });
      btn.addEventListener("click", () => {
        onAtualizarEstadoConfig({
          secaoAtiva: sec.id,
          mensagem: null,
          confirmandoLimpeza: false,
          redefinindoSenhaUsuarioId: null,
          confirmandoExclusaoUsuarioId: null,
        });
      });
      return btn;
    }),
  );

  container.append(
    criarEl("section", { className: "painel config-topo-painel" }, [
      criarEl("div", { className: "secao-cabecalho" }, [
        criarEl("div", {}, [
          criarEl("h2", { className: "titulo-secao", text: "Configurações" }),
          criarEl("p", {
            className: "campo-ajuda",
            text: "Escolha um tópico abaixo para gerenciar sua conta, operação, aparência, dados ou documentos legais.",
          }),
        ]),
      ]),
      navAbasConfig,
    ]),
  );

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

  const grupos = Array.isArray(gruposConfig?.grupos) ? gruposConfig.grupos : [];

  /* =========================================================
     ABA 1: CONTA E ACESSOS
     ========================================================= */
  if (secaoAtiva === "conta" && usuario) {
    const ehAdmin = usuario.papel === "admin";
    const statusTxt = nuvem
      ? nuvem.status === "salvando"
        ? "Salvando na nuvem..."
        : nuvem.status === "offline"
          ? "Sem conexão (cache local ativo)"
          : nuvem.versao > 0
            ? `Sincronizado · revisão ${nuvem.versao}${nuvem.atualizadoPor ? ` · última edição por ${nuvem.atualizadoPor}` : ""}`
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
        criarEl("label", {
          className: "campo-rotulo",
          text: "Senha atual",
          attrs: { for: "cfg-senha-atual" },
        }),
        inputSenhaAtual,
      ]),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: "Nova senha",
            attrs: { for: "cfg-senha-nova" },
          }),
          inputNovaSenha,
        ]),
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: "Confirmar",
            attrs: { for: "cfg-senha-conf" },
          }),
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

    container.append(
      criarEl("section", { className: "card" }, [
        criarEl("div", { className: "secao-cabecalho" }, [
          criarEl("div", {}, [
            criarEl("h3", { className: "titulo-secao", text: "Minha conta e nuvem" }),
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
      ]),
    );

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
            criarEl("label", {
              className: "campo-rotulo",
              text: "Nome de exibição",
              attrs: { for: "cfg-usr-nome" },
            }),
            inputNovoNome,
          ]),
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", {
              className: "campo-rotulo",
              text: "Usuário de login",
              attrs: { for: "cfg-usr-login" },
            }),
            inputNovoUser,
          ]),
        ]),
        criarEl("div", { className: "grade-duas-colunas" }, [
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", {
              className: "campo-rotulo",
              text: "Perfil",
              attrs: { for: "cfg-usr-papel" },
            }),
            dropPapel.wrap,
          ]),
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", {
              className: "campo-rotulo",
              text: "Senha provisória",
              attrs: { for: "cfg-usr-senha" },
            }),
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
                      placeholder: "Nova senha provisória (mín. 8 caracteres)",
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

      container.append(
        criarEl("section", { className: "card" }, [
          criarEl("div", { className: "secao-cabecalho" }, [
            criarEl("h3", { className: "titulo-secao", text: "Contas da Gestão (Admin)" }),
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
        ]),
      );
    }
    return;
  }

  /* =========================================================
     ABA 2: OPERAÇÃO (POSTOS, ALERTA SEMANAL E GRUPOS DE PP)
     ========================================================= */
  if (secaoAtiva === "operacao") {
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
                onAtualizarEstadoConfig({
                  confirmandoRemocaoPosto: posto,
                  confirmandoRestaurarPostos: false,
                  mensagem: null,
                });
              });
              return criarEl("span", { className: "posto-tag" }, [
                criarEl("span", { text: posto }),
                btnRem,
              ]);
            }),
          )
        : criarEl("p", {
            className: "campo-ajuda",
            text: "Nenhum posto cadastrado. Adicione os postos da loja acima.",
          });

    let caixaConfirmacaoPosto = null;
    if (estadoConfig.confirmandoRemocaoPosto) {
      const postoAlvo = estadoConfig.confirmandoRemocaoPosto;
      const btnCancP = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Cancelar",
        attrs: { type: "button" },
      });
      btnCancP.addEventListener("click", () => {
        onAtualizarEstadoConfig({ confirmandoRemocaoPosto: null });
      });
      const btnConfP = criarEl("button", {
        className: "btn btn-perigo btn-compacto",
        text: "Sim, remover posto",
        attrs: { type: "button" },
      });
      btnConfP.addEventListener("click", () => {
        onRemoverPosto(postoAlvo);
      });
      caixaConfirmacaoPosto = criarEl(
        "div",
        { className: "caixa-confirmacao perigo bloco-espacado", attrs: { role: "alert" } },
        [
          criarEl("p", {
            className: "caixa-confirmacao-texto",
            text: `Remover o posto "${postoAlvo}" da lista da Prevenção de Perdas?`,
          }),
          criarEl("div", { className: "acoes-linha" }, [btnCancP, btnConfP]),
        ],
      );
    }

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

    let blocoRestaurarPostos = null;
    if (
      dadosLocais.configuracoes?.postosPersonalizados &&
      typeof onRestaurarPostosPadrao === "function"
    ) {
      if (estadoConfig.confirmandoRestaurarPostos) {
        const btnCancR = criarEl("button", {
          className: "btn btn-secundario btn-compacto",
          text: "Cancelar",
          attrs: { type: "button" },
        });
        btnCancR.addEventListener("click", () => {
          onAtualizarEstadoConfig({ confirmandoRestaurarPostos: false });
        });
        const btnConfR = criarEl("button", {
          className: "btn btn-primario btn-compacto",
          text: "Confirmar restauração",
          attrs: { type: "button" },
        });
        btnConfR.addEventListener("click", () => onRestaurarPostosPadrao());
        blocoRestaurarPostos = criarEl(
          "div",
          { className: "caixa-confirmacao bloco-espacado", attrs: { role: "alert" } },
          [
            criarEl("p", {
              className: "caixa-confirmacao-texto",
              text: "Restaurar a lista padrão de postos da Prevenção de Perdas? Postos adicionados manualmente serão removidos da lista.",
            }),
            criarEl("div", { className: "acoes-linha" }, [btnCancR, btnConfR]),
          ],
        );
      } else {
        const btnRest = criarEl("button", {
          className: "btn btn-secundario btn-compacto",
          text: "Restaurar postos padrão",
          attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
        });
        btnRest.addEventListener("click", () => {
          onAtualizarEstadoConfig({
            confirmandoRestaurarPostos: true,
            confirmandoRemocaoPosto: null,
          });
        });
        blocoRestaurarPostos = criarEl("div", { className: "acoes-linha bloco-espacado" }, [
          btnRest,
        ]);
      }
    }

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

    const missoesCatalogo = dadosLocais.configuracoes?.missoes || [];
    const inputNovaMissao = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "cfg-novo-missao",
        type: "text",
        maxlength: String(MAX_MISSAO_NOME_LENGTH),
        placeholder: "Ex.: Auditoria de Estoque, Conferência de Caixa...",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    const formMissao = criarEl("form", { className: "linha-form-inline" }, [
      inputNovaMissao,
      criarEl("button", {
        className: "btn btn-secundario",
        text: "Adicionar",
        attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
      }),
    ]);
    formMissao.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (dadosBloqueados || typeof onAdicionarMissaoCatalogo !== "function") return;
      const nome = inputNovaMissao.value.trim();
      if (!nome) return;
      onAdicionarMissaoCatalogo(nome);
      inputNovaMissao.value = "";
    });

    const listaMissoesCatalogoEl =
      missoesCatalogo.length > 0
        ? criarEl(
            "div",
            { className: "lista-postos-tags" },
            missoesCatalogo.map((missaoNome) => {
              const btnRemM = criarEl("button", {
                className: "posto-tag-remover",
                text: "×",
                attrs: {
                  type: "button",
                  "aria-label": `Remover missão ${missaoNome}`,
                  disabled: dadosBloqueados ? "" : undefined,
                },
              });
              btnRemM.addEventListener("click", () => {
                onAtualizarEstadoConfig({
                  confirmandoRemocaoMissao: missaoNome,
                  confirmandoRemocaoPosto: null,
                  confirmandoRestaurarPostos: false,
                  mensagem: null,
                });
              });
              return criarEl("span", { className: "posto-tag" }, [
                criarEl("span", { text: missaoNome }),
                btnRemM,
              ]);
            }),
          )
        : criarEl("p", {
            className: "campo-ajuda",
            text: "Nenhuma missão cadastrada ainda. Cadastre aqui ou crie diretamente na Escala do Dia.",
          });

    let caixaConfirmacaoMissao = null;
    if (estadoConfig.confirmandoRemocaoMissao) {
      const missaoAlvo = estadoConfig.confirmandoRemocaoMissao;
      const btnCancM = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Cancelar",
        attrs: { type: "button" },
      });
      btnCancM.addEventListener("click", () => {
        onAtualizarEstadoConfig({ confirmandoRemocaoMissao: null });
      });
      const btnConfM = criarEl("button", {
        className: "btn btn-perigo btn-compacto",
        text: "Sim, remover missão",
        attrs: { type: "button" },
      });
      btnConfM.addEventListener("click", () => {
        if (typeof onRemoverMissaoCatalogo === "function") {
          onRemoverMissaoCatalogo(missaoAlvo);
        }
      });
      caixaConfirmacaoMissao = criarEl(
        "div",
        { className: "caixa-confirmacao perigo bloco-espacado", attrs: { role: "alert" } },
        [
          criarEl("p", {
            className: "caixa-confirmacao-texto",
            text: `Remover "${missaoAlvo}" do catálogo de auditorias e missões?`,
          }),
          criarEl("div", { className: "acoes-linha" }, [btnCancM, btnConfM]),
        ],
      );
    }

    container.append(
      criarEl("section", { className: "card" }, [
        criarEl("h3", { className: "titulo-secao", text: `Postos da Prevenção de Perdas (${postos.length})` }),
        criarEl("p", {
          className: "texto-suave",
          text: "Adicione novos postos ou remova conforme a necessidade da loja. Os postos principais (incluindo Gestão e CFTV) já vêm pré-cadastrados.",
        }),
        formPosto,
        listaPostosEl,
        caixaConfirmacaoPosto,
        blocoRestaurarPostos,
      ]),
      criarEl("section", { className: "card" }, [
        criarEl("h3", {
          className: "titulo-secao",
          text: `Auditorias e Missões (${missoesCatalogo.length})`,
        }),
        criarEl("p", {
          className: "texto-suave",
          text: "Cadastre os nomes das auditorias e missões realizadas fora dos postos (janela padrão 13:00 às 15:00) para selecionar rapidamente na Escala do Dia.",
        }),
        formMissao,
        listaMissoesCatalogoEl,
        caixaConfirmacaoMissao,
      ]),
      criarEl("section", { className: "card" }, [
        criarEl("h3", { className: "titulo-secao", text: "Alerta de equipe reduzida" }),
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: "Mínimo de auxiliares disponíveis no dia (aba Visão Semanal)",
            attrs: { for: "cfg-minimo-equipe" },
          }),
          formMinimo,
          criarEl("p", {
            className: "campo-ajuda",
            text: "Quando preenchido, dias de loja aberta com menos pessoas disponíveis que esse número ganham destaque na Visão Semanal.",
          }),
        ]),
      ]),
      criarEl("section", { className: "card" }, [
        criarEl("h3", { className: "titulo-secao", text: "Grupos de Prevenção de Perdas" }),
        criarEl("p", {
          className: "texto-suave",
          text: "Operação (7 grupos): D1, D4 e HP1 completos (4 semanas); D2, D3, HP2 e I1 parciais até 03/01/2027. Gestão (3 grupos): X, Y e Z (ciclo de 3 semanas).",
        }),
        criarEl("details", { className: "acordeao-legal" }, [
          criarEl("summary", { className: "acordeao-titulo", text: "Ver ciclos dos 10 grupos" }),
          listaGruposRef,
        ]),
      ]),
    );
    return;
  }

  /* =========================================================
     ABA 3: APARÊNCIA E APLICATIVO
     ========================================================= */
  if (secaoAtiva === "aparencia") {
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

    const filhosInstalar = [
      criarEl("h3", { className: "titulo-secao", text: "Instalar aplicativo" }),
    ];
    if (emModoStandalone) {
      filhosInstalar.push(
        criarEl("p", {
          className: "texto-suave",
          text: "O Gestor PP já está instalado neste aparelho e pronto para abrir direto pela tela inicial.",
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
          text: "Instale na tela inicial do celular ou computador para abrir rápido como um aplicativo.",
        }),
        criarEl("div", { className: "acoes-linha" }, [btnInstalar]),
      );
    } else if (appInstalado) {
      filhosInstalar.push(
        criarEl("p", {
          className: "texto-suave",
          text: "O Gestor PP já está instalado neste aparelho. Abra direto pela tela inicial.",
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

    container.append(
      criarEl("section", { className: "card" }, [
        criarEl("div", { className: "aparencia-topo" }, [
          criarEl("h3", { className: "titulo-secao", text: "Tema da interface" }),
          criarIconeTemaAnimado(),
        ]),
        criarEl("p", {
          className: "texto-suave",
          text: "Escolha o tema claro corporativo (padrão), escuro ou automático conforme o sistema.",
        }),
        criarEl("div", { className: "acoes-linha" }, [alternadorTema]),
      ]),
      criarEl("section", { className: "card" }, filhosInstalar),
    );
    return;
  }

  /* =========================================================
     ABA 4: DADOS E BACKUP
     ========================================================= */
  if (secaoAtiva === "dados") {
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
        link.download = `gestor-pp-backup-${dataHojeISO}.json`;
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
      criarEl("h3", { className: "titulo-secao", text: "Backup de segurança (JSON)" }),
      criarEl("p", {
        className: "texto-suave",
        text: "Baixe uma cópia de segurança da equipe, ausências, postos e escalas ou restaure um arquivo salvo anteriormente.",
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
        `, ${previa.totalExcecoes} ausência(s), ${previa.totalDiasEscala} dia(s) com escala e ${previa.totalPostos} posto(s). Importar substituirá os dados atuais.`;

      filhosBackup.push(
        criarEl(
          "div",
          {
            className: "caixa-confirmacao",
            attrs: { role: "region", "aria-label": "Prévia do backup" },
          },
          [
            criarEl("p", { className: "caixa-confirmacao-texto", text: resumoPrevia }),
            criarEl("div", { className: "acoes-linha" }, [btnCancelarImport, btnConfirmarImport]),
          ],
        ),
      );
    }

    const podeApagarTudo = !usuario || usuario.papel === "admin";
    const filhosApagar = [
      criarEl("h3", {
        className: "titulo-secao",
        text: usuario ? "Apagar todos os dados da nuvem" : "Apagar todos os dados locais",
      }),
      criarEl("p", {
        className: "texto-suave",
        text: usuario
          ? "Remove permanentemente a equipe cadastrada, ausências, trocas, postos e escalas diárias da nuvem e deste aparelho (mantendo apenas as contas de acesso)."
          : "Remove permanentemente a equipe cadastrada, ausências, trocas, postos e escalas diárias salvas neste navegador.",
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
        criarEl("div", { className: "caixa-confirmacao perigo", attrs: { role: "alert" } }, [
          criarEl("p", {
            className: "caixa-confirmacao-texto",
            text: "Esta ação é definitiva e não pode ser desfeita. Faça um backup JSON antes se quiser guardar uma cópia.",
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

    container.append(
      criarEl("section", { className: "card" }, filhosBackup),
      criarEl("section", { className: "card" }, filhosApagar),
    );
    return;
  }

  /* =========================================================
     ABA 5: LEGAL, PRIVACIDADE (LGPD), TERMOS E SOBRE
     ========================================================= */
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
        text: "O Gestor PP é um projeto independente sem vínculo institucional, autorização oficial ou integração com sistemas da empresa. Utilize exclusivamente como apoio operacional e confirme sempre na escala oficial em caso de divergência.",
      }),
    ],
  );

  const secaoPrivacidade = criarEl(
    "details",
    { className: "acordeao-legal", attrs: { open: "" } },
    [
      criarEl("summary", {
        className: "acordeao-titulo",
        text: "Política de Privacidade e Proteção de Dados (LGPD)",
      }),
      criarEl("div", { className: "legal-conteudo" }, [
        criarEl("p", {
          className: "campo-ajuda",
          text: "Base legal e diretrizes de proteção de dados em conformidade com a Lei nº 13.709/2018 (LGPD). Última atualização: 27/12/2026.",
        }),
        criarBlocoArtigoLegal("1. Finalidade e escopo do tratamento", [
          "Os dados registrados no Gestor PP são utilizados exclusivamente para organizar a disponibilidade diária, alocação de postos, QRF e ausências da equipe de Prevenção de Perdas entre os gestores autorizados.",
          "Os dados nunca são comercializados, cedidos a terceiros, indexados por buscadores ou utilizados para fins publicitários.",
        ]),
        criarBlocoArtigoLegal("2. Quais dados são armazenados em nuvem", [
          "Para permitir o uso sincronizado entre o computador da gestão e celulares autorizados, os registros são armazenados em banco de dados em nuvem (Cloudflare D1), restrito por login individual obrigatório, além de cópia temporária local no navegador para continuidade em caso de queda de conexão.",
          "Contas de acesso: nome de exibição, nome de usuário, perfil (Administrador ou Gestor) e senha armazenada em formato criptografado irreversível. Não coletamos e-mail pessoal nem telefone para login.",
          "Equipe operacional: apenas os dados mínimos necessários cadastrados pelos gestores (preferencialmente primeiro e segundo nome, matrícula opcional, cargo, grupo de folga, turno/posto padrão ou mensal, habilitação em CFTV, registros de ausência/troca e alocações diárias).",
        ]),
        criarBlocoArtigoLegal("3. Proibição de dados pessoais sensíveis", [
          "Em respeito ao princípio da minimização e ao art. 5º, II, da LGPD, é expressamente vedado nas diretrizes de uso registrar dados sensíveis ou documentos desnecessários em qualquer campo do sistema, especialmente em observações.",
          "Nunca informe CPF, RG, endereço residencial, telefone pessoal, e-mail pessoal, número de CID, diagnósticos médicos, laudos, anexos de atestados ou ocorrências disciplinares. Em atestados ou afastamentos, registre apenas o período e o tipo de ausência.",
        ]),
        criarBlocoArtigoLegal("4. Segurança e controle de acesso", [
          "Não existe área pública de consulta de colaboradores ou escalas. Todo acesso depende de conta individual criada e controlada pelo Administrador, com tráfego criptografado (HTTPS), sessões protegidas e bloqueio temporário contra tentativas excessivas de login.",
          "O Administrador pode desativar ou excluir contas a qualquer momento, encerrando imediatamente as sessões ativas daquele usuário em todos os dispositivos.",
        ]),
        criarBlocoArtigoLegal("5. Retenção, exclusão e direitos dos titulares", [
          "Os dados devem ser mantidos apenas enquanto houver necessidade operacional. Ao desligar um colaborador, recomenda-se excluir definitivamente o cadastro quando o histórico não for mais necessário.",
          "O Administrador pode exportar toda a base (backup JSON) ou eliminar permanentemente todos os dados da nuvem e do navegador a qualquer momento pela aba Dados.",
          "Qualquer titular ou gestor pode solicitar confirmação, correção ou eliminação definitiva de dados pelo canal de contato do desenvolvedor em eltonmarques.com ou diretamente ao Administrador do sistema.",
        ]),
      ]),
    ],
  );

  const secaoTermos = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", {
      className: "acordeao-titulo",
      text: "Termos de Uso e Responsabilidade",
    }),
    criarEl("div", { className: "legal-conteudo" }, [
      criarEl("p", {
        className: "campo-ajuda",
        text: "Ao acessar e utilizar o Gestor PP, o usuário declara ciência e concordância com as condições abaixo.",
      }),
      criarBlocoArtigoLegal("1. Caráter auxiliar e não oficial", [
        "O Gestor PP é uma ferramenta de apoio operacional e não substitui escalas oficiais da empresa, sistemas de ponto eletrônico, controles de Recursos Humanos nem normativas corporativas. Em caso de divergência, prevalece sempre a escala oficial.",
      ]),
      criarBlocoArtigoLegal("2. Responsabilidade sobre os dados cadastrados", [
        "O gestor autenticado é integralmente responsável pela veracidade, licitude e adequação das informações que insere, importa ou compartilha (inclusive textos copiados para aplicativos de mensagens), bem como pelo respeito às políticas internas de confidencialidade do seu ambiente de trabalho.",
      ]),
      criarBlocoArtigoLegal("3. Uso de credenciais e equipamentos compartilhados", [
        "O usuário e a senha são pessoais e intransferíveis. Em computadores compartilhados da loja ou da sala da gestão, o usuário compromete-se a encerrar a sessão (Sair da conta) após o uso e a não salvar senhas em navegadores de acesso comum.",
      ]),
      criarBlocoArtigoLegal("4. Integridade de escalas parciais e disponibilidade", [
        "Para grupos cuja escala oficial ainda não foi confirmada após o período vigente, o sistema não inventa nem projeta folgas futuras, exibindo alerta para conferência manual.",
        "O aplicativo é disponibilizado no estado em que se encontra, sem garantia de disponibilidade ininterrupta. Recomenda-se realizar backups periódicos na aba Dados. O desenvolvedor não se responsabiliza por decisões trabalhistas ou operacionais tomadas sem conferência na escala oficial, nem pelo cadastro indevido de dados sensíveis ou sigilosos por usuários.",
      ]),
    ]),
  ]);

  const secaoNovidades = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", { className: "acordeao-titulo", text: "Novidades do aplicativo" }),
    criarEl(
      "div",
      { className: "lista-changelog" },
      HISTORICO_VERSOES.map((entrada) =>
        criarEl("div", { className: "changelog-item" }, [
          criarEl("div", { className: "changelog-cabecalho" }, [
            criarEl("span", { className: "changelog-versao", text: `Versão ${entrada.versao}` }),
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

  const cardLegalSobre = criarEl("section", { className: "card" }, [
    criarEl("h3", { className: "titulo-secao", text: "Documentos legais e sobre" }),
    secaoPrivacidade,
    secaoTermos,
    secaoNovidades,
    criarEl("div", { className: "bloco-creditos" }, [
      criarEl("p", { className: "campo-ajuda" }, [
        document.createTextNode(`Gestor PP · Versão ${versaoApp} · Desenvolvido por `),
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

  container.append(cardAvisoNaoOficial, cardLegalSobre);
}
