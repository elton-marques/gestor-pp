/**
 * Tela principal (Dia) com hierarquia visual calma e corporativa:
 * montagem orientada por Posto em 1 única linha por posto, paleta neutra
 * reservando cor apenas para alertas de postos essenciais sem cobertura
 * (CFTV, P1, P4, P5, P7 e Self Checkout), gestão e exceções reais.
 */

import { somarDias } from "../motor.js";
import {
  TURNOS_VALIDOS,
  calcularDisponibilidadeDia,
  ehPostoEssencial,
  filtrarDisponibilidadeDia,
  gerarTextoWhatsApp,
  obterOrdemPosto,
  obterTextoHorarioTurno,
} from "../disponibilidade.js";
import { MAX_OBS_GERAL_LENGTH, MAX_OBS_LENGTH } from "../storage.js";
import {
  CARGOS_PP,
  ROTULOS_TURNO,
  copiarTextoParaAreaTransferencia,
  criarDropdownCorporativo,
  criarEl,
  criarSeletorDataEstilizado,
  ehCargoGestao,
  encurtarNomeColaborador,
  formatarDataAmigavel,
  formatarDataBR,
  obterRotuloCargo,
} from "../ui.js";

function normalizarPostoChave(posto) {
  return String(posto || "")
    .trim()
    .toLowerCase();
}

function ehPostoCftv(posto) {
  return normalizarPostoChave(posto) === "cftv";
}

function ehPostoGestao(posto) {
  return normalizarPostoChave(posto) === "gestao";
}

/**
 * Monta metadados limpos em texto único (ex.: "Nível 2 · I1") evitando excesso de badges.
 */
function criarMetaPessoaLimpa(colab, item, { incluirHabCftv = false, detalheExtra = "" } = {}) {
  const partes = [];
  if (colab.cargo) {
    const cargoCurto = obterRotuloCargo(colab.cargo, { curto: true });
    if (cargoCurto) partes.push(cargoCurto);
  }
  if (item.grupo) {
    partes.push(item.grupo.nome);
  }
  if (detalheExtra) {
    partes.push(detalheExtra);
  }
  if (item.tagDisponivel) {
    partes.push(item.tagDisponivel);
  }

  const linha = criarEl("div", { className: "pessoa-meta-linha" });

  if (ehCargoGestao(colab.cargo)) {
    linha.append(
      criarEl("span", {
        className: "tag-gestao-sutil",
        text: obterRotuloCargo(colab.cargo, { curto: true }),
      }),
    );
    const resto = partes.slice(1);
    if (resto.length > 0) {
      linha.append(criarEl("span", { className: "pessoa-meta-texto", text: resto.join(" · ") }));
    }
  } else if (partes.length > 0) {
    linha.append(criarEl("span", { className: "pessoa-meta-texto", text: partes.join(" · ") }));
  }

  if (incluirHabCftv && colab.habilitadoCftv) {
    linha.append(criarEl("span", { className: "tag-cftv-sutil", text: "Hab. CFTV" }));
  }

  return linha;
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

function construirListaPostosOrdenada(postosCadastrados, itensTurno) {
  const mapa = new Map();
  for (const p of postosCadastrados || []) {
    const limpo = String(p || "").trim();
    if (!limpo) continue;
    const chave = normalizarPostoChave(limpo);
    if (!mapa.has(chave)) mapa.set(chave, limpo);
  }
  for (const item of itensTurno || []) {
    const limpo = String(item.postoEfetivo || "").trim();
    if (!limpo) continue;
    const chave = normalizarPostoChave(limpo);
    if (!mapa.has(chave)) mapa.set(chave, limpo);
  }
  return Array.from(mapa.values()).sort((a, b) => {
    const rA = obterOrdemPosto(a);
    const rB = obterOrdemPosto(b);
    if (rA !== rB) return rA - rB;
    return a.localeCompare(b, "pt-BR", { sensitivity: "base" });
  });
}

function criarBotaoPessoaModal(item, { acaoTexto = "Alocar", detalheExtra = "", onEscolher }) {
  const colab = item.colaborador;
  const btn = criarEl("button", { className: "modal-pessoa-btn", attrs: { type: "button" } }, [
    criarEl("div", { className: "alocacao-resumo-pessoa" }, [
      criarEl("strong", { className: "alocacao-nome", text: encurtarNomeColaborador(colab.nome) }),
      criarMetaPessoaLimpa(colab, item, { incluirHabCftv: true, detalheExtra }),
    ]),
    criarEl("span", { className: "modal-pessoa-acao", text: acaoTexto }),
  ]);
  btn.addEventListener("click", onEscolher);
  return btn;
}

function renderModalAlocacaoPosto(modalEl, contexto, resultado, fecharModal) {
  const {
    dataISO,
    estadoDia,
    dadosBloqueados,
    onAtualizarEstadoDia,
    onSalvarAlocacao,
  } = contexto;

  const mp = estadoDia.modalPosto;
  if (!mp || !mp.turnoId || !mp.posto) {
    if (modalEl.open) modalEl.close();
    return;
  }

  const turnoId = mp.turnoId;
  const postoAlvo = mp.posto;
  const chavePostoAlvo = normalizarPostoChave(postoAlvo);
  const cftv = ehPostoCftv(postoAlvo);
  const postoGestao = ehPostoGestao(postoAlvo);
  const essencial = ehPostoEssencial(postoAlvo, turnoId);
  const mostrarExcecao = Boolean(mp.mostrarExcecao);
  const incluirOutrosTurnos = Boolean(mp.incluirOutrosTurnos);
  const marcarTreinamento = mp.marcarTreinamento !== false;
  const obsDigitada = typeof mp.obs === "string" ? mp.obs : "";

  const btnFechar = criarEl("button", {
    className: "modal-btn-fechar",
    text: "×",
    attrs: { type: "button", "aria-label": "Fechar janela" },
  });
  btnFechar.addEventListener("click", fecharModal);

  const cabecalho = criarEl("div", { className: "modal-cabecalho" }, [
    criarEl("div", { className: "modal-titulo-bloco" }, [
      criarEl("h2", {
        className: "modal-titulo",
        text: postoAlvo,
        attrs: { id: "modal-app-titulo" },
      }),
      criarEl("span", {
        className: "campo-ajuda",
        text: `${ROTULOS_TURNO[turnoId]} · ${obterTextoHorarioTurno(turnoId)}${essencial ? " · Posto essencial" : ""}`,
      }),
    ]),
    btnFechar,
  ]);

  const corpoFilhos = [];

  const ocupantesAtuais = resultado.disponiveis.filter(
    (item) =>
      item.turnoEfetivo === turnoId &&
      normalizarPostoChave(item.postoEfetivo) === chavePostoAlvo,
  );
  const ocupantesIds = new Set(ocupantesAtuais.map((i) => i.colaborador.id));

  if (ocupantesAtuais.length > 0) {
    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-ocupantes" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Neste posto agora (${ocupantesAtuais.length})`,
        }),
        criarEl(
          "ul",
          { className: "modal-lista-selecao" },
          ocupantesAtuais.map((item) => {
            const colab = item.colaborador;
            const btnRemover = criarEl("button", {
              className: "btn-link-micro perigo",
              text: "Remover",
              attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
            });
            btnRemover.addEventListener("click", () => {
              onSalvarAlocacao({
                dataISO,
                colaboradorId: colab.id,
                turno: turnoId,
                posto: "",
                obs: "",
              });
            });
            return criarEl("li", { className: "excecao-item" }, [
              criarEl("div", { className: "alocacao-resumo-pessoa" }, [
                criarEl("strong", {
                  className: "alocacao-nome",
                  text: encurtarNomeColaborador(colab.nome),
                }),
                criarMetaPessoaLimpa(colab, item),
                item.obsDia
                  ? criarEl("span", { className: "ausente-obs", text: item.obsDia })
                  : null,
              ]),
              btnRemover,
            ]);
          }),
        ),
      ]),
    );
  }

  const inputObs = criarEl("input", {
    className: "campo-input campo-compacto",
    attrs: {
      id: "modal-posto-obs",
      type: "text",
      value: obsDigitada,
      maxlength: String(MAX_OBS_LENGTH),
      placeholder: cftv && mostrarExcecao ? "Ex.: Em treinamento" : "Observação opcional (ex.: cobertura)",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  inputObs.addEventListener("input", () => {
    mp.obs = inputObs.value;
  });

  const alocarPessoa = (item, obsPadrao = "") => {
    const textoObs = inputObs.value.trim() || obsPadrao;
    onSalvarAlocacao({
      dataISO,
      colaboradorId: item.colaborador.id,
      turno: turnoId,
      posto: postoAlvo,
      obs: textoObs,
    });
    fecharModal();
  };

  if (cftv) {
    const habilitadosDoTurno = resultado.disponiveis.filter(
      (i) =>
        i.turnoEfetivo === turnoId &&
        i.colaborador.habilitadoCftv === true &&
        !ocupantesIds.has(i.colaborador.id),
    );
    const habilitadosOutrosTurnos = incluirOutrosTurnos
      ? resultado.disponiveis.filter(
          (i) =>
            i.turnoEfetivo !== turnoId &&
            i.colaborador.habilitadoCftv === true &&
            !ocupantesIds.has(i.colaborador.id),
        )
      : [];

    const naoHabilitadosTurno = mostrarExcecao
      ? resultado.disponiveis.filter(
          (i) =>
            (i.turnoEfetivo === turnoId || incluirOutrosTurnos) &&
            !i.colaborador.habilitadoCftv &&
            !ocupantesIds.has(i.colaborador.id),
        )
      : [];

    const listaHab = [...habilitadosDoTurno, ...habilitadosOutrosTurnos];

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Habilitados para CFTV (${listaHab.length})`,
        }),
        listaHab.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              listaHab.map((item) => {
                const detalhe = item.postoEfetivo
                  ? `Hoje em ${item.postoEfetivo}`
                  : item.turnoEfetivo !== turnoId
                    ? item.turnoEfetivo
                      ? ROTULOS_TURNO[item.turnoEfetivo]
                      : "Sem turno"
                    : "";
                return criarBotaoPessoaModal(item, {
                  acaoTexto: item.postoEfetivo ? "Mover" : "Alocar",
                  detalheExtra: detalhe,
                  onEscolher: () => alocarPessoa(item),
                });
              }),
            )
          : criarEl("p", {
              className: "campo-ajuda",
              text: "Nenhum colaborador habilitado para CFTV disponível neste turno. Ative a opção de exceção/treinamento abaixo ou marque a habilitação na aba Equipe.",
            }),
      ]),
    );

    const checkExcecao = criarEl("input", {
      attrs: {
        id: "modal-cftv-excecao",
        type: "checkbox",
        checked: mostrarExcecao ? "" : undefined,
      },
    });
    checkExcecao.addEventListener("change", () => {
      onAtualizarEstadoDia({
        modalPosto: {
          ...mp,
          mostrarExcecao: checkExcecao.checked,
          marcarTreinamento: checkExcecao.checked ? true : mp.marcarTreinamento,
          obs: inputObs.value,
        },
      });
    });

    const controlesExcecao = [
      criarEl("label", { className: "check-linha" }, [
        checkExcecao,
        criarEl("span", { text: "Exceção / Em treinamento (mostrar outros disponíveis)" }),
      ]),
    ];

    if (mostrarExcecao) {
      const checkTreinamento = criarEl("input", {
        attrs: {
          id: "modal-cftv-treinamento",
          type: "checkbox",
          checked: marcarTreinamento ? "" : undefined,
        },
      });
      checkTreinamento.addEventListener("change", () => {
        onAtualizarEstadoDia({
          modalPosto: { ...mp, marcarTreinamento: checkTreinamento.checked, obs: inputObs.value },
        });
      });

      controlesExcecao.push(
        criarEl("label", { className: "check-linha" }, [
          checkTreinamento,
          criarEl("span", { text: 'Registrar observação "Em treinamento"' }),
        ]),
      );
    }

    const checkOutros = criarEl("input", {
      attrs: {
        id: "modal-posto-outros-turnos",
        type: "checkbox",
        checked: incluirOutrosTurnos ? "" : undefined,
      },
    });
    checkOutros.addEventListener("change", () => {
      onAtualizarEstadoDia({
        modalPosto: { ...mp, incluirOutrosTurnos: checkOutros.checked, obs: inputObs.value },
      });
    });
    controlesExcecao.push(
      criarEl("label", { className: "check-linha" }, [
        checkOutros,
        criarEl("span", { text: "Mostrar disponíveis de outros turnos / sem turno" }),
      ]),
    );

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria formulario" }, controlesExcecao),
    );

    if (mostrarExcecao) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Outros disponíveis (${naoHabilitadosTurno.length})`,
          }),
          naoHabilitadosTurno.length > 0
            ? criarEl(
                "div",
                { className: "modal-lista-selecao" },
                naoHabilitadosTurno.map((item) => {
                  const detalhe = item.postoEfetivo
                    ? `Hoje em ${item.postoEfetivo}`
                    : item.turnoEfetivo !== turnoId
                      ? item.turnoEfetivo
                        ? ROTULOS_TURNO[item.turnoEfetivo]
                        : "Sem turno"
                      : "";
                  return criarBotaoPessoaModal(item, {
                    acaoTexto: marcarTreinamento ? "Treinamento" : "Exceção",
                    detalheExtra: detalhe,
                    onEscolher: () => alocarPessoa(item, marcarTreinamento ? "Em treinamento" : ""),
                  });
                }),
              )
            : criarEl("p", {
                className: "campo-ajuda",
                text: "Nenhum outro colaborador disponível para este turno.",
              }),
        ]),
      );
    }
  } else if (postoGestao) {
    const gestoresTurnoSemPosto = resultado.disponiveis.filter(
      (i) =>
        i.ehGestao === true &&
        i.turnoEfetivo === turnoId &&
        !String(i.postoEfetivo || "").trim() &&
        !ocupantesIds.has(i.colaborador.id),
    );
    const gestoresTurnoOutroPosto = resultado.disponiveis.filter(
      (i) =>
        i.ehGestao === true &&
        i.turnoEfetivo === turnoId &&
        String(i.postoEfetivo || "").trim() !== "" &&
        !ocupantesIds.has(i.colaborador.id),
    );
    const gestoresOutrosTurnos = incluirOutrosTurnos
      ? resultado.disponiveis.filter(
          (i) =>
            i.ehGestao === true &&
            i.turnoEfetivo !== turnoId &&
            !ocupantesIds.has(i.colaborador.id),
        )
      : [];

    const listaGestoresTurno = [...gestoresTurnoSemPosto, ...gestoresTurnoOutroPosto];

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Gestores disponíveis neste turno (${listaGestoresTurno.length})`,
        }),
        criarEl("p", {
          className: "campo-ajuda",
          text: "Apenas cargos de liderança (Encarregado, Supervisor e Gerente) podem assumir o posto Gestão.",
        }),
        listaGestoresTurno.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              listaGestoresTurno.map((item) =>
                criarBotaoPessoaModal(item, {
                  acaoTexto: item.postoEfetivo ? "Mover" : "Alocar",
                  detalheExtra: item.postoEfetivo ? `Hoje em ${item.postoEfetivo}` : "",
                  onEscolher: () => alocarPessoa(item),
                }),
              ),
            )
          : criarEl("p", {
              className: "campo-ajuda",
              text: "Nenhum outro gestor disponível neste turno.",
            }),
      ]),
    );

    const checkOutrosGest = criarEl("input", {
      attrs: {
        id: "modal-posto-outros-turnos",
        type: "checkbox",
        checked: incluirOutrosTurnos ? "" : undefined,
      },
    });
    checkOutrosGest.addEventListener("change", () => {
      onAtualizarEstadoDia({
        modalPosto: { ...mp, incluirOutrosTurnos: checkOutrosGest.checked, obs: inputObs.value },
      });
    });

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria formulario" }, [
        criarEl("label", { className: "check-linha" }, [
          checkOutrosGest,
          criarEl("span", { text: "Mostrar gestores de outros turnos / sem turno" }),
        ]),
      ]),
    );

    if (incluirOutrosTurnos && gestoresOutrosTurnos.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Gestores de outros turnos (${gestoresOutrosTurnos.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            gestoresOutrosTurnos.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Trazer",
                detalheExtra: item.turnoEfetivo ? ROTULOS_TURNO[item.turnoEfetivo] : "Sem turno",
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }
  } else {
    const semPostoTurno = resultado.disponiveis.filter(
      (i) =>
        i.turnoEfetivo === turnoId &&
        !String(i.postoEfetivo || "").trim() &&
        !ocupantesIds.has(i.colaborador.id),
    );
    const outroPostoTurno = resultado.disponiveis.filter(
      (i) =>
        i.turnoEfetivo === turnoId &&
        String(i.postoEfetivo || "").trim() !== "" &&
        !ocupantesIds.has(i.colaborador.id),
    );
    const outrosTurnos = incluirOutrosTurnos
      ? resultado.disponiveis.filter(
          (i) => i.turnoEfetivo !== turnoId && !ocupantesIds.has(i.colaborador.id),
        )
      : [];

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Disponíveis sem posto (${semPostoTurno.length})`,
        }),
        semPostoTurno.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              semPostoTurno.map((item) =>
                criarBotaoPessoaModal(item, { onEscolher: () => alocarPessoa(item) }),
              ),
            )
          : criarEl("p", {
              className: "campo-ajuda",
              text: "Todos os disponíveis deste turno já estão em algum posto.",
            }),
      ]),
    );

    if (outroPostoTurno.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Em outro posto neste turno (${outroPostoTurno.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            outroPostoTurno.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Mover",
                detalheExtra: `Hoje em ${item.postoEfetivo}`,
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }

    const checkOutros = criarEl("input", {
      attrs: {
        id: "modal-posto-outros-turnos",
        type: "checkbox",
        checked: incluirOutrosTurnos ? "" : undefined,
      },
    });
    checkOutros.addEventListener("change", () => {
      onAtualizarEstadoDia({
        modalPosto: { ...mp, incluirOutrosTurnos: checkOutros.checked, obs: inputObs.value },
      });
    });

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria formulario" }, [
        criarEl("label", { className: "check-linha" }, [
          checkOutros,
          criarEl("span", { text: "Mostrar disponíveis de outros turnos / sem turno" }),
        ]),
      ]),
    );

    if (incluirOutrosTurnos && outrosTurnos.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `De outros turnos / sem turno (${outrosTurnos.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            outrosTurnos.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Trazer",
                detalheExtra: item.turnoEfetivo ? ROTULOS_TURNO[item.turnoEfetivo] : "Sem turno",
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }
  }

  corpoFilhos.push(
    criarEl("div", { className: "modal-secao-divisoria campo-grupo" }, [
      criarEl("label", {
        className: "campo-rotulo",
        text: "Observação pontual (opcional)",
        attrs: { for: "modal-posto-obs" },
      }),
      inputObs,
    ]),
  );

  const btnFecharRodape = criarEl("button", {
    className: "btn btn-secundario",
    text: "Fechar",
    attrs: { type: "button" },
  });
  btnFecharRodape.addEventListener("click", fecharModal);

  modalEl.replaceChildren(
    cabecalho,
    criarEl("div", { className: "modal-corpo" }, corpoFilhos),
    criarEl("div", { className: "modal-rodape" }, [btnFecharRodape]),
  );

  if (!modalEl.open && typeof modalEl.showModal === "function") {
    modalEl.showModal();
  }
}

export function renderDia(container, contexto) {
  const {
    gruposConfig,
    feriados,
    dadosLocais,
    dadosBloqueados,
    dataHojeISO,
    estadoDia,
    modalEl,
    onAtualizarEstadoDia,
    onSalvarAlocacao,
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
    categoria: "todas",
    cargo: filtroCargoAtivo,
  });

  const fecharModalPosto = () => {
    if (modalEl && modalEl.open) modalEl.close();
    onAtualizarEstadoDia({ modalPosto: null });
  };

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

  // 1. Barra de comando limpa do dia
  const btnAnterior = criarEl("button", {
    className: "btn-icone-nav",
    text: "‹",
    attrs: { type: "button", "aria-label": "Dia anterior" },
  });
  btnAnterior.addEventListener("click", () => {
    onAtualizarEstadoDia({
      dataSelecionada: somarDias(dataISO, -1),
      modalPosto: null,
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
      modalPosto: null,
      mensagem: null,
    });
  });

  const { wrap: seletorDataPilula } = criarSeletorDataEstilizado({
    id: "dia-seletor-data",
    value: dataISO,
    dataHojeISO,
    ariaLabel: "Escolher data da escala",
    onChange: (novaData) => {
      if (!novaData) return;
      onAtualizarEstadoDia({
        dataSelecionada: novaData,
        modalPosto: null,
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
        modalPosto: null,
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
      criarEl("span", { className: "kpi-rotulo", text: "Ausentes" }),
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
        rotulo: `Intermédio (${rotuloContagem(resultado.resumo.porTurnoOperacao.intermedio, resultado.resumo.porTurnoGestao.intermedio)})`,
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

    const dropdownCargo = criarDropdownCorporativo({
      id: "dia-filtro-cargo",
      ariaLabel: "Filtrar por cargo",
      compacto: true,
      className: "filtro-cargo-select",
      value: filtroCargoAtivo,
      opcoes: [
        { valor: "todos", rotulo: "Todos os cargos" },
        { valor: "operacao", rotulo: "Somente Operação (Auxiliares)" },
        { valor: "gestao", rotulo: "Somente Gestão" },
        ...CARGOS_PP.map((c) => ({ valor: c.id, rotulo: c.nome })),
      ],
      onChange: (novoCargo) => {
        onAtualizarEstadoDia({ filtroCargo: novoCargo });
      },
    });

    filhosBarraComando.push(
      criarEl("div", { className: "filtros-barra" }, [chipsTurno, dropdownCargo.wrap]),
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

  // 2. Coluna esquerda: Montagem da Escala por Posto (limpa, 1 linha por posto)
  const operFiltrados = filtrado.disponiveisFiltrados.filter((i) => !i.ehGestao).length;
  const gestFiltrados = filtrado.disponiveisFiltrados.length - operFiltrados;
  const tituloDisponiveis =
    gestFiltrados > 0
      ? operFiltrados > 0
        ? `Escala do dia (${operFiltrados} oper. · ${gestFiltrados} gestão)`
        : `Escala do dia (${gestFiltrados} gestão)`
      : temGestaoNaEquipe
        ? `Escala do dia (${operFiltrados} oper.)`
        : `Escala do dia (${operFiltrados})`;

  const filhosDisponiveis = [
    criarEl("div", { className: "secao-cabecalho" }, [
      criarEl("h2", { className: "titulo-secao", text: tituloDisponiveis }),
      criarEl("span", {
        className: "texto-micro",
        text: "Essenciais: Gestão (Ab/Fec), CFTV, P1, P4, P5, P7 e Self Checkout",
      }),
    ]),
  ];

  const secoesTurno =
    filtroTurnoAtivo === "todos"
      ? [...TURNOS_VALIDOS, ""]
      : filtroTurnoAtivo === "sem_turno"
        ? [""]
        : [filtroTurnoAtivo];

  let renderizouAlgumBloco = false;

  for (const turnoId of secoesTurno) {
    const itensTurno = filtrado.disponiveisFiltrados.filter(
      (item) => (item.turnoEfetivo || "") === turnoId,
    );

    if (turnoId === "") {
      if (itensTurno.length === 0) continue;
      renderizouAlgumBloco = true;

      const blocoSemTurno = criarEl("div", { className: "bloco-turno" }, [
        criarEl("div", { className: "bloco-turno-cabecalho" }, [
          criarEl("h3", {
            className: "bloco-turno-titulo",
            text: `Sem turno definido · ${itensTurno.length}`,
          }),
          criarEl("span", { className: "bloco-turno-horario", text: "Escolha um turno hoje" }),
        ]),
        criarEl(
          "ul",
          { className: "lista-linhas" },
          itensTurno.map((item) => {
            const colab = item.colaborador;
            const acoesTurno = TURNOS_VALIDOS.map((tDestino) => {
              const b = criarEl("button", {
                className: "btn-posto-alocar",
                text: ROTULOS_TURNO[tDestino],
                attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
              });
              b.addEventListener("click", () => {
                onSalvarAlocacao({
                  dataISO,
                  colaboradorId: colab.id,
                  turno: tDestino,
                  posto: item.postoEfetivo || "",
                  obs: item.obsDia || "",
                });
              });
              return b;
            });

            return criarEl("li", { className: "linha-pessoa sem-turno-linha" }, [
              criarEl("div", { className: "alocacao-resumo-pessoa" }, [
                criarEl("strong", {
                  className: "alocacao-nome",
                  text: encurtarNomeColaborador(colab.nome),
                }),
                criarMetaPessoaLimpa(colab, item, { incluirHabCftv: true }),
              ]),
              criarEl("div", { className: "sem-turno-acoes" }, acoesTurno),
            ]);
          }),
        ),
      ]);

      filhosDisponiveis.push(blocoSemTurno);
      continue;
    }

    if (itensTurno.length === 0 && filtroTurnoAtivo !== turnoId) continue;
    renderizouAlgumBloco = true;

    const horarioTxt = obterTextoHorarioTurno(turnoId);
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

    // Todos os ocupantes do turno (sem filtro de cargo) para saber cobertura real dos postos essenciais
    const todosNoTurno = resultado.disponiveis.filter((i) => i.turnoEfetivo === turnoId);
    const postosDoTurno = construirListaPostosOrdenada(postosCadastrados, itensTurno);
    const essenciaisSemCobertura = [];
    const linhasVisiveis = [];
    const linhasOpcionaisLivres = [];

    for (const posto of postosDoTurno) {
      const chave = normalizarPostoChave(posto);
      const ocupantes = itensTurno.filter(
        (item) => normalizarPostoChave(item.postoEfetivo) === chave,
      );
      const ocupantesReais = todosNoTurno.filter(
        (item) => normalizarPostoChave(item.postoEfetivo) === chave,
      );

      if (filtroCargoAtivo === "operacao" && chave === "gestao" && ocupantes.length === 0) {
        continue;
      }
      if (filtroCargoAtivo === "gestao" && chave !== "gestao" && ocupantes.length === 0) {
        continue;
      }

      const essencial = ehPostoEssencial(posto, turnoId);
      const essencialSemCobertura =
        essencial && ocupantesReais.length === 0 && !resultado.ehLojaFechadaConfirmada;

      if (essencialSemCobertura) {
        essenciaisSemCobertura.push(posto);
      }

      const ocupado = ocupantes.length > 0;
      const btnAlocar = criarEl("button", {
        className: ocupado
          ? "btn-posto-alocar compacto"
          : essencialSemCobertura
            ? "btn-posto-alocar alerta"
            : "btn-posto-alocar",
        text: ocupado ? "+" : "Alocar",
        attrs: {
          type: "button",
          "aria-label": ocupado
            ? `Adicionar outra pessoa em ${posto} (${ROTULOS_TURNO[turnoId]})`
            : `Alocar pessoa em ${posto} (${ROTULOS_TURNO[turnoId]})`,
          disabled: dadosBloqueados ? "" : undefined,
        },
      });
      btnAlocar.addEventListener("click", () => {
        onAtualizarEstadoDia({
          modalPosto: {
            turnoId,
            posto,
            mostrarExcecao: false,
            incluirOutrosTurnos: false,
            marcarTreinamento: true,
            obs: "",
          },
        });
      });

      const areaOcupantes = ocupado
        ? criarEl(
            "div",
            { className: "posto-slot-ocupantes" },
            ocupantes.map((item) => {
              const colab = item.colaborador;
              const btnRem = criarEl("button", {
                className: "posto-ocupante-remover",
                text: "×",
                attrs: {
                  type: "button",
                  "aria-label": `Remover ${encurtarNomeColaborador(colab.nome)} de ${posto}`,
                  disabled: dadosBloqueados ? "" : undefined,
                },
              });
              btnRem.addEventListener("click", () => {
                onSalvarAlocacao({
                  dataISO,
                  colaboradorId: colab.id,
                  turno: turnoId,
                  posto: "",
                  obs: "",
                });
              });

              return criarEl("div", { className: "posto-ocupante-linha" }, [
                criarEl("div", { className: "posto-ocupante-info" }, [
                  criarEl("div", { className: "posto-ocupante-cabecalho" }, [
                    criarEl("strong", {
                      className: "alocacao-nome",
                      text: encurtarNomeColaborador(colab.nome),
                    }),
                    criarMetaPessoaLimpa(colab, item),
                  ]),
                  item.obsDia
                    ? criarEl("span", { className: "ausente-obs", text: item.obsDia })
                    : null,
                ]),
                btnRem,
              ]);
            }),
          )
        : essencialSemCobertura
          ? criarEl("div", { className: "posto-alerta-vago" }, [
              criarEl("span", { className: "tag-essencial-falta", text: "Sem cobertura" }),
            ])
          : criarEl("span", { className: "posto-slot-vago-texto", text: "Livre" });

      const classesSlot = ["posto-slot"];
      if (!ocupado) classesSlot.push("vago");
      if (essencialSemCobertura) classesSlot.push("essencial-vago");

      const linhaEl = criarEl("li", { className: classesSlot.join(" ") }, [
        criarEl("div", { className: "posto-slot-nome-wrap" }, [
          criarEl("span", {
            className: essencial ? "posto-slot-nome essencial" : "posto-slot-nome",
            text: posto,
          }),
        ]),
        areaOcupantes,
        criarEl("div", { className: "posto-slot-acao" }, [btnAlocar]),
      ]);

      if (ocupado || essencialSemCobertura) {
        linhasVisiveis.push(linhaEl);
      } else {
        linhasOpcionaisLivres.push(linhaEl);
      }
    }

    const semPostoTurno = itensTurno.filter((item) => !String(item.postoEfetivo || "").trim());
    const semPostoReaisTurno = todosNoTurno.filter(
      (item) => !String(item.postoEfetivo || "").trim(),
    );

    let barraStatusTurno = null;
    if (essenciaisSemCobertura.length > 0) {
      barraStatusTurno = criarEl("div", { className: "alerta-essenciais-barra", attrs: { role: "alert" } }, [
        criarEl("strong", {
          text:
            essenciaisSemCobertura.length === 1
              ? "1 posto essencial sem cobertura:"
              : `${essenciaisSemCobertura.length} postos essenciais sem cobertura:`,
        }),
        criarEl("span", { text: ` ${essenciaisSemCobertura.join(", ")}` }),
      ]);
    } else if (
      todosNoTurno.length > 0 &&
      !resultado.ehLojaFechadaConfirmada
    ) {
      barraStatusTurno = criarEl("div", { className: "status-escala-ok", attrs: { role: "status" } }, [
        criarEl("strong", {
          text:
            semPostoReaisTurno.length === 0
              ? "Escala completa"
              : "Todos os postos essenciais cobertos",
        }),
        criarEl("span", {
          text:
            semPostoReaisTurno.length === 0
              ? " · Todos os postos essenciais cobertos e equipe alocada."
              : ` · ${semPostoReaisTurno.length} disponível(is) sem posto.`,
        }),
      ]);
    }

    const listaPostosEl =
      linhasVisiveis.length > 0
        ? criarEl("ul", { className: "lista-postos-dia" }, linhasVisiveis)
        : null;

    const acordeaoLivres =
      linhasOpcionaisLivres.length > 0
        ? criarEl("details", { className: "postos-livres-acordeao" }, [
            criarEl("summary", {
              className: "postos-livres-summary",
              text: `Postos opcionais livres (${linhasOpcionaisLivres.length})`,
            }),
            criarEl("ul", { className: "lista-postos-dia" }, linhasOpcionaisLivres),
          ])
        : null;

    const filhosBloco = [
      criarEl("div", { className: "bloco-turno-cabecalho" }, [
        criarEl("h3", {
          className: "bloco-turno-titulo",
          text: `${ROTULOS_TURNO[turnoId]} · ${contagemTurnoTxt}`,
        }),
        criarEl("span", { className: "bloco-turno-horario", text: horarioTxt }),
      ]),
      barraStatusTurno,
      listaPostosEl,
      acordeaoLivres,
    ];

    if (semPostoTurno.length > 0) {
      filhosBloco.push(
        criarEl("div", { className: "sem-posto-bloco" }, [
          criarEl("h4", {
            className: "titulo-subsecao",
            text: `Disponíveis sem posto (${semPostoTurno.length})`,
          }),
          criarEl(
            "ul",
            { className: "sem-posto-lista" },
            semPostoTurno.map((item) =>
              criarEl("li", { className: "sem-posto-item" }, [
                criarEl("strong", {
                  className: "alocacao-nome",
                  text: encurtarNomeColaborador(item.colaborador.nome),
                }),
                criarMetaPessoaLimpa(item.colaborador, item, { incluirHabCftv: true }),
              ]),
            ),
          ),
        ]),
      );
    }

    filhosDisponiveis.push(criarEl("div", { className: "bloco-turno" }, filhosBloco));
  }

  if (!renderizouAlgumBloco) {
    filhosDisponiveis.push(
      criarEl("p", {
        className: "texto-suave",
        text:
          resultado.resumo.totalDisponiveis === 0
            ? "Nenhum colaborador disponível para trabalhar nesta data."
            : "Nenhum colaborador disponível corresponde aos filtros selecionados.",
      }),
    );
  }

  const painelDisponiveis = criarEl("section", { className: "painel" }, filhosDisponiveis);

  // 3. Coluna direita: Folga / Ausentes (limpa + grupos em DSR) + Sem confirmação + WhatsApp
  const colunaLateral = criarEl("div", { className: "dia-coluna-lateral" });

  const textoDsrGrupos =
    Array.isArray(resultado.gruposEmDsr) && resultado.gruposEmDsr.length > 0
      ? `DSR hoje: ${resultado.gruposEmDsr.map((g) => g.nome).join(" · ")}`
      : null;

  const filhosAusentes = [
    criarEl("div", { className: "ausentes-cabecalho" }, [
      criarEl("h2", {
        className: "titulo-secao",
        text: `Folga / Ausentes (${filtrado.indisponiveisFiltrados.length})`,
      }),
      textoDsrGrupos
        ? criarEl("span", { className: "dsr-grupos-texto", text: textoDsrGrupos })
        : null,
    ]),
  ];

  if (filtrado.indisponiveisFiltrados.length === 0) {
    filhosAusentes.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Nenhuma folga ou ausência registrada para esta data.",
      }),
    );
  } else if (postoGestao) {
    const gestoresTurnoSemPosto = resultado.disponiveis.filter(
      (i) =>
        i.ehGestao === true &&
        i.turnoEfetivo === turnoId &&
        !String(i.postoEfetivo || "").trim() &&
        !ocupantesIds.has(i.colaborador.id),
    );
    const gestoresTurnoOutroPosto = resultado.disponiveis.filter(
      (i) =>
        i.ehGestao === true &&
        i.turnoEfetivo === turnoId &&
        String(i.postoEfetivo || "").trim() !== "" &&
        !ocupantesIds.has(i.colaborador.id),
    );
    const gestoresOutrosTurnos = incluirOutrosTurnos
      ? resultado.disponiveis.filter(
          (i) =>
            i.ehGestao === true &&
            i.turnoEfetivo !== turnoId &&
            !ocupantesIds.has(i.colaborador.id),
        )
      : [];

    const listaGestoresTurno = [...gestoresTurnoSemPosto, ...gestoresTurnoOutroPosto];

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Gestores disponíveis neste turno (${listaGestoresTurno.length})`,
        }),
        criarEl("p", {
          className: "campo-ajuda",
          text: "Apenas cargos de liderança (Encarregado, Supervisor e Gerente) podem assumir o posto Gestão.",
        }),
        listaGestoresTurno.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              listaGestoresTurno.map((item) =>
                criarBotaoPessoaModal(item, {
                  acaoTexto: item.postoEfetivo ? "Mover" : "Alocar",
                  detalheExtra: item.postoEfetivo ? `Hoje em ${item.postoEfetivo}` : "",
                  onEscolher: () => alocarPessoa(item),
                }),
              ),
            )
          : criarEl("p", {
              className: "campo-ajuda",
              text: "Nenhum outro gestor disponível neste turno.",
            }),
      ]),
    );

    const checkOutrosGest = criarEl("input", {
      attrs: {
        id: "modal-posto-outros-turnos",
        type: "checkbox",
        checked: incluirOutrosTurnos ? "" : undefined,
      },
    });
    checkOutrosGest.addEventListener("change", () => {
      onAtualizarEstadoDia({
        modalPosto: { ...mp, incluirOutrosTurnos: checkOutrosGest.checked, obs: inputObs.value },
      });
    });

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria formulario" }, [
        criarEl("label", { className: "check-linha" }, [
          checkOutrosGest,
          criarEl("span", { text: "Mostrar gestores de outros turnos / sem turno" }),
        ]),
      ]),
    );

    if (incluirOutrosTurnos && gestoresOutrosTurnos.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Gestores de outros turnos (${gestoresOutrosTurnos.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            gestoresOutrosTurnos.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Trazer",
                detalheExtra: item.turnoEfetivo ? ROTULOS_TURNO[item.turnoEfetivo] : "Sem turno",
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }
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
              criarMetaPessoaLimpa(colab, item),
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
            criarMetaPessoaLimpa(colab, item),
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
    } else if (postoGestao) {
    const gestoresTurnoSemPosto = resultado.disponiveis.filter(
      (i) =>
        i.ehGestao === true &&
        i.turnoEfetivo === turnoId &&
        !String(i.postoEfetivo || "").trim() &&
        !ocupantesIds.has(i.colaborador.id),
    );
    const gestoresTurnoOutroPosto = resultado.disponiveis.filter(
      (i) =>
        i.ehGestao === true &&
        i.turnoEfetivo === turnoId &&
        String(i.postoEfetivo || "").trim() !== "" &&
        !ocupantesIds.has(i.colaborador.id),
    );
    const gestoresOutrosTurnos = incluirOutrosTurnos
      ? resultado.disponiveis.filter(
          (i) =>
            i.ehGestao === true &&
            i.turnoEfetivo !== turnoId &&
            !ocupantesIds.has(i.colaborador.id),
        )
      : [];

    const listaGestoresTurno = [...gestoresTurnoSemPosto, ...gestoresTurnoOutroPosto];

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Gestores disponíveis neste turno (${listaGestoresTurno.length})`,
        }),
        criarEl("p", {
          className: "campo-ajuda",
          text: "Apenas cargos de liderança (Encarregado, Supervisor e Gerente) podem assumir o posto Gestão.",
        }),
        listaGestoresTurno.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              listaGestoresTurno.map((item) =>
                criarBotaoPessoaModal(item, {
                  acaoTexto: item.postoEfetivo ? "Mover" : "Alocar",
                  detalheExtra: item.postoEfetivo ? `Hoje em ${item.postoEfetivo}` : "",
                  onEscolher: () => alocarPessoa(item),
                }),
              ),
            )
          : criarEl("p", {
              className: "campo-ajuda",
              text: "Nenhum outro gestor disponível neste turno.",
            }),
      ]),
    );

    const checkOutrosGest = criarEl("input", {
      attrs: {
        id: "modal-posto-outros-turnos",
        type: "checkbox",
        checked: incluirOutrosTurnos ? "" : undefined,
      },
    });
    checkOutrosGest.addEventListener("change", () => {
      onAtualizarEstadoDia({
        modalPosto: { ...mp, incluirOutrosTurnos: checkOutrosGest.checked, obs: inputObs.value },
      });
    });

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria formulario" }, [
        criarEl("label", { className: "check-linha" }, [
          checkOutrosGest,
          criarEl("span", { text: "Mostrar gestores de outros turnos / sem turno" }),
        ]),
      ]),
    );

    if (incluirOutrosTurnos && gestoresOutrosTurnos.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Gestores de outros turnos (${gestoresOutrosTurnos.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            gestoresOutrosTurnos.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Trazer",
                detalheExtra: item.turnoEfetivo ? ROTULOS_TURNO[item.turnoEfetivo] : "Sem turno",
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }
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

  if (modalEl) {
    if (estadoDia.modalPosto) {
      renderModalAlocacaoPosto(
        modalEl,
        { ...contexto, dataISO },
        resultado,
        fecharModalPosto,
      );
    } else if (modalEl.open) {
      modalEl.close();
    }
  }
}
