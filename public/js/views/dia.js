/**
 * Tela principal (Dia): disponibilidade diária, alocação rápida por turno/posto
 * e geração de texto limpo para WhatsApp.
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
  ROTULOS_TURNO,
  copiarTextoParaAreaTransferencia,
  criarEl,
  formatarDataAmigavel,
  formatarDataBR,
} from "../ui.js";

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

function criarDatalistPostos(id, postos = []) {
  return criarEl(
    "datalist",
    { attrs: { id } },
    postos.map((posto) => criarEl("option", { attrs: { value: posto } })),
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

  const filtrado = filtrarDisponibilidadeDia(resultado, {
    turno: estadoDia.filtroTurno || "todos",
    categoria: estadoDia.filtroCategoria || "todas",
  });

  const datalistId = "postos-sugestoes-dia";
  container.append(criarDatalistPostos(datalistId, postosCadastrados));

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

  // 1. Navegação de data
  const btnAnterior = criarEl("button", {
    className: "btn-icone-nav",
    text: "‹",
    attrs: { type: "button", "aria-label": "Dia anterior" },
  });
  btnAnterior.addEventListener("click", () => {
    onAtualizarEstadoDia({
      dataSelecionada: somarDias(dataISO, -1),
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
        mensagem: null,
      });
    });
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

  const cardData = criarEl("section", { className: "card card-nav-data" }, [
    criarEl("div", { className: "nav-data-topo" }, [
      btnAnterior,
      criarEl("div", { className: "nav-data-centro" }, [
        criarEl("h2", {
          className: "nav-data-titulo",
          text: formatarDataAmigavel(dataISO, anoAtual),
        }),
        criarEl("div", { className: "nav-data-controles" }, [
          inputData,
          btnHoje,
        ]),
      ]),
      btnProximo,
    ]),
    tagsContextoDia.length > 0
      ? criarEl("div", { className: "tags-linha" }, tagsContextoDia)
      : null,
  ]);

  container.append(cardData);

  // 2. Resumo numérico
  const kpis = [
    criarEl("div", { className: "kpi-card kpi-disponivel" }, [
      criarEl("span", { className: "kpi-numero", text: String(resultado.resumo.totalDisponiveis) }),
      criarEl("span", { className: "kpi-rotulo", text: "Disponíveis" }),
    ]),
    criarEl("div", { className: "kpi-card kpi-ausente" }, [
      criarEl("span", { className: "kpi-numero", text: String(resultado.resumo.totalIndisponiveis) }),
      criarEl("span", { className: "kpi-rotulo", text: "Ausentes / Folga" }),
    ]),
  ];

  if (resultado.resumo.totalSemConfirmacao > 0) {
    kpis.push(
      criarEl("div", { className: "kpi-card kpi-alerta" }, [
        criarEl("span", {
          className: "kpi-numero",
          text: String(resultado.resumo.totalSemConfirmacao),
        }),
        criarEl("span", { className: "kpi-rotulo", text: "Sem confirmação" }),
      ]),
    );
  }

  container.append(
    criarEl(
      "section",
      {
        className: kpis.length === 3 ? "kpi-grade tres" : "kpi-grade",
        attrs: { "aria-label": "Resumo do dia" },
      },
      kpis,
    ),
  );

  // Estado vazio se não há equipe cadastrada
  if (resultado.resumo.totalAtivos === 0) {
    const btnIrEquipe = criarEl("button", {
      className: "btn btn-primario",
      text: "Cadastrar equipe",
      attrs: { type: "button" },
    });
    btnIrEquipe.addEventListener("click", () => {
      if (typeof onIrParaEquipe === "function") onIrParaEquipe();
    });

    container.append(
      criarEl("section", { className: "card estado-vazio-card" }, [
        criarEl("h2", { className: "titulo-secao", text: "Nenhum colaborador cadastrado" }),
        criarEl("p", {
          className: "texto-suave",
          text: "Cadastre sua equipe de Prevenção de Perdas na aba Equipe para visualizar quem está disponível em cada dia e montar a escala.",
        }),
        criarEl("div", { className: "acoes-linha" }, [btnIrEquipe]),
      ]),
    );
    return;
  }

  // 3. Filtros compactos (Turno e Categoria)
  const opcoesTurno = [
    { id: "todos", rotulo: `Todos (${resultado.resumo.totalDisponiveis})` },
    { id: "abertura", rotulo: `Abertura (${resultado.resumo.porTurno.abertura})` },
    { id: "intermedio", rotulo: `Intermédio (${resultado.resumo.porTurno.intermedio})` },
    { id: "fechamento", rotulo: `Fechamento (${resultado.resumo.porTurno.fechamento})` },
  ];

  const opcoesCategoria = [
    { id: "todas", rotulo: "Todas categorias" },
    { id: "Masculino", rotulo: `Masculino (${resultado.resumo.porCategoria.Masculino})` },
    { id: "Feminino", rotulo: `Feminino (${resultado.resumo.porCategoria.Feminino})` },
  ];

  const filtroTurnoAtivo = estadoDia.filtroTurno || "todos";
  const filtroCatAtiva = estadoDia.filtroCategoria || "todas";

  const linhaFiltrosTurno = criarEl(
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

  const linhaFiltrosCat = criarEl(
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

  container.append(
    criarEl("section", { className: "card card-filtros" }, [
      linhaFiltrosTurno,
      linhaFiltrosCat,
    ]),
  );

  // 4. Disponíveis agrupados por turno com controle rápido de alocação
  const filhosDisponiveis = [
    criarEl("div", { className: "secao-cabecalho" }, [
      criarEl("h2", {
        className: "titulo-secao",
        text: `Disponíveis (${filtrado.disponiveisFiltrados.length})`,
      }),
      criarEl("span", {
        className: "texto-micro",
        text: "Ajustes mudam apenas este dia",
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
            text: `${ROTULOS_TURNO[turnoId]} (${itensTurno.length})`,
          }),
          criarEl("span", { className: "bloco-turno-horario", text: horarioTxt }),
        ]),
      ]);

      const lista = criarEl("div", { className: "lista-alocacao" });

      for (const item of itensTurno) {
        const colab = item.colaborador;
        const obsAberta =
          Boolean(item.obsDia) || estadoDia.obsAbertaColabId === colab.id;

        const tagsTopo = [];
        if (item.grupo) {
          tagsTopo.push(
            criarEl("span", { className: "pill-grupo", text: item.grupo.nome }),
          );
        }
        if (item.categoria) {
          tagsTopo.push(
            criarEl("span", {
              className: "pill-categoria",
              text: item.categoria === "Masculino" ? "Masc" : "Fem",
            }),
          );
        }
        if (item.tagDisponivel) {
          tagsTopo.push(
            criarEl("span", {
              className: "pill-extra",
              text: item.tagDisponivel,
            }),
          );
        }
        if (item.alocadoManual) {
          tagsTopo.push(
            criarEl("span", {
              className: "pill-ajustado",
              text: "Ajustado",
            }),
          );
        }

        const selectTurno = criarEl(
          "select",
          {
            className: "campo-select campo-compacto",
            attrs: {
              "aria-label": `Turno de ${colab.nome}`,
              disabled: dadosBloqueados ? "" : undefined,
            },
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
            placeholder: "Posto (opcional)",
            "aria-label": `Posto de ${colab.nome}`,
            disabled: dadosBloqueados ? "" : undefined,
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
            disabled: dadosBloqueados ? "" : undefined,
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

        const botoesLinha = [];
        if (!obsAberta) {
          const btnObs = criarEl("button", {
            className: "btn-link-micro",
            text: "+ Obs",
            attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
          });
          btnObs.addEventListener("click", () => {
            onAtualizarEstadoDia({ obsAbertaColabId: colab.id });
          });
          botoesLinha.push(btnObs);
        }

        if (item.alocadoManual) {
          const btnRestaurar = criarEl("button", {
            className: "btn-link-micro",
            text: "Restaurar padrão",
            attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
          });
          btnRestaurar.addEventListener("click", () => {
            onLimparAlocacao({ dataISO, colaboradorId: colab.id });
          });
          botoesLinha.push(btnRestaurar);
        }

        const linhaItem = criarEl("div", { className: "alocacao-item" }, [
          criarEl("div", { className: "alocacao-topo" }, [
            criarEl("div", { className: "alocacao-identidade" }, [
              criarEl("strong", { className: "alocacao-nome", text: colab.nome }),
              ...tagsTopo,
            ]),
            botoesLinha.length > 0
              ? criarEl("div", { className: "alocacao-acoes-micro" }, botoesLinha)
              : null,
          ]),
          criarEl("div", { className: "alocacao-campos" }, [
            selectTurno,
            inputPosto,
          ]),
          obsAberta
            ? criarEl("div", { className: "alocacao-obs-linha" }, [inputObs])
            : null,
        ]);

        lista.append(linhaItem);
      }

      blocoTurno.append(lista);
      filhosDisponiveis.push(blocoTurno);
    }
  }

  container.append(criarEl("section", { className: "card" }, filhosDisponiveis));

  // 5. Observação geral do dia e Copiar escala para WhatsApp
  const textoWhatsApp = gerarTextoWhatsApp(resultado);

  const textareaObsGeral = criarEl("textarea", {
    className: "campo-textarea",
    attrs: {
      id: "dia-obs-geral",
      rows: "2",
      maxlength: String(MAX_OBS_GERAL_LENGTH),
      placeholder: "Observação geral do dia (opcional, incluída no texto do WhatsApp)",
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
    // Salva observação geral caso tenha sido editada sem blur antes de clicar
    let resultadoAtual = resultado;
    if (!dadosBloqueados && textareaObsGeral.value.trim() !== (resultado.observacaoGeral || "").trim()) {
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
      text: "Restaurar dia inteiro",
      attrs: { type: "button" },
    });
    btnLimparDia.addEventListener("click", () => {
      onLimparAjustesDia({ dataISO });
    });
    acoesExportacao.push(btnLimparDia);
  }

  const previaWhatsApp = criarEl("details", { className: "acordeao-legal" }, [
    criarEl("summary", {
      className: "acordeao-titulo",
      text: "Ver prévia do texto para WhatsApp",
    }),
    criarEl("pre", { className: "previa-whatsapp", text: textoWhatsApp }),
  ]);

  container.append(
    criarEl("section", { className: "card" }, [
      criarEl("h2", { className: "titulo-secao", text: "Escala e envio" }),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Observação geral do dia",
          attrs: { for: "dia-obs-geral" },
        }),
        textareaObsGeral,
      ]),
      criarEl("div", { className: "acoes-linha" }, acoesExportacao),
      previaWhatsApp,
    ]),
  );

  // 6. Indisponíveis / Ausentes
  const filhosAusentes = [
    criarEl("h2", {
      className: "titulo-secao",
      text: `Indisponíveis / Ausentes (${filtrado.indisponiveisFiltrados.length})`,
    }),
  ];

  if (filtrado.indisponiveisFiltrados.length === 0) {
    filhosAusentes.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Nenhuma ausência ou folga registrada para esta data.",
      }),
    );
  } else {
    const listaAusentes = criarEl(
      "ul",
      { className: "lista-ausentes" },
      filtrado.indisponiveisFiltrados.map((item) => {
        const obsExcecao = item.infoDia?.excecao?.obs || "";
        return criarEl("li", { className: "ausente-item" }, [
          criarEl("div", { className: "ausente-esquerda" }, [
            criarEl("div", { className: "alocacao-identidade" }, [
              criarEl("strong", { className: "alocacao-nome", text: item.colaborador.nome }),
              item.grupo
                ? criarEl("span", { className: "pill-grupo", text: item.grupo.nome })
                : null,
              item.categoria
                ? criarEl("span", {
                    className: "pill-categoria",
                    text: item.categoria === "Masculino" ? "Masc" : "Fem",
                  })
                : null,
            ]),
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
    );
    filhosAusentes.push(listaAusentes);
  }

  container.append(criarEl("section", { className: "card" }, filhosAusentes));

  // 7. Escala não confirmada para esta data (regra crítica de integridade)
  if (filtrado.semConfirmacaoFiltrados.length > 0) {
    const listaSemConf = criarEl(
      "ul",
      { className: "lista-ausentes" },
      filtrado.semConfirmacaoFiltrados.map((item) =>
        criarEl("li", { className: "ausente-item" }, [
          criarEl("div", { className: "ausente-esquerda" }, [
            criarEl("div", { className: "alocacao-identidade" }, [
              criarEl("strong", { className: "alocacao-nome", text: item.colaborador.nome }),
              item.grupo
                ? criarEl("span", { className: "pill-grupo", text: item.grupo.nome })
                : null,
            ]),
            criarEl("span", {
              className: "ausente-obs",
              text: item.motivoAusencia,
            }),
          ]),
          criarEl("span", {
            className: "badge-motivo motivo-sem-confirmacao",
            text: "Confirmar escala",
          }),
        ]),
      ),
    );

    container.append(
      criarEl("section", { className: "card card-alerta", attrs: { role: "region", "aria-label": "Escala não confirmada" } }, [
        criarEl("h2", {
          className: "titulo-secao",
          text: `Escala não confirmada para esta data (${filtrado.semConfirmacaoFiltrados.length})`,
        }),
        criarEl("p", {
          className: "texto-suave",
          text: "Estes colaboradores pertencem a grupos com escala parcial (sem 4ª semana confirmada). Confirme na escala oficial antes de contar com a disponibilidade.",
        }),
        listaSemConf,
      ]),
    );
  }
}
