/**
 * Tela de Equipe redesenhada com foco em clareza para gestores:
 * cabeçalho limpo, linhas com apenas 2 ações (Ausências e Editar) e modais
 * centralizados com controles totalmente estilizados.
 */

import { somarDias } from "../motor.js";
import { TURNOS_VALIDOS } from "../disponibilidade.js";
import { analisarImportacaoTexto } from "../importador.js";
import {
  MAX_MATRICULA_LENGTH,
  MAX_NOME_LENGTH,
  MAX_OBS_LENGTH,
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
  criarSeletorDataEstilizado,
  criarSeletorMesEstilizado,
  ehCargoGestao,
  encurtarNomeColaborador,
  formatarDataBR,
  obterClasseCargo,
  obterClassePosto,
  obterRotuloCargo,
} from "../ui.js";

const OPCOES_OUTRAS_AUSENCIAS = Object.freeze([
  { valor: "folga_banco_horas", rotulo: "Folga de banco de horas" },
  { valor: "folga_feriado", rotulo: "Folga de feriado" },
  { valor: "folga_extra", rotulo: "Folga extra" },
  { valor: "afastamento", rotulo: "Afastamento" },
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

function obterPerfilColaborador(colab, grupo) {
  if (colab && colab.cargo) {
    return ehCargoGestao(colab.cargo) ? "gestao" : "auxiliares";
  }
  return grupo && grupo.perfil === "gestao" ? "gestao" : "auxiliares";
}

export function filtrarColaboradoresEquipe(
  colaboradores = [],
  gruposPorId = new Map(),
  {
    busca = "",
    filtroPerfil = "todos",
    filtroTurno = "todos",
    filtroGrupo = "todos",
    mostrarInativos = false,
  } = {},
) {
  const termo = String(busca || "").trim().toLowerCase();
  return colaboradores
    .filter((c) => (mostrarInativos ? true : c.ativo !== false))
    .filter((c) => {
      if (filtroPerfil === "todos") return true;
      const grupo = gruposPorId.get(c.grupoId) || null;
      return obterPerfilColaborador(c, grupo) === filtroPerfil;
    })
    .filter((c) => {
      if (filtroTurno === "todos") return true;
      if (filtroTurno === "sem_turno") return !c.turnoPadrao;
      return c.turnoPadrao === filtroTurno;
    })
    .filter((c) => (filtroGrupo === "todos" ? true : c.grupoId === filtroGrupo))
    .filter((c) => {
      if (!termo) return true;
      return (
        c.nome.toLowerCase().includes(termo) ||
        (c.matricula || "").toLowerCase().includes(termo)
      );
    })
    .sort((a, b) => {
      if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
      return encurtarNomeColaborador(a.nome).localeCompare(
        encurtarNomeColaborador(b.nome),
        "pt-BR",
        { sensitivity: "base" },
      );
    });
}

function filtrarGruposPorCargo(grupos, cargoId) {
  if (!cargoId) return grupos;
  const perfil = ehCargoGestao(cargoId) ? "gestao" : "operacao";
  const filtrados = grupos.filter((g) => (g.perfil || "operacao") === perfil);
  return filtrados.length > 0 ? filtrados : grupos;
}

function formatarMesCurto(mesISO) {
  const [ano, mes] = mesISO.split("-");
  const nome = NOMES_MESES_CURTOS[Number(mes) - 1] || mes;
  return `${nome}/${ano}`;
}

function criarSelectPostosEquipe(id, valorAtual, postosCadastrados, disabled = false) {
  const opcoes = [
    criarEl("option", {
      text: "Sem posto definido",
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
  return criarEl("select", { attrs: { id, disabled: disabled ? "" : undefined } }, opcoes);
}

function montarEstruturaModal(modalEl, titulo, corpoFilhos, rodapeFilhos, onFechar) {
  const btnFechar = criarEl("button", {
    className: "modal-btn-fechar",
    text: "×",
    attrs: { type: "button", "aria-label": "Fechar janela" },
  });
  btnFechar.addEventListener("click", onFechar);

  const cabecalho = criarEl("div", { className: "modal-cabecalho" }, [
    criarEl("h2", { className: "modal-titulo", text: titulo, attrs: { id: "modal-app-titulo" } }),
    btnFechar,
  ]);

  const corpo = criarEl("div", { className: "modal-corpo" }, corpoFilhos);
  const rodape =
    rodapeFilhos && rodapeFilhos.length > 0
      ? criarEl("div", { className: "modal-rodape" }, rodapeFilhos)
      : null;

  if (rodape) {
    modalEl.replaceChildren(cabecalho, corpo, rodape);
  } else {
    modalEl.replaceChildren(cabecalho, corpo);
  }
  if (!modalEl.open && typeof modalEl.showModal === "function") {
    modalEl.showModal();
  }
}

/* =========================================================
   MODAL 1: NOVO / EDITAR COLABORADOR (+ TURNO MENSAL + EXCLUIR)
   ========================================================= */
function renderModalColaborador(modalEl, contexto, grupos, postosCadastrados, fecharModal) {
  const {
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    estadoEquipe,
    onAtualizarEstadoEquipe,
    onAdicionarColaborador,
    onAtualizarColaborador,
    onAlternarAtivoColaborador,
    onExcluirColaborador,
    onSalvarAlocacaoMensal,
    onRemoverAlocacaoMensal,
  } = contexto;

  const colabEditando = estadoEquipe.modalColaboradorId
    ? dadosLocais.colaboradores.find((c) => c.id === estadoEquipe.modalColaboradorId) || null
    : null;
  const editando = Boolean(colabEditando);

  const inputNome = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "modal-colab-nome",
      type: "text",
      value: colabEditando ? colabEditando.nome : "",
      maxlength: String(MAX_NOME_LENGTH),
      placeholder: "Primeiro e segundo nome",
      required: "",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });

  const inputMatricula = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "modal-colab-mat",
      type: "text",
      inputmode: "numeric",
      value: colabEditando ? colabEditando.matricula || "" : "",
      maxlength: String(MAX_MATRICULA_LENGTH),
      placeholder: "Opcional",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });

  const cargoInicial = colabEditando ? colabEditando.cargo || "" : "auxiliar_1";
  const selectCargo = criarEl(
    "select",
    { attrs: { id: "modal-colab-cargo", disabled: dadosBloqueados ? "" : undefined } },
    [
      criarEl("option", {
        text: "Não informado",
        attrs: { value: "", selected: !cargoInicial ? "" : undefined },
      }),
      ...CARGOS_PP.map((c) =>
        criarEl("option", {
          text: c.nome,
          attrs: { value: c.id, selected: cargoInicial === c.id ? "" : undefined },
        }),
      ),
    ],
  );

  const selectGrupo = criarEl("select", {
    attrs: { id: "modal-colab-grupo", disabled: dadosBloqueados ? "" : undefined },
  });

  const criarOpcaoGrupo = (g, selId) => {
    const ate = obterVigenciaGrupo(g);
    const rotulo = ate ? `Grupo ${g.nome} (até ${formatarDataBR(ate)})` : `Grupo ${g.nome}`;
    return criarEl("option", {
      text: rotulo,
      attrs: { value: g.id, selected: selId === g.id ? "" : undefined },
    });
  };

  const popularGrupos = (cargoId, grupoPreferido) => {
    const permitidos = filtrarGruposPorCargo(grupos, cargoId);
    const selId = permitidos.some((g) => g.id === grupoPreferido)
      ? grupoPreferido
      : permitidos[0]?.id || "d1";
    selectGrupo.replaceChildren();
    if (!cargoId) {
      const op = grupos.filter((g) => (g.perfil || "operacao") === "operacao");
      const gest = grupos.filter((g) => g.perfil === "gestao");
      selectGrupo.append(
        criarEl("optgroup", { attrs: { label: "Operação" } }, op.map((g) => criarOpcaoGrupo(g, selId))),
        criarEl("optgroup", { attrs: { label: "Gestão" } }, gest.map((g) => criarOpcaoGrupo(g, selId))),
      );
    } else {
      selectGrupo.append(...permitidos.map((g) => criarOpcaoGrupo(g, selId)));
    }
    selectGrupo.value = selId;
  };

  popularGrupos(cargoInicial, colabEditando ? colabEditando.grupoId : "d1");

  const turnoInicial = colabEditando ? colabEditando.turnoPadrao || "" : "";
  const selectTurno = criarEl(
    "select",
    { attrs: { id: "modal-colab-turno", disabled: dadosBloqueados ? "" : undefined } },
    [
      criarEl("option", {
        text: "Não selecionado",
        attrs: { value: "", selected: !turnoInicial ? "" : undefined },
      }),
      criarEl("option", {
        text: "Abertura (07:45 às 17:39)",
        attrs: { value: "abertura", selected: turnoInicial === "abertura" ? "" : undefined },
      }),
      criarEl("option", {
        text: "Intermediário (09:00 às 18:54)",
        attrs: { value: "intermedio", selected: turnoInicial === "intermedio" ? "" : undefined },
      }),
      criarEl("option", {
        text: "Fechamento (11:00 às 20:54)",
        attrs: { value: "fechamento", selected: turnoInicial === "fechamento" ? "" : undefined },
      }),
    ],
  );

  const selectPosto = criarSelectPostosEquipe(
    "modal-colab-posto",
    colabEditando ? colabEditando.postoPadrao || "" : "",
    postosCadastrados,
    dadosBloqueados,
  );

  selectCargo.addEventListener("change", () => {
    popularGrupos(selectCargo.value, selectGrupo.value);
    const ehGestao = ehCargoGestao(selectCargo.value);
    const temOpcaoGestao = Array.from(selectPosto.options).some((opt) => opt.value === "Gestão");
    if (ehGestao && !selectPosto.value && temOpcaoGestao) {
      selectPosto.value = "Gestão";
    } else if (!ehGestao && selectPosto.value === "Gestão") {
      selectPosto.value = "";
    }
  });

  const checkCftv = criarEl("input", {
    attrs: {
      id: "modal-colab-cftv",
      type: "checkbox",
      checked: colabEditando && colabEditando.habilitadoCftv ? "" : undefined,
      disabled: dadosBloqueados ? "" : undefined,
    },
  });

  const formId = "form-modal-colaborador";
  const form = criarEl("form", { className: "formulario", attrs: { id: formId } }, [
    criarEl("div", { className: "grade-duas-colunas" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Nome", attrs: { for: "modal-colab-nome" } }),
        inputNome,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Matrícula (opcional)",
          attrs: { for: "modal-colab-mat" },
        }),
        inputMatricula,
      ]),
    ]),
    criarEl("div", { className: "grade-duas-colunas" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Cargo", attrs: { for: "modal-colab-cargo" } }),
        criarSelectEstilizado(selectCargo),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Grupo", attrs: { for: "modal-colab-grupo" } }),
        criarSelectEstilizado(selectGrupo),
      ]),
    ]),
    criarEl("div", { className: "grade-duas-colunas" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Turno padrão",
          attrs: { for: "modal-colab-turno" },
        }),
        criarSelectEstilizado(selectTurno),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Posto mensal (opcional)",
          attrs: { for: "modal-colab-posto" },
        }),
        criarSelectEstilizado(selectPosto),
      ]),
    ]),
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", { className: "check-linha" }, [
        checkCftv,
        criarEl("span", { text: "Habilitado para CFTV" }),
      ]),
      criarEl("span", {
        className: "campo-ajuda",
        text: "Normalmente Prevenção Nível 2 (outros cargos continuam permitidos em exceção).",
      }),
    ]),
  ]);

  form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;
    const payload = {
      nome: inputNome.value,
      matricula: inputMatricula.value,
      cargo: selectCargo.value,
      grupoId: selectGrupo.value,
      turnoPadrao: selectTurno.value,
      postoPadrao: selectPosto.value,
      habilitadoCftv: checkCftv.checked,
    };
    if (editando) {
      onAtualizarColaborador({ colaboradorId: colabEditando.id, ...payload });
    } else {
      onAdicionarColaborador(payload);
    }
  });

  const corpoFilhos = [];
  if (estadoEquipe.erroModal) {
    corpoFilhos.push(
      criarEl("div", { className: "feedback-inline erro", attrs: { role: "alert" } }, [
        criarEl("span", { text: estadoEquipe.erroModal }),
      ]),
    );
  }
  corpoFilhos.push(form);

  // Em modo edição: turno/posto por mês específico (recolhível) e zona de desativar/excluir
  if (editando) {
    const mesSel = estadoEquipe.mesMensalSelecionado || dataHojeISO.slice(0, 7);
    const mapaMensal = colabEditando.alocacaoMensal || {};
    const regMes = mapaMensal[mesSel] || { turno: "", posto: "" };
    const mesesLista = Object.entries(mapaMensal).sort(([a], [b]) => (a < b ? -1 : 1));

    const { wrap: seletorMesWrap, input: inputMes } = criarSeletorMesEstilizado({
      id: "modal-mensal-mes",
      value: mesSel,
      disabled: dadosBloqueados,
      onChange: (novoMes) => {
        if (novoMes) onAtualizarEstadoEquipe({ mesMensalSelecionado: novoMes });
      },
    });

    const selectTurnoMes = criarEl(
      "select",
      { attrs: { id: "modal-mensal-turno", disabled: dadosBloqueados ? "" : undefined } },
      [
        criarEl("option", {
          text: "Usar padrão",
          attrs: { value: "", selected: !regMes.turno ? "" : undefined },
        }),
        ...TURNOS_VALIDOS.map((tId) =>
          criarEl("option", {
            text: ROTULOS_TURNO[tId],
            attrs: { value: tId, selected: regMes.turno === tId ? "" : undefined },
          }),
        ),
      ],
    );

    const selectPostoMes = criarSelectPostosEquipe(
      "modal-mensal-posto",
      regMes.posto || "",
      postosCadastrados,
      dadosBloqueados,
    );

    const btnSalvarMes = criarEl("button", {
      className: "btn btn-secundario btn-compacto",
      text: "Aplicar neste mês",
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnSalvarMes.addEventListener("click", () => {
      onSalvarAlocacaoMensal({
        colaboradorId: colabEditando.id,
        mesISO: inputMes.value,
        turno: selectTurnoMes.value,
        posto: selectPostoMes.value,
      });
    });

    const tagsMeses =
      mesesLista.length > 0
        ? criarEl(
            "div",
            { className: "lista-postos-tags" },
            mesesLista.map(([mISO, reg]) => {
              const partes = [formatarMesCurto(mISO)];
              if (reg.turno) partes.push(ROTULOS_TURNO[reg.turno]);
              if (reg.posto) partes.push(reg.posto);
              const btnRem = criarEl("button", {
                className: "posto-tag-remover",
                text: "×",
                attrs: { type: "button", "aria-label": `Remover definição de ${mISO}` },
              });
              btnRem.addEventListener("click", () => {
                onRemoverAlocacaoMensal({ colaboradorId: colabEditando.id, mesISO: mISO });
              });
              return criarEl("span", { className: "posto-tag" }, [
                criarEl("span", { text: partes.join(" · ") }),
                btnRem,
              ]);
            }),
          )
        : null;

    corpoFilhos.push(
      criarEl("details", { className: "acordeao-legal", attrs: { open: mesesLista.length > 0 ? "" : undefined } }, [
        criarEl("summary", {
          className: "acordeao-titulo",
          text: `Definir turno ou posto para um mês específico${mesesLista.length > 0 ? ` (${mesesLista.length})` : ""}`,
        }),
        criarEl("div", { className: "formulario bloco-espacado" }, [
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", { className: "campo-rotulo", text: "Mês", attrs: { for: "modal-mensal-mes" } }),
            seletorMesWrap,
          ]),
          criarEl("div", { className: "grade-duas-colunas" }, [
            criarEl("div", { className: "campo-grupo" }, [
              criarEl("label", {
                className: "campo-rotulo",
                text: "Turno no mês",
                attrs: { for: "modal-mensal-turno" },
              }),
              criarSelectEstilizado(selectTurnoMes, { compacto: true }),
            ]),
            criarEl("div", { className: "campo-grupo" }, [
              criarEl("label", {
                className: "campo-rotulo",
                text: "Posto no mês",
                attrs: { for: "modal-mensal-posto" },
              }),
              criarSelectEstilizado(selectPostoMes, { compacto: true }),
            ]),
          ]),
          criarEl("div", { className: "acoes-linha" }, [btnSalvarMes]),
          tagsMeses,
        ]),
      ]),
    );

    // Zona de status e exclusão
    const btnAtivo = criarEl("button", {
      className: "btn btn-secundario btn-compacto",
      text: colabEditando.ativo ? "Desativar" : "Reativar",
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnAtivo.addEventListener("click", () => {
      onAlternarAtivoColaborador({
        colaboradorId: colabEditando.id,
        ativo: !colabEditando.ativo,
      });
    });

    if (estadoEquipe.confirmandoExclusaoId === colabEditando.id) {
      const btnConf = criarEl("button", {
        className: "btn btn-perigo btn-compacto",
        text: "Confirmar exclusão",
        attrs: { type: "button" },
      });
      btnConf.addEventListener("click", () => {
        onExcluirColaborador({
          colaboradorId: colabEditando.id,
          nome: encurtarNomeColaborador(colabEditando.nome),
        });
      });
      const btnCanc = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Cancelar",
        attrs: { type: "button" },
      });
      btnCanc.addEventListener("click", () => {
        onAtualizarEstadoEquipe({ confirmandoExclusaoId: null });
      });

      corpoFilhos.push(
        criarEl("div", { className: "caixa-confirmacao perigo", attrs: { role: "alert" } }, [
          criarEl("p", {
            className: "caixa-confirmacao-texto",
            text: `Excluir permanentemente ${encurtarNomeColaborador(colabEditando.nome)}? Isso também apaga ausências e ajustes deste colaborador.`,
          }),
          criarEl("div", { className: "acoes-linha" }, [btnCanc, btnConf]),
        ]),
      );
    } else {
      const btnExcluir = criarEl("button", {
        className: "btn btn-perigo btn-compacto",
        text: "Excluir",
        attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
      });
      btnExcluir.addEventListener("click", () => {
        onAtualizarEstadoEquipe({ confirmandoExclusaoId: colabEditando.id });
      });

      corpoFilhos.push(
        criarEl("div", { className: "modal-zona-perigo" }, [
          criarEl("span", {
            className: "campo-ajuda",
            text: colabEditando.ativo
              ? "Desativar mantém histórico; excluir remove tudo."
              : "Colaborador inativo no momento.",
          }),
          criarEl("div", { className: "acoes-linha" }, [btnAtivo, btnExcluir]),
        ]),
      );
    }
  }

  const btnCancelar = criarEl("button", {
    className: "btn btn-secundario",
    text: "Cancelar",
    attrs: { type: "button" },
  });
  btnCancelar.addEventListener("click", fecharModal);

  const btnSalvar = criarEl("button", {
    className: "btn btn-primario",
    text: editando ? "Salvar alterações" : "Adicionar colaborador",
    attrs: { type: "submit", form: formId, disabled: dadosBloqueados ? "" : undefined },
  });

  montarEstruturaModal(
    modalEl,
    editando ? `Editar ${encurtarNomeColaborador(colabEditando.nome)}` : "Novo colaborador",
    corpoFilhos,
    [btnCancelar, btnSalvar],
    fecharModal,
  );
}

/* =========================================================
   MODAL 2: REGISTRAR / GERENCIAR AUSÊNCIAS (ATESTADO, FÉRIAS, OUTRAS, TROCA)
   ========================================================= */
function renderModalAusencias(modalEl, contexto, gruposPorId, fecharModal) {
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

  const ativosOrdenados = dadosLocais.colaboradores
    .filter((c) => c.ativo !== false)
    .sort((a, b) =>
      encurtarNomeColaborador(a.nome).localeCompare(encurtarNomeColaborador(b.nome), "pt-BR", {
        sensitivity: "base",
      }),
    );

  const colabAlvo =
    dadosLocais.colaboradores.find((c) => c.id === estadoEquipe.modalAusenciaColabId) ||
    ativosOrdenados[0] ||
    null;

  if (!colabAlvo) {
    fecharModal();
    return;
  }

  const grupoAlvo = gruposPorId.get(colabAlvo.grupoId) || null;
  const exc = estadoEquipe.excecaoForm;
  const abaAus = exc.aba || "atestado"; // "atestado" | "ferias" | "outras" | "troca"

  const corpoFilhos = [];

  if (estadoEquipe.erroModal) {
    corpoFilhos.push(
      criarEl("div", { className: "feedback-inline erro", attrs: { role: "alert" } }, [
        criarEl("span", { text: estadoEquipe.erroModal }),
      ]),
    );
  }

  // Se abriu pelo botão global "+ Registrar ausência", permite escolher o colaborador no topo
  if (estadoEquipe.modalAusenciaGlobal && ativosOrdenados.length > 1) {
    const selectColab = criarEl(
      "select",
      { attrs: { id: "modal-aus-colab" } },
      ativosOrdenados.map((c) =>
        criarEl("option", {
          text: `${encurtarNomeColaborador(c.nome)}${c.matricula ? ` (${c.matricula})` : ""}`,
          attrs: { value: c.id, selected: c.id === colabAlvo.id ? "" : undefined },
        }),
      ),
    );
    selectColab.addEventListener("change", () => {
      onAtualizarEstadoEquipe({
        modalAusenciaColabId: selectColab.value,
        erroModal: null,
        excecaoForm: { ...exc, conflitoPendente: null, trocaEmEdicao: null },
      });
    });

    corpoFilhos.push(
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Colaborador", attrs: { for: "modal-aus-colab" } }),
        criarSelectEstilizado(selectColab),
      ]),
    );
  }

  // Alternador limpo de 4 opções: Atestado | Férias | Outras | Troca
  const opcoesAbas = [
    { id: "atestado", rotulo: "Atestado", periodoPadrao: false, tipo: "atestado" },
    { id: "ferias", rotulo: "Férias", periodoPadrao: true, tipo: "ferias" },
    { id: "outras", rotulo: "Outras", periodoPadrao: false, tipo: "folga_banco_horas" },
    { id: "troca", rotulo: "Troca", periodoPadrao: false, tipo: null },
  ];

  corpoFilhos.push(
    criarEl(
      "div",
      {
        className: "cal-alternador",
        attrs: {
          role: "group",
          "aria-label": "Tipo de ausência",
        },
      },
      opcoesAbas.map((op) => {
        const btn = criarEl("button", {
          className: "cal-alternador-btn",
          text: op.rotulo,
          attrs: { type: "button", "aria-pressed": abaAus === op.id ? "true" : "false" },
        });
        btn.addEventListener("click", () => {
          onAtualizarEstadoEquipe({
            erroModal: null,
            excecaoForm: {
              ...exc,
              aba: op.id,
              tipo: op.tipo || exc.tipo,
              usarPeriodo: op.periodoPadrao,
              conflitoPendente: null,
              trocaEmEdicao: null,
            },
          });
        });
        return btn;
      }),
    ),
  );

  // Ajusta grid de 4 colunas via classe CSS
  corpoFilhos[corpoFilhos.length - 1].classList.add("alternador-quatro");

  const formId = "form-modal-ausencia";
  let textoBotaoSalvar = "Salvar registro";

  if (abaAus !== "troca") {
    const tipoEfetivo =
      abaAus === "atestado"
        ? "atestado"
        : abaAus === "ferias"
          ? "ferias"
          : OPCOES_OUTRAS_AUSENCIAS.some((o) => o.valor === exc.tipo)
            ? exc.tipo
            : "folga_banco_horas";

    let campoTipoOutras = null;
    let selectTipoOutras = null;
    if (abaAus === "outras") {
      selectTipoOutras = criarEl(
        "select",
        { attrs: { id: "modal-aus-tipo-outro", disabled: dadosBloqueados ? "" : undefined } },
        OPCOES_OUTRAS_AUSENCIAS.map((op) =>
          criarEl("option", {
            text: op.rotulo,
            attrs: { value: op.valor, selected: tipoEfetivo === op.valor ? "" : undefined },
          }),
        ),
      );
      selectTipoOutras.addEventListener("change", () => {
        onAtualizarEstadoEquipe({
          excecaoForm: { ...exc, tipo: selectTipoOutras.value, conflitoPendente: null },
        });
      });
      campoTipoOutras = criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Motivo",
          attrs: { for: "modal-aus-tipo-outro" },
        }),
        criarSelectEstilizado(selectTipoOutras),
      ]);
    }

    const dataIniVal = exc.dataInicio || dataHojeISO;
    const dataFimVal = exc.dataFim || dataIniVal;

    const { wrap: wrapInicio, input: inputInicio } = criarSeletorDataEstilizado({
      id: "modal-aus-inicio",
      value: dataIniVal,
      larguraTotal: true,
      disabled: dadosBloqueados,
      onChange: (novaIni) => {
        const novaFim = !exc.usarPeriodo || dataFimVal < novaIni ? novaIni : dataFimVal;
        onAtualizarEstadoEquipe({
          erroModal: null,
          excecaoForm: { ...exc, dataInicio: novaIni, dataFim: novaFim, conflitoPendente: null },
        });
      },
    });

    const { wrap: wrapFim, input: inputFim } = criarSeletorDataEstilizado({
      id: "modal-aus-fim",
      value: dataFimVal,
      min: dataIniVal,
      larguraTotal: true,
      disabled: dadosBloqueados,
      onChange: (novaFim) => {
        onAtualizarEstadoEquipe({
          erroModal: null,
          excecaoForm: { ...exc, dataFim: novaFim, conflitoPendente: null },
        });
      },
    });

    const checkPeriodo = criarEl("input", {
      attrs: {
        id: "modal-aus-periodo",
        type: "checkbox",
        checked: exc.usarPeriodo ? "" : undefined,
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    checkPeriodo.addEventListener("change", () => {
      onAtualizarEstadoEquipe({
        excecaoForm: {
          ...exc,
          usarPeriodo: checkPeriodo.checked,
          dataFim: exc.dataFim || dataIniVal,
          conflitoPendente: null,
        },
      });
    });

    const inputObs = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "modal-aus-obs",
        type: "text",
        value: exc.obs || "",
        maxlength: String(MAX_OBS_LENGTH),
        placeholder: "Opcional (não informe CID ou diagnósticos médicos)",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    inputObs.addEventListener("input", () => {
      exc.obs = inputObs.value;
    });

    const form = criarEl("form", { className: "formulario", attrs: { id: formId } }, [
      campoTipoOutras,
      criarEl("div", { className: exc.usarPeriodo ? "grade-duas-colunas" : "" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: exc.usarPeriodo ? "Data inicial" : "Data",
            attrs: { for: "modal-aus-inicio" },
          }),
          wrapInicio,
        ]),
        exc.usarPeriodo
          ? criarEl("div", { className: "campo-grupo" }, [
              criarEl("label", {
                className: "campo-rotulo",
                text: "Data final",
                attrs: { for: "modal-aus-fim" },
              }),
              wrapFim,
            ])
          : null,
      ]),
      criarEl("label", { className: "check-linha" }, [
        checkPeriodo,
        criarEl("span", { text: "Vários dias seguidos (período)" }),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Observação (opcional)",
          attrs: { for: "modal-aus-obs" },
        }),
        inputObs,
      ]),
    ]);

    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (dadosBloqueados) return;
      const inicioISO = inputInicio.value;
      const fimISO = exc.usarPeriodo ? inputFim.value : inicioISO;
      const tipoFinal = selectTipoOutras ? selectTipoOutras.value : tipoEfetivo;

      if (!inicioISO || !fimISO) {
        onAtualizarEstadoEquipe({ erroModal: "Selecione as datas do registro." });
        return;
      }
      if (fimISO < inicioISO) {
        onAtualizarEstadoEquipe({
          erroModal: "A data final não pode ser anterior à data inicial.",
        });
        return;
      }

      const { conflitos } = detectarConflitosPeriodo(dadosLocais, colabAlvo.id, inicioISO, fimISO);
      if (conflitos.length > 0) {
        onAtualizarEstadoEquipe({
          erroModal: null,
          excecaoForm: {
            ...exc,
            obs: inputObs.value,
            conflitoPendente: {
              colaboradorId: colabAlvo.id,
              inicioISO,
              fimISO,
              tipo: tipoFinal,
              obs: inputObs.value,
              conflitos,
            },
          },
        });
        return;
      }

      onSalvarExcecaoPeriodo({
        colaboradorId: colabAlvo.id,
        inicioISO,
        fimISO,
        tipo: tipoFinal,
        obs: inputObs.value,
        confirmarSubstituicao: false,
      });
    });

    corpoFilhos.push(form);

    if (exc.conflitoPendente) {
      const cp = exc.conflitoPendente;
      const btnConf = criarEl("button", {
        className: "btn btn-primario btn-compacto",
        text: "Substituir existentes",
        attrs: { type: "button" },
      });
      btnConf.addEventListener("click", () => {
        onSalvarExcecaoPeriodo({
          colaboradorId: cp.colaboradorId,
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

      corpoFilhos.push(
        criarEl("div", { className: "caixa-confirmacao", attrs: { role: "alert" } }, [
          criarEl("p", {
            className: "caixa-confirmacao-texto",
            text: `Já existem ${cp.conflitos.length} registro(s) nesse período. Deseja substituir?`,
          }),
          criarEl("div", { className: "acoes-linha" }, [btnCanc, btnConf]),
        ]),
      );
    }

    textoBotaoSalvar =
      abaAus === "atestado"
        ? "Salvar atestado"
        : abaAus === "ferias"
          ? "Salvar férias"
          : "Salvar ausência";
  } else {
    // Modo Troca de folga
    const editandoTroca = Boolean(exc.trocaEmEdicao);
    textoBotaoSalvar = editandoTroca ? "Atualizar troca" : "Salvar troca de folga";

    const { wrap: wrapFolga, input: inputFolga } = criarSeletorDataEstilizado({
      id: "modal-troca-folga",
      value: exc.trocaDataFolga || dataHojeISO,
      larguraTotal: true,
      disabled: dadosBloqueados,
      onChange: (v) => onAtualizarEstadoEquipe({ erroModal: null, excecaoForm: { ...exc, trocaDataFolga: v } }),
    });

    const { wrap: wrapTrabalho, input: inputTrabalho } = criarSeletorDataEstilizado({
      id: "modal-troca-trab",
      value: exc.trocaDataTrabalho || "",
      placeholder: "Selecionar dia",
      larguraTotal: true,
      disabled: dadosBloqueados,
      onChange: (v) =>
        onAtualizarEstadoEquipe({ erroModal: null, excecaoForm: { ...exc, trocaDataTrabalho: v } }),
    });

    const inputTrocaObs = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "modal-troca-obs",
        type: "text",
        value: exc.trocaObs || "",
        maxlength: String(MAX_OBS_LENGTH),
        placeholder: "Opcional",
        disabled: dadosBloqueados ? "" : undefined,
      },
    });
    inputTrocaObs.addEventListener("input", () => {
      exc.trocaObs = inputTrocaObs.value;
    });

    const formTroca = criarEl("form", { className: "formulario", attrs: { id: formId } }, [
      criarEl("p", {
        className: "campo-ajuda",
        text: "Escolha o dia de DSR que será trabalhado e o dia de trabalho que passará a ser folga.",
      }),
      criarEl("div", { className: "grade-duas-colunas" }, [
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: "Dia de folga (vai trabalhar)",
            attrs: { for: "modal-troca-folga" },
          }),
          wrapFolga,
        ]),
        criarEl("div", { className: "campo-grupo" }, [
          criarEl("label", {
            className: "campo-rotulo",
            text: "Dia de trabalho (vai folgar)",
            attrs: { for: "modal-troca-trab" },
          }),
          wrapTrabalho,
        ]),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Observação (opcional)",
          attrs: { for: "modal-troca-obs" },
        }),
        inputTrocaObs,
      ]),
    ]);

    formTroca.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (dadosBloqueados) return;
      if (!inputFolga.value || !inputTrabalho.value) {
        onAtualizarEstadoEquipe({ erroModal: "Selecione as duas datas da troca." });
        return;
      }
      if (editandoTroca) {
        onEditarTroca({
          colaboradorId: colabAlvo.id,
          grupo: grupoAlvo,
          trocaId: exc.trocaEmEdicao,
          novaDataFolga: inputFolga.value,
          novaDataTrabalho: inputTrabalho.value,
          obs: inputTrocaObs.value,
        });
      } else {
        onCriarTroca({
          colaboradorId: colabAlvo.id,
          grupo: grupoAlvo,
          dataFolga: inputFolga.value,
          dataTrabalho: inputTrabalho.value,
          obs: inputTrocaObs.value,
        });
      }
    });

    corpoFilhos.push(formTroca);
  }

  // Lista de registros existentes deste colaborador logo abaixo
  const excecoesColab = (dadosLocais.excecoes && dadosLocais.excecoes[colabAlvo.id]) || {};
  const agrupadas = agruparExcecoesPorPeriodo(listarExcecoesOrdenadas(excecoesColab));
  const futuras = agrupadas.filter((g) => g.dataFim >= dataHojeISO);
  const passadas = agrupadas.filter((g) => g.dataFim < dataHojeISO).reverse();

  const montarLista = (itens) =>
    criarEl(
      "ul",
      { className: "lista-excecoes" },
      itens.map((item) => {
        const ehPeriodo = item.datas.length > 1;
        const dataTxt = ehPeriodo
          ? `${formatarDataBR(item.dataInicio)} a ${formatarDataBR(item.dataFim)} (${item.datas.length} dias)`
          : formatarDataBR(item.dataInicio);
        const tipoTxt = item.trocaId
          ? item.tipo === "trabalho_extra"
            ? "Troca (trabalha)"
            : "Troca (folga)"
          : ROTULOS_EXCECAO[item.tipo] || item.tipo;

        const btnRem = criarEl("button", {
          className: "btn-link-micro perigo",
          text: "Remover",
          attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
        });
        btnRem.addEventListener("click", () => {
          if (ehPeriodo) {
            onRemoverPeriodoExcecoes({ colaboradorId: colabAlvo.id, datas: item.datas });
          } else {
            onRemoverExcecao({ colaboradorId: colabAlvo.id, dataISO: item.dataInicio });
          }
        });

        return criarEl("li", { className: "excecao-item" }, [
          criarEl("div", { className: "excecao-info" }, [
            criarEl("strong", { className: "excecao-data", text: dataTxt }),
            criarEl("span", { className: "excecao-tipo", text: tipoTxt }),
            item.obs ? criarEl("span", { className: "ausente-obs", text: item.obs }) : null,
          ]),
          btnRem,
        ]);
      }),
    );

  if (futuras.length > 0 || passadas.length > 0) {
    const secaoRegistros = criarEl("div", { className: "modal-secao-divisoria" }, [
      criarEl("h3", {
        className: "titulo-subsecao",
        text: `Registros de ${encurtarNomeColaborador(colabAlvo.nome)} (${futuras.length})`,
      }),
      futuras.length > 0
        ? montarLista(futuras)
        : criarEl("p", { className: "campo-ajuda", text: "Nenhum registro ativo ou futuro." }),
    ]);

    if (passadas.length > 0) {
      secaoRegistros.append(
        criarEl("details", { className: "acordeao-legal" }, [
          criarEl("summary", {
            className: "acordeao-titulo",
            text: `Histórico anterior (${passadas.length})`,
          }),
          montarLista(passadas),
        ]),
      );
    }

    corpoFilhos.push(secaoRegistros);
  }

  const btnFechar = criarEl("button", {
    className: "btn btn-secundario",
    text: "Fechar",
    attrs: { type: "button" },
  });
  btnFechar.addEventListener("click", fecharModal);

  const btnSalvar = criarEl("button", {
    className: "btn btn-primario",
    text: textoBotaoSalvar,
    attrs: { type: "submit", form: formId, disabled: dadosBloqueados ? "" : undefined },
  });

  montarEstruturaModal(
    modalEl,
    estadoEquipe.modalAusenciaGlobal
      ? "Registrar ausência"
      : `Ausências de ${encurtarNomeColaborador(colabAlvo.nome)}`,
    corpoFilhos,
    [btnFechar, btnSalvar],
    fecharModal,
  );
}

/* =========================================================
   MODAL 3: IMPORTAR PLANILHA (EXCEL / CSV)
   ========================================================= */
function renderModalImportacao(modalEl, contexto, grupos, fecharModal) {
  const {
    dadosLocais,
    dadosBloqueados,
    estadoEquipe,
    onAtualizarEstadoEquipe,
    onImportarListaColaboradores,
  } = contexto;

  const imp = estadoEquipe.importacao || { texto: "", modo: "mesclar", previa: null };
  const gruposIds = grupos.map((g) => g.id);

  const textarea = criarEl("textarea", {
    className: "campo-textarea campo-textarea-mono",
    attrs: {
      id: "modal-import-texto",
      placeholder:
        "Cole as linhas do Excel ou CSV aqui.\nExemplo:\nMatrícula\tNome\tCargo\tGrupo\n10203\tJoão Silva\tPrevenção Nível 1\tD1",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  textarea.value = imp.texto || "";
  textarea.addEventListener("input", () => {
    imp.texto = textarea.value;
  });

  const inputCSV = criarEl("input", {
    className: "sr-only",
    attrs: { id: "modal-import-csv", type: "file", accept: ".csv,.tsv,.txt,text/csv,text/plain" },
  });
  inputCSV.addEventListener("change", async () => {
    const arq = inputCSV.files && inputCSV.files[0];
    if (!arq) return;
    try {
      const conteudo = await arq.text();
      inputCSV.value = "";
      const analise = analisarImportacaoTexto(conteudo, {
        colaboradoresExistentes: dadosLocais.colaboradores,
        gruposValidosIds: gruposIds,
      });
      onAtualizarEstadoEquipe({
        erroModal: analise.ok ? null : analise.erro,
        importacao: { ...imp, texto: conteudo, previa: analise.ok ? analise : null },
      });
    } catch {
      onAtualizarEstadoEquipe({ erroModal: "Não foi possível ler o arquivo selecionado." });
    }
  });

  const selectModo = criarEl(
    "select",
    { attrs: { id: "modal-import-modo", disabled: dadosBloqueados ? "" : undefined } },
    [
      criarEl("option", {
        text: "Atualizar existentes e adicionar novos",
        attrs: { value: "mesclar", selected: imp.modo === "mesclar" ? "" : undefined },
      }),
      criarEl("option", {
        text: "Apenas adicionar novos",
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
    className: "btn btn-secundario btn-compacto",
    text: "Visualizar prévia",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnAnalisar.addEventListener("click", () => {
    const analise = analisarImportacaoTexto(textarea.value, {
      colaboradoresExistentes: dadosLocais.colaboradores,
      gruposValidosIds: gruposIds,
    });
    if (!analise.ok) {
      onAtualizarEstadoEquipe({
        erroModal: analise.erro,
        importacao: { ...imp, texto: textarea.value, previa: null },
      });
      return;
    }
    onAtualizarEstadoEquipe({
      erroModal: null,
      importacao: { ...imp, texto: textarea.value, previa: analise },
    });
  });

  const labelArq = criarEl(
    "label",
    { className: "btn btn-secundario btn-compacto", attrs: { for: "modal-import-csv", tabindex: "0" } },
    [criarEl("span", { text: "Abrir arquivo CSV/TXT" })],
  );

  const corpoFilhos = [
    estadoEquipe.erroModal
      ? criarEl("div", { className: "feedback-inline erro", attrs: { role: "alert" } }, [
          criarEl("span", { text: estadoEquipe.erroModal }),
        ])
      : null,
    criarEl("p", {
      className: "texto-suave",
      text: "Copie as colunas do Excel e cole abaixo. Os dados ficam salvos apenas neste aparelho e os turnos iniciam como Não selecionado.",
    }),
    textarea,
    criarEl("div", { className: "acoes-linha" }, [btnAnalisar, labelArq, inputCSV]),
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", {
        className: "campo-rotulo",
        text: "Se encontrar colaborador já cadastrado",
        attrs: { for: "modal-import-modo" },
      }),
      criarSelectEstilizado(selectModo, { compacto: true }),
    ]),
  ];

  const rodapeFilhos = [
    (() => {
      const b = criarEl("button", { className: "btn btn-secundario", text: "Cancelar", attrs: { type: "button" } });
      b.addEventListener("click", fecharModal);
      return b;
    })(),
  ];

  if (imp.previa && imp.previa.ok) {
    const { itens, resumo, avisos } = imp.previa;
    const tabela = criarEl("div", { className: "tabela-previa-wrap" }, [
      criarEl("table", { className: "tabela-previa" }, [
        criarEl("thead", {}, [
          criarEl("tr", {}, [
            criarEl("th", { text: "Nome" }),
            criarEl("th", { text: "Cargo" }),
            criarEl("th", { text: "Grupo" }),
            criarEl("th", { text: "Ação" }),
          ]),
        ]),
        criarEl(
          "tbody",
          {},
          itens.slice(0, 40).map((it) =>
            criarEl("tr", {}, [
              criarEl("td", { text: encurtarNomeColaborador(it.nome) }),
              criarEl("td", { text: obterRotuloCargo(it.cargo, { curto: true }) || "-" }),
              criarEl("td", {
                text: it.grupoPendente ? `${it.grupoId.toUpperCase()}*` : it.grupoId.toUpperCase(),
              }),
              criarEl("td", { text: it.acao === "novo" ? "Novo" : "Atualizar" }),
            ]),
          ),
        ),
      ]),
    ]);

    corpoFilhos.push(
      criarEl("div", { className: "caixa-confirmacao" }, [
        criarEl("p", {
          className: "caixa-confirmacao-texto",
          text: `${resumo.total} colaborador(es) prontos (${resumo.novos} novo(s), ${resumo.existentes} já cadastrado(s)).`,
        }),
        ...(avisos || []).map((av) => criarEl("p", { className: "campo-ajuda", text: av })),
        tabela,
      ]),
    );

    const btnImportarConf = criarEl("button", {
      className: "btn btn-primario",
      text: `Importar (${resumo.total})`,
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnImportarConf.addEventListener("click", () => {
      onImportarListaColaboradores({ itens, modo: selectModo.value });
    });
    rodapeFilhos.push(btnImportarConf);
  }

  montarEstruturaModal(modalEl, "Importar planilha", corpoFilhos, rodapeFilhos, fecharModal);
}

/* =========================================================
   TELA PRINCIPAL DE EQUIPE (LIMPA E ESCANEÁVEL)
   ========================================================= */
export function renderEquipe(container, contexto) {
  const {
    gruposConfig,
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    estadoEquipe,
    modalEl,
    onAtualizarEstadoEquipe,
  } = contexto;

  container.replaceChildren();

  const grupos = Array.isArray(gruposConfig?.grupos) ? gruposConfig.grupos : [];
  const gruposPorId = new Map(grupos.map((g) => [g.id, g]));
  const postosCadastrados = dadosLocais.configuracoes?.postos || [];

  const ativos = dadosLocais.colaboradores.filter((c) => c.ativo !== false);
  const inativos = dadosLocais.colaboradores.filter((c) => c.ativo === false);

  const fecharModal = () => {
    if (modalEl && modalEl.open) modalEl.close();
    onAtualizarEstadoEquipe({
      modalAberto: null,
      modalColaboradorId: null,
      modalAusenciaColabId: null,
      modalAusenciaGlobal: false,
      confirmandoExclusaoId: null,
      erroModal: null,
      excecaoForm: { ...estadoEquipe.excecaoForm, conflitoPendente: null, trocaEmEdicao: null },
    });
  };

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

  // 1. Cabeçalho limpo da Equipe (2 botões claros + link discreto Importar planilha)
  const btnNovo = criarEl("button", {
    className: "btn btn-primario",
    text: "+ Novo colaborador",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnNovo.addEventListener("click", () => {
    onAtualizarEstadoEquipe({
      modalAberto: "colaborador",
      modalColaboradorId: null,
      confirmandoExclusaoId: null,
      erroModal: null,
      mensagem: null,
    });
  });

  const btnRegistrarAusencia =
    ativos.length > 0
      ? criarEl("button", {
          className: "btn btn-secundario",
          text: "+ Registrar ausência",
          attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
        })
      : null;
  if (btnRegistrarAusencia) {
    btnRegistrarAusencia.addEventListener("click", () => {
      onAtualizarEstadoEquipe({
        modalAberto: "ausencia",
        modalAusenciaColabId: ativos[0].id,
        modalAusenciaGlobal: true,
        erroModal: null,
        mensagem: null,
        excecaoForm: {
          ...estadoEquipe.excecaoForm,
          aba: "atestado",
          tipo: "atestado",
          dataInicio: dataHojeISO,
          usarPeriodo: false,
          dataFim: dataHojeISO,
          obs: "",
          conflitoPendente: null,
          trocaEmEdicao: null,
        },
      });
    });
  }

  const btnImportar = criarEl("button", {
    className: "btn-texto-sutil",
    text: "Importar planilha",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnImportar.addEventListener("click", () => {
    onAtualizarEstadoEquipe({
      modalAberto: "importar",
      erroModal: null,
      mensagem: null,
    });
  });

  container.append(
    criarEl("section", { className: "painel" }, [
      criarEl("div", { className: "secao-cabecalho" }, [
        criarEl("div", {}, [
          criarEl("h2", { className: "titulo-secao", text: "Equipe" }),
          criarEl("p", {
            className: "campo-ajuda",
            text: `${ativos.length} ativo(s)${inativos.length > 0 ? ` · ${inativos.length} inativo(s)` : ""}`,
          }),
        ]),
        criarEl("div", { className: "equipe-topo-acoes" }, [
          btnImportar,
          btnRegistrarAusencia,
          btnNovo,
        ]),
      ]),
    ]),
  );

  // 2. Busca e filtros (Perfil: Auxiliares/Gestão, Turno padrão e Grupo)
  const inputBusca = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "eq-busca-nome",
      type: "search",
      value: estadoEquipe.busca || "",
      placeholder: "Buscar colaborador por nome ou matrícula",
      "aria-label": "Buscar colaborador por nome ou matrícula",
    },
  });

  const perfilFiltroAtivo = estadoEquipe.filtroPerfil || "todos";
  const turnoFiltroAtivo = estadoEquipe.filtroTurno || "todos";

  const gruposVisiveis =
    perfilFiltroAtivo === "auxiliares"
      ? grupos.filter((g) => (g.perfil || "operacao") === "operacao")
      : perfilFiltroAtivo === "gestao"
        ? grupos.filter((g) => g.perfil === "gestao")
        : grupos;

  const grupoFiltroRaw = estadoEquipe.filtroGrupo || "todos";
  const grupoFiltroAtivo =
    grupoFiltroRaw === "todos" || gruposVisiveis.some((g) => g.id === grupoFiltroRaw)
      ? grupoFiltroRaw
      : "todos";

  const chipsPerfil = criarEl(
    "div",
    { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar por perfil" } },
    [
      { id: "todos", rotulo: "Todos" },
      { id: "auxiliares", rotulo: "Auxiliares" },
      { id: "gestao", rotulo: "Gestão" },
    ].map((op) => {
      const ativo = perfilFiltroAtivo === op.id;
      const btn = criarEl("button", {
        className: ativo ? "chip-filtro ativo" : "chip-filtro",
        text: op.rotulo,
        attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
      });
      btn.addEventListener("click", () => {
        onAtualizarEstadoEquipe({ filtroPerfil: op.id, filtroGrupo: "todos" });
      });
      return btn;
    }),
  );

  const selectFiltroTurno = criarEl(
    "select",
    {
      attrs: { id: "eq-filtro-turno", "aria-label": "Filtrar por horário padrão" },
    },
    [
      criarEl("option", {
        text: "Todos os horários",
        attrs: { value: "todos", selected: turnoFiltroAtivo === "todos" ? "" : undefined },
      }),
      criarEl("option", {
        text: "Abertura (07:45 às 17:39)",
        attrs: { value: "abertura", selected: turnoFiltroAtivo === "abertura" ? "" : undefined },
      }),
      criarEl("option", {
        text: "Intermediário (09:00 às 18:54)",
        attrs: { value: "intermedio", selected: turnoFiltroAtivo === "intermedio" ? "" : undefined },
      }),
      criarEl("option", {
        text: "Fechamento (11:00 às 20:54)",
        attrs: { value: "fechamento", selected: turnoFiltroAtivo === "fechamento" ? "" : undefined },
      }),
      criarEl("option", {
        text: "Sem horário definido",
        attrs: { value: "sem_turno", selected: turnoFiltroAtivo === "sem_turno" ? "" : undefined },
      }),
    ],
  );
  selectFiltroTurno.addEventListener("change", () => {
    onAtualizarEstadoEquipe({ filtroTurno: selectFiltroTurno.value });
  });

  const linhaFiltrosPerfilTurno = criarEl("div", { className: "equipe-filtros-linha" }, [
    chipsPerfil,
    criarSelectEstilizado(selectFiltroTurno, { compacto: true, className: "filtro-cargo-select" }),
  ]);

  const chipsGrupo = criarEl(
    "div",
    { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar por grupo" } },
    [{ id: "todos", nome: "Todos os grupos" }, ...gruposVisiveis.map((g) => ({ id: g.id, nome: g.nome }))].map(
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

  let checkInativosBloco = null;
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
    checkInativosBloco = criarEl("label", { className: "check-linha" }, [
      checkInativos,
      criarEl("span", { text: `Mostrar inativos (${inativos.length})` }),
    ]);
  }

  const areaLista = criarEl("div");

  const renderLista = (termoBusca) => {
    const filtrados = filtrarColaboradoresEquipe(dadosLocais.colaboradores, gruposPorId, {
      busca: termoBusca,
      filtroPerfil: perfilFiltroAtivo,
      filtroTurno: turnoFiltroAtivo,
      filtroGrupo: grupoFiltroAtivo,
      mostrarInativos: Boolean(estadoEquipe.mostrarInativos),
    });

    if (filtrados.length === 0) {
      areaLista.replaceChildren(
        criarEl("section", { className: "painel" }, [
          criarEl("p", {
            className: "texto-suave",
            text:
              dadosLocais.colaboradores.length === 0
                ? 'Nenhum colaborador cadastrado. Clique em "+ Novo colaborador" ou em "Importar planilha".'
                : "Nenhum colaborador encontrado com este filtro.",
          }),
        ]),
      );
      return;
    }

    const linhas = filtrados.map((colab) => {
      const grupo = gruposPorId.get(colab.grupoId) || null;
      const mapaExc = (dadosLocais.excecoes && dadosLocais.excecoes[colab.id]) || {};
      const totalExcFuturas = Object.keys(mapaExc).filter((d) => d >= dataHojeISO).length;

      const pills = [];
      if (grupo) {
        pills.push(criarEl("span", { className: "pill-grupo", text: `Grupo ${grupo.nome}` }));
      }
      const cargoTxt = obterRotuloCargo(colab.cargo, { curto: true });
      if (cargoTxt) {
        pills.push(
          criarEl("span", {
            className: obterClasseCargo(colab.cargo),
            text: cargoTxt,
          }),
        );
      }
      if (colab.postoPadrao) {
        pills.push(
          criarEl("span", {
            className: obterClassePosto(colab.postoPadrao),
            text: colab.postoPadrao,
          }),
        );
      }
      if (colab.habilitadoCftv) {
        pills.push(criarEl("span", { className: "pill-cftv", text: "Hab. CFTV" }));
      }
      if (!colab.ativo) {
        pills.push(criarEl("span", { className: "pill-inativo", text: "Inativo" }));
      }

      const metaPartes = [
        colab.turnoPadrao ? ROTULOS_TURNO[colab.turnoPadrao] : "Turno não selecionado",
      ];
      if (totalExcFuturas > 0) {
        metaPartes.push(`${totalExcFuturas} ausência(s)`);
      }

      const btnAusencias = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Ausências",
        attrs: { type: "button" },
      });
      btnAusencias.addEventListener("click", () => {
        onAtualizarEstadoEquipe({
          modalAberto: "ausencia",
          modalAusenciaColabId: colab.id,
          modalAusenciaGlobal: false,
          erroModal: null,
          mensagem: null,
          excecaoForm: {
            ...estadoEquipe.excecaoForm,
            aba: "atestado",
            tipo: "atestado",
            dataInicio: dataHojeISO,
            usarPeriodo: false,
            dataFim: dataHojeISO,
            obs: "",
            conflitoPendente: null,
            trocaEmEdicao: null,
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
          modalAberto: "colaborador",
          modalColaboradorId: colab.id,
          mesMensalSelecionado: dataHojeISO.slice(0, 7),
          confirmandoExclusaoId: null,
          erroModal: null,
          mensagem: null,
        });
      });

      return criarEl(
        "li",
        { className: colab.ativo ? "equipe-linha-limpa" : "equipe-linha-limpa inativo" },
        [
          criarEl("div", { className: "alocacao-resumo-pessoa" }, [
            criarEl("strong", {
              className: "alocacao-nome",
              text: encurtarNomeColaborador(colab.nome),
            }),
            criarEl("div", { className: "alocacao-identidade" }, pills),
            criarEl("p", { className: "colab-meta", text: metaPartes.join(" · ") }),
          ]),
          criarEl("div", { className: "equipe-linha-acoes" }, [btnAusencias, btnEditar]),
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
    renderLista(inputBusca.value);
  });

  if (dadosLocais.colaboradores.length > 0) {
    container.append(
      criarEl("section", { className: "painel equipe-busca-barra" }, [
        inputBusca,
        linhaFiltrosPerfilTurno,
        chipsGrupo,
        checkInativosBloco,
      ]),
    );
  }

  renderLista(estadoEquipe.busca || "");
  container.append(areaLista);

  // Sincroniza o modal corporativo conforme estadoEquipe.modalAberto
  if (modalEl) {
    if (estadoEquipe.modalAberto === "colaborador") {
      renderModalColaborador(modalEl, contexto, grupos, postosCadastrados, fecharModal);
    } else if (estadoEquipe.modalAberto === "ausencia") {
      renderModalAusencias(modalEl, contexto, gruposPorId, fecharModal);
    } else if (estadoEquipe.modalAberto === "importar") {
      renderModalImportacao(modalEl, contexto, grupos, fecharModal);
    } else if (modalEl.open) {
      modalEl.close();
    }
  }
}
