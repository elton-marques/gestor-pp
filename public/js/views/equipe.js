/**
 * Tela de Equipe: cadastro, edição e desativação de colaboradores,
 * busca/filtro por grupo e gestão de exceções, períodos e troca de folga por pessoa.
 */

import { somarDias } from "../motor.js";
import { TURNOS_VALIDOS } from "../disponibilidade.js";
import {
  MAX_MATRICULA_LENGTH,
  MAX_NOME_LENGTH,
  MAX_OBS_LENGTH,
  MAX_POSTO_LENGTH,
  detectarConflitosPeriodo,
  encontrarParceiroTroca,
} from "../storage.js";
import {
  CARGOS_PP,
  ROTULOS_EXCECAO,
  ROTULOS_TURNO,
  criarEl,
  formatarDataBR,
  obterRotuloCargo,
} from "../ui.js";

const CARGOS_LIDERANCA = new Set(["encarregado", "supervisor", "gerente"]);

const OPCOES_TIPO_EXCECAO = Object.freeze([
  { valor: "folga_banco_horas", rotulo: "Folga de banco de horas" },
  { valor: "folga_feriado", rotulo: "Folga de feriado" },
  { valor: "folga_extra", rotulo: "Folga extra" },
  { valor: "trabalho_extra", rotulo: "Trabalho extra" },
  { valor: "ferias", rotulo: "Férias" },
  { valor: "afastamento", rotulo: "Afastamento" },
]);

/**
 * Organiza as exceções de um colaborador por data crescente, enriquecendo com parceiro de troca.
 */
export function listarExcecoesOrdenadas(excecoesColab = {}) {
  return Object.entries(excecoesColab)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([data, registro]) => {
      const parceiro = registro.trocaId
        ? encontrarParceiroTroca(excecoesColab, data, registro.trocaId)
        : null;
      return {
        data,
        ...registro,
        parceiroData: parceiro ? parceiro.data : null,
      };
    });
}

/**
 * Agrupa datas consecutivas com mesmo tipo e observação (sem trocaId) em um período único.
 */
export function agruparExcecoesPorPeriodo(excecoesOrdenadas = []) {
  const grupos = [];

  for (const item of excecoesOrdenadas) {
    const anterior = grupos.length > 0 ? grupos[grupos.length - 1] : null;
    const podeAgrupar =
      anterior &&
      !item.trocaId &&
      !anterior.trocaId &&
      item.tipo === anterior.tipo &&
      (item.obs || "") === (anterior.obs || "") &&
      somarDias(anterior.dataFim, 1) === item.data;

    if (podeAgrupar) {
      anterior.dataFim = item.data;
      anterior.datas.push(item.data);
    } else {
      grupos.push({
        dataInicio: item.data,
        dataFim: item.data,
        datas: [item.data],
        tipo: item.tipo,
        obs: item.obs || "",
        trocaId: item.trocaId || null,
        parceiroData: item.parceiroData || null,
      });
    }
  }

  return grupos;
}

function obterVigenciaGrupo(grupo) {
  const ultima =
    grupo && Array.isArray(grupo.escalas) && grupo.escalas.length > 0
      ? grupo.escalas[grupo.escalas.length - 1]
      : null;
  return ultima && ultima.vigenteAte ? ultima.vigenteAte : null;
}

function renderPainelExcecoesColaborador(container, contexto, colab, grupo) {
  const {
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    estadoEquipe,
    onAtualizarEstadoEquipe,
    onSalvarExcecaoPeriodo,
    onCriarTroca,
    onEditarTroca,
    onRemoverExcecao,
    onRemoverPeriodoExcecoes,
  } = contexto;

  const excState = estadoEquipe.excecaoForm;
  const excecoesColab = (dadosLocais.excecoes && dadosLocais.excecoes[colab.id]) || {};

  const btnVoltar = criarEl("button", {
    className: "btn btn-secundario btn-compacto",
    text: "← Voltar para a equipe",
    attrs: { type: "button" },
  });
  btnVoltar.addEventListener("click", () => {
    onAtualizarEstadoEquipe({
      colaboradorExcecoesId: null,
      mensagem: null,
      excecaoForm: {
        ...excState,
        conflitoPendente: null,
        trocaEmEdicao: null,
      },
    });
  });

  const vigenciaAte = obterVigenciaGrupo(grupo);

  container.append(
    criarEl("section", { className: "card" }, [
      criarEl("div", { className: "etapa-cabecalho" }, [
        btnVoltar,
        criarEl("span", {
          className: "pill-grupo",
          text: grupo ? `${grupo.nome} · ${grupo.categoria || ""}` : colab.grupoId.toUpperCase(),
        }),
      ]),
      criarEl("h2", { className: "titulo-secao", text: `Exceções de ${colab.nome}` }),
      criarEl("p", {
        className: "texto-suave",
        text: vigenciaAte
          ? `Registre folgas extras, banco de horas, férias, afastamentos ou trocas pontuais sem alterar o ciclo do grupo. Escala confirmada até ${formatarDataBR(vigenciaAte)}.`
          : "Registre folgas extras, banco de horas, férias, afastamentos ou trocas pontuais sem alterar o ciclo do grupo.",
      }),
    ]),
  );

  // Alternador Exceção / Troca de folga
  const modo = excState.modo || "excecao";
  const btnModoExc = criarEl("button", {
    className: "cal-alternador-btn",
    text: "Exceção / Período",
    attrs: { type: "button", "aria-pressed": modo === "excecao" ? "true" : "false" },
  });
  btnModoExc.addEventListener("click", () => {
    onAtualizarEstadoEquipe({
      mensagem: null,
      excecaoForm: {
        ...excState,
        modo: "excecao",
        conflitoPendente: null,
        trocaEmEdicao: null,
      },
    });
  });

  const btnModoTroca = criarEl("button", {
    className: "cal-alternador-btn",
    text: "Troca de folga",
    attrs: { type: "button", "aria-pressed": modo === "troca" ? "true" : "false" },
  });
  btnModoTroca.addEventListener("click", () => {
    onAtualizarEstadoEquipe({
      mensagem: null,
      excecaoForm: {
        ...excState,
        modo: "troca",
        conflitoPendente: null,
      },
    });
  });

  const cardForm = criarEl("section", { className: "card form-card" }, [
    criarEl("div", { className: "cal-alternador alternador-dois", attrs: { role: "group", "aria-label": "Modo de registro" } }, [
      btnModoExc,
      btnModoTroca,
    ]),
  ]);

  if (modo === "excecao") {
    const selectTipo = criarEl(
      "select",
      {
        className: "campo-select",
        attrs: { id: "eq-exc-tipo", disabled: dadosBloqueados ? "" : undefined },
      },
      OPCOES_TIPO_EXCECAO.map((op) =>
        criarEl("option", {
          text: op.rotulo,
          attrs: { value: op.valor, selected: excState.tipo === op.valor ? "" : undefined },
        }),
      ),
    );
    selectTipo.addEventListener("change", () => {
      onAtualizarEstadoEquipe({
        excecaoForm: { ...excState, tipo: selectTipo.value, conflitoPendente: null },
      });
    });

    const inputInicio = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-exc-inicio",
        type: "date",
        value: excState.dataInicio || dataHojeISO,
        required: "",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    inputInicio.addEventListener("change", () => {
      const novaInicio = inputInicio.value || dataHojeISO;
      const novaFim =
        !excState.usarPeriodo || (excState.dataFim && excState.dataFim < novaInicio)
          ? novaInicio
          : excState.dataFim;
      onAtualizarEstadoEquipe({
        excecaoForm: {
          ...excState,
          dataInicio: novaInicio,
          dataFim: novaFim,
          conflitoPendente: null,
        },
      });
    });

    const checkPeriodo = criarEl("input", {
      attrs: {
        id: "eq-exc-periodo",
        type: "checkbox",
        checked: excState.usarPeriodo ? "" : undefined,
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    checkPeriodo.addEventListener("change", () => {
      onAtualizarEstadoEquipe({
        excecaoForm: {
          ...excState,
          usarPeriodo: checkPeriodo.checked,
          dataFim: excState.dataFim || excState.dataInicio || dataHojeISO,
          conflitoPendente: null,
        },
      });
    });

    const inputFim = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-exc-fim",
        type: "date",
        value: excState.dataFim || excState.dataInicio || dataHojeISO,
        min: excState.dataInicio || dataHojeISO,
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    inputFim.addEventListener("change", () => {
      onAtualizarEstadoEquipe({
        excecaoForm: { ...excState, dataFim: inputFim.value, conflitoPendente: null },
      });
    });

    const inputObs = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-exc-obs",
        type: "text",
        value: excState.obs || "",
        maxlength: String(MAX_OBS_LENGTH),
        placeholder: "Opcional (evite informar CID ou diagnósticos médicos)",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    inputObs.addEventListener("input", () => {
      excState.obs = inputObs.value;
    });

    const form = criarEl("form", { className: "formulario" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Tipo de exceção", attrs: { for: "eq-exc-tipo" } }),
        selectTipo,
      ]),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: excState.usarPeriodo ? "Data inicial" : "Data",
            attrs: { for: "eq-exc-inicio" },
          }),
          inputInicio,
        ]),
        excState.usarPeriodo
          ? criarEl("div", { className: "campo-grupo" }, [
              criarEl("label", { className: "campo-rotulo", text: "Data final", attrs: { for: "eq-exc-fim" } }),
              inputFim,
            ])
          : null,
      ]),
      criarEl("label", { className: "check-linha" }, [
        checkPeriodo,
        criarEl("span", { text: "Registrar período consecutivo (ex.: férias ou afastamento)" }),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Observação (opcional)", attrs: { for: "eq-exc-obs" } }),
        inputObs,
        criarEl("p", {
          className: "campo-ajuda",
          text: "Privacidade (LGPD): não informe CID, exames ou diagnósticos médicos.",
        }),
      ]),
      criarEl("div", { className: "acoes-linha" }, [
        criarEl("button", {
          className: "btn btn-primario",
          text: "Salvar exceção",
          attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
        }),
      ]),
    ]);

    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (dadosBloqueados) return;
      const inicioISO = inputInicio.value;
      const fimISO = excState.usarPeriodo ? inputFim.value : inicioISO;
      if (!inicioISO || !fimISO) {
        onAtualizarEstadoEquipe({
          mensagem: "Informe a data inicial e a data final.",
          tipoMensagem: "erro",
        });
        return;
      }
      if (fimISO < inicioISO) {
        onAtualizarEstadoEquipe({
          mensagem: "A data final não pode ser anterior à data inicial.",
          tipoMensagem: "erro",
        });
        return;
      }

      try {
        const { conflitos } = detectarConflitosPeriodo(dadosLocais, colab.id, inicioISO, fimISO);
        if (conflitos.length > 0) {
          onAtualizarEstadoEquipe({
            mensagem: null,
            excecaoForm: {
              ...excState,
              obs: inputObs.value,
              conflitoPendente: {
                inicioISO,
                fimISO,
                tipo: selectTipo.value,
                obs: inputObs.value,
                conflitos,
              },
            },
          });
          return;
        }
        onSalvarExcecaoPeriodo({
          colaboradorId: colab.id,
          inicioISO,
          fimISO,
          tipo: selectTipo.value,
          obs: inputObs.value,
          confirmarSubstituicao: false,
        });
      } catch (erro) {
        onAtualizarEstadoEquipe({
          mensagem: erro instanceof Error ? erro.message : "Erro ao validar exceção.",
          tipoMensagem: "erro",
        });
      }
    });

    cardForm.append(form);

    if (excState.conflitoPendente) {
      const cp = excState.conflitoPendente;
      const temTroca = cp.conflitos.some((c) => c.parceiroTrocaData);
      const btnConfirmar = criarEl("button", {
        className: "btn btn-primario",
        text: "Substituir existentes",
        attrs: { type: "button" },
      });
      btnConfirmar.addEventListener("click", () => {
        onSalvarExcecaoPeriodo({
          colaboradorId: colab.id,
          inicioISO: cp.inicioISO,
          fimISO: cp.fimISO,
          tipo: cp.tipo,
          obs: cp.obs,
          confirmarSubstituicao: true,
        });
      });

      const btnCancelar = criarEl("button", {
        className: "btn btn-secundario",
        text: "Cancelar",
        attrs: { type: "button" },
      });
      btnCancelar.addEventListener("click", () => {
        onAtualizarEstadoEquipe({
          excecaoForm: { ...excState, conflitoPendente: null },
        });
      });

      cardForm.append(
        criarEl("div", { className: "caixa-confirmacao", attrs: { role: "alert" } }, [
          criarEl("p", {
            className: "caixa-confirmacao-texto",
            text: `Já existem ${cp.conflitos.length} registro(s) nesse período.${temTroca ? " Substituir também removerá o outro dia vinculado a uma troca de folga." : ""} Deseja substituir?`,
          }),
          criarEl("div", { className: "acoes-linha" }, [btnCancelar, btnConfirmar]),
        ]),
      );
    }
  } else {
    // Modo troca de folga atômica
    const editandoTroca = Boolean(excState.trocaEmEdicao);
    const inputFolga = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-troca-folga",
        type: "date",
        value: excState.trocaDataFolga || dataHojeISO,
        required: "",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    const inputTrabalho = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-troca-trabalho",
        type: "date",
        value: excState.trocaDataTrabalho || "",
        required: "",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    const inputTrocaObs = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-troca-obs",
        type: "text",
        value: excState.trocaObs || "",
        maxlength: String(MAX_OBS_LENGTH),
        placeholder: "Opcional (ex.: ajuste combinado)",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });

    const acoesTroca = [
      criarEl("button", {
        className: "btn btn-primario",
        text: editandoTroca ? "Atualizar troca" : "Registrar troca de folga",
        attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
      }),
    ];
    if (editandoTroca) {
      const btnCancEdicao = criarEl("button", {
        className: "btn btn-secundario",
        text: "Cancelar edição",
        attrs: { type: "button" },
      });
      btnCancEdicao.addEventListener("click", () => {
        onAtualizarEstadoEquipe({
          excecaoForm: {
            ...excState,
            trocaEmEdicao: null,
            trocaDataFolga: dataHojeISO,
            trocaDataTrabalho: "",
            trocaObs: "",
          },
        });
      });
      acoesTroca.push(btnCancEdicao);
    }

    const formTroca = criarEl("form", { className: "formulario" }, [
      criarEl("p", {
        className: "campo-ajuda",
        text: "A troca vincula duas datas: um dia de folga que passa a ser trabalhado e um dia de trabalho que passa a ser folga.",
      }),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: "Folga que vai trabalhar",
            attrs: { for: "eq-troca-folga" },
          }),
          inputFolga,
        ]),
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: "Trabalho que vai folgar",
            attrs: { for: "eq-troca-trabalho" },
          }),
          inputTrabalho,
        ]),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Observação (opcional)", attrs: { for: "eq-troca-obs" } }),
        inputTrocaObs,
      ]),
      criarEl("div", { className: "acoes-linha" }, acoesTroca),
    ]);

    formTroca.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (dadosBloqueados) return;
      if (!inputFolga.value || !inputTrabalho.value) {
        onAtualizarEstadoEquipe({
          mensagem: "Preencha as duas datas da troca.",
          tipoMensagem: "erro",
        });
        return;
      }
      if (editandoTroca) {
        onEditarTroca({
          colaboradorId: colab.id,
          grupo,
          trocaId: excState.trocaEmEdicao,
          novaDataFolga: inputFolga.value,
          novaDataTrabalho: inputTrabalho.value,
          obs: inputTrocaObs.value,
        });
      } else {
        onCriarTroca({
          colaboradorId: colab.id,
          grupo,
          dataFolga: inputFolga.value,
          dataTrabalho: inputTrabalho.value,
          obs: inputTrocaObs.value,
        });
      }
    });

    cardForm.append(formTroca);
  }

  container.append(cardForm);

  // Lista de exceções agrupadas + histórico recolhível
  const ordenadas = listarExcecoesOrdenadas(excecoesColab);
  const agrupadas = agruparExcecoesPorPeriodo(ordenadas);

  const atuaisEFuturas = agrupadas.filter((g) => g.dataFim >= dataHojeISO);
  const passadas = agrupadas.filter((g) => g.dataFim < dataHojeISO).reverse();

  const montarListaRegistros = (itens) =>
    criarEl(
      "ul",
      { className: "lista-excecoes" },
      itens.map((item) => {
        const ehPeriodo = item.datas.length > 1;
        const tituloData = ehPeriodo
          ? `${formatarDataBR(item.dataInicio)} a ${formatarDataBR(item.dataFim)} (${item.datas.length} dias)`
          : formatarDataBR(item.dataInicio);

        const rotuloTipo = item.trocaId
          ? item.tipo === "trabalho_extra"
            ? "Troca de folga (trabalha)"
            : "Troca de folga (folga)"
          : ROTULOS_EXCECAO[item.tipo] || item.tipo;

        const subDetalhes = [];
        if (item.parceiroData) {
          subDetalhes.push(`Vinculada a ${formatarDataBR(item.parceiroData)}`);
        }
        if (item.obs) {
          subDetalhes.push(item.obs);
        }

        const acoes = [];
        if (item.trocaId && item.parceiroData) {
          const btnEditarTroca = criarEl("button", {
            className: "btn-link-micro",
            text: "Editar troca",
            attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
          });
          btnEditarTroca.addEventListener("click", () => {
            const dataFolga = item.tipo === "trabalho_extra" ? item.dataInicio : item.parceiroData;
            const dataTrabalho = item.tipo === "folga_extra" ? item.dataInicio : item.parceiroData;
            onAtualizarEstadoEquipe({
              mensagem: null,
              excecaoForm: {
                ...excState,
                modo: "troca",
                trocaEmEdicao: item.trocaId,
                trocaDataFolga: dataFolga,
                trocaDataTrabalho: dataTrabalho,
                trocaObs: item.obs || "",
              },
            });
          });
          acoes.push(btnEditarTroca);
        }

        const btnRemover = criarEl("button", {
          className: "btn-link-micro perigo",
          text: ehPeriodo ? "Remover período" : item.trocaId ? "Remover troca" : "Remover",
          attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
        });
        btnRemover.addEventListener("click", () => {
          if (ehPeriodo) {
            onRemoverPeriodoExcecoes({ colaboradorId: colab.id, datas: item.datas });
          } else {
            onRemoverExcecao({ colaboradorId: colab.id, dataISO: item.dataInicio });
          }
        });
        acoes.push(btnRemover);

        return criarEl("li", { className: "excecao-item" }, [
          criarEl("div", { className: "excecao-info" }, [
            criarEl("strong", { className: "excecao-data", text: tituloData }),
            criarEl("span", { className: "excecao-tipo", text: rotuloTipo }),
            subDetalhes.length > 0
              ? criarEl("span", { className: "ausente-obs", text: subDetalhes.join(" · ") })
              : null,
          ]),
          criarEl("div", { className: "alocacao-acoes-micro" }, acoes),
        ]);
      }),
    );

  const filhosCardLista = [
    criarEl("h2", {
      className: "titulo-secao",
      text: `Registros futuros e atuais (${atuaisEFuturas.length})`,
    }),
  ];

  if (atuaisEFuturas.length === 0) {
    filhosCardLista.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Nenhuma exceção futura ou ativa para este colaborador.",
      }),
    );
  } else {
    filhosCardLista.push(montarListaRegistros(atuaisEFuturas));
  }

  if (passadas.length > 0) {
    filhosCardLista.push(
      criarEl("details", { className: "acordeao-legal" }, [
        criarEl("summary", {
          className: "acordeao-titulo",
          text: `Histórico anterior (${passadas.length})`,
        }),
        montarListaRegistros(passadas),
      ]),
    );
  }

  container.append(criarEl("section", { className: "card" }, filhosCardLista));
}

export function renderEquipe(container, contexto) {
  const {
    gruposConfig,
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    estadoEquipe,
    onAtualizarEstadoEquipe,
    onAdicionarColaborador,
    onAtualizarColaborador,
    onAlternarAtivoColaborador,
  } = contexto;

  container.replaceChildren();

  const grupos = Array.isArray(gruposConfig?.grupos) ? gruposConfig.grupos : [];
  const gruposPorId = new Map(grupos.map((g) => [g.id, g]));
  const postosCadastrados = dadosLocais.configuracoes?.postos || [];

  const datalistId = "postos-sugestoes-equipe";
  container.append(
    criarEl(
      "datalist",
      { attrs: { id: datalistId } },
      postosCadastrados.map((posto) => criarEl("option", { attrs: { value: posto } })),
    ),
  );

  if (dadosBloqueados) {
    container.append(
      criarEl("section", { className: "card card-alerta", attrs: { role: "alert" } }, [
        criarEl("h2", { className: "titulo-secao", text: "Edição temporariamente bloqueada" }),
        criarEl("p", {
          className: "texto-suave",
          text: "Existem dados locais corrompidos ou incompatíveis. Acesse Configurações para importar um backup válido ou apagar os dados locais.",
        }),
      ]),
    );
  }

  if (estadoEquipe.mensagem) {
    container.append(
      criarEl(
        "div",
        {
          className:
            estadoEquipe.tipoMensagem === "erro"
              ? "feedback-inline erro"
              : estadoEquipe.tipoMensagem === "aviso"
                ? "feedback-inline aviso"
                : "feedback-inline sucesso",
          attrs: { role: "status", "aria-live": "polite" },
        },
        [criarEl("span", { text: estadoEquipe.mensagem })],
      ),
    );
  }

  // Se estiver gerenciando exceções de um colaborador específico
  if (estadoEquipe.colaboradorExcecoesId) {
    const colabAlvo = dadosLocais.colaboradores.find(
      (c) => c.id === estadoEquipe.colaboradorExcecoesId,
    );
    if (colabAlvo) {
      const grupoAlvo = gruposPorId.get(colabAlvo.grupoId) || null;
      renderPainelExcecoesColaborador(container, contexto, colabAlvo, grupoAlvo);
      return;
    }
  }

  const ativos = dadosLocais.colaboradores.filter((c) => c.ativo !== false);
  const inativos = dadosLocais.colaboradores.filter((c) => c.ativo === false);

  // 1. Cabeçalho da equipe + botão Novo colaborador
  const btnNovo = criarEl("button", {
    className: estadoEquipe.formularioAberto ? "btn btn-secundario btn-compacto" : "btn btn-primario btn-compacto",
    text: estadoEquipe.formularioAberto ? "Fechar formulário" : "+ Novo colaborador",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnNovo.addEventListener("click", () => {
    if (estadoEquipe.formularioAberto) {
      onAtualizarEstadoEquipe({
        formularioAberto: false,
        editandoId: null,
        mensagem: null,
      });
    } else {
      onAtualizarEstadoEquipe({
        formularioAberto: true,
        editandoId: null,
        formNome: "",
        formMatricula: "",
        formCargo: "auxiliar_1",
        formGrupoId: grupos[0] ? grupos[0].id : "d1",
        formTurnoPadrao: "abertura",
        formPostoPadrao: "",
        mensagem: null,
      });
    }
  });

  container.append(
    criarEl("section", { className: "card" }, [
      criarEl("div", { className: "secao-cabecalho" }, [
        criarEl("div", {}, [
          criarEl("h2", { className: "titulo-secao", text: "Equipe de Prevenção de Perdas" }),
          criarEl("p", {
            className: "campo-ajuda",
            text: `${ativos.length} ativo(s)${inativos.length > 0 ? ` · ${inativos.length} inativo(s)` : ""} · Dados salvos somente neste aparelho.`,
          }),
        ]),
        btnNovo,
      ]),
    ]),
  );

  // 2. Formulário de cadastro / edição
  if (estadoEquipe.formularioAberto) {
    const editando = Boolean(estadoEquipe.editandoId);
    const inputNome = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-form-nome",
        type: "text",
        value: estadoEquipe.formNome || "",
        maxlength: String(MAX_NOME_LENGTH),
        placeholder: "Nome ou apelido na equipe",
        required: "",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });

    const inputMatricula = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-form-matricula",
        type: "text",
        inputmode: "numeric",
        value: estadoEquipe.formMatricula || "",
        maxlength: String(MAX_MATRICULA_LENGTH),
        placeholder: "Ex.: 12345 (opcional)",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });

    const selectCargo = criarEl(
      "select",
      {
        className: "campo-select",
        attrs: { id: "eq-form-cargo", disabled: dadosBloqueados ? "" : undefined },
      },
      [
        criarEl("option", {
          text: "Não informado",
          attrs: { value: "", selected: !(estadoEquipe.formCargo || "") ? "" : undefined },
        }),
        ...CARGOS_PP.map((c) =>
          criarEl("option", {
            text: c.nome,
            attrs: {
              value: c.id,
              selected: (estadoEquipe.formCargo || "") === c.id ? "" : undefined,
            },
          }),
        ),
      ],
    );

    const gruposMasc = grupos.filter((g) => g.categoria === "Masculino");
    const gruposFem = grupos.filter((g) => g.categoria === "Feminino");

    const criarOpcaoGrupo = (g) => {
      const ate = obterVigenciaGrupo(g);
      const rotulo = ate ? `${g.nome} (até ${formatarDataBR(ate)})` : g.nome;
      return criarEl("option", {
        text: rotulo,
        attrs: {
          value: g.id,
          selected: (estadoEquipe.formGrupoId || "d1") === g.id ? "" : undefined,
        },
      });
    };

    const selectGrupo = criarEl(
      "select",
      {
        className: "campo-select",
        attrs: { id: "eq-form-grupo", disabled: dadosBloqueados ? "" : undefined },
      },
      [
        criarEl("optgroup", { attrs: { label: "Masculino" } }, gruposMasc.map(criarOpcaoGrupo)),
        criarEl("optgroup", { attrs: { label: "Feminino" } }, gruposFem.map(criarOpcaoGrupo)),
      ],
    );

    const selectTurno = criarEl(
      "select",
      {
        className: "campo-select",
        attrs: { id: "eq-form-turno", disabled: dadosBloqueados ? "" : undefined },
      },
      TURNOS_VALIDOS.map((tId) =>
        criarEl("option", {
          text: ROTULOS_TURNO[tId],
          attrs: {
            value: tId,
            selected: (estadoEquipe.formTurnoPadrao || "abertura") === tId ? "" : undefined,
          },
        }),
      ),
    );

    const inputPosto = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-form-posto",
        type: "text",
        value: estadoEquipe.formPostoPadrao || "",
        list: datalistId,
        maxlength: String(MAX_POSTO_LENGTH),
        placeholder: "Opcional (pode variar no dia a dia)",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });

    const btnCancelarForm = criarEl("button", {
      className: "btn btn-secundario",
      text: "Cancelar",
      attrs: { type: "button" },
    });
    btnCancelarForm.addEventListener("click", () => {
      onAtualizarEstadoEquipe({
        formularioAberto: false,
        editandoId: null,
        mensagem: null,
      });
    });

    const formColab = criarEl("form", { className: "formulario" }, [
      criarEl("h3", {
        className: "titulo-subsecao",
        text: editando ? "Editar colaborador" : "Novo colaborador",
      }),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", { className: "campo-rotulo", text: "Nome", attrs: { for: "eq-form-nome" } }),
          inputNome,
        ]),
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: "Matrícula (opcional)",
            attrs: { for: "eq-form-matricula" },
          }),
          inputMatricula,
        ]),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Cargo", attrs: { for: "eq-form-cargo" } }),
        selectCargo,
      ]),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", { className: "campo-rotulo", text: "Grupo", attrs: { for: "eq-form-grupo" } }),
          selectGrupo,
        ]),
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", { className: "campo-rotulo", text: "Turno padrão", attrs: { for: "eq-form-turno" } }),
          selectTurno,
        ]),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Posto mensal (opcional)",
          attrs: { for: "eq-form-posto" },
        }),
        inputPosto,
        criarEl("p", {
          className: "campo-ajuda",
          text: "Opcional. Se ainda estiver definindo os postos na planilha, pode deixar em branco.",
        }),
      ]),
      criarEl("p", {
        className: "campo-ajuda",
        text: "Grupos D2, D3, HP2 e I1 têm escala confirmada até 03/01/2027. Após essa data, aparecerão na seção Sem confirmação.",
      }),
      criarEl("div", { className: "acoes-linha" }, [
        criarEl("button", {
          className: "btn btn-primario",
          text: editando ? "Salvar alterações" : "Adicionar à equipe",
          attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
        }),
        btnCancelarForm,
      ]),
    ]);

    formColab.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (dadosBloqueados) return;
      const payload = {
        nome: inputNome.value,
        matricula: inputMatricula.value,
        cargo: selectCargo.value,
        grupoId: selectGrupo.value,
        turnoPadrao: selectTurno.value,
        postoPadrao: inputPosto.value,
      };
      if (editando) {
        onAtualizarColaborador({ colaboradorId: estadoEquipe.editandoId, ...payload });
      } else {
        onAdicionarColaborador(payload);
      }
    });

    container.append(criarEl("section", { className: "card form-card" }, [formColab]));
  }

  // 3. Busca e filtro por grupo
  const inputBusca = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "eq-busca-nome",
      type: "search",
      value: estadoEquipe.busca || "",
      placeholder: "Buscar por nome ou matrícula",
      "aria-label": "Buscar colaborador por nome ou matrícula",
    },
  });

  const grupoFiltroAtivo = estadoEquipe.filtroGrupo || "todos";
  const chipsGrupo = criarEl(
    "div",
    { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar por grupo" } },
    [
      { id: "todos", nome: "Todos" },
      ...grupos.map((g) => ({ id: g.id, nome: g.nome })),
    ].map((op) => {
      const ativo = grupoFiltroAtivo === op.id;
      const btn = criarEl("button", {
        className: ativo ? "chip-filtro ativo" : "chip-filtro",
        text: op.nome,
        attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
      });
      btn.addEventListener("click", () => {
        onAtualizarEstadoEquipe({ filtroGrupo: op.id });
      });
      return btn;
    }),
  );

  let blocoInativosCheck = null;
  if (inativos.length > 0) {
    const checkInativos = criarEl("input", {
      attrs: {
        id: "eq-mostrar-inativos",
        type: "checkbox",
        checked: estadoEquipe.mostrarInativos ? "" : undefined,
      },
    });
    checkInativos.addEventListener("change", () => {
      onAtualizarEstadoEquipe({ mostrarInativos: checkInativos.checked });
    });
    blocoInativosCheck = criarEl("label", { className: "check-linha" }, [
      checkInativos,
      criarEl("span", { text: `Mostrar inativos (${inativos.length})` }),
    ]);
  }

  const areaLista = criarEl("div");

  const renderListaFiltrada = (termoBusca) => {
    const termo = (termoBusca || "").trim().toLowerCase();
    const filtrados = dadosLocais.colaboradores
      .filter((c) => (estadoEquipe.mostrarInativos ? true : c.ativo !== false))
      .filter((c) => (grupoFiltroAtivo === "todos" ? true : c.grupoId === grupoFiltroAtivo))
      .filter((c) => {
        if (!termo) return true;
        const nomeMatch = c.nome.toLowerCase().includes(termo);
        const matMatch = (c.matricula || "").toLowerCase().includes(termo);
        return nomeMatch || matMatch;
      })
      .sort((a, b) => {
        if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
        return a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });
      });

    if (filtrados.length === 0) {
      areaLista.replaceChildren(
        criarEl("section", { className: "card" }, [
          criarEl("p", {
            className: "texto-suave",
            text:
              dadosLocais.colaboradores.length === 0
                ? 'Nenhum colaborador cadastrado ainda. Toque em "+ Novo colaborador" para começar.'
                : "Nenhum colaborador encontrado com os filtros atuais.",
          }),
        ]),
      );
      return;
    }

    const cards = filtrados.map((colab) => {
      const grupo = gruposPorId.get(colab.grupoId) || null;
      const vigenciaAte = obterVigenciaGrupo(grupo);
      const mapaExc = (dadosLocais.excecoes && dadosLocais.excecoes[colab.id]) || {};
      const totalExcFuturas = Object.keys(mapaExc).filter((d) => d >= dataHojeISO).length;

      const tags = [];
      if (colab.matricula) {
        tags.push(criarEl("span", { className: "pill-matricula", text: `Mat. ${colab.matricula}` }));
      }
      const cargoCurto = obterRotuloCargo(colab.cargo, { curto: true });
      if (cargoCurto) {
        const ehLider = CARGOS_LIDERANCA.has(colab.cargo);
        tags.push(
          criarEl("span", {
            className: ehLider ? "pill-cargo pill-cargo-lider" : "pill-cargo",
            text: cargoCurto,
          }),
        );
      }
      if (grupo) {
        tags.push(criarEl("span", { className: "pill-grupo", text: grupo.nome }));
        if (grupo.categoria) {
          tags.push(
            criarEl("span", {
              className: "pill-categoria",
              text: grupo.categoria === "Masculino" ? "Masc" : "Fem",
            }),
          );
        }
      }
      if (vigenciaAte) {
        tags.push(
          criarEl("span", {
            className: "pill-parcial",
            text: `Até ${formatarDataBR(vigenciaAte).slice(0, 5)}`,
          }),
        );
      }
      if (!colab.ativo) {
        tags.push(criarEl("span", { className: "pill-inativo", text: "Inativo" }));
      }

      const detalhes = [ROTULOS_TURNO[colab.turnoPadrao] || colab.turnoPadrao];
      if (colab.postoPadrao) detalhes.push(`Posto mensal: ${colab.postoPadrao}`);
      if (totalExcFuturas > 0) {
        detalhes.push(`${totalExcFuturas} exceção(ões) ativa(s)`);
      }

      const btnExcecoes = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Exceções / Troca",
        attrs: { type: "button" },
      });
      btnExcecoes.addEventListener("click", () => {
        onAtualizarEstadoEquipe({
          colaboradorExcecoesId: colab.id,
          mensagem: null,
          excecaoForm: {
            ...estadoEquipe.excecaoForm,
            modo: "excecao",
            dataInicio: dataHojeISO,
            usarPeriodo: false,
            dataFim: dataHojeISO,
            obs: "",
            conflitoPendente: null,
            trocaEmEdicao: null,
            trocaDataFolga: dataHojeISO,
            trocaDataTrabalho: "",
            trocaObs: "",
          },
        });
      });

      const btnEditar = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Editar",
        attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
      });
      btnEditar.addEventListener("click", () => {
        onAtualizarEstadoEquipe({
          formularioAberto: true,
          editandoId: colab.id,
          formNome: colab.nome,
          formMatricula: colab.matricula || "",
          formCargo: colab.cargo || "",
          formGrupoId: colab.grupoId,
          formTurnoPadrao: colab.turnoPadrao,
          formPostoPadrao: colab.postoPadrao || "",
          mensagem: null,
        });
      });

      const btnAtivo = criarEl("button", {
        className: colab.ativo ? "btn-link-micro perigo" : "btn-link-micro",
        text: colab.ativo ? "Desativar" : "Reativar",
        attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
      });
      btnAtivo.addEventListener("click", () => {
        onAlternarAtivoColaborador({ colaboradorId: colab.id, ativo: !colab.ativo });
      });

      return criarEl(
        "article",
        { className: colab.ativo ? "card colab-card" : "card colab-card inativo" },
        [
          criarEl("div", { className: "colab-topo" }, [
            criarEl("div", { className: "alocacao-identidade" }, [
              criarEl("strong", { className: "alocacao-nome", text: colab.nome }),
              ...tags,
            ]),
            btnAtivo,
          ]),
          criarEl("p", { className: "colab-meta", text: detalhes.join(" · ") }),
          criarEl("div", { className: "acoes-linha" }, [btnExcecoes, btnEditar]),
        ],
      );
    });

    areaLista.replaceChildren(...cards);
  };

  inputBusca.addEventListener("input", () => {
    estadoEquipe.busca = inputBusca.value;
    renderListaFiltrada(inputBusca.value);
  });

  if (dadosLocais.colaboradores.length > 0) {
    container.append(
      criarEl("section", { className: "card card-filtros" }, [
        inputBusca,
        chipsGrupo,
        blocoInativosCheck,
      ]),
    );
  }

  renderListaFiltrada(estadoEquipe.busca || "");
  container.append(areaLista);
}
