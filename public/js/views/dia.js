/**
 * Tela principal (Dia) no formato Console Operacional:
 * barra de comando unificada, duas colunas no desktop (Disponíveis x Folga/Ausentes),
 * linhas compactas para cruzamento rápido com o Excel e ajuste sob demanda.
 */

import { somarDias } from "../motor.js";
import {
  TURNOS_VALIDOS,
  calcularDisponibilidadeDia,
  filtrarDisponibilidadeDia,
  gerarTextoWhatsApp,
  obterTextoHorarioTurno,
} from "../disponibilidade.js";
import { MAX_OBS_GERAL_LENGTH, MAX_OBS_LENGTH, MAX_POSTO_LENGTH } from "../storage.js";
import {
  CARGOS_PP,
  ROTULOS_TURNO,
  copiarTextoParaAreaTransferencia,
  criarEl,
  formatarDataAmigavel,
  formatarDataBR,
  obterRotuloCargo,
} from "../ui.js";

const CARGOS_LIDERANCA = new Set(["encarregado", "supervisor", "gerente"]);

function classeMotivoAusencia(motivoCodigo) {
  switch (motivoCodigo) {
    case "ferias":
      return "badge-motivo motivo-ferias";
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

function criarPillsIdentidade(colab, item, { incluirPosto = false } = {}) {
  const pills = [];
  if (colab.matricula) {
    pills.push(criarEl("span", { className: "pill-matricula", text: `Mat. ${colab.matricula}` }));
  }
  const cargoCurto = obterRotuloCargo(colab.cargo, { curto: true });
  if (cargoCurto) {
    const ehLider = CARGOS_LIDERANCA.has(colab.cargo);
    pills.push(
      criarEl("span", {
        className: ehLider ? "pill-cargo pill-cargo-lider" : "pill-cargo",
        text: cargoCurto,
      }),
    );
  }
  if (item.grupo) {
    pills.push(criarEl("span", { className: "pill-grupo", text: item.grupo.nome }));
  }
  if (item.categoria) {
    pills.push(
      criarEl("span", {
        className: "pill-categoria",
        text: item.categoria === "Masculino" ? "Masc" : "Fem",
      }),
    );
  }
  if (incluirPosto && item.postoEfetivo) {
    pills.push(criarEl("span", { className: "pill-posto", text: item.postoEfetivo }));
  }
  if (incluirPosto && item.usaDefinicaoMensal && !item.alocadoManual) {
    pills.push(criarEl("span", { className: "pill-mensal", text: "Mensal" }));
  }
  if (item.tagDisponivel) {
    pills.push(criarEl("span", { className: "pill-extra", text: item.tagDisponivel }));
  }
  if (item.alocadoManual) {
    pills.push(criarEl("span", { className: "pill-ajustado", text: "Ajustado hoje" }));
  }
  return pills;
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
  const filtroCatAtiva = estadoDia.filtroCategoria || "todas";
  const filtroCargoAtivo = estadoDia.filtroCargo || "todos";

  const filtrado = filtrarDisponibilidadeDia(resultado, {
    turno: filtroTurnoAtivo,
    categoria: filtroCatAtiva,
    cargo: filtroCargoAtivo,
  });

  const datalistId = "postos-sugestoes-dia";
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

  // 1. Barra de comando do dia (Data + KPIs + Filtros integrados)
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

  const inputData = criarEl("input", {
    className: "campo-data-compacto",
    attrs: {
      type: "date",
      id: "dia-seletor-data",
      value: dataISO,
      "aria-label": "Escolher data da escala",
    },
  });
  inputData.addEventListener("change", () => {
    if (inputData.value) {
      onAtualizarEstadoDia({
        dataSelecionada: inputData.value,
        editandoAlocacaoColabId: null,
        mensagem: null,
      });
    }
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

  const kpis = [
    criarEl("div", { className: "kpi-chip disponivel" }, [
      criarEl("span", { className: "kpi-numero", text: String(resultado.resumo.totalDisponiveis) }),
      criarEl("span", { className: "kpi-rotulo", text: "Disponíveis" }),
    ]),
    criarEl("div", { className: "kpi-chip" }, [
      criarEl("span", { className: "kpi-numero", text: String(resultado.resumo.totalIndisponiveis) }),
      criarEl("span", { className: "kpi-rotulo", text: "Folga / Ausentes" }),
    ]),
  ];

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
        inputData,
        btnHoje,
      ]),
      criarEl("div", { className: "kpi-faixa", attrs: { "aria-label": "Resumo do dia" } }, kpis),
    ]),
  ];

  if (tagsContextoDia.length > 0) {
    filhosBarraComando.push(criarEl("div", { className: "tags-linha" }, tagsContextoDia));
  }

  if (resultado.resumo.totalAtivos > 0) {
    const opcoesTurno = [
      { id: "todos", rotulo: `Todos (${resultado.resumo.totalDisponiveis})` },
      { id: "abertura", rotulo: `Abertura (${resultado.resumo.porTurno.abertura})` },
      { id: "intermedio", rotulo: `Intermédio (${resultado.resumo.porTurno.intermedio})` },
      { id: "fechamento", rotulo: `Fechamento (${resultado.resumo.porTurno.fechamento})` },
    ];

    const opcoesCategoria = [
      { id: "todas", rotulo: "Masc + Fem" },
      { id: "Masculino", rotulo: `Masc (${resultado.resumo.porCategoria.Masculino})` },
      { id: "Feminino", rotulo: `Fem (${resultado.resumo.porCategoria.Feminino})` },
    ];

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

    const chipsCat = criarEl(
      "div",
      { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar por categoria" } },
      opcoesCategoria.map((op) => {
        const ativo = filtroCatAtiva === op.id;
        const btn = criarEl("button", {
          className: ativo ? "chip-filtro ativo" : "chip-filtro",
          text: op.rotulo,
          attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
        });
        btn.addEventListener("click", () => {
          onAtualizarEstadoDia({ filtroCategoria: op.id });
        });
        return btn;
      }),
    );

    const selectCargo = criarEl(
      "select",
      {
        className: "campo-select campo-compacto filtro-cargo-select",
        attrs: { id: "dia-filtro-cargo", "aria-label": "Filtrar por cargo" },
      },
      [
        criarEl("option", {
          text: "Todos os cargos",
          attrs: { value: "todos", selected: filtroCargoAtivo === "todos" ? "" : undefined },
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
        chipsCat,
        selectCargo,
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

  // 2. Coluna esquerda: Disponíveis (linhas compactas agrupadas por turno)
  const filhosDisponiveis = [
    criarEl("div", { className: "secao-cabecalho" }, [
      criarEl("h2", {
        className: "titulo-secao",
        text: `Disponíveis (${filtrado.disponiveisFiltrados.length})`,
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
    const turnosParaExibir =
      filtroTurnoAtivo === "todos" ? TURNOS_VALIDOS : [filtroTurnoAtivo];

    for (const turnoId of turnosParaExibir) {
      const itensTurno = filtrado.disponiveisFiltrados.filter(
        (item) => item.turnoEfetivo === turnoId,
      );
      if (itensTurno.length === 0) continue;

      const horarioTxt = obterTextoHorarioTurno(turnoId, resultado.ehDiaEspecial);
      const blocoTurno = criarEl("div", { className: "bloco-turno" }, [
        criarEl("div", { className: "bloco-turno-cabecalho" }, [
          criarEl("h3", {
            className: "bloco-turno-titulo",
            text: `${ROTULOS_TURNO[turnoId]} · ${itensTurno.length}`,
          }),
          criarEl("span", { className: "bloco-turno-horario", text: horarioTxt }),
        ]),
      ]);

      const lista = criarEl("ul", { className: "lista-linhas" });

      for (const item of itensTurno) {
        const colab = item.colaborador;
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
              className: "campo-select campo-compacto",
              attrs: { "aria-label": `Turno de ${colab.nome}` },
            },
            TURNOS_VALIDOS.map((tId) =>
              criarEl("option", {
                text: ROTULOS_TURNO[tId],
                attrs: { value: tId, selected: item.turnoEfetivo === tId ? "" : undefined },
              }),
            ),
          );

          const inputPosto = criarEl("input", {
            className: "campo-input campo-compacto",
            attrs: {
              type: "text",
              value: item.postoEfetivo || "",
              list: datalistId,
              maxlength: String(MAX_POSTO_LENGTH),
              placeholder: "Posto hoje (opcional)",
              "aria-label": `Posto de ${colab.nome} neste dia`,
            },
          });

          const inputObs = criarEl("input", {
            className: "campo-input campo-compacto",
            attrs: {
              type: "text",
              value: item.obsDia || "",
              maxlength: String(MAX_OBS_LENGTH),
              placeholder: "Observação pontual (ex.: cobertura)",
              "aria-label": `Observação de ${colab.nome} neste dia`,
            },
          });

          const salvarLinha = () => {
            onSalvarAlocacao({
              dataISO,
              colaboradorId: colab.id,
              turno: selectTurno.value,
              posto: inputPosto.value,
              obs: inputObs.value,
            });
          };

          selectTurno.addEventListener("change", salvarLinha);
          inputPosto.addEventListener("change", salvarLinha);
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

          painelEditor = criarEl("div", { className: "alocacao-editor" }, [
            criarEl("div", { className: "alocacao-campos" }, [selectTurno, inputPosto]),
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
                criarEl("strong", { className: "alocacao-nome", text: colab.nome }),
                criarEl(
                  "div",
                  { className: "alocacao-identidade" },
                  criarPillsIdentidade(colab, item, { incluirPosto: true }),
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
              criarEl("strong", { className: "alocacao-nome", text: colab.nome }),
              criarEl(
                "div",
                { className: "alocacao-identidade" },
                criarPillsIdentidade(colab, item, { incluirPosto: false }),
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
            criarEl("strong", { className: "alocacao-nome", text: colab.nome }),
            criarEl(
              "div",
              { className: "alocacao-identidade" },
              criarPillsIdentidade(colab, item, { incluirPosto: false }),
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
