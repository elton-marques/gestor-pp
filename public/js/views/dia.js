/**
 * Tela principal (Dia) no Painel Corporativo Claro:
 * barra de comando unificada com seletor de data em pílula, filtros de turno e cargo
 * estilizados, duas colunas no computador e ajuste pontual sob demanda.
 */

import { somarDias } from "../motor.js";
import {
  TURNOS_VALIDOS,
  calcularDisponibilidadeDia,
  filtrarDisponibilidadeDia,
  gerarTextoWhatsApp,
  obterTextoHorarioTurno,
} from "../disponibilidade.js";
import { MAX_OBS_GERAL_LENGTH, MAX_OBS_LENGTH } from "../storage.js";
import {
  CARGOS_PP,
  ROTULOS_TURNO,
  copiarTextoParaAreaTransferencia,
  criarEl,
  criarSelectEstilizado,
  criarSeletorDataEstilizado,
  ehCargoGestao,
  encurtarNomeColaborador,
  formatarDataAmigavel,
  formatarDataBR,
  obterClasseCargo,
  obterClassePosto,
  obterRotuloCargo,
} from "../ui.js";

function criarPillsIdentidadeDia(colab, item, { incluirPosto = false } = {}) {
  const pills = [];
  if (colab.cargo) {
    const cargoCurto = obterRotuloCargo(colab.cargo, { curto: true });
    if (cargoCurto) {
      pills.push(criarEl("span", { className: obterClasseCargo(colab.cargo), text: cargoCurto }));
    }
  }
  if (item.grupo) {
    pills.push(criarEl("span", { className: "pill-grupo", text: item.grupo.nome }));
  }
  if (incluirPosto && item.postoEfetivo) {
    pills.push(
      criarEl("span", { className: obterClassePosto(item.postoEfetivo), text: item.postoEfetivo }),
    );
  }
  if (
    incluirPosto &&
    colab.habilitadoCftv &&
    (item.postoEfetivo || "").trim().toLowerCase() !== "cftv"
  ) {
    pills.push(criarEl("span", { className: "pill-cftv", text: "Hab. CFTV" }));
  }
  if (item.tagDisponivel) {
    pills.push(criarEl("span", { className: "pill-extra", text: item.tagDisponivel }));
  }
  if (item.alocadoManual) {
    pills.push(criarEl("span", { className: "pill-ajustado", text: "Ajustado" }));
  }
  return pills;
}

function classeMotivoAusencia(motivoCodigo) {
  switch (motivoCodigo) {
    case "ferias":
      return "badge-motivo motivo-ferias";
    case "atestado":
    case "afastamento":
      return "badge-motivo motivo-afastamento";
    case "feriado_loja_fechada":
      return "badge-motivo motivo-feriado";
    case "troca_folga":
    case "folga_banco_horas":
    case "folga_feriado":
    case "folga_extra":
      return "badge-motivo motivo-excecao";
    default:
      return "badge-motivo motivo-folga";
  }
}

function criarSelectPostos(valorAtual, postosCadastrados, ariaLabel, disabled = false) {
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

  return criarEl(
    "select",
    {
      attrs: {
        "aria-label": ariaLabel,
        disabled: disabled ? "" : undefined,
      },
    },
    opcoes,
  );
}

export function renderDia(container, contexto) {
  const {
    gruposConfig,
    feriados,
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    estadoDia,
    onAtualizarEstadoDia,
    onSalvarAlocacao,
    onLimparAlocacao,
    onSalvarObservacaoDia,
    onLimparAjustesDia,
    onIrParaEquipe,
  } = contexto;

  container.replaceChildren();

  const dataISO = estadoDia.dataSelecionada || dataHojeISO;
  const anoAtual = Number(dataHojeISO.slice(0, 4));
  const postosCadastrados = dadosLocais.configuracoes?.postos || [];

  const resultado = calcularDisponibilidadeDia(dataISO, {
    colaboradores: dadosLocais.colaboradores,
    excecoes: dadosLocais.excecoes,
    escalaDiaria: dadosLocais.escalaDiaria,
    gruposConfig,
    feriados,
  });

  const filtroTurnoAtivo = estadoDia.filtroTurno || "todos";
  const filtroCargoAtivo = estadoDia.filtroCargo || "todos";

  const filtrado = filtrarDisponibilidadeDia(resultado, {
    turno: filtroTurnoAtivo,
    cargo: filtroCargoAtivo,
  });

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

  if (estadoDia.mensagem) {
    container.append(
      criarEl(
        "div",
        {
          className:
            estadoDia.tipoMensagem === "erro"
              ? "feedback-inline erro"
              : estadoDia.tipoMensagem === "aviso"
                ? "feedback-inline aviso"
                : "feedback-inline sucesso",
          attrs: { role: "status", "aria-live": "polite" },
        },
        [criarEl("span", { text: estadoDia.mensagem })],
      ),
    );
  }

  // 1. Barra de comando do dia (Data em pílula customizada + KPIs + Filtros)
  const btnAnterior = criarEl("button", {
    className: "btn-icone-nav",
    text: "‹",
    attrs: { type: "button", "aria-label": "Dia anterior" },
  });
  btnAnterior.addEventListener("click", () => {
    onAtualizarEstadoDia({
      dataSelecionada: somarDias(dataISO, -1),
      editandoAlocacaoColabId: null,
      mensagem: null,
    });
  });

  const btnProximo = criarEl("button", {
    className: "btn-icone-nav",
    text: "›",
    attrs: { type: "button", "aria-label": "Próximo dia" },
  });
  btnProximo.addEventListener("click", () => {
    onAtualizarEstadoDia({
      dataSelecionada: somarDias(dataISO, 1),
      editandoAlocacaoColabId: null,
      mensagem: null,
    });
  });

  const { wrap: seletorDataPilula } = criarSeletorDataEstilizado({
    id: "dia-seletor-data",
    value: dataISO,
    ariaLabel: "Escolher data da escala",
    onChange: (novaData) => {
      onAtualizarEstadoDia({
        dataSelecionada: novaData,
        editandoAlocacaoColabId: null,
        mensagem: null,
      });
    },
  });

  const ehHoje = dataISO === dataHojeISO;
  const btnHoje = !ehHoje
    ? criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Hoje",
        attrs: { type: "button" },
      })
    : null;
  if (btnHoje) {
    btnHoje.addEventListener("click", () => {
      onAtualizarEstadoDia({
        dataSelecionada: dataHojeISO,
        editandoAlocacaoColabId: null,
        mensagem: null,
      });
    });
  }

  const temGestaoNaEquipe =
    resultado.resumo.totalGestaoAtivos > 0 || resultado.resumo.totalGestaoDisponiveis > 0;

  const kpis = [
    criarEl("div", { className: "kpi-chip disponivel" }, [
      criarEl("span", {
        className: "kpi-numero",
        text: String(resultado.resumo.totalOperacaoDisponiveis),
      }),
      criarEl("span", {
        className: "kpi-rotulo",
        text: temGestaoNaEquipe ? "Operação" : "Disponíveis",
      }),
    ]),
  ];

  if (temGestaoNaEquipe) {
    kpis.push(
      criarEl("div", { className: "kpi-chip gestao" }, [
        criarEl("span", {
          className: "kpi-numero",
          text: String(resultado.resumo.totalGestaoDisponiveis),
        }),
        criarEl("span", { className: "kpi-rotulo", text: "Gestão" }),
      ]),
    );
  }

  kpis.push(
    criarEl("div", { className: "kpi-chip" }, [
      criarEl("span", { className: "kpi-numero", text: String(resultado.resumo.totalIndisponiveis) }),
      criarEl("span", { className: "kpi-rotulo", text: "Folga / Ausentes" }),
    ]),
  );

  if (resultado.resumo.totalSemConfirmacao > 0) {
    kpis.push(
      criarEl("div", { className: "kpi-chip alerta" }, [
        criarEl("span", {
          className: "kpi-numero",
          text: String(resultado.resumo.totalSemConfirmacao),
        }),
        criarEl("span", { className: "kpi-rotulo", text: "Sem conf." }),
      ]),
    );
  }

  const tagsContextoDia = [];
  if (ehHoje) {
    tagsContextoDia.push(criarEl("span", { className: "tag-contexto tag-hoje", text: "Hoje" }));
  }
  if (resultado.ehDomingo) {
    tagsContextoDia.push(criarEl("span", { className: "tag-contexto tag-domingo", text: "Domingo" }));
  }
  if (resultado.feriado) {
    const rotuloFer =
      resultado.feriado.status === "loja_fechada"
        ? `${resultado.feriado.nome} (${resultado.feriado.previsto ? "Loja fechada prevista" : "Loja fechada"})`
        : `${resultado.feriado.nome} (${resultado.feriado.previsto ? "Feriado trabalhado previsto" : "Feriado trabalhado"})`;
    tagsContextoDia.push(
      criarEl("span", { className: "tag-contexto tag-feriado", text: rotuloFer }),
    );
  }

  const filhosBarraComando = [
    criarEl("div", { className: "comando-topo" }, [
      criarEl("div", { className: "nav-data-bloco" }, [
        btnAnterior,
        criarEl("h2", {
          className: "nav-data-titulo",
          text: formatarDataAmigavel(dataISO, anoAtual),
        }),
        btnProximo,
        seletorDataPilula,
        btnHoje,
      ]),
      criarEl("div", { className: "kpi-faixa", attrs: { "aria-label": "Resumo do dia" } }, kpis),
    ]),
  ];

  if (tagsContextoDia.length > 0) {
    filhosBarraComando.push(criarEl("div", { className: "tags-linha" }, tagsContextoDia));
  }

  if (resultado.resumo.totalAtivos > 0) {
    const rotuloContagem = (oper, gest) => (gest > 0 ? `${oper}+${gest}` : `${oper}`);
    const opcoesTurno = [
      {
        id: "todos",
        rotulo: `Todos (${rotuloContagem(resultado.resumo.totalOperacaoDisponiveis, resultado.resumo.totalGestaoDisponiveis)})`,
      },
      {
        id: "abertura",
        rotulo: `Abertura (${rotuloContagem(resultado.resumo.porTurnoOperacao.abertura, resultado.resumo.porTurnoGestao.abertura)})`,
      },
      {
        id: "intermedio",
        rotulo: `Intermediário (${rotuloContagem(resultado.resumo.porTurnoOperacao.intermedio, resultado.resumo.porTurnoGestao.intermedio)})`,
      },
      {
        id: "fechamento",
        rotulo: `Fechamento (${rotuloContagem(resultado.resumo.porTurnoOperacao.fechamento, resultado.resumo.porTurnoGestao.fechamento)})`,
      },
    ];
    if (resultado.resumo.porTurno.semTurno > 0) {
      opcoesTurno.push({
        id: "sem_turno",
        rotulo: `Sem turno (${rotuloContagem(resultado.resumo.porTurnoOperacao.semTurno, resultado.resumo.porTurnoGestao.semTurno)})`,
      });
    }

    const chipsTurno = criarEl(
      "div",
      { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar por turno" } },
      opcoesTurno.map((op) => {
        const ativo = filtroTurnoAtivo === op.id;
        const btn = criarEl("button", {
          className: ativo ? "chip-filtro ativo" : "chip-filtro",
          text: op.rotulo,
          attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
        });
        btn.addEventListener("click", () => {
          onAtualizarEstadoDia({ filtroTurno: op.id });
        });
        return btn;
      }),
    );

    const selectCargo = criarEl(
      "select",
      {
        attrs: { id: "dia-filtro-cargo", "aria-label": "Filtrar por cargo" },
      },
      [
        criarEl("option", {
          text: "Todos os cargos",
          attrs: { value: "todos", selected: filtroCargoAtivo === "todos" ? "" : undefined },
        }),
        criarEl("option", {
          text: "Somente Operação (Auxiliares)",
          attrs: { value: "operacao", selected: filtroCargoAtivo === "operacao" ? "" : undefined },
        }),
        criarEl("option", {
          text: "Somente Gestão",
          attrs: { value: "gestao", selected: filtroCargoAtivo === "gestao" ? "" : undefined },
        }),
        ...CARGOS_PP.map((c) =>
          criarEl("option", {
            text: c.curto,
            attrs: { value: c.id, selected: filtroCargoAtivo === c.id ? "" : undefined },
          }),
        ),
      ],
    );
    selectCargo.addEventListener("change", () => {
      onAtualizarEstadoDia({ filtroCargo: selectCargo.value });
    });

    filhosBarraComando.push(
      criarEl("div", { className: "filtros-barra" }, [
        chipsTurno,
        criarSelectEstilizado(selectCargo, { compacto: true, className: "filtro-cargo-select" }),
      ]),
    );
  }

  container.append(criarEl("section", { className: "barra-comando-dia" }, filhosBarraComando));

  if (resultado.resumo.totalAtivos === 0) {
    const btnIrEquipe = criarEl("button", {
      className: "btn btn-primario",
      text: "Cadastrar ou importar equipe",
      attrs: { type: "button" },
    });
    btnIrEquipe.addEventListener("click", () => {
      if (typeof onIrParaEquipe === "function") onIrParaEquipe();
    });

    container.append(
      criarEl("section", { className: "painel" }, [
        criarEl("h2", { className: "titulo-secao", text: "Nenhum colaborador cadastrado" }),
        criarEl("p", {
          className: "texto-suave",
          text: "Cadastre os colaboradores ou cole sua lista do Excel na aba Equipe para consultar rapidamente quem trabalha e quem folga em cada dia.",
        }),
        criarEl("div", { className: "acoes-linha" }, [btnIrEquipe]),
      ]),
    );
    return;
  }

  // 2. Coluna esquerda: Disponíveis (separando Operação de Gestão)
  const operFiltrados = filtrado.disponiveisFiltrados.filter((i) => !i.ehGestao).length;
  const gestFiltrados = filtrado.disponiveisFiltrados.length - operFiltrados;
  const tituloDisponiveis =
    gestFiltrados > 0
      ? operFiltrados > 0
        ? `Disponíveis (${operFiltrados} operação · ${gestFiltrados} gestão)`
        : `Disponíveis (${gestFiltrados} gestão)`
      : temGestaoNaEquipe
        ? `Disponíveis (${operFiltrados} operação)`
        : `Disponíveis (${operFiltrados})`;

  const filhosDisponiveis = [
    criarEl("div", { className: "secao-cabecalho" }, [
      criarEl("h2", {
        className: "titulo-secao",
        text: tituloDisponiveis,
      }),
      criarEl("span", {
        className: "texto-micro",
        text: "Ajuste turno ou posto só hoje se precisar",
      }),
    ]),
  ];

  if (filtrado.disponiveisFiltrados.length === 0) {
    filhosDisponiveis.push(
      criarEl("p", {
        className: "texto-suave",
        text:
          resultado.resumo.totalDisponiveis === 0
            ? "Nenhum colaborador disponível para trabalhar nesta data."
            : "Nenhum colaborador disponível corresponde aos filtros selecionados.",
      }),
    );
  } else {
    const secoesTurno =
      filtroTurnoAtivo === "todos"
        ? [...TURNOS_VALIDOS, ""]
        : filtroTurnoAtivo === "sem_turno"
          ? [""]
          : [filtroTurnoAtivo];

    for (const turnoId of secoesTurno) {
      const itensTurno = filtrado.disponiveisFiltrados.filter(
        (item) => (item.turnoEfetivo || "") === turnoId,
      );
      if (itensTurno.length === 0) continue;

      const horarioTxt = turnoId ? obterTextoHorarioTurno(turnoId, resultado.ehDiaEspecial) : "Selecionar turno";
      const tituloTurno = turnoId ? ROTULOS_TURNO[turnoId] : "Turno não definido";
      const operTurno = itensTurno.filter((i) => !i.ehGestao).length;
      const gestTurno = itensTurno.length - operTurno;
      const contagemTurnoTxt =
        gestTurno > 0
          ? operTurno > 0
            ? `${operTurno} oper. + ${gestTurno} gestão`
            : `${gestTurno} gestão`
          : temGestaoNaEquipe
            ? `${operTurno} oper.`
            : `${operTurno}`;
      const blocoTurno = criarEl("div", { className: "bloco-turno" }, [
        criarEl("div", { className: "bloco-turno-cabecalho" }, [
          criarEl("h3", {
            className: "bloco-turno-titulo",
            text: `${tituloTurno} · ${contagemTurnoTxt}`,
          }),
          criarEl("span", { className: "bloco-turno-horario", text: horarioTxt }),
        ]),
      ]);

      const lista = criarEl("ul", { className: "lista-linhas" });

      for (const item of itensTurno) {
        const colab = item.colaborador;
        const nomeExibido = encurtarNomeColaborador(colab.nome);
        const editorAberto = estadoDia.editandoAlocacaoColabId === colab.id;

        const btnAjustar = criarEl("button", {
          className: "btn-link-micro",
          text: editorAberto ? "Fechar" : "Ajustar",
          attrs: {
            type: "button",
            "aria-expanded": editorAberto ? "true" : "false",
            disabled: dadosBloqueados ? "" : undefined,
          },
        });
        btnAjustar.addEventListener("click", () => {
          onAtualizarEstadoDia({
            editandoAlocacaoColabId: editorAberto ? null : colab.id,
          });
        });

        let painelEditor = null;
        if (editorAberto && !dadosBloqueados) {
          const selectTurno = criarEl(
            "select",
            {
              attrs: { "aria-label": `Turno de ${nomeExibido}` },
            },
            [
              criarEl("option", {
                text: "Não selecionado",
                attrs: { value: "", selected: !item.turnoEfetivo ? "" : undefined },
              }),
              ...TURNOS_VALIDOS.map((tId) =>
                criarEl("option", {
                  text: ROTULOS_TURNO[tId],
                  attrs: { value: tId, selected: item.turnoEfetivo === tId ? "" : undefined },
                }),
              ),
            ],
          );

          const selectPosto = criarSelectPostos(
            item.postoEfetivo || "",
            postosCadastrados,
            `Posto de ${nomeExibido} neste dia`,
            dadosBloqueados,
          );

          const inputObs = criarEl("input", {
            className: "campo-input campo-compacto",
            attrs: {
              type: "text",
              value: item.obsDia || "",
              maxlength: String(MAX_OBS_LENGTH),
              placeholder: "Observação pontual (ex.: cobertura)",
              "aria-label": `Observação de ${nomeExibido} neste dia`,
            },
          });

          const salvarLinha = () => {
            onSalvarAlocacao({
              dataISO,
              colaboradorId: colab.id,
              turno: selectTurno.value,
              posto: selectPosto.value,
              obs: inputObs.value,
            });
          };

          selectTurno.addEventListener("change", salvarLinha);
          selectPosto.addEventListener("change", salvarLinha);
          inputObs.addEventListener("change", salvarLinha);

          const acoesEditor = [];
          if (item.alocadoManual) {
            const btnRestaurar = criarEl("button", {
              className: "btn-link-micro",
              text: "Restaurar turno/posto",
              attrs: { type: "button" },
            });
            btnRestaurar.addEventListener("click", () => {
              onLimparAlocacao({ dataISO, colaboradorId: colab.id });
            });
            acoesEditor.push(btnRestaurar);
          }

          const avisoCftv =
            (item.postoEfetivo || "").trim().toLowerCase() === "cftv" &&
            !colab.habilitadoCftv &&
            !ehCargoGestao(colab.cargo)
              ? criarEl("p", {
                  className: "campo-ajuda",
                  text: "Atenção: colaborador não marcado como habilitado para CFTV (permitido em exceção).",
                })
              : null;

          painelEditor = criarEl("div", { className: "alocacao-editor" }, [
            criarEl("div", { className: "alocacao-campos" }, [
              criarSelectEstilizado(selectTurno, { compacto: true }),
              criarSelectEstilizado(selectPosto, { compacto: true }),
            ]),
            avisoCftv,
            inputObs,
            acoesEditor.length > 0
              ? criarEl("div", { className: "alocacao-acoes-micro" }, acoesEditor)
              : null,
          ]);
        }

        lista.append(
          criarEl("li", { className: "linha-pessoa" }, [
            criarEl("div", { className: "alocacao-topo" }, [
              criarEl("div", { className: "alocacao-resumo-pessoa" }, [
                criarEl("strong", { className: "alocacao-nome", text: nomeExibido }),
                criarEl(
                  "div",
                  { className: "alocacao-identidade" },
                  criarPillsIdentidadeDia(colab, item, { incluirPosto: true }),
                ),
                item.obsDia
                  ? criarEl("span", { className: "ausente-obs", text: item.obsDia })
                  : null,
              ]),
              btnAjustar,
            ]),
            painelEditor,
          ]),
        );
      }

      blocoTurno.append(lista);
      filhosDisponiveis.push(blocoTurno);
    }
  }

  const painelDisponiveis = criarEl("section", { className: "painel" }, filhosDisponiveis);

  // 3. Coluna direita: Folga / Ausentes + Sem confirmação + WhatsApp
  const colunaLateral = criarEl("div", { className: "dia-coluna-lateral" });

  const filhosAusentes = [
    criarEl("h2", {
      className: "titulo-secao",
      text: `Folga / Ausentes (${filtrado.indisponiveisFiltrados.length})`,
    }),
  ];

  if (filtrado.indisponiveisFiltrados.length === 0) {
    filhosAusentes.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Nenhuma folga ou ausência registrada para esta data.",
      }),
    );
  } else {
    filhosAusentes.push(
      criarEl(
        "ul",
        { className: "lista-ausentes" },
        filtrado.indisponiveisFiltrados.map((item) => {
          const colab = item.colaborador;
          const obsExcecao = item.infoDia?.excecao?.obs || "";
          return criarEl("li", { className: "ausente-item" }, [
            criarEl("div", { className: "ausente-esquerda" }, [
              criarEl("strong", {
                className: "alocacao-nome",
                text: encurtarNomeColaborador(colab.nome),
              }),
              criarEl(
                "div",
                { className: "alocacao-identidade" },
                criarPillsIdentidadeDia(colab, item, { incluirPosto: false }),
              ),
              obsExcecao
                ? criarEl("span", { className: "ausente-obs", text: obsExcecao })
                : null,
            ]),
            criarEl("span", {
              className: classeMotivoAusencia(item.motivoCodigo),
              text: item.motivoAusencia,
            }),
          ]);
        }),
      ),
    );
  }

  colunaLateral.append(criarEl("section", { className: "painel" }, filhosAusentes));

  if (filtrado.semConfirmacaoFiltrados.length > 0) {
    const listaSemConf = criarEl(
      "ul",
      { className: "lista-ausentes" },
      filtrado.semConfirmacaoFiltrados.map((item) => {
        const colab = item.colaborador;
        return criarEl("li", { className: "ausente-item" }, [
          criarEl("div", { className: "ausente-esquerda" }, [
            criarEl("strong", {
              className: "alocacao-nome",
              text: encurtarNomeColaborador(colab.nome),
            }),
            criarEl(
              "div",
              { className: "alocacao-identidade" },
              criarPillsIdentidadeDia(colab, item, { incluirPosto: false }),
            ),
            criarEl("span", { className: "ausente-obs", text: item.motivoAusencia }),
          ]),
          criarEl("span", {
            className: "badge-motivo motivo-sem-confirmacao",
            text: "Confirmar escala",
          }),
        ]);
      }),
    );

    colunaLateral.append(
      criarEl(
        "section",
        {
          className: "painel painel-alerta",
          attrs: { role: "region", "aria-label": "Escala não confirmada" },
        },
        [
          criarEl("h2", {
            className: "titulo-secao",
            text: `Escala não confirmada para esta data (${filtrado.semConfirmacaoFiltrados.length})`,
          }),
          criarEl("p", {
            className: "texto-suave",
            text: "Grupos com escala parcial (sem 4ª semana confirmada). Confirme na escala oficial antes de contar com a disponibilidade.",
          }),
          listaSemConf,
        ],
      ),
    );
  }

  const textoWhatsApp = gerarTextoWhatsApp(resultado);
  const textareaObsGeral = criarEl("textarea", {
    className: "campo-textarea",
    attrs: {
      id: "dia-obs-geral",
      rows: "2",
      maxlength: String(MAX_OBS_GERAL_LENGTH),
      placeholder: "Observação geral do dia (opcional, entra no texto do WhatsApp)",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  textareaObsGeral.value = resultado.observacaoGeral || "";
  textareaObsGeral.addEventListener("change", () => {
    onSalvarObservacaoDia({
      dataISO,
      observacaoGeral: textareaObsGeral.value,
    });
  });

  const btnCopiar = criarEl("button", {
    className: "btn btn-primario btn-bloco",
    text: "Copiar escala do dia (WhatsApp)",
    attrs: { type: "button" },
  });
  btnCopiar.addEventListener("click", async () => {
    let resultadoAtual = resultado;
    if (
      !dadosBloqueados &&
      textareaObsGeral.value.trim() !== (resultado.observacaoGeral || "").trim()
    ) {
      onSalvarObservacaoDia({
        dataISO,
        observacaoGeral: textareaObsGeral.value,
      });
      resultadoAtual = {
        ...resultado,
        observacaoGeral: textareaObsGeral.value.trim(),
      };
    }

    const textoFinal = gerarTextoWhatsApp(resultadoAtual);
    const res = await copiarTextoParaAreaTransferencia(textoFinal);
    if (res.ok) {
      onAtualizarEstadoDia({
        mensagem: `Escala de ${formatarDataBR(dataISO)} copiada para a área de transferência.`,
        tipoMensagem: "sucesso",
      });
    } else {
      onAtualizarEstadoDia({
        mensagem:
          "Não foi possível copiar automaticamente neste navegador. Abra a prévia abaixo para copiar o texto.",
        tipoMensagem: "aviso",
      });
    }
  });

  const acoesExportacao = [btnCopiar];
  if (resultado.temAjusteManual && !dadosBloqueados) {
    const btnLimparDia = criarEl("button", {
      className: "btn btn-secundario",
      text: "Restaurar ajustes do dia",
      attrs: { type: "button" },
    });
    btnLimparDia.addEventListener("click", () => {
      onLimparAjustesDia({ dataISO });
    });
    acoesExportacao.push(btnLimparDia);
  }

  colunaLateral.append(
    criarEl("section", { className: "painel" }, [
      criarEl("h2", { className: "titulo-secao", text: "Copiar para WhatsApp" }),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Observação geral do dia",
          attrs: { for: "dia-obs-geral" },
        }),
        textareaObsGeral,
      ]),
      criarEl("div", { className: "acoes-linha" }, acoesExportacao),
      criarEl("details", { className: "acordeao-legal" }, [
        criarEl("summary", {
          className: "acordeao-titulo",
          text: "Ver prévia do texto",
        }),
        criarEl("pre", { className: "previa-whatsapp", text: textoWhatsApp }),
      ]),
    ]),
  );

  container.append(
    criarEl("div", { className: "dia-grade-principal" }, [
      painelDisponiveis,
      colunaLateral,
    ]),
  );
}
