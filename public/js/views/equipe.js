/**
 * Tela de Equipe no Console Operacional:
 * cadastro, importação direta do Excel/CSV, edição rápida em linha,
 * turno e posto mensais, desativação/exclusão permanente e exceções/troca por pessoa.
 */

import { somarDias } from "../motor.js";
import { TURNOS_VALIDOS } from "../disponibilidade.js";
import { analisarImportacaoTexto } from "../importador.js";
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
  NOMES_MESES_CURTOS,
  ROTULOS_EXCECAO,
  ROTULOS_TURNO,
  criarEl,
  criarSelectEstilizado,
  ehCargoGestao,
  encurtarNomeColaborador,
  formatarDataBR,
  obterRotuloCargo,
} from "../ui.js";

function filtrarGruposPorCargo(grupos, cargoId) {
  if (!cargoId) return grupos;
  const perfil = ehCargoGestao(cargoId) ? "gestao" : "operacao";
  const filtrados = grupos.filter((g) => (g.perfil || "operacao") === perfil);
  return filtrados.length > 0 ? filtrados : grupos;
}

function criarSelectPostosEquipe(id, valorAtual, postosCadastrados, disabled = false) {
  const opcoes = [
    criarEl("option", {
      text: "Nenhum (definir depois)",
      attrs: { value: "", selected: !valorAtual ? "" : undefined },
    }),
  ];
  const lista = [...postosCadastrados];
  if (valorAtual && !lista.some((p) => p.toLowerCase() === valorAtual.toLowerCase())) {
    lista.unshift(valorAtual);
  }
  for (const posto of lista) {
    opcoes.push(
      criarEl("option", {
        text: posto,
        attrs: { value: posto, selected: valorAtual === posto ? "" : undefined },
      }),
    );
  }
  return criarEl(
    "select",
    {
      attrs: { id, disabled: disabled ? "" : undefined },
    },
    opcoes,
  );
}

const CARGOS_LIDERANCA = new Set(["encarregado", "supervisor", "gerente"]);

const OPCOES_TIPO_EXCECAO = Object.freeze([
  { valor: "atestado", rotulo: "Atestado" },
  { valor: "ferias", rotulo: "Férias" },
  { valor: "afastamento", rotulo: "Afastamento" },
  { valor: "folga_banco_horas", rotulo: "Folga de banco de horas" },
  { valor: "folga_feriado", rotulo: "Folga de feriado" },
  { valor: "folga_extra", rotulo: "Folga extra" },
  { valor: "trabalho_extra", rotulo: "Trabalho extra" },
]);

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

function formatarMesCurto(mesISO) {
  const [ano, mes] = mesISO.split("-");
  const nome = NOMES_MESES_CURTOS[Number(mes) - 1] || mes;
  return `${nome}/${ano}`;
}

function renderPainelMensalColaborador(container, contexto, colab, grupo, postosCadastrados) {
  const {
    dadosBloqueados,
    dataHojeISO,
    estadoEquipe,
    onAtualizarEstadoEquipe,
    onSalvarAlocacaoMensal,
    onRemoverAlocacaoMensal,
  } = contexto;

  const mesPadrao = estadoEquipe.mesMensalSelecionado || dataHojeISO.slice(0, 7);
  const mapaMensal = colab.alocacaoMensal || {};
  const regAtual = mapaMensal[mesPadrao] || { turno: "", posto: "" };

  const btnVoltar = criarEl("button", {
    className: "btn btn-secundario btn-compacto",
    text: "← Voltar para a equipe",
    attrs: { type: "button" },
  });
  btnVoltar.addEventListener("click", () => {
    onAtualizarEstadoEquipe({
      colaboradorMensalId: null,
      mensagem: null,
    });
  });

  const inputMes = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "eq-mensal-mes",
      type: "month",
      value: mesPadrao,
      required: "",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  inputMes.addEventListener("change", () => {
    if (inputMes.value) {
      onAtualizarEstadoEquipe({ mesMensalSelecionado: inputMes.value });
    }
  });

  const selectTurnoMes = criarEl(
    "select",
    {
      attrs: { id: "eq-mensal-turno", disabled: dadosBloqueados ? "" : undefined },
    },
    [
      criarEl("option", {
        text: `Usar padrão (${ROTULOS_TURNO[colab.turnoPadrao || ""] || "Não selecionado"})`,
        attrs: { value: "", selected: !regAtual.turno ? "" : undefined },
      }),
      ...TURNOS_VALIDOS.map((tId) =>
        criarEl("option", {
          text: ROTULOS_TURNO[tId],
          attrs: { value: tId, selected: regAtual.turno === tId ? "" : undefined },
        }),
      ),
    ],
  );

  const selectPostoMes = criarSelectPostosEquipe(
    "eq-mensal-posto",
    regAtual.posto || "",
    postosCadastrados,
    dadosBloqueados,
  );

  const formMensal = criarEl("form", { className: "formulario" }, [
    criarEl("div", { className: "grade-tres-colunas" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Mês", attrs: { for: "eq-mensal-mes" } }),
        inputMes,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Turno neste mês",
          attrs: { for: "eq-mensal-turno" },
        }),
        criarSelectEstilizado(selectTurnoMes),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Posto neste mês (opcional)",
          attrs: { for: "eq-mensal-posto" },
        }),
        criarSelectEstilizado(selectPostoMes),
      ]),
    ]),
    criarEl("div", { className: "acoes-linha" }, [
      criarEl("button", {
        className: "btn btn-primario",
        text: "Salvar definição do mês",
        attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
      }),
    ]),
  ]);

  formMensal.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;
    onSalvarAlocacaoMensal({
      colaboradorId: colab.id,
      mesISO: inputMes.value,
      turno: selectTurnoMes.value,
      posto: selectPostoMes.value,
    });
  });

  const mesesCadastrados = Object.entries(mapaMensal).sort(([a], [b]) => (a < b ? -1 : 1));
  const blocoMeses =
    mesesCadastrados.length > 0
      ? criarEl(
          "ul",
          { className: "lista-excecoes" },
          mesesCadastrados.map(([mesISO, reg]) => {
            const partes = [];
            if (reg.turno) partes.push(`Turno: ${ROTULOS_TURNO[reg.turno]}`);
            if (reg.posto) partes.push(`Posto: ${reg.posto}`);

            const btnRem = criarEl("button", {
              className: "btn-link-micro perigo",
              text: "Remover",
              attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
            });
            btnRem.addEventListener("click", () => {
              onRemoverAlocacaoMensal({ colaboradorId: colab.id, mesISO });
            });

            return criarEl("li", { className: "excecao-item" }, [
              criarEl("div", { className: "excecao-info" }, [
                criarEl("strong", { className: "excecao-data", text: formatarMesCurto(mesISO) }),
                criarEl("span", { className: "ausente-obs", text: partes.join(" · ") }),
              ]),
              btnRem,
            ]);
          }),
        )
      : criarEl("p", {
          className: "texto-suave",
          text: "Nenhum mês específico configurado. Este colaborador segue o turno e posto padrão em todos os meses.",
        });

  container.append(
    criarEl("section", { className: "painel" }, [
      criarEl("div", { className: "etapa-cabecalho" }, [
        btnVoltar,
        criarEl("span", {
          className: "pill-grupo",
          text: grupo ? `Grupo ${grupo.nome}` : colab.grupoId.toUpperCase(),
        }),
      ]),
      criarEl("h2", { className: "titulo-secao", text: `Turno e posto mensais de ${colab.nome}` }),
      criarEl("p", {
        className: "texto-suave",
        text: "Ideal para quem alterna de turno ou posto a cada mês. Os ajustes pontuais feitos na aba Dia continuam tendo prioridade.",
      }),
      formMensal,
    ]),
    criarEl("section", { className: "painel" }, [
      criarEl("h3", {
        className: "titulo-subsecao",
        text: `Meses configurados (${mesesCadastrados.length})`,
      }),
      blocoMeses,
    ]),
  );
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
    criarEl("section", { className: "painel" }, [
      criarEl("div", { className: "etapa-cabecalho" }, [
        btnVoltar,
        criarEl("span", {
          className: "pill-grupo",
          text: grupo ? `Grupo ${grupo.nome}` : colab.grupoId.toUpperCase(),
        }),
      ]),
      criarEl("h2", { className: "titulo-secao", text: `Atestados, férias e ausências de ${colab.nome}` }),
      criarEl("p", {
        className: "texto-suave",
        text: vigenciaAte
          ? `Cadastre atestados, férias, afastamentos, folgas extras ou trocas pontuais. Escala confirmada até ${formatarDataBR(vigenciaAte)}.`
          : "Cadastre atestados, férias, afastamentos, folgas extras ou trocas pontuais sem alterar o ciclo do grupo.",
      }),
    ]),
  );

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

  const painelForm = criarEl("section", { className: "painel" }, [
    criarEl(
      "div",
      {
        className: "cal-alternador alternador-dois",
        attrs: { role: "group", "aria-label": "Modo de registro" },
      },
      [btnModoExc, btnModoTroca],
    ),
  ]);

  if (modo === "excecao") {
    const selectTipo = criarEl(
      "select",
      {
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
        criarSelectEstilizado(selectTipo),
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
          text: "Salvar registro",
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

    painelForm.append(form);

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

      painelForm.append(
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

    painelForm.append(formTroca);
  }

  container.append(painelForm);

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
        if (item.parceiroData) subDetalhes.push(`Vinculada a ${formatarDataBR(item.parceiroData)}`);
        if (item.obs) subDetalhes.push(item.obs);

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

  container.append(criarEl("section", { className: "painel" }, filhosCardLista));
}

function renderPainelImportacao(container, contexto, grupos) {
  const {
    dadosLocais,
    dadosBloqueados,
    estadoEquipe,
    onAtualizarEstadoEquipe,
    onImportarListaColaboradores,
  } = contexto;

  const imp = estadoEquipe.importacao || {
    texto: "",
    modo: "mesclar",
    previa: null,
  };
  const gruposIds = grupos.map((g) => g.id);

  const textarea = criarEl("textarea", {
    className: "campo-textarea campo-textarea-mono",
    attrs: {
      id: "eq-import-texto",
      placeholder:
        "Cole aqui direto do Excel ou CSV (com ou sem cabeçalho).\nExemplo:\nMatrícula\tNome\tCargo\tGrupo\tTurno\n10203\tColaborador Exemplo\tAuxiliar Nível 1\tD1\tAbertura",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  textarea.value = imp.texto || "";
  textarea.addEventListener("input", () => {
    imp.texto = textarea.value;
  });

  const inputArquivoCSV = criarEl("input", {
    className: "sr-only",
    attrs: { id: "eq-import-csv", type: "file", accept: ".csv,.tsv,.txt,text/csv,text/plain" },
  });
  inputArquivoCSV.addEventListener("change", async () => {
    const arq = inputArquivoCSV.files && inputArquivoCSV.files[0];
    if (!arq) return;
    try {
      const conteudo = await arq.text();
      inputArquivoCSV.value = "";
      const analise = analisarImportacaoTexto(conteudo, {
        colaboradoresExistentes: dadosLocais.colaboradores,
        gruposValidosIds: gruposIds,
      });
      onAtualizarEstadoEquipe({
        mensagem: analise.ok ? null : analise.erro,
        tipoMensagem: "erro",
        importacao: {
          ...imp,
          texto: conteudo,
          previa: analise.ok ? analise : null,
        },
      });
    } catch {
      onAtualizarEstadoEquipe({
        mensagem: "Não foi possível ler o arquivo selecionado.",
        tipoMensagem: "erro",
      });
    }
  });

  const selectModo = criarEl(
    "select",
    {
      attrs: { id: "eq-import-modo", disabled: dadosBloqueados ? "" : undefined },
    },
    [
      criarEl("option", {
        text: "Mesclar (atualizar existentes e adicionar novos)",
        attrs: { value: "mesclar", selected: imp.modo === "mesclar" ? "" : undefined },
      }),
      criarEl("option", {
        text: "Apenas adicionar novos (ignorar já cadastrados)",
        attrs: { value: "apenas_novos", selected: imp.modo === "apenas_novos" ? "" : undefined },
      }),
    ],
  );
  selectModo.addEventListener("change", () => {
    onAtualizarEstadoEquipe({
      importacao: { ...imp, texto: textarea.value, modo: selectModo.value },
    });
  });

  const btnAnalisar = criarEl("button", {
    className: "btn btn-primario",
    text: "Analisar lista",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnAnalisar.addEventListener("click", () => {
    const analise = analisarImportacaoTexto(textarea.value, {
      colaboradoresExistentes: dadosLocais.colaboradores,
      gruposValidosIds: gruposIds,
    });
    if (!analise.ok) {
      onAtualizarEstadoEquipe({
        mensagem: analise.erro,
        tipoMensagem: "erro",
        importacao: { ...imp, texto: textarea.value, previa: null },
      });
      return;
    }
    onAtualizarEstadoEquipe({
      mensagem: null,
      importacao: { ...imp, texto: textarea.value, previa: analise },
    });
  });

  const labelArquivo = criarEl(
    "label",
    { className: "btn btn-secundario", attrs: { for: "eq-import-csv", tabindex: "0" } },
    [criarEl("span", { text: "Carregar arquivo CSV/TXT" })],
  );

  const btnFechar = criarEl("button", {
    className: "btn btn-secundario",
    text: "Fechar",
    attrs: { type: "button" },
  });
  btnFechar.addEventListener("click", () => {
    onAtualizarEstadoEquipe({
      importadorAberto: false,
      mensagem: null,
    });
  });

  const filhos = [
    criarEl("h3", { className: "titulo-subsecao", text: "Importar lista do Excel ou CSV" }),
    criarEl("p", {
      className: "texto-suave",
      text: "Copie as células no Excel e cole abaixo (ou carregue um CSV). Os dados ficam salvos apenas no navegador deste aparelho. Depois de importar, use o botão Edição rápida para ajustar grupos, cargos ou excluir quem saiu.",
    }),
    textarea,
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", { className: "campo-rotulo", text: "Quando encontrar pessoa já cadastrada", attrs: { for: "eq-import-modo" } }),
      criarSelectEstilizado(selectModo, { compacto: true }),
    ]),
    criarEl("div", { className: "acoes-linha" }, [
      btnAnalisar,
      labelArquivo,
      inputArquivoCSV,
      btnFechar,
    ]),
  ];

  if (imp.previa && imp.previa.ok) {
    const { itens, resumo, avisos } = imp.previa;
    const btnConfirmar = criarEl("button", {
      className: "btn btn-primario",
      text: `Confirmar importação (${resumo.total})`,
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnConfirmar.addEventListener("click", () => {
      onImportarListaColaboradores({
        itens,
        modo: selectModo.value,
      });
    });

    const tabela = criarEl("div", { className: "tabela-previa-wrap" }, [
      criarEl("table", { className: "tabela-previa" }, [
        criarEl("thead", {}, [
          criarEl("tr", {}, [
            criarEl("th", { text: "Ação" }),
            criarEl("th", { text: "Mat." }),
            criarEl("th", { text: "Nome" }),
            criarEl("th", { text: "Cargo" }),
            criarEl("th", { text: "Grupo" }),
            criarEl("th", { text: "Turno" }),
          ]),
        ]),
        criarEl(
          "tbody",
          {},
          itens.slice(0, 60).map((it) =>
            criarEl("tr", {}, [
              criarEl("td", {
                text: it.acao === "novo" ? "Novo" : "Atualizar",
              }),
              criarEl("td", { text: it.matricula || "-" }),
              criarEl("td", { text: encurtarNomeColaborador(it.nome) }),
              criarEl("td", { text: obterRotuloCargo(it.cargo, { curto: true }) || "-" }),
              criarEl("td", {
                text: it.grupoPendente
                  ? `${it.grupoId.toUpperCase()} (ajustar)`
                  : it.grupoId.toUpperCase(),
              }),
              criarEl("td", {
                text: it.turnoPadrao ? ROTULOS_TURNO[it.turnoPadrao] : "Não selecionado",
              }),
            ]),
          ),
        ),
      ]),
    ]);

    filhos.push(
      criarEl("div", { className: "caixa-confirmacao" }, [
        criarEl("p", {
          className: "caixa-confirmacao-texto",
          text: `Prévia: ${resumo.total} colaborador(es) (${resumo.novos} novo(s), ${resumo.existentes} já cadastrado(s)).`,
        }),
        ...(avisos || []).map((av) => criarEl("p", { className: "campo-ajuda", text: av })),
        tabela,
        itens.length > 60
          ? criarEl("p", {
              className: "campo-ajuda",
              text: `Mostrando os primeiros 60 de ${itens.length} registros. Todos serão importados.`,
            })
          : null,
        criarEl("div", { className: "acoes-linha" }, [btnConfirmar]),
      ]),
    );
  }

  container.append(criarEl("section", { className: "painel" }, filhos));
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
    onExcluirColaborador,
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
      criarEl("section", { className: "painel painel-alerta", attrs: { role: "alert" } }, [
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

  if (estadoEquipe.colaboradorExcecoesId) {
    const colabAlvo = dadosLocais.colaboradores.find(
      (c) => c.id === estadoEquipe.colaboradorExcecoesId,
    );
    if (colabAlvo) {
      renderPainelExcecoesColaborador(
        container,
        contexto,
        colabAlvo,
        gruposPorId.get(colabAlvo.grupoId) || null,
      );
      return;
    }
  }

  if (estadoEquipe.colaboradorMensalId) {
    const colabAlvo = dadosLocais.colaboradores.find(
      (c) => c.id === estadoEquipe.colaboradorMensalId,
    );
    if (colabAlvo) {
      renderPainelMensalColaborador(
        container,
        contexto,
        colabAlvo,
        gruposPorId.get(colabAlvo.grupoId) || null,
        postosCadastrados,
      );
      return;
    }
  }

  const ativos = dadosLocais.colaboradores.filter((c) => c.ativo !== false);
  const inativos = dadosLocais.colaboradores.filter((c) => c.ativo === false);

  const abrirAusenciaRapida = (tipoInicial, usarPeriodoInicial) => {
    const primeiroAtivo = ativos[0] ? ativos[0].id : "";
    onAtualizarEstadoEquipe({
      ausenciaRapidaAberta: true,
      ausenciaRapidaColabId: estadoEquipe.ausenciaRapidaColabId || primeiroAtivo,
      formularioAberto: false,
      importadorAberto: false,
      editandoId: null,
      mensagem: null,
      excecaoForm: {
        ...estadoEquipe.excecaoForm,
        modo: "excecao",
        tipo: tipoInicial,
        dataInicio: dataHojeISO,
        usarPeriodo: usarPeriodoInicial,
        dataFim: dataHojeISO,
        obs: "",
        conflitoPendente: null,
      },
    });
  };

  // 1. Cabeçalho e ações da equipe
  const btnNovo = criarEl("button", {
    className: estadoEquipe.formularioAberto
      ? "btn btn-secundario btn-compacto"
      : "btn btn-primario btn-compacto",
    text: estadoEquipe.formularioAberto ? "Fechar formulário" : "+ Novo colaborador",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnNovo.addEventListener("click", () => {
    if (estadoEquipe.formularioAberto) {
      onAtualizarEstadoEquipe({ formularioAberto: false, editandoId: null, mensagem: null });
    } else {
      onAtualizarEstadoEquipe({
        formularioAberto: true,
        importadorAberto: false,
        ausenciaRapidaAberta: false,
        editandoId: null,
        formNome: "",
        formMatricula: "",
        formCargo: "auxiliar_1",
        formGrupoId: grupos[0] ? grupos[0].id : "d1",
        formTurnoPadrao: "",
        formPostoPadrao: "",
        mensagem: null,
      });
    }
  });

  const btnImportar = criarEl("button", {
    className: estadoEquipe.importadorAberto
      ? "btn btn-primario btn-compacto"
      : "btn btn-secundario btn-compacto",
    text: "Importar Excel / CSV",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnImportar.addEventListener("click", () => {
    onAtualizarEstadoEquipe({
      importadorAberto: !estadoEquipe.importadorAberto,
      formularioAberto: false,
      ausenciaRapidaAberta: false,
      editandoId: null,
      mensagem: null,
    });
  });

  const btnEdicaoRapida =
    dadosLocais.colaboradores.length > 0
      ? criarEl("button", {
          className: estadoEquipe.modoEdicaoRapida
            ? "btn btn-primario btn-compacto"
            : "btn btn-secundario btn-compacto",
          text: estadoEquipe.modoEdicaoRapida ? "Sair da edição rápida" : "Edição rápida",
          attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
        })
      : null;
  if (btnEdicaoRapida) {
    btnEdicaoRapida.addEventListener("click", () => {
      onAtualizarEstadoEquipe({
        modoEdicaoRapida: !estadoEquipe.modoEdicaoRapida,
        mensagem: null,
      });
    });
  }

  let barraAusenciasRapidas = null;
  if (ativos.length > 0) {
    const btnCadAtestado = criarEl("button", {
      className:
        estadoEquipe.ausenciaRapidaAberta && estadoEquipe.excecaoForm.tipo === "atestado"
          ? "btn btn-primario btn-compacto"
          : "btn btn-secundario btn-compacto",
      text: "+ Cadastrar atestado",
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnCadAtestado.addEventListener("click", () => abrirAusenciaRapida("atestado", false));

    const btnCadFerias = criarEl("button", {
      className:
        estadoEquipe.ausenciaRapidaAberta && estadoEquipe.excecaoForm.tipo === "ferias"
          ? "btn btn-primario btn-compacto"
          : "btn btn-secundario btn-compacto",
      text: "+ Cadastrar férias",
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnCadFerias.addEventListener("click", () => abrirAusenciaRapida("ferias", true));

    const btnCadOutras = criarEl("button", {
      className:
        estadoEquipe.ausenciaRapidaAberta &&
        estadoEquipe.excecaoForm.tipo !== "atestado" &&
        estadoEquipe.excecaoForm.tipo !== "ferias"
          ? "btn btn-primario btn-compacto"
          : "btn btn-secundario btn-compacto",
      text: "+ Outras ausências",
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnCadOutras.addEventListener("click", () => abrirAusenciaRapida("folga_banco_horas", false));

    barraAusenciasRapidas = criarEl("div", { className: "filtros-barra" }, [
      criarEl("div", { className: "acoes-linha" }, [
        btnCadAtestado,
        btnCadFerias,
        btnCadOutras,
      ]),
    ]);
  }

  container.append(
    criarEl("section", { className: "painel" }, [
      criarEl("div", { className: "secao-cabecalho" }, [
        criarEl("div", {}, [
          criarEl("h2", { className: "titulo-secao", text: "Equipe de Prevenção de Perdas" }),
          criarEl("p", {
            className: "campo-ajuda",
            text: `${ativos.length} ativo(s)${inativos.length > 0 ? ` · ${inativos.length} inativo(s)` : ""} · Dados salvos somente neste aparelho.`,
          }),
        ]),
        criarEl("div", { className: "acoes-linha" }, [btnNovo, btnImportar, btnEdicaoRapida]),
      ]),
      barraAusenciasRapidas,
    ]),
  );

  if (estadoEquipe.ausenciaRapidaAberta && ativos.length > 0) {
    const exc = estadoEquipe.excecaoForm;
    const ativosOrdenados = [...ativos].sort((a, b) =>
      a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
    );
    const colabSelId = ativosOrdenados.some((c) => c.id === estadoEquipe.ausenciaRapidaColabId)
      ? estadoEquipe.ausenciaRapidaColabId
      : ativosOrdenados[0].id;

    const selectColab = criarEl(
      "select",
      { attrs: { id: "eq-rap-colab", disabled: dadosBloqueados ? "" : undefined } },
      ativosOrdenados.map((c) =>
        criarEl("option", {
          text: `${encurtarNomeColaborador(c.nome)}${c.matricula ? ` (${c.matricula})` : ""}`,
          attrs: { value: c.id, selected: c.id === colabSelId ? "" : undefined },
        }),
      ),
    );
    selectColab.addEventListener("change", () => {
      onAtualizarEstadoEquipe({
        ausenciaRapidaColabId: selectColab.value,
        excecaoForm: { ...exc, conflitoPendente: null },
      });
    });

    const selectTipoRap = criarEl(
      "select",
      { attrs: { id: "eq-rap-tipo", disabled: dadosBloqueados ? "" : undefined } },
      OPCOES_TIPO_EXCECAO.map((op) =>
        criarEl("option", {
          text: op.rotulo,
          attrs: { value: op.valor, selected: exc.tipo === op.valor ? "" : undefined },
        }),
      ),
    );
    selectTipoRap.addEventListener("change", () => {
      onAtualizarEstadoEquipe({
        excecaoForm: {
          ...exc,
          tipo: selectTipoRap.value,
          usarPeriodo: selectTipoRap.value === "ferias" ? true : exc.usarPeriodo,
          conflitoPendente: null,
        },
      });
    });

    const inputInicioRap = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-rap-inicio",
        type: "date",
        value: exc.dataInicio || dataHojeISO,
        required: "",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    inputInicioRap.addEventListener("change", () => {
      const novaInicio = inputInicioRap.value || dataHojeISO;
      const novaFim = !exc.usarPeriodo || (exc.dataFim && exc.dataFim < novaInicio) ? novaInicio : exc.dataFim;
      onAtualizarEstadoEquipe({
        excecaoForm: { ...exc, dataInicio: novaInicio, dataFim: novaFim, conflitoPendente: null },
      });
    });

    const checkPeriodoRap = criarEl("input", {
      attrs: {
        id: "eq-rap-periodo",
        type: "checkbox",
        checked: exc.usarPeriodo ? "" : undefined,
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    checkPeriodoRap.addEventListener("change", () => {
      onAtualizarEstadoEquipe({
        excecaoForm: {
          ...exc,
          usarPeriodo: checkPeriodoRap.checked,
          dataFim: exc.dataFim || exc.dataInicio || dataHojeISO,
          conflitoPendente: null,
        },
      });
    });

    const inputFimRap = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-rap-fim",
        type: "date",
        value: exc.dataFim || exc.dataInicio || dataHojeISO,
        min: exc.dataInicio || dataHojeISO,
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    inputFimRap.addEventListener("change", () => {
      onAtualizarEstadoEquipe({
        excecaoForm: { ...exc, dataFim: inputFimRap.value, conflitoPendente: null },
      });
    });

    const inputObsRap = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "eq-rap-obs",
        type: "text",
        value: exc.obs || "",
        maxlength: String(MAX_OBS_LENGTH),
        placeholder: "Opcional (não informe CID ou diagnósticos médicos)",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    inputObsRap.addEventListener("input", () => {
      exc.obs = inputObsRap.value;
    });

    const btnFecharRap = criarEl("button", {
      className: "btn btn-secundario",
      text: "Fechar",
      attrs: { type: "button" },
    });
    btnFecharRap.addEventListener("click", () => {
      onAtualizarEstadoEquipe({
        ausenciaRapidaAberta: false,
        excecaoForm: { ...exc, conflitoPendente: null },
      });
    });

    const tituloRap =
      exc.tipo === "atestado"
        ? "Cadastrar atestado"
        : exc.tipo === "ferias"
          ? "Cadastrar férias"
          : "Cadastrar ausência / exceção";

    const formRap = criarEl("form", { className: "formulario" }, [
      criarEl("h3", { className: "titulo-subsecao", text: tituloRap }),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", { className: "campo-rotulo", text: "Colaborador", attrs: { for: "eq-rap-colab" } }),
          criarSelectEstilizado(selectColab),
        ]),
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", { className: "campo-rotulo", text: "Tipo", attrs: { for: "eq-rap-tipo" } }),
          criarSelectEstilizado(selectTipoRap),
        ]),
      ]),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: exc.usarPeriodo ? "Data inicial" : "Data",
            attrs: { for: "eq-rap-inicio" },
          }),
          inputInicioRap,
        ]),
        exc.usarPeriodo
          ? criarEl("div", { className: "campo-grupo" }, [
              criarEl("label", { className: "campo-rotulo", text: "Data final", attrs: { for: "eq-rap-fim" } }),
              inputFimRap,
            ])
          : null,
      ]),
      criarEl("label", { className: "check-linha" }, [
        checkPeriodoRap,
        criarEl("span", { text: "Vários dias seguidos (período)" }),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Observação (opcional)", attrs: { for: "eq-rap-obs" } }),
        inputObsRap,
        criarEl("p", {
          className: "campo-ajuda",
          text: "Privacidade (LGPD): não informe CID, exames ou diagnósticos médicos.",
        }),
      ]),
      criarEl("div", { className: "acoes-linha" }, [
        criarEl("button", {
          className: "btn btn-primario",
          text: "Salvar registro",
          attrs: { type: "submit", disabled: dadosBloqueados ? "" : undefined },
        }),
        btnFecharRap,
      ]),
    ]);

    formRap.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (dadosBloqueados) return;
      const inicioISO = inputInicioRap.value;
      const fimISO = exc.usarPeriodo ? inputFimRap.value : inicioISO;
      if (!inicioISO || !fimISO) {
        onAtualizarEstadoEquipe({ mensagem: "Informe as datas do registro.", tipoMensagem: "erro" });
        return;
      }
      if (fimISO < inicioISO) {
        onAtualizarEstadoEquipe({
          mensagem: "A data final não pode ser anterior à data inicial.",
          tipoMensagem: "erro",
        });
        return;
      }
      const { conflitos } = detectarConflitosPeriodo(dadosLocais, selectColab.value, inicioISO, fimISO);
      if (conflitos.length > 0) {
        onAtualizarEstadoEquipe({
          mensagem: null,
          ausenciaRapidaColabId: selectColab.value,
          excecaoForm: {
            ...exc,
            obs: inputObsRap.value,
            conflitoPendente: {
              colaboradorId: selectColab.value,
              inicioISO,
              fimISO,
              tipo: selectTipoRap.value,
              obs: inputObsRap.value,
              conflitos,
            },
          },
        });
        return;
      }
      contexto.onSalvarExcecaoPeriodo({
        colaboradorId: selectColab.value,
        inicioISO,
        fimISO,
        tipo: selectTipoRap.value,
        obs: inputObsRap.value,
        confirmarSubstituicao: false,
      });
    });

    const filhosPainelRap = [formRap];
    if (exc.conflitoPendente) {
      const cp = exc.conflitoPendente;
      const btnConf = criarEl("button", {
        className: "btn btn-primario btn-compacto",
        text: "Substituir existentes",
        attrs: { type: "button" },
      });
      btnConf.addEventListener("click", () => {
        contexto.onSalvarExcecaoPeriodo({
          colaboradorId: cp.colaboradorId || colabSelId,
          inicioISO: cp.inicioISO,
          fimISO: cp.fimISO,
          tipo: cp.tipo,
          obs: cp.obs,
          confirmarSubstituicao: true,
        });
      });
      const btnCanc = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Cancelar",
        attrs: { type: "button" },
      });
      btnCanc.addEventListener("click", () => {
        onAtualizarEstadoEquipe({ excecaoForm: { ...exc, conflitoPendente: null } });
      });
      filhosPainelRap.push(
        criarEl("div", { className: "caixa-confirmacao", attrs: { role: "alert" } }, [
          criarEl("p", {
            className: "caixa-confirmacao-texto",
            text: `Já existem ${cp.conflitos.length} registro(s) nesse período para este colaborador. Deseja substituir?`,
          }),
          criarEl("div", { className: "acoes-linha" }, [btnCanc, btnConf]),
        ]),
      );
    }

    container.append(criarEl("section", { className: "painel" }, filhosPainelRap));
  }

  if (estadoEquipe.importadorAberto) {
    renderPainelImportacao(container, contexto, grupos);
  }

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
        placeholder: "Primeiro e segundo nome",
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

    const criarOpcaoGrupo = (g, selecionadoId) => {
      const ate = obterVigenciaGrupo(g);
      const rotulo = ate ? `${g.nome} (até ${formatarDataBR(ate)})` : g.nome;
      return criarEl("option", {
        text: rotulo,
        attrs: {
          value: g.id,
          selected: selecionadoId === g.id ? "" : undefined,
        },
      });
    };

    const cargoInicialForm = estadoEquipe.formCargo || "";
    const gruposPermitidosForm = filtrarGruposPorCargo(grupos, cargoInicialForm);
    const grupoInicialSel = gruposPermitidosForm.some((g) => g.id === estadoEquipe.formGrupoId)
      ? estadoEquipe.formGrupoId
      : gruposPermitidosForm[0]?.id || "d1";

    const selectGrupo = criarEl("select", {
      attrs: { id: "eq-form-grupo", disabled: dadosBloqueados ? "" : undefined },
    });

    const popularOpcoesGrupo = (cargoSelecionado, grupoPreferido) => {
      const permitidos = filtrarGruposPorCargo(grupos, cargoSelecionado);
      const selId = permitidos.some((g) => g.id === grupoPreferido)
        ? grupoPreferido
        : permitidos[0]?.id || "d1";

      selectGrupo.replaceChildren();
      if (!cargoSelecionado) {
        const opGrupos = grupos.filter((g) => (g.perfil || "operacao") === "operacao");
        const gestGrupos = grupos.filter((g) => g.perfil === "gestao");
        selectGrupo.append(
          criarEl(
            "optgroup",
            { attrs: { label: "Operação (Prevenção Nível 1 e 2)" } },
            opGrupos.map((g) => criarOpcaoGrupo(g, selId)),
          ),
          criarEl(
            "optgroup",
            { attrs: { label: "Gestão (Encarregado, Supervisor e Gerente)" } },
            gestGrupos.map((g) => criarOpcaoGrupo(g, selId)),
          ),
        );
      } else {
        selectGrupo.append(...permitidos.map((g) => criarOpcaoGrupo(g, selId)));
      }
      selectGrupo.value = selId;
    };

    popularOpcoesGrupo(cargoInicialForm, grupoInicialSel);
    selectCargo.addEventListener("change", () => {
      popularOpcoesGrupo(selectCargo.value, selectGrupo.value);
    });

    const selectTurno = criarEl(
      "select",
      {
        attrs: { id: "eq-form-turno", disabled: dadosBloqueados ? "" : undefined },
      },
      [
        criarEl("option", {
          text: "Não selecionado",
          attrs: { value: "", selected: !(estadoEquipe.formTurnoPadrao || "") ? "" : undefined },
        }),
        ...TURNOS_VALIDOS.map((tId) =>
          criarEl("option", {
            text:
              tId === "abertura"
                ? "Abertura (07:45 às 17:39)"
                : tId === "intermedio"
                  ? "Intermediário (09:00 às 18:54)"
                  : "Fechamento (11:00 às 20:54)",
            attrs: {
              value: tId,
              selected: (estadoEquipe.formTurnoPadrao || "") === tId ? "" : undefined,
            },
          }),
        ),
      ],
    );

    const selectPosto = criarSelectPostosEquipe(
      "eq-form-posto",
      estadoEquipe.formPostoPadrao || "",
      postosCadastrados,
      dadosBloqueados,
    );

    const btnCancelarForm = criarEl("button", {
      className: "btn btn-secundario",
      text: "Cancelar",
      attrs: { type: "button" },
    });
    btnCancelarForm.addEventListener("click", () => {
      onAtualizarEstadoEquipe({ formularioAberto: false, editandoId: null, mensagem: null });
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
        criarSelectEstilizado(selectCargo),
      ]),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", { className: "campo-rotulo", text: "Grupo", attrs: { for: "eq-form-grupo" } }),
          criarSelectEstilizado(selectGrupo),
        ]),
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: "Turno padrão",
            attrs: { for: "eq-form-turno" },
          }),
          criarSelectEstilizado(selectTurno),
        ]),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Posto mensal padrão (opcional)",
          attrs: { for: "eq-form-posto" },
        }),
        criarSelectEstilizado(selectPosto),
        criarEl("p", {
          className: "campo-ajuda",
          text: 'Se o turno ou posto mudar por mês, use o botão "Mês" no colaborador após salvar.',
        }),
      ]),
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
        postoPadrao: selectPosto.value,
      };
      if (editando) {
        onAtualizarColaborador({ colaboradorId: estadoEquipe.editandoId, ...payload });
      } else {
        onAdicionarColaborador(payload);
      }
    });

    container.append(criarEl("section", { className: "painel" }, [formColab]));
  }

  // 3. Busca e filtros + Lista compacta da equipe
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
    [{ id: "todos", nome: "Todos" }, ...grupos.map((g) => ({ id: g.id, nome: g.nome }))].map(
      (op) => {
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
      },
    ),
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
  const mesAtualISO = dataHojeISO.slice(0, 7);

  const renderListaFiltrada = (termoBusca) => {
    const termo = (termoBusca || "").trim().toLowerCase();
    const filtrados = dadosLocais.colaboradores
      .filter((c) => (estadoEquipe.mostrarInativos ? true : c.ativo !== false))
      .filter((c) => (grupoFiltroAtivo === "todos" ? true : c.grupoId === grupoFiltroAtivo))
      .filter((c) => {
        if (!termo) return true;
        return (
          c.nome.toLowerCase().includes(termo) ||
          (c.matricula || "").toLowerCase().includes(termo)
        );
      })
      .sort((a, b) => {
        if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
        return a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" });
      });

    if (filtrados.length === 0) {
      areaLista.replaceChildren(
        criarEl("section", { className: "painel" }, [
          criarEl("p", {
            className: "texto-suave",
            text:
              dadosLocais.colaboradores.length === 0
                ? 'Nenhum colaborador cadastrado ainda. Use "+ Novo colaborador" ou "Importar Excel / CSV".'
                : "Nenhum colaborador encontrado com os filtros atuais.",
          }),
        ]),
      );
      return;
    }

    const linhas = filtrados.map((colab) => {
      const grupo = gruposPorId.get(colab.grupoId) || null;
      const vigenciaAte = obterVigenciaGrupo(grupo);
      const mapaExc = (dadosLocais.excecoes && dadosLocais.excecoes[colab.id]) || {};
      const totalExcFuturas = Object.keys(mapaExc).filter((d) => d >= dataHojeISO).length;
      const mapaMensal = colab.alocacaoMensal || {};
      const totalMeses = Object.keys(mapaMensal).length;
      const mensalAtual = mapaMensal[mesAtualISO];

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
      }
      if (vigenciaAte) {
        tags.push(
          criarEl("span", {
            className: "pill-parcial",
            text: `Até ${formatarDataBR(vigenciaAte).slice(0, 5)}`,
          }),
        );
      }
      if (totalMeses > 0) {
        tags.push(
          criarEl("span", {
            className: "pill-mensal",
            text: mensalAtual?.turno
              ? `Mês: ${ROTULOS_TURNO[mensalAtual.turno]}`
              : `${totalMeses} mês(es)`,
          }),
        );
      }
      if (!colab.ativo) {
        tags.push(criarEl("span", { className: "pill-inativo", text: "Inativo" }));
      }

      const detalhes = [
        `Turno: ${ROTULOS_TURNO[colab.turnoPadrao || ""] || "Não selecionado"}`,
      ];
      if (colab.postoPadrao) detalhes.push(`Posto: ${colab.postoPadrao}`);
      if (totalExcFuturas > 0) detalhes.push(`${totalExcFuturas} ausência(s)`);

      let controlesRapidos = null;
      if (estadoEquipe.modoEdicaoRapida && !dadosBloqueados) {
        const gruposDoPerfil = filtrarGruposPorCargo(grupos, colab.cargo || "");
        const selGrupoRapido = criarEl(
          "select",
          {
            attrs: { "aria-label": `Grupo de ${encurtarNomeColaborador(colab.nome)}` },
          },
          gruposDoPerfil.map((g) =>
            criarEl("option", {
              text: `Grupo ${g.nome}`,
              attrs: { value: g.id, selected: colab.grupoId === g.id ? "" : undefined },
            }),
          ),
        );
        selGrupoRapido.addEventListener("change", () => {
          onAtualizarColaborador({
            colaboradorId: colab.id,
            grupoId: selGrupoRapido.value,
            silencioso: true,
          });
        });

        const selCargoRapido = criarEl(
          "select",
          {
            attrs: { "aria-label": `Cargo de ${encurtarNomeColaborador(colab.nome)}` },
          },
          [
            criarEl("option", {
              text: "Cargo: não inf.",
              attrs: { value: "", selected: !colab.cargo ? "" : undefined },
            }),
            ...CARGOS_PP.map((c) =>
              criarEl("option", {
                text: c.curto,
                attrs: { value: c.id, selected: colab.cargo === c.id ? "" : undefined },
              }),
            ),
          ],
        );
        selCargoRapido.addEventListener("change", () => {
          const novoCargo = selCargoRapido.value;
          const permitidos = filtrarGruposPorCargo(grupos, novoCargo);
          const payloadRapido = {
            colaboradorId: colab.id,
            cargo: novoCargo,
            silencioso: true,
          };
          if (!permitidos.some((g) => g.id === colab.grupoId) && permitidos[0]) {
            payloadRapido.grupoId = permitidos[0].id;
          }
          onAtualizarColaborador(payloadRapido);
        });

        const selTurnoRapido = criarEl(
          "select",
          {
            attrs: { "aria-label": `Turno de ${encurtarNomeColaborador(colab.nome)}` },
          },
          [
            criarEl("option", {
              text: "Turno: não sel.",
              attrs: { value: "", selected: !(colab.turnoPadrao || "") ? "" : undefined },
            }),
            ...TURNOS_VALIDOS.map((tId) =>
              criarEl("option", {
                text: ROTULOS_TURNO[tId],
                attrs: { value: tId, selected: (colab.turnoPadrao || "") === tId ? "" : undefined },
              }),
            ),
          ],
        );
        selTurnoRapido.addEventListener("change", () => {
          onAtualizarColaborador({
            colaboradorId: colab.id,
            turnoPadrao: selTurnoRapido.value,
            silencioso: true,
          });
        });

        controlesRapidos = criarEl("div", { className: "edicao-rapida-grade" }, [
          criarSelectEstilizado(selGrupoRapido, { compacto: true }),
          criarSelectEstilizado(selCargoRapido, { compacto: true }),
          criarSelectEstilizado(selTurnoRapido, { compacto: true }),
        ]);
      }

      const abrirPainelColabAusencia = (tipoInicial, usarPeriodoInicial) => {
        onAtualizarEstadoEquipe({
          colaboradorExcecoesId: colab.id,
          ausenciaRapidaAberta: false,
          mensagem: null,
          excecaoForm: {
            ...estadoEquipe.excecaoForm,
            modo: "excecao",
            tipo: tipoInicial,
            dataInicio: dataHojeISO,
            usarPeriodo: usarPeriodoInicial,
            dataFim: dataHojeISO,
            obs: "",
            conflitoPendente: null,
            trocaEmEdicao: null,
            trocaDataFolga: dataHojeISO,
            trocaDataTrabalho: "",
            trocaObs: "",
          },
        });
      };

      const btnAtestado = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Atestado",
        attrs: { type: "button" },
      });
      btnAtestado.addEventListener("click", () => abrirPainelColabAusencia("atestado", false));

      const btnFerias = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Férias",
        attrs: { type: "button" },
      });
      btnFerias.addEventListener("click", () => abrirPainelColabAusencia("ferias", true));

      const btnOutrasAusencias = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Outras ausências",
        attrs: { type: "button" },
      });
      btnOutrasAusencias.addEventListener("click", () =>
        abrirPainelColabAusencia("folga_banco_horas", false),
      );

      const btnMensal = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Mês",
        attrs: { type: "button", title: "Turno e posto por mês" },
      });
      btnMensal.addEventListener("click", () => {
        onAtualizarEstadoEquipe({
          colaboradorMensalId: colab.id,
          mesMensalSelecionado: mesAtualISO,
          mensagem: null,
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
          importadorAberto: false,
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
        className: "btn-link-micro",
        text: colab.ativo ? "Desativar" : "Reativar",
        attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
      });
      btnAtivo.addEventListener("click", () => {
        onAlternarAtivoColaborador({ colaboradorId: colab.id, ativo: !colab.ativo });
      });

      const btnExcluir = criarEl("button", {
        className: "btn-link-micro perigo",
        text: "Excluir",
        attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
      });
      btnExcluir.addEventListener("click", () => {
        onAtualizarEstadoEquipe({
          confirmandoExclusaoId: colab.id,
          mensagem: null,
        });
      });

      let caixaExclusao = null;
      if (estadoEquipe.confirmandoExclusaoId === colab.id) {
        const btnConfExc = criarEl("button", {
          className: "btn btn-perigo btn-compacto",
          text: "Sim, excluir permanentemente",
          attrs: { type: "button" },
        });
        btnConfExc.addEventListener("click", () => {
          onExcluirColaborador({ colaboradorId: colab.id, nome: colab.nome });
        });

        const btnCancExc = criarEl("button", {
          className: "btn btn-secundario btn-compacto",
          text: "Cancelar",
          attrs: { type: "button" },
        });
        btnCancExc.addEventListener("click", () => {
          onAtualizarEstadoEquipe({ confirmandoExclusaoId: null });
        });

        caixaExclusao = criarEl("div", { className: "caixa-confirmacao perigo", attrs: { role: "alert" } }, [
          criarEl("p", {
            className: "caixa-confirmacao-texto",
            text: `Excluir permanentemente ${colab.nome}? Isso remove o colaborador e também suas exceções e ajustes diários. Se quiser manter o histórico, use Desativar.`,
          }),
          criarEl("div", { className: "acoes-linha" }, [btnCancExc, btnConfExc]),
        ]);
      }

      return criarEl(
        "li",
        { className: colab.ativo ? "colab-linha" : "colab-linha inativo" },
        [
          criarEl("div", { className: "colab-topo" }, [
            criarEl("div", { className: "alocacao-resumo-pessoa" }, [
              criarEl("strong", {
                className: "alocacao-nome",
                text: encurtarNomeColaborador(colab.nome),
              }),
              criarEl("div", { className: "alocacao-identidade" }, tags),
              criarEl("p", { className: "colab-meta", text: detalhes.join(" · ") }),
            ]),
            criarEl("div", { className: "alocacao-acoes-micro" }, [btnAtivo, btnExcluir]),
          ]),
          controlesRapidos,
          criarEl("div", { className: "acoes-linha" }, [
            btnAtestado,
            btnFerias,
            btnOutrasAusencias,
            btnMensal,
            btnEditar,
          ]),
          caixaExclusao,
        ],
      );
    });

    areaLista.replaceChildren(
      criarEl("section", { className: "painel" }, [
        criarEl("ul", { className: "lista-linhas" }, linhas),
      ]),
    );
  };

  inputBusca.addEventListener("input", () => {
    estadoEquipe.busca = inputBusca.value;
    renderListaFiltrada(inputBusca.value);
  });

  if (dadosLocais.colaboradores.length > 0) {
    container.append(
      criarEl("section", { className: "painel" }, [
        inputBusca,
        chipsGrupo,
        blocoInativosCheck,
      ]),
    );
  }

  renderListaFiltrada(estadoEquipe.busca || "");
  container.append(areaLista);
}
