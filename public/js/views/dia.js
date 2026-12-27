/**
 * Tela principal (Dia) com hierarquia visual calma e corporativa:
 * - Começa limpa sem preencher postos automaticamente (posto mensal/padrão vira Sugestão em 1 clique).
 * - Qualquer colaborador disponível do dia pode ser alocado em qualquer turno (Abertura, Intermédio ou Fechamento).
 * - Intermédio é totalmente opcional e recolhido por padrão.
 * - Gestão aceita exclusivamente cargos de liderança (Encarregado, Supervisor e Gerente).
 * - Ausentes organizados em Atestado, DSR, Férias e Outras, com cadastro direto de ausência.
 */

import { somarDias } from "../motor.js";
import {
  TURNOS_VALIDOS,
  calcularDisponibilidadeDia,
  ehPostoEssencial,
  filtrarDisponibilidadeDia,
  gerarTextoWhatsApp,
  obterHorarioEspecial,
  obterOpcoesHorarioDomFer,
  obterOrdemPosto,
  obterTextoHorarioTurno,
  obterTextoIntervaloTurno,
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
import { renderModalAusencias } from "./equipe.js";

export function normalizarPostoChave(posto) {
  return String(posto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function ehPostoCftv(posto) {
  return normalizarPostoChave(posto) === "cftv";
}

export function ehPostoGestao(posto) {
  return normalizarPostoChave(posto) === "gestao";
}

/**
 * Agrupa ausentes/folgas do dia nas 4 categorias fixas: Atestado, DSR, Férias e Outras.
 */
export function agruparAusentesDoDia(indisponiveis) {
  const grupos = [
    { id: "atestado", titulo: "Atestado", itens: [] },
    { id: "dsr", titulo: "DSR", itens: [] },
    { id: "ferias", titulo: "Férias", itens: [] },
    { id: "outras", titulo: "Outras", itens: [] },
  ];

  for (const item of indisponiveis || []) {
    if (item.motivoCodigo === "atestado") {
      grupos[0].itens.push(item);
    } else if (item.motivoCodigo === "dsr") {
      grupos[1].itens.push(item);
    } else if (item.motivoCodigo === "ferias") {
      grupos[2].itens.push(item);
    } else {
      grupos[3].itens.push(item);
    }
  }

  return grupos.filter((g) => g.itens.length > 0);
}

function formatarFaixaTurnoCompleta(turnoId, ehDiaEspecial = false) {
  if (ehDiaEspecial && turnoId === "fechamento") {
    return "10:00 / 10:30 / 11:00 · Int. 1h10";
  }
  const horario = obterTextoHorarioTurno(turnoId, ehDiaEspecial);
  const intervalo = obterTextoIntervaloTurno(turnoId, ehDiaEspecial);
  return intervalo ? `${horario} · Int. ${intervalo}` : horario;
}

function obterHorarioPadraoDomFer(turnoId) {
  if (turnoId === "abertura") return "dom_0845";
  if (turnoId === "intermedio") return "dom_1000";
  if (turnoId === "fechamento") return "dom_1030";
  return "";
}

export function normalizarHoraHHMM(valor) {
  const bruto = String(valor || "").trim();
  if (!bruto) return "";
  let hh = 0;
  let mm = 0;
  const matchColon = bruto.match(/^(\d{1,2}):(\d{2})$/);
  const matchDigitos = bruto.match(/^(\d{2})(\d{2})$/);
  if (matchColon) {
    hh = Number(matchColon[1]);
    mm = Number(matchColon[2]);
  } else if (matchDigitos) {
    hh = Number(matchDigitos[1]);
    mm = Number(matchDigitos[2]);
  } else {
    return null;
  }
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    return null;
  }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function somarMinutosHHMM(hhmm, minutos) {
  const norm = normalizarHoraHHMM(hhmm);
  if (!norm) return "";
  const [h, m] = norm.split(":").map(Number);
  const total = (h * 60 + m + minutos + 1440) % 1440;
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`;
}

function separarIntervaloTexto(texto) {
  const m = String(texto || "").match(/(\d{1,2}:\d{2})\s*(?:às|as|a|-)\s*(\d{1,2}:\d{2})/i);
  if (!m) return { inicio: "", fim: "" };
  return {
    inicio: normalizarHoraHHMM(m[1]) || "",
    fim: normalizarHoraHHMM(m[2]) || "",
  };
}

function montarTextoIntervaloAtipico(inicioBruto, fimBruto, duracaoPadraoMin) {
  const ini = normalizarHoraHHMM(inicioBruto);
  const fim = normalizarHoraHHMM(fimBruto);
  if (!ini && !fim) return "";
  if (ini && fim) return `${ini} às ${fim}`;
  if (ini && !fimBruto.trim()) {
    const fimAuto = somarMinutosHHMM(ini, duracaoPadraoMin);
    return fimAuto ? `${ini} às ${fimAuto}` : "";
  }
  return null;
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

function construirListaPostosOrdenada(postosCadastrados, itensAlocadosTurno) {
  const mapa = new Map();
  for (const p of postosCadastrados || []) {
    const limpo = String(p || "").trim();
    if (!limpo) continue;
    const chave = normalizarPostoChave(limpo);
    if (!mapa.has(chave)) mapa.set(chave, limpo);
  }
  for (const item of itensAlocadosTurno || []) {
    const limpo = String(item.postoAlocadoDia || "").trim();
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

function ordenarCandidatosParaTurno(lista, turnoId) {
  const prioridade = (item) => {
    if (item.turnoSugerido === turnoId) return 0;
    if (!item.turnoSugerido) return 1;
    return 2;
  };
  return [...lista].sort((a, b) => {
    const pA = prioridade(a);
    const pB = prioridade(b);
    if (pA !== pB) return pA - pB;
    return encurtarNomeColaborador(a.colaborador.nome).localeCompare(
      encurtarNomeColaborador(b.colaborador.nome),
      "pt-BR",
      { sensitivity: "base" },
    );
  });
}

function detalheCandidatoModal(item, turnoId) {
  if (item.alocadoNoDia) {
    const rotuloTurno = ROTULOS_TURNO[item.turnoAlocadoDia] || item.turnoAlocadoDia;
    return `Hoje: ${rotuloTurno} · ${item.postoAlocadoDia}`;
  }
  const partes = [];
  if (item.turnoSugerido && item.turnoSugerido !== turnoId) {
    partes.push(`Padrão: ${ROTULOS_TURNO[item.turnoSugerido] || item.turnoSugerido}`);
  }
  if (item.postoSugerido) {
    partes.push(`Mensal: ${item.postoSugerido}`);
  }
  return partes.join(" · ");
}

function obterSugestoesPosto(disponiveisSemPosto, turnoId, posto) {
  const chave = normalizarPostoChave(posto);
  const cftv = ehPostoCftv(posto);
  const gestao = ehPostoGestao(posto);

  return disponiveisSemPosto.filter((item) => {
    if (item.turnoSugerido !== turnoId) return false;
    if (normalizarPostoChave(item.postoSugerido) !== chave) return false;
    if (gestao && !item.ehGestao) return false;
    if (cftv && !item.colaborador.habilitadoCftv) return false;
    return true;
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
    onLimparAlocacao,
  } = contexto;

  const mp = estadoDia.modalPosto;
  if (!mp || !mp.turnoId || !mp.posto) {
    if (modalEl.open) modalEl.close();
    return;
  }

  const turnoId = mp.turnoId;
  const postoAlvo = mp.posto;
  const ehDiaEspecial = Boolean(resultado.ehDiaEspecial);
  const chavePostoAlvo = normalizarPostoChave(postoAlvo);
  const cftv = ehPostoCftv(postoAlvo);
  const postoGestao = ehPostoGestao(postoAlvo);
  const essencial = ehPostoEssencial(postoAlvo, turnoId, ehDiaEspecial);
  const mostrarExcecao = Boolean(mp.mostrarExcecao);
  const marcarTreinamento = mp.marcarTreinamento !== false;
  const obsDigitada = typeof mp.obs === "string" ? mp.obs : "";
  const duracaoIntervaloMin = ehDiaEspecial ? 70 : 90;
  const intInicioDigitado = typeof mp.intervaloInicio === "string" ? mp.intervaloInicio : "";
  const intFimDigitado = typeof mp.intervaloFim === "string" ? mp.intervaloFim : "";
  const editandoIntervaloId = mp.editandoIntervaloId || null;
  const opcoesHorarioDomFer = ehDiaEspecial ? obterOpcoesHorarioDomFer(turnoId) : [];
  const horarioSelecionado = ehDiaEspecial
    ? opcoesHorarioDomFer.some((op) => op.id === mp.horario)
      ? mp.horario
      : obterHorarioPadraoDomFer(turnoId)
    : "";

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
        text: `${ROTULOS_TURNO[turnoId]} · ${formatarFaixaTurnoCompleta(turnoId, ehDiaEspecial)}${essencial ? " · Posto essencial" : ""}`,
      }),
    ]),
    btnFechar,
  ]);

  const corpoFilhos = [];

  const ocupantesAtuais = resultado.disponiveis.filter(
    (item) =>
      item.alocadoNoDia &&
      item.turnoAlocadoDia === turnoId &&
      normalizarPostoChave(item.postoAlocadoDia) === chavePostoAlvo,
  );
  const ocupantesIds = new Set(ocupantesAtuais.map((i) => i.colaborador.id));

  if (ocupantesAtuais.length > 0) {
    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-ocupantes" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Neste posto agora (${ocupantesAtuais.length}) · você pode adicionar reforço abaixo`,
        }),
        criarEl(
          "ul",
          { className: "modal-lista-selecao" },
          ocupantesAtuais.map((item) => {
            const colab = item.colaborador;
            const editandoInt = editandoIntervaloId === colab.id;
            const btnIntervalo = criarEl("button", {
              className: "btn-link-micro",
              text: item.intervaloDia ? "Editar int." : "Intervalo",
              attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
            });
            btnIntervalo.addEventListener("click", () => {
              onAtualizarEstadoDia({
                modalPosto: {
                  ...mp,
                  editandoIntervaloId: editandoInt ? null : colab.id,
                  erroIntervalo: null,
                },
              });
            });

            const btnRemover = criarEl("button", {
              className: "btn-link-micro perigo",
              text: "Remover",
              attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
            });
            btnRemover.addEventListener("click", () => {
              onLimparAlocacao({
                dataISO,
                colaboradorId: colab.id,
                manterModal: true,
              });
            });
            const hAtualObj = ehDiaEspecial ? obterHorarioEspecial(item.horarioDia) : null;
            const seletorHorarioOcupante =
              ehDiaEspecial && opcoesHorarioDomFer.length > 1
                ? criarEl(
                    "div",
                    {
                      className: "horario-domfer-pills",
                      attrs: { role: "group", "aria-label": "Horário do colaborador" },
                    },
                    opcoesHorarioDomFer.map((op) => {
                      const ativo = item.horarioDia === op.id;
                      const bHor = criarEl("button", {
                        className: ativo ? "btn-horario-mini ativo" : "btn-horario-mini",
                        text: op.rotuloBotao,
                        attrs: {
                          type: "button",
                          title: op.rotuloCompleto,
                          "aria-pressed": ativo ? "true" : "false",
                          disabled: dadosBloqueados ? "" : undefined,
                        },
                      });
                      bHor.addEventListener("click", () => {
                        onSalvarAlocacao({
                          dataISO,
                          colaboradorId: colab.id,
                          turno: turnoId,
                          posto: postoAlvo,
                          obs: item.obsDia || "",
                          horario: op.id,
                          intervalo: item.intervaloDia || "",
                        });
                      });
                      return bHor;
                    }),
                  )
                : null;

            let editorIntervaloEl = null;
            if (editandoInt) {
              const partesInt = separarIntervaloTexto(item.intervaloDia);
              const inIni = criarEl("input", {
                className: "campo-input campo-compacto",
                attrs: {
                  type: "text",
                  inputmode: "numeric",
                  maxlength: "5",
                  value: partesInt.inicio,
                  placeholder: ehDiaEspecial ? "12:30" : "12:00",
                  "aria-label": "Início do intervalo atípico",
                },
              });
              const inFim = criarEl("input", {
                className: "campo-input campo-compacto",
                attrs: {
                  type: "text",
                  inputmode: "numeric",
                  maxlength: "5",
                  value: partesInt.fim,
                  placeholder: ehDiaEspecial ? "13:40" : "13:30",
                  "aria-label": "Retorno do intervalo atípico",
                },
              });
              inIni.addEventListener("input", () => {
                const norm = normalizarHoraHHMM(inIni.value);
                if (norm && !inFim.value.trim()) {
                  inFim.value = somarMinutosHHMM(norm, duracaoIntervaloMin);
                }
              });

              const btnSalvarInt = criarEl("button", {
                className: "btn btn-primario btn-compacto",
                text: "Salvar",
                attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
              });
              btnSalvarInt.addEventListener("click", () => {
                const montado = montarTextoIntervaloAtipico(
                  inIni.value,
                  inFim.value,
                  duracaoIntervaloMin,
                );
                if (montado === null) {
                  onAtualizarEstadoDia({
                    modalPosto: {
                      ...mp,
                      erroIntervalo: "Informe horários válidos no formato HH:MM (ex.: 12:00 e 13:30).",
                    },
                  });
                  return;
                }
                onAtualizarEstadoDia({
                  modalPosto: { ...mp, editandoIntervaloId: null, erroIntervalo: null },
                });
                onSalvarAlocacao({
                  dataISO,
                  colaboradorId: colab.id,
                  turno: turnoId,
                  posto: postoAlvo,
                  obs: item.obsDia || "",
                  horario: item.horarioDia || "",
                  intervalo: montado,
                });
              });

              const btnPadraoInt = item.intervaloDia
                ? criarEl("button", {
                    className: "btn btn-secundario btn-compacto",
                    text: "Usar padrão",
                    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
                  })
                : null;
              if (btnPadraoInt) {
                btnPadraoInt.addEventListener("click", () => {
                  onAtualizarEstadoDia({
                    modalPosto: { ...mp, editandoIntervaloId: null, erroIntervalo: null },
                  });
                  onSalvarAlocacao({
                    dataISO,
                    colaboradorId: colab.id,
                    turno: turnoId,
                    posto: postoAlvo,
                    obs: item.obsDia || "",
                    horario: item.horarioDia || "",
                    intervalo: "",
                  });
                });
              }

              editorIntervaloEl = criarEl("div", { className: "ocupante-intervalo-editor" }, [
                criarEl("div", { className: "intervalo-atipico-grade" }, [
                  criarEl("div", { className: "campo-grupo" }, [
                    criarEl("span", { className: "campo-ajuda", text: "Saída (HH:MM)" }),
                    inIni,
                  ]),
                  criarEl("div", { className: "campo-grupo" }, [
                    criarEl("span", { className: "campo-ajuda", text: "Retorno (HH:MM)" }),
                    inFim,
                  ]),
                ]),
                mp.erroIntervalo
                  ? criarEl("span", { className: "ausente-obs", text: mp.erroIntervalo })
                  : null,
                criarEl("div", { className: "acoes-linha" }, [btnSalvarInt, btnPadraoInt]),
              ]);
            }

            return criarEl("li", { className: "excecao-item ocupante-modal-item" }, [
              criarEl("div", { className: "ocupante-modal-topo" }, [
                criarEl("div", { className: "alocacao-resumo-pessoa" }, [
                  criarEl("strong", {
                    className: "alocacao-nome",
                    text: encurtarNomeColaborador(colab.nome),
                  }),
                  criarMetaPessoaLimpa(colab, item),
                  hAtualObj
                    ? criarEl("span", {
                        className: "tag-horario-dia",
                        text: item.intervaloDia ? hAtualObj.rotuloCurto : hAtualObj.rotuloCompleto,
                      })
                    : null,
                  item.intervaloDia
                    ? criarEl("span", {
                        className: "tag-intervalo-atipico",
                        text: `Int. ${item.intervaloDia}`,
                      })
                    : null,
                  seletorHorarioOcupante,
                  item.obsDia
                    ? criarEl("span", { className: "ausente-obs", text: item.obsDia })
                    : null,
                ]),
                criarEl("div", { className: "ocupante-acoes-modal" }, [btnIntervalo, btnRemover]),
              ]),
              editorIntervaloEl,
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
      placeholder:
        cftv && mostrarExcecao ? "Ex.: Em treinamento" : "Observação opcional (ex.: cobertura)",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  inputObs.addEventListener("input", () => {
    mp.obs = inputObs.value;
  });

  const inputIntInicio = criarEl("input", {
    className: "campo-input campo-compacto",
    attrs: {
      id: "modal-posto-int-inicio",
      type: "text",
      inputmode: "numeric",
      maxlength: "5",
      value: intInicioDigitado,
      placeholder: ehDiaEspecial ? "Ex.: 12:30" : "Ex.: 12:00",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  const inputIntFim = criarEl("input", {
    className: "campo-input campo-compacto",
    attrs: {
      id: "modal-posto-int-fim",
      type: "text",
      inputmode: "numeric",
      maxlength: "5",
      value: intFimDigitado,
      placeholder: ehDiaEspecial ? "Ex.: 13:40" : "Ex.: 13:30",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  inputIntInicio.addEventListener("input", () => {
    mp.intervaloInicio = inputIntInicio.value;
    const norm = normalizarHoraHHMM(inputIntInicio.value);
    if (norm && !inputIntFim.value.trim()) {
      const autoFim = somarMinutosHHMM(norm, duracaoIntervaloMin);
      inputIntFim.value = autoFim;
      mp.intervaloFim = autoFim;
    }
  });
  inputIntFim.addEventListener("input", () => {
    mp.intervaloFim = inputIntFim.value;
  });

  const alocarPessoa = (item, obsPadrao = "") => {
    const textoObs = inputObs.value.trim() || obsPadrao;
    const intervaloMontado = montarTextoIntervaloAtipico(
      inputIntInicio.value,
      inputIntFim.value,
      duracaoIntervaloMin,
    );
    if (intervaloMontado === null) {
      onAtualizarEstadoDia({
        modalPosto: {
          ...mp,
          obs: inputObs.value,
          intervaloInicio: inputIntInicio.value,
          intervaloFim: inputIntFim.value,
          erroIntervaloNovo: "Informe o intervalo atípico no formato HH:MM (ex.: 12:00 e 13:30).",
        },
      });
      return;
    }
    onSalvarAlocacao({
      dataISO,
      colaboradorId: item.colaborador.id,
      turno: turnoId,
      posto: postoAlvo,
      obs: textoObs,
      horario: ehDiaEspecial ? horarioSelecionado : "",
      intervalo: intervaloMontado,
    });
    fecharModal();
  };

  // Seletor de horário específico para Domingos e Feriados (intervalo de 1h10)
  if (ehDiaEspecial && opcoesHorarioDomFer.length > 0) {
    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: "Horário (domingo/feriado · intervalo 1h10)",
        }),
        criarEl(
          "div",
          { className: "opcoes-horario-domfer", attrs: { role: "group", "aria-label": "Escolher horário de domingo ou feriado" } },
          opcoesHorarioDomFer.map((op) => {
            const ativo = horarioSelecionado === op.id;
            const btn = criarEl("button", {
              className: ativo ? "btn-opcao-horario ativo" : "btn-opcao-horario",
              attrs: {
                type: "button",
                "aria-pressed": ativo ? "true" : "false",
                disabled: dadosBloqueados ? "" : undefined,
              },
            }, [
              criarEl("strong", { text: op.rotuloCurto }),
              criarEl("span", { text: `Int. ${op.intervalo[0]} às ${op.intervalo[1]}` }),
            ]);
            btn.addEventListener("click", () => {
              onAtualizarEstadoDia({
                modalPosto: {
                  ...mp,
                  horario: op.id,
                  obs: inputObs.value,
                },
              });
            });
            return btn;
          }),
        ),
      ]),
    );
  }

  // Todos os disponíveis sem posto hoje (de QUALQUER turno padrão)
  const todosSemPosto = resultado.disponiveis.filter(
    (i) => !i.alocadoNoDia && !ocupantesIds.has(i.colaborador.id),
  );
  const todosJaAlocadosOutro = resultado.disponiveis.filter(
    (i) => i.alocadoNoDia && !ocupantesIds.has(i.colaborador.id),
  );

  if (postoGestao) {
    const gestoresLivres = ordenarCandidatosParaTurno(
      todosSemPosto.filter((i) => i.ehGestao === true),
      turnoId,
    );
    const sugestoesGest = obterSugestoesPosto(gestoresLivres, turnoId, postoAlvo);
    const sugestoesIds = new Set(sugestoesGest.map((i) => i.colaborador.id));
    const demaisGestoresLivres = gestoresLivres.filter((i) => !sugestoesIds.has(i.colaborador.id));
    const gestoresAlocados = ordenarCandidatosParaTurno(
      todosJaAlocadosOutro.filter((i) => i.ehGestao === true),
      turnoId,
    );

    if (sugestoesGest.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Sugestão para Gestão (${sugestoesGest.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            sugestoesGest.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Usar sugestão",
                detalheExtra: "Definição mensal/padrão",
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Gestores disponíveis hoje (${demaisGestoresLivres.length})`,
        }),
        criarEl("p", {
          className: "campo-ajuda",
          text: "Apenas cargos de liderança (Encarregado, Supervisor e Gerente) podem assumir o posto Gestão. Todos os horários padrão são liberados.",
        }),
        demaisGestoresLivres.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              demaisGestoresLivres.map((item) =>
                criarBotaoPessoaModal(item, {
                  acaoTexto: "Alocar",
                  detalheExtra: detalheCandidatoModal(item, turnoId),
                  onEscolher: () => alocarPessoa(item),
                }),
              ),
            )
          : sugestoesGest.length === 0
            ? criarEl("p", {
                className: "campo-ajuda",
                text: "Nenhum gestor sem posto disponível nesta data.",
              })
            : null,
      ]),
    );

    if (gestoresAlocados.length > 0) {
      corpoFilhos.push(
        criarEl("details", { className: "postos-livres-acordeao" }, [
          criarEl("summary", {
            className: "postos-livres-summary",
            text: `Gestores já alocados hoje (${gestoresAlocados.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao bloco-espacado" },
            gestoresAlocados.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Mover",
                detalheExtra: detalheCandidatoModal(item, turnoId),
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }
  } else if (cftv) {
    const habLivres = ordenarCandidatosParaTurno(
      todosSemPosto.filter((i) => i.colaborador.habilitadoCftv === true),
      turnoId,
    );
    const sugestoesCftv = obterSugestoesPosto(habLivres, turnoId, postoAlvo);
    const sugestoesIds = new Set(sugestoesCftv.map((i) => i.colaborador.id));
    const demaisHabLivres = habLivres.filter((i) => !sugestoesIds.has(i.colaborador.id));
    const habAlocados = ordenarCandidatosParaTurno(
      todosJaAlocadosOutro.filter((i) => i.colaborador.habilitadoCftv === true),
      turnoId,
    );

    if (sugestoesCftv.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Sugestão para CFTV (${sugestoesCftv.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            sugestoesCftv.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Usar sugestão",
                detalheExtra: "Definição mensal/padrão",
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Habilitados para CFTV disponíveis hoje (${demaisHabLivres.length})`,
        }),
        demaisHabLivres.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              demaisHabLivres.map((item) =>
                criarBotaoPessoaModal(item, {
                  acaoTexto: "Alocar",
                  detalheExtra: detalheCandidatoModal(item, turnoId),
                  onEscolher: () => alocarPessoa(item),
                }),
              ),
            )
          : sugestoesCftv.length === 0
            ? criarEl("p", {
                className: "campo-ajuda",
                text: "Nenhum colaborador habilitado para CFTV sem posto hoje. Ative a opção de exceção/treinamento abaixo ou mova alguém já alocado.",
              })
            : null,
      ]),
    );

    if (habAlocados.length > 0) {
      corpoFilhos.push(
        criarEl("details", { className: "postos-livres-acordeao" }, [
          criarEl("summary", {
            className: "postos-livres-summary",
            text: `Habilitados já alocados hoje (${habAlocados.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao bloco-espacado" },
            habAlocados.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Mover",
                detalheExtra: detalheCandidatoModal(item, turnoId),
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }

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

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria formulario" }, controlesExcecao),
    );

    if (mostrarExcecao) {
      const naoHabDisponiveis = ordenarCandidatosParaTurno(
        [...todosSemPosto, ...todosJaAlocadosOutro].filter((i) => !i.colaborador.habilitadoCftv),
        turnoId,
      );
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Outros disponíveis (${naoHabDisponiveis.length})`,
          }),
          naoHabDisponiveis.length > 0
            ? criarEl(
                "div",
                { className: "modal-lista-selecao" },
                naoHabDisponiveis.map((item) =>
                  criarBotaoPessoaModal(item, {
                    acaoTexto: marcarTreinamento ? "Treinamento" : "Exceção",
                    detalheExtra: detalheCandidatoModal(item, turnoId),
                    onEscolher: () =>
                      alocarPessoa(item, marcarTreinamento ? "Em treinamento" : ""),
                  }),
                ),
              )
            : criarEl("p", {
                className: "campo-ajuda",
                text: "Nenhum outro colaborador disponível nesta data.",
              }),
        ]),
      );
    }
  } else {
    // Postos operacionais: qualquer disponível do dia (qualquer horário padrão)
    const sugestoesPosto = obterSugestoesPosto(todosSemPosto, turnoId, postoAlvo);
    const sugestoesIds = new Set(sugestoesPosto.map((i) => i.colaborador.id));
    const livresOrdenados = ordenarCandidatosParaTurno(
      todosSemPosto.filter((i) => !sugestoesIds.has(i.colaborador.id)),
      turnoId,
    );
    const alocadosOrdenados = ordenarCandidatosParaTurno(todosJaAlocadosOutro, turnoId);

    if (sugestoesPosto.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Sugestão (posto mensal / padrão) (${sugestoesPosto.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            sugestoesPosto.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Usar sugestão",
                detalheExtra: "Definição mensal/padrão",
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }

    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: `Disponíveis sem posto hoje (${livresOrdenados.length})`,
        }),
        livresOrdenados.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              livresOrdenados.map((item) =>
                criarBotaoPessoaModal(item, {
                  acaoTexto: "Alocar",
                  detalheExtra: detalheCandidatoModal(item, turnoId),
                  onEscolher: () => alocarPessoa(item),
                }),
              ),
            )
          : sugestoesPosto.length === 0
            ? criarEl("p", {
                className: "campo-ajuda",
                text: "Todos os disponíveis de hoje já estão alocados em algum posto.",
              })
            : null,
      ]),
    );

    if (alocadosOrdenados.length > 0) {
      corpoFilhos.push(
        criarEl("details", { className: "postos-livres-acordeao" }, [
          criarEl("summary", {
            className: "postos-livres-summary",
            text: `Já alocados em outro posto hoje (${alocadosOrdenados.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao bloco-espacado" },
            alocadosOrdenados.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Mover",
                detalheExtra: detalheCandidatoModal(item, turnoId),
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }
  }

  corpoFilhos.push(
    criarEl("div", { className: "modal-secao-divisoria formulario" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: `Intervalo atípico para esta pessoa (opcional · padrão ${ehDiaEspecial ? "1h10" : "1h30"})`,
          attrs: { for: "modal-posto-int-inicio" },
        }),
        criarEl("div", { className: "intervalo-atipico-grade" }, [
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("span", { className: "campo-ajuda", text: "Saída (HH:MM)" }),
            inputIntInicio,
          ]),
          criarEl("div", { className: "campo-grupo" }, [
            criarEl("span", { className: "campo-ajuda", text: "Retorno (HH:MM)" }),
            inputIntFim,
          ]),
        ]),
        mp.erroIntervaloNovo
          ? criarEl("span", { className: "ausente-obs", text: mp.erroIntervaloNovo })
          : criarEl("span", {
              className: "campo-ajuda",
              text: "Deixe em branco para usar o intervalo normal do turno. Ao digitar a saída, o retorno é sugerido automaticamente.",
            }),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Observação pontual (opcional)",
          attrs: { for: "modal-posto-obs" },
        }),
        inputObs,
      ]),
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
    onAplicarSugestoesTurno,
    onLimparAlocacao,
    onSalvarObservacaoDia,
    onLimparAjustesDia,
    onSalvarExcecaoPeriodo,
    onCriarTroca,
    onEditarTroca,
    onRemoverExcecao,
    onRemoverPeriodoExcecoes,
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

  // Filtra apenas por cargo para manter todos os disponíveis acessíveis em qualquer turno
  const filtradoPorCargo = filtrarDisponibilidadeDia(resultado, {
    turno: "todos",
    categoria: "todas",
    cargo: filtroCargoAtivo,
  });

  const fecharModalPosto = () => {
    if (modalEl && modalEl.open) modalEl.close();
    onAtualizarEstadoDia({ modalPosto: null });
  };

  const fecharModalAusencia = () => {
    if (modalEl && modalEl.open) modalEl.close();
    onAtualizarEstadoDia({ modalAusenciaAberto: false, erroModalAusencia: null });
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
      modalAusenciaAberto: false,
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
      modalAusenciaAberto: false,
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
        modalAusenciaAberto: false,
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
        modalAusenciaAberto: false,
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
      criarEl("span", {
        className: "kpi-numero",
        text: String(resultado.resumo.totalIndisponiveis),
      }),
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
    tagsContextoDia.push(
      criarEl("span", { className: "tag-contexto tag-domingo", text: "Domingo" }),
    );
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
  if (resultado.ehDiaEspecial && !resultado.ehLojaFechadaConfirmada) {
    tagsContextoDia.push(
      criarEl("span", {
        className: "tag-contexto",
        text: "Loja 09:00 às 19:00 · Intervalo 1h10",
      }),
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

  // Contagens reais de alocados por turno hoje
  const alocadosPorTurno = { abertura: 0, intermedio: 0, fechamento: 0 };
  for (const item of resultado.disponiveis) {
    if (item.alocadoNoDia && Object.prototype.hasOwnProperty.call(alocadosPorTurno, item.turnoAlocadoDia)) {
      alocadosPorTurno[item.turnoAlocadoDia] += 1;
    }
  }
  const totalAlocadosHoje =
    alocadosPorTurno.abertura + alocadosPorTurno.intermedio + alocadosPorTurno.fechamento;

  if (resultado.resumo.totalAtivos > 0) {
    const opcoesTurno = [
      {
        id: "todos",
        rotulo: `Todos (${totalAlocadosHoje}/${resultado.resumo.totalDisponiveis})`,
      },
      {
        id: "abertura",
        rotulo: `Abertura (${alocadosPorTurno.abertura})`,
      },
      {
        id: "intermedio",
        rotulo: `Intermédio (${alocadosPorTurno.intermedio})`,
      },
      {
        id: "fechamento",
        rotulo: `Fechamento (${alocadosPorTurno.fechamento})`,
      },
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

  // 2. Coluna esquerda: Montagem da Escala por Posto (Abertura, Fechamento e Intermédio opcional)
  const disponiveisSemPostoGlobal = resultado.disponiveis.filter((i) => !i.alocadoNoDia);
  const disponiveisSemPostoVisiveis = filtradoPorCargo.disponiveisFiltrados.filter(
    (i) => !i.alocadoNoDia,
  );

  const operDisp = filtradoPorCargo.disponiveisFiltrados.filter((i) => !i.ehGestao).length;
  const gestDisp = filtradoPorCargo.disponiveisFiltrados.length - operDisp;
  const tituloDisponiveis =
    gestDisp > 0
      ? operDisp > 0
        ? `Escala do dia (${operDisp} oper. · ${gestDisp} gestão)`
        : `Escala do dia (${gestDisp} gestão)`
      : temGestaoNaEquipe
        ? `Escala do dia (${operDisp} oper.)`
        : `Escala do dia (${operDisp})`;

  const filhosDisponiveis = [
    criarEl("div", { className: "secao-cabecalho" }, [
      criarEl("h2", { className: "titulo-secao", text: tituloDisponiveis }),
      criarEl("span", {
        className: "texto-micro",
        text: resultado.ehDiaEspecial
          ? "Essenciais (dom/fer): Gestão, CFTV, P1, P4, P5, P7 e Self Checkout (P6 e P8 opcionais)"
          : "Essenciais (seg a sáb): Gestão, CFTV, P1, P4, P5, P6, P7, P8 e Self Checkout",
      }),
    ]),
  ];

  // Ordem visual: Abertura, Fechamento e Intermédio (opcional e recolhido por padrão)
  const ordemTurnosTela = ["abertura", "fechamento", "intermedio"];
  const turnosExibidos =
    filtroTurnoAtivo === "todos" || !TURNOS_VALIDOS.includes(filtroTurnoAtivo)
      ? ordemTurnosTela
      : [filtroTurnoAtivo];

  if (resultado.resumo.totalDisponiveis === 0) {
    filhosDisponiveis.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Nenhum colaborador disponível para trabalhar nesta data.",
      }),
    );
  } else {
    for (const turnoId of turnosExibidos) {
      const ehIntermedio = turnoId === "intermedio";
      const alocadosVisiveisTurno = filtradoPorCargo.disponiveisFiltrados.filter(
        (item) => item.alocadoNoDia && item.turnoAlocadoDia === turnoId,
      );
      const alocadosReaisTurno = resultado.disponiveis.filter(
        (item) => item.alocadoNoDia && item.turnoAlocadoDia === turnoId,
      );

      const faixaTxt = formatarFaixaTurnoCompleta(turnoId, resultado.ehDiaEspecial);
      const operTurno = alocadosVisiveisTurno.filter((i) => !i.ehGestao).length;
      const gestTurno = alocadosVisiveisTurno.length - operTurno;
      const contagemTurnoTxt =
        alocadosVisiveisTurno.length === 0
          ? "0 alocados"
          : gestTurno > 0
            ? operTurno > 0
              ? `${operTurno} oper. + ${gestTurno} gestão`
              : `${gestTurno} gestão`
            : temGestaoNaEquipe
              ? `${operTurno} oper.`
              : `${operTurno} alocado(s)`;

      const postosDoTurno = construirListaPostosOrdenada(postosCadastrados, alocadosReaisTurno);
      const essenciaisSemCobertura = [];
      const linhasVisiveis = [];
      const linhasOpcionaisLivres = [];
      const sugestoesLote = [];
      const idsJaSugeridosLote = new Set();

      for (const posto of postosDoTurno) {
        const chave = normalizarPostoChave(posto);
        const ocupantes = alocadosVisiveisTurno.filter(
          (item) => normalizarPostoChave(item.postoAlocadoDia) === chave,
        );
        const ocupantesReais = alocadosReaisTurno.filter(
          (item) => normalizarPostoChave(item.postoAlocadoDia) === chave,
        );

        if (filtroCargoAtivo === "operacao" && chave === "gestao" && ocupantes.length === 0) {
          continue;
        }
        if (filtroCargoAtivo === "gestao" && chave !== "gestao" && ocupantes.length === 0) {
          continue;
        }

        const essencial = ehPostoEssencial(posto, turnoId, resultado.ehDiaEspecial);
        const essencialSemCobertura =
          essencial && ocupantesReais.length === 0 && !resultado.ehLojaFechadaConfirmada;

        if (essencialSemCobertura) {
          essenciaisSemCobertura.push(posto);
        }

        const ocupado = ocupantes.length > 0;
        const sugestoesPosto = !ocupado
          ? obterSugestoesPosto(disponiveisSemPostoGlobal, turnoId, posto)
          : [];
        const primeiraSugestao = sugestoesPosto[0] || null;

        if (primeiraSugestao && !idsJaSugeridosLote.has(primeiraSugestao.colaborador.id)) {
          idsJaSugeridosLote.add(primeiraSugestao.colaborador.id);
          sugestoesLote.push({
            colaboradorId: primeiraSugestao.colaborador.id,
            turno: turnoId,
            posto,
            obs: "",
            horario: resultado.ehDiaEspecial ? obterHorarioPadraoDomFer(turnoId) : "",
          });
        }

        const btnAlocar = criarEl("button", {
          className: ocupado
            ? "btn-posto-alocar compacto"
            : essencialSemCobertura
              ? "btn-posto-alocar alerta"
              : "btn-posto-alocar",
          text: ocupado ? "+ Reforço" : "Alocar",
          attrs: {
            type: "button",
            "aria-label": ocupado
              ? `Adicionar reforço ou editar intervalo em ${posto} (${ROTULOS_TURNO[turnoId]})`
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
              marcarTreinamento: true,
              horario: resultado.ehDiaEspecial ? obterHorarioPadraoDomFer(turnoId) : "",
              obs: "",
            },
          });
        });

        let areaOcupantes = null;
        if (ocupado) {
          areaOcupantes = criarEl(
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
                onLimparAlocacao({
                  dataISO,
                  colaboradorId: colab.id,
                  manterModal: false,
                });
              });

              const hDiaObj = resultado.ehDiaEspecial ? obterHorarioEspecial(item.horarioDia) : null;

              return criarEl("div", { className: "posto-ocupante-linha" }, [
                criarEl("div", { className: "posto-ocupante-info" }, [
                  criarEl("div", { className: "posto-ocupante-cabecalho" }, [
                    criarEl("strong", {
                      className: "alocacao-nome",
                      text: encurtarNomeColaborador(colab.nome),
                    }),
                    criarMetaPessoaLimpa(colab, item),
                    hDiaObj
                      ? criarEl("span", {
                          className: "tag-horario-dia",
                          text: item.intervaloDia ? hDiaObj.rotuloCurto : hDiaObj.rotuloCompleto,
                        })
                      : null,
                    item.intervaloDia
                      ? criarEl("span", {
                          className: "tag-intervalo-atipico",
                          text: `Int. ${item.intervaloDia}`,
                        })
                      : null,
                  ]),
                  item.obsDia
                    ? criarEl("span", { className: "ausente-obs", text: item.obsDia })
                    : null,
                ]),
                btnRem,
              ]);
            }),
          );
        } else {
          const elementosVago = [];
          if (essencialSemCobertura) {
            elementosVago.push(
              criarEl("span", { className: "tag-essencial-falta", text: "Sem cobertura" }),
            );
          } else if (!primeiraSugestao) {
            elementosVago.push(criarEl("span", { className: "posto-slot-vago-texto", text: "Livre" }));
          }

          if (primeiraSugestao) {
            const btnUsar = criarEl("button", {
              className: "btn-usar-sugestao",
              text: "Usar",
              attrs: {
                type: "button",
                "aria-label": `Aceitar sugestão ${encurtarNomeColaborador(primeiraSugestao.colaborador.nome)} em ${posto}`,
                disabled: dadosBloqueados ? "" : undefined,
              },
            });
            btnUsar.addEventListener("click", () => {
              onSalvarAlocacao({
                dataISO,
                colaboradorId: primeiraSugestao.colaborador.id,
                turno: turnoId,
                posto,
                obs: "",
                horario: resultado.ehDiaEspecial ? obterHorarioPadraoDomFer(turnoId) : "",
              });
            });

            const qtdExtras = sugestoesPosto.length > 1 ? ` (+${sugestoesPosto.length - 1})` : "";
            elementosVago.push(
              criarEl("div", { className: "posto-sugestao-linha" }, [
                criarEl("span", {
                  className: "posto-sugestao-texto",
                  text: `Sugestão: ${encurtarNomeColaborador(primeiraSugestao.colaborador.nome)}${qtdExtras}`,
                }),
                btnUsar,
              ]),
            );
          }

          areaOcupantes = criarEl("div", { className: "posto-alerta-vago" }, elementosVago);
        }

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

        if (ehIntermedio) {
          linhasVisiveis.push(linhaEl);
        } else if (ocupado || essencialSemCobertura || primeiraSugestao) {
          linhasVisiveis.push(linhaEl);
        } else {
          linhasOpcionaisLivres.push(linhaEl);
        }
      }

      const btnAplicarSugestoes =
        sugestoesLote.length > 0 && !dadosBloqueados
          ? criarEl("button", {
              className: "btn-link-micro",
              text: `Aplicar sugestões (${sugestoesLote.length})`,
              attrs: { type: "button" },
            })
          : null;
      if (btnAplicarSugestoes) {
        btnAplicarSugestoes.addEventListener("click", () => {
          onAplicarSugestoesTurno({ dataISO, alocacoes: sugestoesLote });
        });
      }

      // Intermédio fica recolhido por padrão (opcional)
      if (ehIntermedio) {
        const abertoPorPadrao =
          alocadosReaisTurno.length > 0 || filtroTurnoAtivo === "intermedio";
        const filhosInter = [];
        if (btnAplicarSugestoes) {
          filhosInter.push(
            criarEl("div", { className: "bloco-turno-acoes" }, [btnAplicarSugestoes]),
          );
        }
        filhosInter.push(criarEl("ul", { className: "lista-postos-dia" }, linhasVisiveis));

        filhosDisponiveis.push(
          criarEl(
            "details",
            {
              className: "intermedio-acordeao",
              attrs: { open: abertoPorPadrao ? "" : undefined },
            },
            [
              criarEl("summary", { className: "intermedio-summary" }, [
                criarEl("span", {
                  className: "intermedio-summary-titulo",
                  text: `Intermédio (opcional) · ${contagemTurnoTxt}`,
                }),
                criarEl("span", { className: "bloco-turno-horario", text: faixaTxt }),
              ]),
              criarEl("div", { className: "intermedio-conteudo" }, filhosInter),
            ],
          ),
        );
        continue;
      }

      let barraStatusTurno = null;
      if (essenciaisSemCobertura.length > 0) {
        barraStatusTurno = criarEl(
          "div",
          { className: "alerta-essenciais-barra", attrs: { role: "alert" } },
          [
            criarEl("strong", {
              text:
                essenciaisSemCobertura.length === 1
                  ? "1 posto essencial sem cobertura:"
                  : `${essenciaisSemCobertura.length} postos essenciais sem cobertura:`,
            }),
            criarEl("span", { text: ` ${essenciaisSemCobertura.join(", ")}` }),
          ],
        );
      } else if (alocadosReaisTurno.length > 0 && !resultado.ehLojaFechadaConfirmada) {
        barraStatusTurno = criarEl(
          "div",
          { className: "status-escala-ok", attrs: { role: "status" } },
          [
            criarEl("strong", {
              text:
                disponiveisSemPostoGlobal.length === 0
                  ? "Escala completa"
                  : "Todos os postos essenciais cobertos",
            }),
            criarEl("span", {
              text:
                disponiveisSemPostoGlobal.length === 0
                  ? " · Todos os essenciais cobertos e equipe alocada."
                  : ` · ${disponiveisSemPostoGlobal.length} disponível(is) ainda sem posto hoje.`,
            }),
          ],
        );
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

      filhosDisponiveis.push(
        criarEl("div", { className: "bloco-turno" }, [
          criarEl("div", { className: "bloco-turno-cabecalho" }, [
            criarEl("h3", {
              className: "bloco-turno-titulo",
              text: `${ROTULOS_TURNO[turnoId]} · ${contagemTurnoTxt}`,
            }),
            criarEl("div", { className: "bloco-turno-acoes" }, [
              criarEl("span", { className: "bloco-turno-horario", text: faixaTxt }),
              btnAplicarSugestoes,
            ]),
          ]),
          barraStatusTurno,
          listaPostosEl,
          acordeaoLivres,
        ]),
      );
    }

    // Lista única de TODOS os disponíveis ainda sem posto hoje (de qualquer horário padrão)
    if (disponiveisSemPostoVisiveis.length > 0) {
      filhosDisponiveis.push(
        criarEl("div", { className: "sem-posto-bloco" }, [
          criarEl("h4", {
            className: "titulo-subsecao",
            text: `Disponíveis ainda sem posto hoje (${disponiveisSemPostoVisiveis.length})`,
          }),
          criarEl("p", {
            className: "campo-ajuda",
            text: "Todos os disponíveis acima podem ser alocados em qualquer turno (Abertura, Intermédio ou Fechamento).",
          }),
          criarEl(
            "ul",
            { className: "sem-posto-lista" },
            disponiveisSemPostoVisiveis.map((item) => {
              const extras = [];
              if (item.turnoSugerido) {
                extras.push(`Padrão: ${ROTULOS_TURNO[item.turnoSugerido] || item.turnoSugerido}`);
              }
              if (item.postoSugerido) {
                extras.push(item.postoSugerido);
              }
              return criarEl("li", { className: "sem-posto-item" }, [
                criarEl("strong", {
                  className: "alocacao-nome",
                  text: encurtarNomeColaborador(item.colaborador.nome),
                }),
                criarMetaPessoaLimpa(item.colaborador, item, {
                  incluirHabCftv: true,
                  detalheExtra: extras.join(" · "),
                }),
              ]);
            }),
          ),
        ]),
      );
    }
  }

  const painelDisponiveis = criarEl("section", { className: "painel" }, filhosDisponiveis);

  // 3. Coluna direita: Folga / Ausentes (Atestado, DSR, Férias e Outras) + "+ Ausência" + WhatsApp
  const colunaLateral = criarEl("div", { className: "dia-coluna-lateral" });

  const textoDsrGrupos =
    Array.isArray(resultado.gruposEmDsr) && resultado.gruposEmDsr.length > 0
      ? `DSR hoje: ${resultado.gruposEmDsr.map((g) => g.nome).join(" · ")}`
      : null;

  const btnNovaAusenciaDia = criarEl("button", {
    className: "btn btn-secundario btn-compacto",
    text: "+ Ausência",
    attrs: {
      type: "button",
      disabled: dadosBloqueados || resultado.resumo.totalAtivos === 0 ? "" : undefined,
    },
  });
  btnNovaAusenciaDia.addEventListener("click", () => {
    onAtualizarEstadoDia({
      modalPosto: null,
      modalAusenciaAberto: true,
      ausenciaColabId: null,
      erroModalAusencia: null,
      ausenciaForm: {
        aba: "atestado",
        dataInicio: dataISO,
        usarPeriodo: false,
        dataFim: dataISO,
        tipo: "atestado",
        obs: "",
        conflitoPendente: null,
        trocaEmEdicao: null,
        trocaDataFolga: dataISO,
        trocaDataTrabalho: "",
        trocaObs: "",
      },
    });
  });

  const filhosAusentes = [
    criarEl("div", { className: "ausentes-cabecalho" }, [
      criarEl("div", { className: "ausentes-topo-linha" }, [
        criarEl("h2", {
          className: "titulo-secao",
          text: `Folga / Ausentes (${filtradoPorCargo.indisponiveisFiltrados.length})`,
        }),
        btnNovaAusenciaDia,
      ]),
      textoDsrGrupos
        ? criarEl("span", { className: "dsr-grupos-texto", text: textoDsrGrupos })
        : null,
    ]),
  ];

  const gruposAusentes = agruparAusentesDoDia(filtradoPorCargo.indisponiveisFiltrados);

  if (gruposAusentes.length === 0) {
    filhosAusentes.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Nenhuma folga ou ausência registrada para esta data.",
      }),
    );
  } else {
    for (const grupoAus of gruposAusentes) {
      filhosAusentes.push(
        criarEl("div", { className: "ausentes-grupo" }, [
          criarEl("h3", {
            className: "ausentes-grupo-titulo",
            text: `${grupoAus.titulo} (${grupoAus.itens.length})`,
          }),
          criarEl(
            "ul",
            { className: "lista-ausentes" },
            grupoAus.itens.map((item) => {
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
        ]),
      );
    }
  }

  colunaLateral.append(criarEl("section", { className: "painel" }, filhosAusentes));

  if (filtradoPorCargo.semConfirmacaoFiltrados.length > 0) {
    const listaSemConf = criarEl(
      "ul",
      { className: "lista-ausentes" },
      filtradoPorCargo.semConfirmacaoFiltrados.map((item) => {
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
            text: `Escala não confirmada para esta data (${filtradoPorCargo.semConfirmacaoFiltrados.length})`,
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
      text: "Limpar escala do dia",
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
    criarEl("div", { className: "dia-grade-principal" }, [painelDisponiveis, colunaLateral]),
  );

  if (modalEl) {
    if (estadoDia.modalPosto) {
      renderModalAlocacaoPosto(
        modalEl,
        { ...contexto, dataISO },
        resultado,
        fecharModalPosto,
      );
    } else if (estadoDia.modalAusenciaAberto) {
      const gruposPorId = new Map((gruposConfig?.grupos || []).map((g) => [g.id, g]));
      renderModalAusencias(
        modalEl,
        {
          dadosLocais,
          dadosBloqueados,
          dataHojeISO,
          estadoEquipe: {
            modalAusenciaColabId: estadoDia.ausenciaColabId,
            modalAusenciaGlobal: true,
            erroModal: estadoDia.erroModalAusencia,
            excecaoForm: estadoDia.ausenciaForm,
          },
          onAtualizarEstadoEquipe: (parcial) => {
            const novo = {};
            if (Object.prototype.hasOwnProperty.call(parcial, "modalAusenciaColabId")) {
              novo.ausenciaColabId = parcial.modalAusenciaColabId;
            }
            if (Object.prototype.hasOwnProperty.call(parcial, "erroModal")) {
              novo.erroModalAusencia = parcial.erroModal;
            }
            if (Object.prototype.hasOwnProperty.call(parcial, "excecaoForm")) {
              novo.ausenciaForm = parcial.excecaoForm;
            }
            onAtualizarEstadoDia(novo);
          },
          onSalvarExcecaoPeriodo,
          onCriarTroca,
          onEditarTroca,
          onRemoverExcecao,
          onRemoverPeriodoExcecoes,
        },
        gruposPorId,
        fecharModalAusencia,
      );
    } else if (modalEl.open) {
      modalEl.close();
    }
  }
}
