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
  HORARIO_ABERTURA_0700_ID,
  ROTULOS_PROFICIENCIA,
  TURNOS_VALIDOS,
  agruparQrfDoDia,
  calcularDisponibilidadeDia,
  ehElegivelAbertura0700,
  ehPostoEssencial,
  ehPostoPreferencialColaborador,
  filtrarDisponibilidadeDia,
  gerarSugestoesInteligentesTurno,
  gerarTextoWhatsApp,
  obterHorarioEspecial,
  obterOpcoesHorarioDomFer,
  obterOrdemPosto,
  obterProficienciaColaborador,
  obterTextoHorarioTurno,
  obterTextoIntervaloTurno,
} from "../disponibilidade.js";
import {
  HORARIO_MISSAO_PADRAO,
  MAX_INTERVALO_LENGTH,
  MAX_MISSAO_NOME_LENGTH,
  MAX_OBS_GERAL_LENGTH,
  MAX_OBS_LENGTH,
} from "../storage.js";
import {
  CARGOS_PP,
  ROTULOS_TURNO,
  copiarTextoParaAreaTransferencia,
  criarDropdownCorporativo,
  criarEl,
  criarIconeLucide,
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
    return "10:00 / 10:30 / 11:00 · QRF 1h10";
  }
  const horario = obterTextoHorarioTurno(turnoId, ehDiaEspecial);
  const intervalo = obterTextoIntervaloTurno(turnoId, ehDiaEspecial);
  return intervalo ? `${horario} · QRF ${intervalo}` : horario;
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

function montarTextoQrfPorSaida(saidaBruta, duracaoPadraoMin) {
  const limpo = String(saidaBruta || "").trim();
  if (!limpo) return "";
  const ini = normalizarHoraHHMM(limpo);
  if (!ini) return null;
  const fimAuto = somarMinutosHHMM(ini, duracaoPadraoMin);
  return fimAuto ? `${ini} às ${fimAuto}` : null;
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

function criarBadgeProficiencia(colab, posto) {
  if (!posto || ehPostoGestao(posto)) return null;
  if (ehPostoPreferencialColaborador(colab, posto)) {
    return criarEl(
      "span",
      {
        className: "icone-estrela-pref",
        attrs: { title: "Posto preferencial", "aria-label": "Posto preferencial" },
      },
      [criarIconeLucide("star", { tamanho: 14, preenchido: true })],
    );
  }
  const nivel = obterProficienciaColaborador(colab, posto);
  if (!nivel) return null;
  const classe =
    nivel === "domina"
      ? "pill-prof pill-prof-domina"
      : nivel === "treinamento"
        ? "pill-prof pill-prof-treino"
        : "pill-prof pill-prof-nao-apto";
  return criarEl("span", {
    className: classe,
    text: nivel === "treinamento" ? "Treino" : ROTULOS_PROFICIENCIA[nivel] || nivel,
  });
}

function criarBotaoPessoaModal(
  item,
  { acaoTexto = "Alocar", detalheExtra = "", postoAlvo = "", onEscolher },
) {
  const colab = item.colaborador;
  const badgeProf = criarBadgeProficiencia(colab, postoAlvo);
  const btn = criarEl("button", { className: "modal-pessoa-btn", attrs: { type: "button" } }, [
    criarEl("div", { className: "alocacao-resumo-pessoa" }, [
      criarEl("div", { className: "alocacao-identidade" }, [
        criarEl("strong", {
          className: "alocacao-nome",
          text: encurtarNomeColaborador(colab.nome),
        }),
        badgeProf,
      ]),
      criarMetaPessoaLimpa(colab, item, { incluirHabCftv: !badgeProf, detalheExtra }),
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
    onDefinirAbertura0700,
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
          text: `Neste posto agora (${ocupantesAtuais.length})`,
        }),
        criarEl(
          "ul",
          { className: "modal-lista-selecao" },
          ocupantesAtuais.map((item) => {
            const colab = item.colaborador;
            const confirmandoRem = mp.confirmandoRemocaoId === colab.id;
            let acaoRemoverEl = null;
            if (confirmandoRem) {
              const btnNao = criarEl("button", {
                className: "btn-link-micro",
                text: "Não",
                attrs: { type: "button" },
              });
              btnNao.addEventListener("click", () => {
                onAtualizarEstadoDia({
                  modalPosto: { ...mp, confirmandoRemocaoId: null },
                });
              });
              const btnSim = criarEl("button", {
                className: "btn-link-micro perigo",
                text: "Sim, remover",
                attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
              });
              btnSim.addEventListener("click", () => {
                mp.confirmandoRemocaoId = null;
                onLimparAlocacao({
                  dataISO,
                  colaboradorId: colab.id,
                  manterModal: true,
                });
              });
              acaoRemoverEl = criarEl("div", { className: "confirmacao-inline-mini" }, [
                btnNao,
                btnSim,
              ]);
            } else {
              const btnRemover = criarEl("button", {
                className: "btn-link-micro perigo",
                text: "Remover",
                attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
              });
              btnRemover.addEventListener("click", () => {
                onAtualizarEstadoDia({
                  modalPosto: { ...mp, confirmandoRemocaoId: colab.id },
                });
              });
              acaoRemoverEl = btnRemover;
            }
            const hAtualObj =
              ehDiaEspecial || item.horarioDia === HORARIO_ABERTURA_0700_ID
                ? obterHorarioEspecial(item.horarioDia)
                : null;
            const pode0700 = turnoId === "abertura" && ehElegivelAbertura0700(colab);
            const horario0700Obj = obterHorarioEspecial(HORARIO_ABERTURA_0700_ID);
            let opcoesHorarioOcupante = [];
            if (pode0700 && horario0700Obj) {
              opcoesHorarioOcupante = ehDiaEspecial
                ? [horario0700Obj, ...opcoesHorarioDomFer]
                : [
                    {
                      id: "",
                      rotuloBotao: "07:45",
                      rotuloCompleto: "07:45 às 17:40 · QRF 11:30 às 13:00",
                    },
                    horario0700Obj,
                  ];
            } else if (ehDiaEspecial && opcoesHorarioDomFer.length > 1) {
              opcoesHorarioOcupante = opcoesHorarioDomFer;
            }
            const seletorHorarioOcupante =
              opcoesHorarioOcupante.length > 1
                ? criarEl(
                    "div",
                    {
                      className: "horario-domfer-pills",
                      attrs: { role: "group", "aria-label": "Horário do colaborador" },
                    },
                    opcoesHorarioOcupante.map((op) => {
                      const atualId = item.horarioDia || "";
                      const ativo = atualId === op.id;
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
                        if (op.id === HORARIO_ABERTURA_0700_ID && typeof onDefinirAbertura0700 === "function") {
                          onDefinirAbertura0700({
                            dataISO,
                            colaboradorId: colab.id,
                            ehDiaEspecial,
                          });
                          return;
                        }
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

            return criarEl("li", { className: "excecao-item" }, [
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
                      text: `QRF ${item.intervaloDia}`,
                    })
                  : null,
                seletorHorarioOcupante,
                item.obsDia
                  ? criarEl("span", { className: "ausente-obs", text: item.obsDia })
                  : null,
              ]),
              acaoRemoverEl,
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

  const alocarPessoa = (item, obsPadrao = "") => {
    const textoObs = inputObs.value.trim() || obsPadrao;
    onSalvarAlocacao({
      dataISO,
      colaboradorId: item.colaborador.id,
      turno: turnoId,
      posto: postoAlvo,
      obs: textoObs,
      horario: ehDiaEspecial ? horarioSelecionado : "",
    });
    fecharModal();
  };

  // Seletor de horário específico para Domingos e Feriados (QRF de 1h10)
  if (ehDiaEspecial && opcoesHorarioDomFer.length > 0) {
    corpoFilhos.push(
      criarEl("div", { className: "modal-secao-divisoria" }, [
        criarEl("h3", {
          className: "titulo-subsecao",
          text: "Horário (domingo/feriado · QRF 1h10)",
        }),
        criarEl(
          "div",
          {
            className: "opcoes-horario-domfer",
            attrs: { role: "group", "aria-label": "Escolher horário de domingo ou feriado" },
          },
          opcoesHorarioDomFer.map((op) => {
            const ativo = horarioSelecionado === op.id;
            const btn = criarEl(
              "button",
              {
                className: ativo ? "btn-opcao-horario ativo" : "btn-opcao-horario",
                attrs: {
                  type: "button",
                  "aria-pressed": ativo ? "true" : "false",
                  disabled: dadosBloqueados ? "" : undefined,
                },
              },
              [
                criarEl("strong", { text: op.rotuloCurto }),
                criarEl("span", { text: `QRF ${op.intervalo[0]} às ${op.intervalo[1]}` }),
              ],
            );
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

  // Sugestão inteligente para este posto usando o mesmo motor da tela do dia
  const mapaSugModal = gerarSugestoesInteligentesTurno({
    postosVagos: [postoAlvo],
    turnoId,
    disponiveisSemPosto: todosSemPosto,
    ehDiaEspecial,
  });
  const sugestoesModal = mapaSugModal.get(chavePostoAlvo) || [];
  const sugestoesIds = new Set(sugestoesModal.map((s) => s.item.colaborador.id));

  if (postoGestao) {
    const gestoresLivres = ordenarCandidatosParaTurno(
      todosSemPosto.filter((i) => i.ehGestao === true && !sugestoesIds.has(i.colaborador.id)),
      turnoId,
    );
    const gestoresAlocados = ordenarCandidatosParaTurno(
      todosJaAlocadosOutro.filter((i) => i.ehGestao === true),
      turnoId,
    );

    if (sugestoesModal.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Sugestão para Gestão (${sugestoesModal.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            sugestoesModal.map((s) =>
              criarBotaoPessoaModal(s.item, {
                acaoTexto: "Usar sugestão",
                detalheExtra: s.motivo,
                postoAlvo,
                onEscolher: () => alocarPessoa(s.item),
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
          text: `Gestores disponíveis hoje (${gestoresLivres.length})`,
        }),
        criarEl("p", {
          className: "campo-ajuda",
          text: "Apenas cargos de liderança (Encarregado, Supervisor e Gerente) podem assumir o posto Gestão. Todos os horários padrão são liberados.",
        }),
        gestoresLivres.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              gestoresLivres.map((item) =>
                criarBotaoPessoaModal(item, {
                  acaoTexto: "Alocar",
                  detalheExtra: detalheCandidatoModal(item, turnoId),
                  postoAlvo,
                  onEscolher: () => alocarPessoa(item),
                }),
              ),
            )
          : sugestoesModal.length === 0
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
                postoAlvo,
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }
  } else if (cftv) {
    const habLivres = ordenarCandidatosParaTurno(
      todosSemPosto.filter(
        (i) =>
          obterProficienciaColaborador(i.colaborador, postoAlvo) === "domina" &&
          !sugestoesIds.has(i.colaborador.id),
      ),
      turnoId,
    );
    const habAlocados = ordenarCandidatosParaTurno(
      todosJaAlocadosOutro.filter(
        (i) => obterProficienciaColaborador(i.colaborador, postoAlvo) === "domina",
      ),
      turnoId,
    );

    if (sugestoesModal.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Sugestão para CFTV (${sugestoesModal.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            sugestoesModal.map((s) =>
              criarBotaoPessoaModal(s.item, {
                acaoTexto: "Usar sugestão",
                detalheExtra: s.motivo,
                postoAlvo,
                onEscolher: () => alocarPessoa(s.item),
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
          text: `Dominam CFTV disponíveis hoje (${habLivres.length})`,
        }),
        habLivres.length > 0
          ? criarEl(
              "div",
              { className: "modal-lista-selecao" },
              habLivres.map((item) =>
                criarBotaoPessoaModal(item, {
                  acaoTexto: "Alocar",
                  detalheExtra: detalheCandidatoModal(item, turnoId),
                  postoAlvo,
                  onEscolher: () => alocarPessoa(item),
                }),
              ),
            )
          : sugestoesModal.length === 0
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
            text: `Dominam CFTV já alocados hoje (${habAlocados.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao bloco-espacado" },
            habAlocados.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Mover",
                detalheExtra: detalheCandidatoModal(item, turnoId),
                postoAlvo,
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
      // Ordena colocando quem está "Em treinamento" em CFTV no topo
      const naoHabDisponiveis = [...todosSemPosto, ...todosJaAlocadosOutro]
        .filter((i) => obterProficienciaColaborador(i.colaborador, postoAlvo) !== "domina")
        .sort((a, b) => {
          const pA = obterProficienciaColaborador(a.colaborador, postoAlvo);
          const pB = obterProficienciaColaborador(b.colaborador, postoAlvo);
          const rank = (p) => (p === "treinamento" ? 0 : p === "" ? 1 : 2);
          if (rank(pA) !== rank(pB)) return rank(pA) - rank(pB);
          return encurtarNomeColaborador(a.colaborador.nome).localeCompare(
            encurtarNomeColaborador(b.colaborador.nome),
            "pt-BR",
            { sensitivity: "base" },
          );
        });
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Em treinamento e outros disponíveis (${naoHabDisponiveis.length})`,
          }),
          naoHabDisponiveis.length > 0
            ? criarEl(
                "div",
                { className: "modal-lista-selecao" },
                naoHabDisponiveis.map((item) =>
                  criarBotaoPessoaModal(item, {
                    acaoTexto: marcarTreinamento ? "Treinamento" : "Exceção",
                    detalheExtra: detalheCandidatoModal(item, turnoId),
                    postoAlvo,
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
    // Postos operacionais: separa por proficiência (Sugestão -> Dominam -> Treino/Não avaliados -> Não sabem)
    const restantesLivres = todosSemPosto.filter((i) => !sugestoesIds.has(i.colaborador.id));
    const dominamLivres = ordenarCandidatosParaTurno(
      restantesLivres.filter(
        (i) => obterProficienciaColaborador(i.colaborador, postoAlvo) === "domina",
      ),
      turnoId,
    ).sort((a, b) => {
      const pA = ehPostoPreferencialColaborador(a.colaborador, postoAlvo) ? 0 : 1;
      const pB = ehPostoPreferencialColaborador(b.colaborador, postoAlvo) ? 0 : 1;
      return pA - pB;
    });
    const treinoOuNeutrosLivres = ordenarCandidatosParaTurno(
      restantesLivres.filter((i) => {
        const p = obterProficienciaColaborador(i.colaborador, postoAlvo);
        return p === "treinamento" || p === "";
      }),
      turnoId,
    ).sort((a, b) => {
      const pA = obterProficienciaColaborador(a.colaborador, postoAlvo) === "treinamento" ? 0 : 1;
      const pB = obterProficienciaColaborador(b.colaborador, postoAlvo) === "treinamento" ? 0 : 1;
      return pA - pB;
    });
    const naoSabemLivres = ordenarCandidatosParaTurno(
      restantesLivres.filter(
        (i) => obterProficienciaColaborador(i.colaborador, postoAlvo) === "nao_apto",
      ),
      turnoId,
    );
    const alocadosOrdenados = ordenarCandidatosParaTurno(todosJaAlocadosOutro, turnoId);

    if (sugestoesModal.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Sugestão inteligente (${sugestoesModal.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            sugestoesModal.map((s) =>
              criarBotaoPessoaModal(s.item, {
                acaoTexto: "Usar sugestão",
                detalheExtra: s.motivo,
                postoAlvo,
                onEscolher: () => alocarPessoa(s.item),
              }),
            ),
          ),
        ]),
      );
    }

    if (dominamLivres.length > 0) {
      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: `Dominam ${postoAlvo} (${dominamLivres.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao" },
            dominamLivres.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Alocar",
                detalheExtra: detalheCandidatoModal(item, turnoId),
                postoAlvo,
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }

    if (treinoOuNeutrosLivres.length > 0 || (dominamLivres.length === 0 && sugestoesModal.length === 0)) {
      const tituloResto =
        dominamLivres.length > 0
          ? `Em treinamento ou não avaliados (${treinoOuNeutrosLivres.length})`
          : `Disponíveis sem posto hoje (${treinoOuNeutrosLivres.length})`;

      corpoFilhos.push(
        criarEl("div", { className: "modal-secao-divisoria" }, [
          criarEl("h3", {
            className: "titulo-subsecao",
            text: tituloResto,
          }),
          treinoOuNeutrosLivres.length > 0
            ? criarEl(
                "div",
                { className: "modal-lista-selecao" },
                treinoOuNeutrosLivres.map((item) => {
                  const ehTreino =
                    obterProficienciaColaborador(item.colaborador, postoAlvo) === "treinamento";
                  return criarBotaoPessoaModal(item, {
                    acaoTexto: ehTreino ? "Treinamento" : "Alocar",
                    detalheExtra: detalheCandidatoModal(item, turnoId),
                    postoAlvo,
                    onEscolher: () => alocarPessoa(item, ehTreino ? "Em treinamento" : ""),
                  });
                }),
              )
            : criarEl("p", {
                className: "campo-ajuda",
                text: "Todos os disponíveis de hoje já estão alocados em algum posto.",
              }),
        ]),
      );
    }

    if (naoSabemLivres.length > 0) {
      corpoFilhos.push(
        criarEl("details", { className: "postos-livres-acordeao" }, [
          criarEl("summary", {
            className: "postos-livres-summary",
            text: `Ainda não sabem ${postoAlvo} (${naoSabemLivres.length})`,
          }),
          criarEl(
            "div",
            { className: "modal-lista-selecao bloco-espacado" },
            naoSabemLivres.map((item) =>
              criarBotaoPessoaModal(item, {
                acaoTexto: "Alocar assim mesmo",
                detalheExtra: detalheCandidatoModal(item, turnoId),
                postoAlvo,
                onEscolher: () => alocarPessoa(item),
              }),
            ),
          ),
        ]),
      );
    }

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
                postoAlvo,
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

function renderModalQrfColaborador(modalEl, contexto, resultado, fecharModal) {
  const {
    dataISO,
    estadoDia,
    dadosBloqueados,
    onAtualizarEstadoDia,
    onSalvarAlocacao,
  } = contexto;

  const mq = estadoDia.modalQrf;
  if (!mq || !mq.colaboradorId) {
    if (modalEl.open) modalEl.close();
    return;
  }

  const item = resultado.disponiveis.find((i) => i.colaborador.id === mq.colaboradorId);
  if (!item || !item.alocadoNoDia) {
    fecharModal();
    return;
  }

  const colab = item.colaborador;
  const ehDiaEspecial = Boolean(resultado.ehDiaEspecial);
  const duracaoMin =
    item.horarioDia === HORARIO_ABERTURA_0700_ID ? 90 : ehDiaEspecial ? 70 : 90;
  const rotuloDuracao = duracaoMin === 70 ? "1h10" : "1h30";
  const valorInicial =
    typeof mq.saida === "string" ? mq.saida : separarIntervaloTexto(item.intervaloDia).inicio;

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
        text: `QRF de ${encurtarNomeColaborador(colab.nome)}`,
        attrs: { id: "modal-app-titulo" },
      }),
      criarEl("span", {
        className: "campo-ajuda",
        text: `${item.postoAlocadoDia} · ${ROTULOS_TURNO[item.turnoAlocadoDia] || ""} · duração automática de ${rotuloDuracao}`,
      }),
    ]),
    btnFechar,
  ]);

  const previaRetornoEl = criarEl("p", { className: "qrf-previa-retorno" });
  const atualizarPrevia = (val) => {
    const texto = montarTextoQrfPorSaida(val, duracaoMin);
    if (!String(val || "").trim()) {
      previaRetornoEl.textContent = "Deixe vazio para manter o QRF padrão do turno.";
      previaRetornoEl.className = "campo-ajuda";
    } else if (texto) {
      previaRetornoEl.textContent = `QRF calculado (${rotuloDuracao}): ${texto}`;
      previaRetornoEl.className = "qrf-previa-retorno";
    } else {
      previaRetornoEl.textContent = "Digite no formato HH:MM (ex.: 12:00).";
      previaRetornoEl.className = "campo-ajuda";
    }
  };
  atualizarPrevia(valorInicial);

  const inputSaida = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "modal-qrf-saida",
      type: "text",
      inputmode: "numeric",
      maxlength: "5",
      value: valorInicial,
      placeholder: ehDiaEspecial ? "Ex.: 12:30" : "Ex.: 12:00",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  inputSaida.addEventListener("input", () => {
    mq.saida = inputSaida.value;
    atualizarPrevia(inputSaida.value);
  });

  const formId = "form-modal-qrf";
  const form = criarEl("form", { className: "formulario", attrs: { id: formId } }, [
    mq.erro
      ? criarEl("div", { className: "feedback-inline erro", attrs: { role: "alert" } }, [
          criarEl("span", { text: mq.erro }),
        ])
      : null,
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", {
        className: "campo-rotulo",
        text: "Horário de saída para o QRF (HH:MM)",
        attrs: { for: "modal-qrf-saida" },
      }),
      inputSaida,
      previaRetornoEl,
    ]),
  ]);

  form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;
    const textoQrf = montarTextoQrfPorSaida(inputSaida.value, duracaoMin);
    if (textoQrf === null) {
      onAtualizarEstadoDia({
        modalQrf: {
          ...mq,
          saida: inputSaida.value,
          erro: "Informe um horário válido no formato HH:MM (ex.: 12:00).",
        },
      });
      return;
    }
    onSalvarAlocacao({
      dataISO,
      colaboradorId: colab.id,
      turno: item.turnoAlocadoDia,
      posto: item.postoAlocadoDia,
      obs: item.obsDia || "",
      horario: item.horarioDia || "",
      intervalo: textoQrf,
    });
    fecharModal();
  });

  const botoesRodape = [];
  if (item.intervaloDia) {
    const btnPadrao = criarEl("button", {
      className: "btn btn-secundario",
      text: "Usar QRF padrão",
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnPadrao.addEventListener("click", () => {
      onSalvarAlocacao({
        dataISO,
        colaboradorId: colab.id,
        turno: item.turnoAlocadoDia,
        posto: item.postoAlocadoDia,
        obs: item.obsDia || "",
        horario: item.horarioDia || "",
        intervalo: "",
      });
      fecharModal();
    });
    botoesRodape.push(btnPadrao);
  }

  const btnCancelar = criarEl("button", {
    className: "btn btn-secundario",
    text: "Cancelar",
    attrs: { type: "button" },
  });
  btnCancelar.addEventListener("click", fecharModal);

  const btnSalvar = criarEl("button", {
    className: "btn btn-primario",
    text: "Salvar QRF",
    attrs: { type: "submit", form: formId, disabled: dadosBloqueados ? "" : undefined },
  });
  botoesRodape.push(btnCancelar, btnSalvar);

  modalEl.replaceChildren(
    cabecalho,
    criarEl("div", { className: "modal-corpo" }, [form]),
    criarEl("div", { className: "modal-rodape" }, botoesRodape),
  );

  if (!modalEl.open && typeof modalEl.showModal === "function") {
    modalEl.showModal();
  }
}

function renderModalMissaoDia(modalEl, contexto, resultado, fecharModal) {
  const {
    dataISO,
    dadosLocais,
    estadoDia,
    dadosBloqueados,
    onAtualizarEstadoDia,
    onSalvarMissaoDia,
  } = contexto;

  const mm = estadoDia.modalMissao;
  if (!mm) {
    if (modalEl.open) modalEl.close();
    return;
  }

  const catalogo = Array.isArray(dadosLocais.configuracoes?.missoes)
    ? dadosLocais.configuracoes.missoes
    : [];
  const temCatalogo = catalogo.length > 0;
  const usandoNova = !temCatalogo || mm.modoNome === "nova";
  const editando = Boolean(mm.id);
  const selecionadosSet = new Set(Array.isArray(mm.colaboradorIds) ? mm.colaboradorIds : []);
  const coberturasAtuais = mm.coberturas && typeof mm.coberturas === "object" ? { ...mm.coberturas } : {};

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
        text: editando ? "Editar missão ou auditoria" : "Nova missão ou auditoria",
        attrs: { id: "modal-app-titulo" },
      }),
      criarEl("span", {
        className: "campo-ajuda",
        text: "Atividades fora dos postos (janela padrão 13:00 às 15:00) com cobertura opcional.",
      }),
    ]),
    btnFechar,
  ]);

  const inputNomeNova = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "modal-missao-nome-nova",
      type: "text",
      maxlength: String(MAX_MISSAO_NOME_LENGTH),
      value: mm.nomeDigitado || "",
      placeholder: "Ex.: Auditoria de Estoque, Conferência de Caixa, Inventário...",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  inputNomeNova.addEventListener("input", () => {
    mm.nomeDigitado = inputNomeNova.value;
  });

  let seletorMissaoEl = null;
  if (temCatalogo) {
    const valorDrop = usandoNova ? "__nova__" : mm.nomeCatalogo || catalogo[0] || "__nova__";
    const dropCatalogo = criarDropdownCorporativo({
      id: "modal-missao-catalogo",
      value: valorDrop,
      larguraTotal: true,
      ariaLabel: "Escolher missão cadastrada",
      disabled: dadosBloqueados,
      opcoes: [
        ...catalogo.map((nomeM) => ({ valor: nomeM, rotulo: nomeM })),
        { valor: "__nova__", rotulo: "+ Criar nova missão..." },
      ],
      onChange: (val) => {
        if (val === "__nova__") {
          onAtualizarEstadoDia({
            modalMissao: { ...mm, modoNome: "nova", erro: null },
          });
        } else {
          onAtualizarEstadoDia({
            modalMissao: { ...mm, modoNome: "catalogo", nomeCatalogo: val, erro: null },
          });
        }
      },
    });
    seletorMissaoEl = dropCatalogo.wrap;
  }

  const inputHorario = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "modal-missao-horario",
      type: "text",
      maxlength: String(MAX_INTERVALO_LENGTH),
      value: mm.horario || HORARIO_MISSAO_PADRAO,
      placeholder: HORARIO_MISSAO_PADRAO,
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  inputHorario.addEventListener("input", () => {
    mm.horario = inputHorario.value;
  });

  const inputObs = criarEl("input", {
    className: "campo-input",
    attrs: {
      id: "modal-missao-obs",
      type: "text",
      maxlength: String(MAX_OBS_LENGTH),
      value: mm.obs || "",
      placeholder: "Observação opcional (ex.: setor, prioridade)",
      disabled: dadosBloqueados ? "" : undefined,
    },
  });
  inputObs.addEventListener("input", () => {
    mm.obs = inputObs.value;
  });

  const disponiveisOrdenados = [...resultado.disponiveis].sort((a, b) => {
    const alA = a.alocadoNoDia ? 0 : 1;
    const alB = b.alocadoNoDia ? 0 : 1;
    if (alA !== alB) return alA - alB;
    return encurtarNomeColaborador(a.colaborador.nome).localeCompare(
      encurtarNomeColaborador(b.colaborador.nome),
      "pt-BR",
      { sensitivity: "base" },
    );
  });

  const chipsParticipantes = criarEl(
    "div",
    { className: "missao-participantes-grid", attrs: { role: "group", "aria-label": "Quem realiza a missão" } },
    disponiveisOrdenados.map((item) => {
      const cid = item.colaborador.id;
      const marcado = selecionadosSet.has(cid);
      const detalhe = item.alocadoNoDia
        ? `${item.postoAlocadoDia || "Sem posto"} · ${ROTULOS_TURNO[item.turnoAlocadoDia] || ""}`
        : "Livre (sem posto)";
      const btn = criarEl(
        "button",
        {
          className: marcado ? "missao-pessoa-chip ativo" : "missao-pessoa-chip",
          attrs: {
            type: "button",
            "aria-pressed": marcado ? "true" : "false",
            disabled: dadosBloqueados ? "" : undefined,
          },
        },
        [
          criarEl("strong", { text: encurtarNomeColaborador(item.colaborador.nome) }),
          criarEl("span", { text: detalhe }),
        ],
      );
      btn.addEventListener("click", () => {
        const proximoIds = new Set(selecionadosSet);
        const proximasCob = { ...coberturasAtuais };
        if (proximoIds.has(cid)) {
          proximoIds.delete(cid);
          delete proximasCob[cid];
        } else {
          proximoIds.add(cid);
          for (const [k, v] of Object.entries(proximasCob)) {
            if (v === cid) delete proximasCob[k];
          }
        }
        onAtualizarEstadoDia({
          modalMissao: {
            ...mm,
            nomeDigitado: inputNomeNova.value,
            horario: inputHorario.value,
            obs: inputObs.value,
            colaboradorIds: Array.from(proximoIds),
            coberturas: proximasCob,
            erro: null,
          },
        });
      });
      return btn;
    }),
  );

  // Bloco de cobertura para participantes que estão ocupando posto no dia
  const participantesComPosto = disponiveisOrdenados.filter(
    (item) => selecionadosSet.has(item.colaborador.id) && item.alocadoNoDia && item.postoAlocadoDia,
  );

  let blocoCoberturas = null;
  if (participantesComPosto.length > 0) {
    const candidatosCoberturaBase = disponiveisOrdenados.filter(
      (item) => !selecionadosSet.has(item.colaborador.id),
    );

    blocoCoberturas = criarEl("div", { className: "modal-secao-divisoria" }, [
      criarEl("h3", {
        className: "titulo-subsecao",
        text: "Cobertura dos postos durante a missão",
      }),
      criarEl("p", {
        className: "campo-ajuda",
        text: "Defina quem vai cobrir o posto de cada pessoa enquanto ela executa a missão.",
      }),
      criarEl(
        "div",
        { className: "missao-coberturas-lista" },
        participantesComPosto.map((item) => {
          const cid = item.colaborador.id;
          const posto = item.postoAlocadoDia;
          const essencial = ehPostoEssencial(posto, item.turnoAlocadoDia || "abertura", resultado.ehDiaEspecial);
          const cobAtual = coberturasAtuais[cid] || "";

          const candidatosOrdenados = [...candidatosCoberturaBase].sort((a, b) => {
            const profA = obterProficienciaColaborador(a.colaborador, posto) === "domina" ? 0 : 1;
            const profB = obterProficienciaColaborador(b.colaborador, posto) === "domina" ? 0 : 1;
            if (profA !== profB) return profA - profB;
            const livreA = !a.alocadoNoDia ? 0 : 1;
            const livreB = !b.alocadoNoDia ? 0 : 1;
            if (livreA !== livreB) return livreA - livreB;
            return encurtarNomeColaborador(a.colaborador.nome).localeCompare(
              encurtarNomeColaborador(b.colaborador.nome),
              "pt-BR",
              { sensitivity: "base" },
            );
          });

          const opcoesCob = [
            {
              valor: "",
              rotulo: essencial ? "Sem cobertura definida (pendente)" : "Sem cobertura necessária",
            },
            ...candidatosOrdenados.map((cand) => {
              const info = cand.alocadoNoDia
                ? `${cand.postoAlocadoDia || "Sem posto"} · ${ROTULOS_TURNO[cand.turnoAlocadoDia] || ""}`
                : "Livre";
              const dominaTag =
                obterProficienciaColaborador(cand.colaborador, posto) === "domina" ? " · Domina" : "";
              return {
                valor: cand.colaborador.id,
                rotulo: `${encurtarNomeColaborador(cand.colaborador.nome)} (${info}${dominaTag})`,
              };
            }),
          ];

          const dropCob = criarDropdownCorporativo({
            id: `modal-missao-cob-${cid}`,
            value: cobAtual,
            compacto: true,
            larguraTotal: true,
            ariaLabel: `Quem cobre o posto ${posto} de ${encurtarNomeColaborador(item.colaborador.nome)}`,
            disabled: dadosBloqueados,
            opcoes: opcoesCob,
            onChange: (novoCobId) => {
              const proxCob = { ...coberturasAtuais };
              if (novoCobId) proxCob[cid] = novoCobId;
              else delete proxCob[cid];
              onAtualizarEstadoDia({
                modalMissao: {
                  ...mm,
                  nomeDigitado: inputNomeNova.value,
                  horario: inputHorario.value,
                  obs: inputObs.value,
                  coberturas: proxCob,
                },
              });
            },
          });

          return criarEl("div", { className: "missao-cobertura-linha" }, [
            criarEl("div", { className: "missao-cobertura-label" }, [
              criarEl("strong", { text: `${posto} (${encurtarNomeColaborador(item.colaborador.nome)})` }),
              essencial && !cobAtual
                ? criarEl("span", { className: "tag-essencial-falta", text: "Essencial" })
                : null,
            ]),
            dropCob.wrap,
          ]);
        }),
      ),
    ]);
  }

  const formId = "form-modal-missao";
  const form = criarEl("form", { className: "formulario", attrs: { id: formId } }, [
    mm.erro
      ? criarEl("div", { className: "feedback-inline erro", attrs: { role: "alert" } }, [
          criarEl("span", { text: mm.erro }),
        ])
      : null,
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", {
        className: "campo-rotulo",
        text: "Missão ou auditoria",
        attrs: { for: usandoNova ? "modal-missao-nome-nova" : "modal-missao-catalogo" },
      }),
      seletorMissaoEl,
      usandoNova ? inputNomeNova : null,
      usandoNova
        ? criarEl("p", {
            className: "campo-ajuda",
            text: "O nome será salvo automaticamente no catálogo para reutilizar nos próximos dias.",
          })
        : null,
    ]),
    criarEl("div", { className: "grade-duas-colunas" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Horário da missão",
          attrs: { for: "modal-missao-horario" },
        }),
        inputHorario,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Observação (opcional)",
          attrs: { for: "modal-missao-obs" },
        }),
        inputObs,
      ]),
    ]),
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("span", {
        className: "campo-rotulo",
        text: `Quem vai realizar (${selecionadosSet.size} selecionado(s))`,
      }),
      disponiveisOrdenados.length > 0
        ? chipsParticipantes
        : criarEl("p", {
            className: "campo-ajuda",
            text: "Nenhum colaborador disponível nesta data.",
          }),
    ]),
    blocoCoberturas,
  ]);

  form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;
    const nomeFinal = usandoNova
      ? inputNomeNova.value.trim()
      : (mm.nomeCatalogo || catalogo[0] || "").trim();
    onSalvarMissaoDia({
      dataISO,
      id: mm.id || null,
      nome: nomeFinal,
      horario: inputHorario.value.trim() || HORARIO_MISSAO_PADRAO,
      colaboradorIds: Array.from(selecionadosSet),
      coberturas: coberturasAtuais,
      obs: inputObs.value.trim(),
      salvarNoCatalogo: true,
    });
  });

  const btnCancelar = criarEl("button", {
    className: "btn btn-secundario",
    text: "Cancelar",
    attrs: { type: "button" },
  });
  btnCancelar.addEventListener("click", fecharModal);

  const btnSalvar = criarEl("button", {
    className: "btn btn-primario",
    text: editando ? "Salvar alterações" : "Adicionar missão",
    attrs: { type: "submit", form: formId, disabled: dadosBloqueados ? "" : undefined },
  });

  modalEl.replaceChildren(
    cabecalho,
    criarEl("div", { className: "modal-corpo" }, [form]),
    criarEl("div", { className: "modal-rodape" }, [btnCancelar, btnSalvar]),
  );

  if (!modalEl.open && typeof modalEl.showModal === "function") {
    modalEl.showModal();
  }
}

function renderModalConfirmacaoDia(modalEl, contexto, fecharModal) {
  const { estadoDia, onLimparAlocacao, onLimparAjustesDia, onRemoverMissaoDia } = contexto;
  const conf = estadoDia.confirmacao;
  if (!conf) {
    if (modalEl.open) modalEl.close();
    return;
  }

  const btnFechar = criarEl("button", {
    className: "modal-btn-fechar",
    text: "×",
    attrs: { type: "button", "aria-label": "Fechar janela" },
  });
  btnFechar.addEventListener("click", fecharModal);

  const btnCancelar = criarEl("button", {
    className: "btn btn-secundario",
    text: "Cancelar",
    attrs: { type: "button" },
  });
  btnCancelar.addEventListener("click", fecharModal);

  const btnConfirmar = criarEl("button", {
    className: "btn btn-perigo",
    text: conf.textoBotao || "Confirmar",
    attrs: { type: "button" },
  });
  btnConfirmar.addEventListener("click", () => {
    if (conf.tipo === "remover_posto") {
      fecharModal();
      onLimparAlocacao({
        dataISO: conf.dataISO,
        colaboradorId: conf.colaboradorId,
        manterModal: false,
      });
    } else if (conf.tipo === "limpar_dia") {
      fecharModal();
      onLimparAjustesDia({ dataISO: conf.dataISO });
    } else if (conf.tipo === "remover_missao") {
      fecharModal();
      if (typeof onRemoverMissaoDia === "function") {
        onRemoverMissaoDia({ dataISO: conf.dataISO, missaoId: conf.missaoId });
      }
    }
  });

  modalEl.replaceChildren(
    criarEl("div", { className: "modal-cabecalho" }, [
      criarEl("h2", {
        className: "modal-titulo",
        text: conf.titulo || "Confirmar ação",
        attrs: { id: "modal-app-titulo" },
      }),
      btnFechar,
    ]),
    criarEl("div", { className: "modal-corpo" }, [
      criarEl("p", { className: "texto-suave", text: conf.mensagem || "" }),
    ]),
    criarEl("div", { className: "modal-rodape" }, [btnCancelar, btnConfirmar]),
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
    onDefinirAbertura0700,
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

  const fecharModalQrf = () => {
    if (modalEl && modalEl.open) modalEl.close();
    onAtualizarEstadoDia({ modalQrf: null });
  };

  const fecharModalMissao = () => {
    if (modalEl && modalEl.open) modalEl.close();
    onAtualizarEstadoDia({ modalMissao: null });
  };

  const fecharModalConfirmacao = () => {
    if (modalEl && modalEl.open) modalEl.close();
    onAtualizarEstadoDia({ confirmacao: null });
  };

  const fecharModalAusencia = () => {
    if (modalEl && modalEl.open) modalEl.close();
    onAtualizarEstadoDia({
      modalAusenciaAberto: false,
      erroModalAusencia: null,
      confirmandoRemocaoAusenciaKey: null,
    });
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
        text: "Loja 09:00 às 19:00 · QRF 1h10",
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
      const postosVagosTurno = postosDoTurno.filter((p) => {
        const ch = normalizarPostoChave(p);
        return !alocadosReaisTurno.some((it) => normalizarPostoChave(it.postoAlocadoDia) === ch);
      });
      const mapaSugestoesTurno = gerarSugestoesInteligentesTurno({
        postosVagos: postosVagosTurno,
        turnoId,
        disponiveisSemPosto: disponiveisSemPostoGlobal,
        ehDiaEspecial: resultado.ehDiaEspecial,
      });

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
        const sugestoesPosto = !ocupado ? mapaSugestoesTurno.get(chave) || [] : [];
        const entradaSugestao = sugestoesPosto[0] || null;
        const primeiraSugestao = entradaSugestao ? entradaSugestao.item : null;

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

        const btnAlocar = criarEl(
          "button",
          {
            className: ocupado
              ? "btn-posto-alocar compacto btn-icone-posto"
              : essencialSemCobertura
                ? "btn-posto-alocar alerta"
                : "btn-posto-alocar",
            text: ocupado ? undefined : "Alocar",
            attrs: {
              type: "button",
              title: ocupado ? "Adicionar pessoa neste posto" : undefined,
              "aria-label": ocupado
                ? `Adicionar outra pessoa em ${posto} (${ROTULOS_TURNO[turnoId]})`
                : `Alocar pessoa em ${posto} (${ROTULOS_TURNO[turnoId]})`,
              disabled: dadosBloqueados ? "" : undefined,
            },
          },
          ocupado ? [criarIconeLucide("plus", { tamanho: 14 })] : [],
        );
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
              const btnRem = criarEl(
                "button",
                {
                  className: "posto-ocupante-remover",
                  attrs: {
                    type: "button",
                    title: "Remover do posto",
                    "aria-label": `Remover ${encurtarNomeColaborador(colab.nome)} de ${posto}`,
                    disabled: dadosBloqueados ? "" : undefined,
                  },
                },
                [criarIconeLucide("x", { tamanho: 14 })],
              );
              btnRem.addEventListener("click", () => {
                onAtualizarEstadoDia({
                  modalPosto: null,
                  modalQrf: null,
                  modalAusenciaAberto: false,
                  confirmacao: {
                    tipo: "remover_posto",
                    dataISO,
                    colaboradorId: colab.id,
                    titulo: "Remover do posto",
                    mensagem: `Deseja remover ${encurtarNomeColaborador(colab.nome)} do posto ${posto} (${ROTULOS_TURNO[turnoId]})?`,
                    textoBotao: "Sim, remover",
                  },
                });
              });

              const eh0700Linha = item.horarioDia === HORARIO_ABERTURA_0700_ID;
              const hDiaObj =
                resultado.ehDiaEspecial || eh0700Linha
                  ? obterHorarioEspecial(item.horarioDia)
                  : null;
              const abrirQrf = () => {
                onAtualizarEstadoDia({
                  modalPosto: null,
                  modalAusenciaAberto: false,
                  modalQrf: {
                    colaboradorId: colab.id,
                    saida: separarIntervaloTexto(item.intervaloDia).inicio,
                    erro: null,
                  },
                });
              };

              const btnQrfLinha = item.intervaloDia
                ? criarEl(
                    "button",
                    {
                      className: "tag-intervalo-atipico tag-qrf-btn",
                      attrs: {
                        type: "button",
                        title: "Alterar QRF atípico",
                        disabled: dadosBloqueados ? "" : undefined,
                      },
                    },
                    [
                      criarIconeLucide("clock", { tamanho: 12 }),
                      criarEl("span", { text: `QRF ${item.intervaloDia}` }),
                    ],
                  )
                : criarEl(
                    "button",
                    {
                      className: "btn-qrf-icone",
                      attrs: {
                        type: "button",
                        title: `Definir QRF atípico para ${encurtarNomeColaborador(colab.nome)}`,
                        "aria-label": `Definir QRF atípico para ${encurtarNomeColaborador(colab.nome)}`,
                        disabled: dadosBloqueados ? "" : undefined,
                      },
                    },
                    [criarIconeLucide("clock", { tamanho: 14 })],
                  );
              btnQrfLinha.addEventListener("click", abrirQrf);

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
                          className: eh0700Linha ? "tag-horario-dia tag-horario-0700" : "tag-horario-dia",
                          text:
                            item.intervaloDia || (eh0700Linha && !resultado.ehDiaEspecial)
                              ? hDiaObj.rotuloCurto
                              : hDiaObj.rotuloCompleto,
                        })
                      : null,
                    item.intervaloDia ? btnQrfLinha : null,
                  ]),
                  item.obsDia
                    ? criarEl("span", { className: "ausente-obs", text: item.obsDia })
                    : null,
                ]),
                criarEl("div", { className: "posto-ocupante-controles" }, [
                  !item.intervaloDia ? btnQrfLinha : null,
                  btnRem,
                ]),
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

            const tituloSug = entradaSugestao
              ? `${encurtarNomeColaborador(primeiraSugestao.colaborador.nome)} (${entradaSugestao.motivo})`
              : encurtarNomeColaborador(primeiraSugestao.colaborador.nome);
            elementosVago.push(
              criarEl("div", { className: "posto-sugestao-linha", attrs: { title: tituloSug } }, [
                criarEl("span", {
                  className: "posto-sugestao-texto",
                  text: encurtarNomeColaborador(primeiraSugestao.colaborador.nome),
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
              attrs: { title: posto },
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

      let barraAbertura0700 = null;
      let faltaAbertura0700 = false;
      if (turnoId === "abertura" && !resultado.ehLojaFechadaConfirmada) {
        const elegiveis0700 = alocadosReaisTurno
          .filter((item) => ehElegivelAbertura0700(item.colaborador))
          .sort((a, b) => {
            const rA = obterOrdemPosto(a.postoAlocadoDia);
            const rB = obterOrdemPosto(b.postoAlocadoDia);
            if (rA !== rB) return rA - rB;
            return encurtarNomeColaborador(a.colaborador.nome).localeCompare(
              encurtarNomeColaborador(b.colaborador.nome),
              "pt-BR",
              { sensitivity: "base" },
            );
          });
        const responsavel0700 =
          elegiveis0700.find((item) => item.horarioDia === HORARIO_ABERTURA_0700_ID) || null;
        faltaAbertura0700 = !responsavel0700;

        let controle0700 = null;
        if (elegiveis0700.length > 0 && typeof onDefinirAbertura0700 === "function") {
          const opcoes0700 = [
            { valor: "", rotulo: "Definir responsável 07:00..." },
            ...elegiveis0700.map((item) => {
              const cargoCurto = obterRotuloCargo(item.colaborador.cargo, { curto: true });
              const postoTxt = item.postoAlocadoDia ? ` · ${item.postoAlocadoDia}` : "";
              const cargoTxt = cargoCurto ? ` (${cargoCurto})` : "";
              return {
                valor: item.colaborador.id,
                rotulo: `${encurtarNomeColaborador(item.colaborador.nome)}${postoTxt}${cargoTxt}`,
              };
            }),
          ];
          controle0700 = criarDropdownCorporativo({
            id: `dia-abertura-0700-${dataISO}`,
            value: responsavel0700 ? responsavel0700.colaborador.id : "",
            opcoes: opcoes0700,
            compacto: true,
            ariaLabel: "Escolher colaborador da Abertura às 07:00",
            className: "dropdown-abertura-0700",
            disabled: dadosBloqueados,
            onChange: (novoId) => {
              onDefinirAbertura0700({
                dataISO,
                colaboradorId: novoId || "",
                ehDiaEspecial: resultado.ehDiaEspecial,
              });
            },
          }).wrap;
        } else {
          controle0700 = criarEl("span", {
            className: "abertura-0700-dica",
            text: "Aloque um Nível 2 ou Gestor na Abertura",
          });
        }

        barraAbertura0700 = criarEl(
          "div",
          {
            className: faltaAbertura0700
              ? "barra-abertura-0700 pendente"
              : "barra-abertura-0700 coberta",
          },
          [
            criarEl("div", { className: "abertura-0700-info" }, [
              criarEl("span", { className: "abertura-0700-titulo", text: "Abertura 07:00" }),
              faltaAbertura0700
                ? criarEl("span", { className: "tag-essencial-falta", text: "Pendente" })
                : criarEl("span", { className: "tag-abertura-0700-ok", text: "07:00 às 16:54" }),
              criarEl("span", {
                className: "abertura-0700-sub",
                text: "Troca de vigilantes · QRF 11:30 às 13:00 · mín. Nível 2",
              }),
            ]),
            criarEl("div", { className: "abertura-0700-controle" }, [controle0700]),
          ],
        );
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
      } else if (faltaAbertura0700) {
        barraStatusTurno = criarEl(
          "div",
          { className: "alerta-essenciais-barra", attrs: { role: "alert" } },
          [
            criarEl("strong", { text: "Falta definir a Abertura 07:00:" }),
            criarEl("span", {
              text: " escolha um Prevenção Nível 2 ou Gestor para a troca dos vigilantes.",
            }),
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
          barraAbertura0700,
          listaPostosEl,
          acordeaoLivres,
        ]),
      );
    }

    // Bloco de Auditorias e Missões do dia (janela padrão 13:00 às 15:00)
    if (!resultado.ehLojaFechadaConfirmada) {
      const missoesLista = Array.isArray(resultado.missoesDia) ? resultado.missoesDia : [];
      const catalogoMissoes = Array.isArray(dadosLocais.configuracoes?.missoes)
        ? dadosLocais.configuracoes.missoes
        : [];
      const btnNovaMissao = criarEl(
        "button",
        {
          className: "btn btn-secundario btn-compacto",
          attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
        },
        [criarIconeLucide("plus", { tamanho: 13 }), criarEl("span", { text: "Nova missão" })],
      );
      btnNovaMissao.addEventListener("click", () => {
        onAtualizarEstadoDia({
          modalPosto: null,
          modalQrf: null,
          modalAusenciaAberto: false,
          confirmacao: null,
          modalMissao: {
            id: null,
            modoNome: catalogoMissoes.length > 0 ? "catalogo" : "nova",
            nomeCatalogo: catalogoMissoes[0] || "",
            nomeDigitado: "",
            horario: HORARIO_MISSAO_PADRAO,
            colaboradorIds: [],
            coberturas: {},
            obs: "",
            erro: null,
          },
        });
      });

      const corpoMissoes =
        missoesLista.length > 0
          ? criarEl(
              "ul",
              { className: "lista-missoes-dia" },
              missoesLista.map((mis) => {
                const btnEditarMis = criarEl("button", {
                  className: "btn-link-micro",
                  text: "Editar",
                  attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
                });
                btnEditarMis.addEventListener("click", () => {
                  const estaNoCatalogo = catalogoMissoes.some(
                    (c) => c.toLowerCase() === mis.nome.toLowerCase(),
                  );
                  const nomeCatMatch = estaNoCatalogo
                    ? catalogoMissoes.find((c) => c.toLowerCase() === mis.nome.toLowerCase())
                    : "";
                  const cobMapa = {};
                  for (const p of mis.participantes) {
                    if (p.coberturaId) cobMapa[p.colaboradorId] = p.coberturaId;
                  }
                  onAtualizarEstadoDia({
                    modalPosto: null,
                    modalQrf: null,
                    modalAusenciaAberto: false,
                    confirmacao: null,
                    modalMissao: {
                      id: mis.id,
                      modoNome: estaNoCatalogo ? "catalogo" : "nova",
                      nomeCatalogo: nomeCatMatch || catalogoMissoes[0] || "",
                      nomeDigitado: estaNoCatalogo ? "" : mis.nome,
                      horario: mis.horario || HORARIO_MISSAO_PADRAO,
                      colaboradorIds: mis.participantes.map((p) => p.colaboradorId),
                      coberturas: cobMapa,
                      obs: mis.obs || "",
                      erro: null,
                    },
                  });
                });

                const btnRemMis = criarEl(
                  "button",
                  {
                    className: "posto-ocupante-remover",
                    attrs: {
                      type: "button",
                      title: `Remover missão ${mis.nome}`,
                      "aria-label": `Remover missão ${mis.nome}`,
                      disabled: dadosBloqueados ? "" : undefined,
                    },
                  },
                  [criarIconeLucide("x", { tamanho: 14 })],
                );
                btnRemMis.addEventListener("click", () => {
                  onAtualizarEstadoDia({
                    modalPosto: null,
                    modalQrf: null,
                    modalMissao: null,
                    modalAusenciaAberto: false,
                    confirmacao: {
                      tipo: "remover_missao",
                      dataISO,
                      missaoId: mis.id,
                      titulo: "Remover missão do dia",
                      mensagem: `Deseja remover a missão "${mis.nome}" desta data?`,
                      textoBotao: "Sim, remover",
                    },
                  });
                });

                return criarEl("li", { className: "missao-dia-card" }, [
                  criarEl("div", { className: "missao-dia-topo" }, [
                    criarEl("div", { className: "missao-dia-titulo-wrap" }, [
                      criarEl("strong", { className: "missao-dia-nome", text: mis.nome }),
                      criarEl("span", {
                        className: "tag-horario-dia",
                        text: mis.horario || HORARIO_MISSAO_PADRAO,
                      }),
                    ]),
                    criarEl("div", { className: "posto-ocupante-controles" }, [
                      btnEditarMis,
                      btnRemMis,
                    ]),
                  ]),
                  criarEl(
                    "ul",
                    { className: "missao-dia-participantes" },
                    mis.participantes.map((part) => {
                      const infoOrigem = part.postoOrigem
                        ? `${part.postoOrigem}${part.turnoOrigem ? ` · ${ROTULOS_TURNO[part.turnoOrigem]}` : ""}`
                        : "Sem posto";
                      let badgeCob = null;
                      if (part.coberturaColaborador && part.postoOrigem) {
                        badgeCob = criarEl("span", {
                          className: "tag-cobertura-ok",
                          text: `Cobre ${part.postoOrigem}: ${encurtarNomeColaborador(part.coberturaColaborador.nome)}`,
                        });
                      } else if (part.precisaCobertura) {
                        badgeCob = criarEl("span", {
                          className: "tag-essencial-falta",
                          text: `Cobertura pendente (${part.postoOrigem})`,
                        });
                      }
                      return criarEl("li", { className: "missao-dia-part-linha" }, [
                        criarEl("div", { className: "missao-dia-part-pessoa" }, [
                          criarEl("strong", { text: encurtarNomeColaborador(part.colaborador.nome) }),
                          criarEl("span", { className: "pessoa-meta-texto", text: infoOrigem }),
                        ]),
                        badgeCob,
                      ]);
                    }),
                  ),
                  mis.obs ? criarEl("p", { className: "ausente-obs", text: mis.obs }) : null,
                ]);
              }),
            )
          : criarEl("p", {
              className: "campo-ajuda",
              text: "Nenhuma missão ou auditoria agendada para este dia.",
            });

      filhosDisponiveis.push(
        criarEl("div", { className: "bloco-turno bloco-missoes-dia" }, [
          criarEl("div", { className: "bloco-turno-cabecalho" }, [
            criarEl("h3", {
              className: "bloco-turno-titulo",
              text:
                missoesLista.length > 0
                  ? `Auditorias e Missões · ${missoesLista.length}`
                  : "Auditorias e Missões",
            }),
            criarEl("div", { className: "bloco-turno-acoes" }, [
              criarEl("span", { className: "bloco-turno-horario", text: "Padrão 13:00 às 15:00" }),
              btnNovaMissao,
            ]),
          ]),
          corpoMissoes,
        ]),
      );
    }

    // Lista única de TODOS os disponíveis ainda sem posto hoje (de qualquer horário padrão)
    if (disponiveisSemPostoVisiveis.length > 0) {
      filhosDisponiveis.push(
        criarEl("div", { className: "sem-posto-bloco" }, [
          criarEl("h4", {
            className: "titulo-subsecao",
            text: `Disponíveis sem posto (${disponiveisSemPostoVisiveis.length})`,
          }),
          criarEl(
            "ul",
            { className: "sem-posto-lista" },
            disponiveisSemPostoVisiveis.map((item) => {
              const extras = [];
              if (item.turnoSugerido) {
                extras.push(ROTULOS_TURNO[item.turnoSugerido] || item.turnoSugerido);
              }
              return criarEl("li", { className: "sem-posto-item" }, [
                criarEl("strong", {
                  className: "alocacao-nome",
                  text: encurtarNomeColaborador(item.colaborador.nome),
                }),
                criarMetaPessoaLimpa(item.colaborador, item, {
                  incluirHabCftv: false,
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

  // Painel QRF do dia (horários de refeitório de todos os alocados, em ordem cronológica)
  const gruposQrf = agruparQrfDoDia(
    filtradoPorCargo.disponiveisFiltrados,
    resultado.ehDiaEspecial,
  );
  const totalAlocadosQrf = gruposQrf.reduce((acc, g) => acc + g.itens.length, 0);

  const filhosQrf = [
    criarEl("div", { className: "ausentes-cabecalho" }, [
      criarEl("h2", {
        className: "titulo-secao",
        text: `QRF do dia (${totalAlocadosQrf})`,
      }),
      criarEl("span", {
        className: "dsr-grupos-texto",
        text: resultado.ehDiaEspecial
          ? "Duração padrão: 1h10 (domingo/feriado)"
          : "Duração padrão: 1h30 (segunda a sábado)",
      }),
    ]),
  ];

  if (gruposQrf.length === 0) {
    filhosQrf.push(
      criarEl("p", {
        className: "texto-suave",
        text: "Aloque colaboradores na escala para acompanhar aqui os horários de QRF do dia.",
      }),
    );
  } else {
    for (const grupoQrf of gruposQrf) {
      filhosQrf.push(
        criarEl("div", { className: "qrf-grupo" }, [
          criarEl("h3", {
            className: "qrf-grupo-titulo",
            text: `${grupoQrf.horario} (${grupoQrf.itens.length})`,
          }),
          criarEl(
            "ul",
            { className: "lista-ausentes" },
            grupoQrf.itens.map(({ item, qrf }) => {
              const colab = item.colaborador;
              const turnoNome = ROTULOS_TURNO[item.turnoAlocadoDia] || "";
              const btnAlterarQrf = criarEl("button", {
                className: "btn-qrf-micro",
                text: "Alterar",
                attrs: {
                  type: "button",
                  disabled: dadosBloqueados ? "" : undefined,
                },
              });
              btnAlterarQrf.addEventListener("click", () => {
                onAtualizarEstadoDia({
                  modalPosto: null,
                  modalAusenciaAberto: false,
                  confirmacao: null,
                  modalQrf: {
                    colaboradorId: colab.id,
                    saida: separarIntervaloTexto(item.intervaloDia || qrf.horario).inicio,
                    erro: null,
                  },
                });
              });

              return criarEl("li", { className: "qrf-item" }, [
                criarEl("div", { className: "ausente-esquerda" }, [
                  criarEl("strong", {
                    className: "alocacao-nome",
                    text: encurtarNomeColaborador(colab.nome),
                  }),
                  criarEl("span", {
                    className: "pessoa-meta-texto",
                    text: [item.postoAlocadoDia, turnoNome].filter(Boolean).join(" · "),
                  }),
                ]),
                criarEl("div", { className: "qrf-item-acoes" }, [
                  qrf.atipico
                    ? criarEl("span", { className: "tag-intervalo-atipico", text: "Atípico" })
                    : null,
                  btnAlterarQrf,
                ]),
              ]);
            }),
          ),
        ]),
      );
    }
  }

  colunaLateral.append(criarEl("section", { className: "painel" }, filhosQrf));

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

  const feedbackCopiaEl = criarEl("div", {
    className: "feedback-copia-local oculto",
    attrs: { role: "status", "aria-live": "polite" },
  });

  let timerFeedbackCopia = null;
  const mostrarFeedbackCopiaLocal = (ok, textoMsg) => {
    if (timerFeedbackCopia) clearTimeout(timerFeedbackCopia);
    feedbackCopiaEl.textContent = textoMsg;
    feedbackCopiaEl.className = ok
      ? "feedback-inline sucesso feedback-copia-local"
      : "feedback-inline aviso feedback-copia-local";
    if (ok) {
      btnCopiar.classList.add("btn-copiado");
      btnCopiar.textContent = "✓ Escala copiada!";
    }
    timerFeedbackCopia = setTimeout(() => {
      btnCopiar.classList.remove("btn-copiado");
      btnCopiar.textContent = "Copiar escala do dia (WhatsApp)";
      feedbackCopiaEl.className = "feedback-copia-local oculto";
      feedbackCopiaEl.textContent = "";
    }, 3500);
  };

  const btnCopiar = criarEl("button", {
    className: "btn btn-primario btn-bloco",
    text: "Copiar escala do dia (WhatsApp)",
    attrs: { type: "button" },
  });
  btnCopiar.addEventListener("click", async () => {
    let resultadoAtual = resultado;
    const obsAlterada =
      !dadosBloqueados &&
      textareaObsGeral.value.trim() !== (resultado.observacaoGeral || "").trim();
    if (obsAlterada) {
      resultadoAtual = {
        ...resultado,
        observacaoGeral: textareaObsGeral.value.trim(),
      };
    }

    const textoFinal = gerarTextoWhatsApp(resultadoAtual);
    const res = await copiarTextoParaAreaTransferencia(textoFinal);

    if (res.ok) {
      estadoDia.copiaFeedback = {
        dataISO,
        ok: true,
        texto: `Escala de ${formatarDataBR(dataISO)} copiada! Agora é só colar no WhatsApp.`,
        expiraEm: Date.now() + 3500,
      };
    } else {
      estadoDia.copiaFeedback = {
        dataISO,
        ok: false,
        texto:
          "Não foi possível copiar automaticamente neste navegador. Abra a prévia abaixo para copiar o texto.",
        expiraEm: Date.now() + 5000,
      };
    }

    if (obsAlterada) {
      onSalvarObservacaoDia({
        dataISO,
        observacaoGeral: textareaObsGeral.value,
      });
    } else {
      mostrarFeedbackCopiaLocal(estadoDia.copiaFeedback.ok, estadoDia.copiaFeedback.texto);
    }
  });

  if (
    estadoDia.copiaFeedback &&
    estadoDia.copiaFeedback.dataISO === dataISO &&
    estadoDia.copiaFeedback.expiraEm > Date.now()
  ) {
    mostrarFeedbackCopiaLocal(estadoDia.copiaFeedback.ok, estadoDia.copiaFeedback.texto);
  }

  const acoesExportacao = [btnCopiar];
  if (resultado.temAjusteManual && !dadosBloqueados) {
    const btnLimparDia = criarEl("button", {
      className: "btn btn-secundario",
      text: "Limpar escala do dia",
      attrs: { type: "button" },
    });
    btnLimparDia.addEventListener("click", () => {
      onAtualizarEstadoDia({
        modalPosto: null,
        modalQrf: null,
        modalMissao: null,
        modalAusenciaAberto: false,
        confirmacao: {
          tipo: "limpar_dia",
          dataISO,
          titulo: "Limpar escala do dia",
          mensagem: `Tem certeza que deseja limpar toda a escala de ${formatarDataBR(dataISO)}? Todas as alocações de postos, missões, horários de QRF e observações deste dia serão apagados.`,
          textoBotao: "Sim, limpar escala",
        },
      });
    });
    acoesExportacao.push(btnLimparDia);
  }

  const painelWhatsApp = criarEl("section", { className: "painel" }, [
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
    feedbackCopiaEl,
    criarEl("details", { className: "acordeao-legal" }, [
      criarEl("summary", {
        className: "acordeao-titulo",
        text: "Ver prévia do texto",
      }),
      criarEl("pre", { className: "previa-whatsapp", text: textoWhatsApp }),
    ]),
  ]);

  const colunaPrincipal = criarEl("div", { className: "dia-coluna-principal" }, [
    painelDisponiveis,
    painelWhatsApp,
  ]);

  container.append(
    criarEl("div", { className: "dia-grade-principal" }, [colunaPrincipal, colunaLateral]),
  );

  if (modalEl) {
    if (estadoDia.confirmacao) {
      renderModalConfirmacaoDia(modalEl, contexto, fecharModalConfirmacao);
    } else if (estadoDia.modalPosto) {
      renderModalAlocacaoPosto(
        modalEl,
        { ...contexto, dataISO },
        resultado,
        fecharModalPosto,
      );
    } else if (estadoDia.modalQrf) {
      renderModalQrfColaborador(
        modalEl,
        { ...contexto, dataISO },
        resultado,
        fecharModalQrf,
      );
    } else if (estadoDia.modalMissao) {
      renderModalMissaoDia(
        modalEl,
        { ...contexto, dataISO },
        resultado,
        fecharModalMissao,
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
            confirmandoRemocaoAusenciaKey: estadoDia.confirmandoRemocaoAusenciaKey || null,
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
            if (Object.prototype.hasOwnProperty.call(parcial, "confirmandoRemocaoAusenciaKey")) {
              novo.confirmandoRemocaoAusenciaKey = parcial.confirmandoRemocaoAusenciaKey;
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
