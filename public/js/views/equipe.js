/**
 * Tela de Equipe redesenhada com foco em clareza para gestores:
 * cabeçalho limpo, linhas com apenas 2 ações (Ausências e Editar) e modais
 * centralizados com controles totalmente estilizados.
 */

import { somarDias } from "../motor.js";
import {
  TURNOS_VALIDOS,
  ehPostoPreferencialColaborador,
  obterOrdemPosto,
  obterProficienciaColaborador,
} from "../disponibilidade.js";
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
  capitalizarNomeColaborador,
  criarDropdownCorporativo,
  criarEl,
  criarIconeLucide,
  criarSeletorDataEstilizado,
  criarSeletorMesEstilizado,
  ehCargoGestao,
  encurtarNomeColaborador,
  formatarDataBR,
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

function criarOpcoesPostosEquipe(valorAtual, postosCadastrados) {
  const opcoes = [{ valor: "", rotulo: "Sem posto definido" }];
  const lista = [...postosCadastrados];
  if (valorAtual && !lista.some((p) => p.toLowerCase() === valorAtual.toLowerCase())) {
    lista.unshift(valorAtual);
  }
  for (const posto of lista) {
    opcoes.push({ valor: posto, rotulo: posto });
  }
  return opcoes;
}

export function listarPostosOperacionaisOrdenados(postosCadastrados) {
  return (postosCadastrados || [])
    .filter((p) => {
      const norm = String(p || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
      return norm && norm !== "gestao";
    })
    .sort((a, b) => {
      const rA = obterOrdemPosto(a);
      const rB = obterOrdemPosto(b);
      if (rA !== rB) return rA - rB;
      return a.localeCompare(b, "pt-BR", { sensitivity: "base" });
    });
}

/**
 * Resume o nível de proficiência de um colaborador em todos os postos operacionais,
 * facilitando identificar lacunas de treinamento (Treino, Não sabe ou Sem avaliação).
 */
export function resumirProficienciaColaborador(colaborador, postosOperacionais) {
  const detalhes = [];
  let preferenciais = 0;
  let domina = 0;
  let treinamento = 0;
  let naoApto = 0;
  let semAvaliacao = 0;

  for (const posto of postosOperacionais || []) {
    const nivel = obterProficienciaColaborador(colaborador, posto);
    const preferencial = ehPostoPreferencialColaborador(colaborador, posto);
    if (preferencial) preferenciais += 1;
    if (nivel === "domina") domina += 1;
    else if (nivel === "treinamento") treinamento += 1;
    else if (nivel === "nao_apto") naoApto += 1;
    else semAvaliacao += 1;
    detalhes.push({ posto, nivel, preferencial });
  }

  const totalPostos = detalhes.length;
  const lacunas = treinamento + naoApto + semAvaliacao;

  return {
    totalPostos,
    preferenciais,
    domina,
    treinamento,
    naoApto,
    semAvaliacao,
    lacunas,
    completo: totalPostos > 0 && lacunas === 0,
    detalhes,
  };
}

function escaparCelulaCsv(valor) {
  let texto = String(valor === undefined || valor === null ? "" : valor);
  if (/^[=+\-@\t\r]/.test(texto)) {
    texto = `'${texto}`;
  }
  if (/[;"\n\r]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

/**
 * Gera planilha CSV compatível com Microsoft Excel PT-BR (UTF-8 com BOM e separador ";")
 * contendo a matriz completa Colaboradores x Postos + resumo de lacunas e totais de cobertura.
 */
export function gerarCsvMatrizProficiencia(
  colaboradores,
  postosOperacionais,
  gruposPorId = new Map(),
) {
  const postos = Array.isArray(postosOperacionais) ? postosOperacionais : [];
  const lista = Array.isArray(colaboradores) ? colaboradores : [];

  const cabecalho = [
    "Colaborador",
    "Cargo",
    "Grupo",
    "Turno padrão",
    ...postos,
    "Domina",
    "Em treinamento",
    "Não sabe",
    "Sem avaliação",
    "Preferenciais",
  ];

  const linhas = [cabecalho.map(escaparCelulaCsv).join(";")];
  const totaisDominaPorPosto = postos.map(() => 0);
  let somaDomina = 0;
  let somaTreino = 0;
  let somaNaoSabe = 0;
  let somaSemAval = 0;
  let somaPref = 0;

  for (const colab of lista) {
    const resumo = resumirProficienciaColaborador(colab, postos);
    const grupo = gruposPorId instanceof Map ? gruposPorId.get(colab.grupoId) : null;
    const celulasPostos = resumo.detalhes.map((det, idx) => {
      if (det.nivel === "domina") {
        totaisDominaPorPosto[idx] += 1;
        return det.preferencial ? "Domina (Preferencial)" : "Domina";
      }
      if (det.nivel === "treinamento") return "Em treinamento";
      if (det.nivel === "nao_apto") return "Não sabe";
      return "Sem avaliação";
    });

    somaDomina += resumo.domina;
    somaTreino += resumo.treinamento;
    somaNaoSabe += resumo.naoApto;
    somaSemAval += resumo.semAvaliacao;
    somaPref += resumo.preferenciais;

    const linha = [
      encurtarNomeColaborador(colab.nome),
      obterRotuloCargo(colab.cargo, { curto: true }) || "",
      grupo ? grupo.nome : "",
      colab.turnoPadrao ? ROTULOS_TURNO[colab.turnoPadrao] || "" : "",
      ...celulasPostos,
      resumo.domina,
      resumo.treinamento,
      resumo.naoApto,
      resumo.semAvaliacao,
      resumo.preferenciais,
    ];
    linhas.push(linha.map(escaparCelulaCsv).join(";"));
  }

  const linhaTotais = [
    "TOTAL (DOMINA)",
    "",
    "",
    "",
    ...totaisDominaPorPosto,
    somaDomina,
    somaTreino,
    somaNaoSabe,
    somaSemAval,
    somaPref,
  ];
  linhas.push(linhaTotais.map(escaparCelulaCsv).join(";"));

  return `\uFEFF${linhas.join("\r\n")}`;
}

function abreviarRotuloPostoMatriz(posto) {
  const norm = String(posto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  if (norm === "movel geral") return "Móv. Geral";
  if (norm.startsWith("movel 1")) return "Móv. 1";
  if (norm.startsWith("movel 2")) return "Móv. 2";
  if (norm.startsWith("movel 3")) return "Móv. 3";
  if (norm.includes("self") && norm.includes("checkout")) return "Self";
  return posto;
}

function proximoNivelCicloMatriz(nivelAtual) {
  if (!nivelAtual) return "domina";
  if (nivelAtual === "domina") return "treinamento";
  if (nivelAtual === "treinamento") return "nao_apto";
  return "";
}

function criarControleProficienciaPills(
  nivelAtual,
  { preferencial = false, disabled = false, onAlterar, onAlternarPreferencial = null },
) {
  const opcoes = [
    { id: "domina", rotulo: "Domina", classe: "domina" },
    { id: "treinamento", rotulo: "Treino", classe: "treino" },
    { id: "nao_apto", rotulo: "Não sabe", classe: "nao-apto" },
  ];

  const botoes = [];
  if (typeof onAlternarPreferencial === "function") {
    const btnPref = criarEl(
      "button",
      {
        className: preferencial ? "prof-star-btn ativo" : "prof-star-btn",
        attrs: {
          type: "button",
          title: preferencial ? "Posto preferencial (clique para remover)" : "Marcar como posto preferencial",
          "aria-label": preferencial ? "Remover posto preferencial" : "Marcar como posto preferencial",
          "aria-pressed": preferencial ? "true" : "false",
          disabled: disabled ? "" : undefined,
        },
      },
      [criarIconeLucide("star", { tamanho: 15, preenchido: preferencial })],
    );
    btnPref.addEventListener("click", () => onAlternarPreferencial());
    botoes.push(btnPref);
  }

  for (const op of opcoes) {
    const ativo = nivelAtual === op.id;
    const btn = criarEl("button", {
      className: ativo ? `prof-pill-btn ${op.classe} ativo` : `prof-pill-btn ${op.classe}`,
      text: op.rotulo,
      attrs: {
        type: "button",
        "aria-pressed": ativo ? "true" : "false",
        disabled: disabled ? "" : undefined,
      },
    });
    btn.addEventListener("click", () => {
      // Clicar no nível já ativo limpa de volta para não avaliado
      onAlterar(ativo ? "" : op.id);
    });
    botoes.push(btn);
  }

  return criarEl(
    "div",
    { className: "prof-pills-grupo", attrs: { role: "group", "aria-label": "Nível de proficiência" } },
    botoes,
  );
}

const ORDEM_CARGOS_EQUIPE = Object.freeze([
  { id: "gerente", titulo: "Gerente" },
  { id: "supervisor", titulo: "Supervisor" },
  { id: "encarregado", titulo: "Encarregado" },
  { id: "auxiliar_2", titulo: "Prevenção Nível 2" },
  { id: "auxiliar_1", titulo: "Prevenção Nível 1" },
  { id: "", titulo: "Sem cargo informado" },
]);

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
      value: colabEditando ? capitalizarNomeColaborador(colabEditando.nome) : "",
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

  const criarOpcaoGrupo = (g) => {
    const ate = obterVigenciaGrupo(g);
    const rotulo = ate ? `Grupo ${g.nome} (até ${formatarDataBR(ate)})` : `Grupo ${g.nome}`;
    return { valor: g.id, rotulo };
  };

  const montarOpcoesGrupos = (cargoId, grupoPreferido) => {
    const permitidos = filtrarGruposPorCargo(grupos, cargoId);
    const selId = permitidos.some((g) => g.id === grupoPreferido)
      ? grupoPreferido
      : permitidos[0]?.id || "d1";
    let opcoes;
    if (!cargoId) {
      const op = grupos.filter((g) => (g.perfil || "operacao") === "operacao");
      const gest = grupos.filter((g) => g.perfil === "gestao");
      opcoes = [
        ...op.map((g) => ({ ...criarOpcaoGrupo(g), grupo: "Operação" })),
        ...gest.map((g) => ({ ...criarOpcaoGrupo(g), grupo: "Gestão" })),
      ];
    } else {
      opcoes = permitidos.map((g) => criarOpcaoGrupo(g));
    }
    return { opcoes, selId };
  };

  const gruposIniciais = montarOpcoesGrupos(
    cargoInicial,
    colabEditando ? colabEditando.grupoId : "d1",
  );

  const dropGrupo = criarDropdownCorporativo({
    id: "modal-colab-grupo",
    ariaLabel: "Grupo",
    larguraTotal: true,
    disabled: dadosBloqueados,
    opcoes: gruposIniciais.opcoes,
    value: gruposIniciais.selId,
  });

  const turnoInicial = colabEditando ? colabEditando.turnoPadrao || "" : "";
  const dropTurno = criarDropdownCorporativo({
    id: "modal-colab-turno",
    ariaLabel: "Turno padrão",
    larguraTotal: true,
    disabled: dadosBloqueados,
    value: turnoInicial,
    opcoes: [
      { valor: "", rotulo: "Não selecionado" },
      { valor: "abertura", rotulo: "Abertura (07:45 às 17:40)" },
      { valor: "intermedio", rotulo: "Intermédio (09:00 às 19:00)" },
      { valor: "fechamento", rotulo: "Fechamento (11:00 às 20:54)" },
    ],
  });

  const opcoesPosto = criarOpcoesPostosEquipe(
    colabEditando ? colabEditando.postoPadrao || "" : "",
    postosCadastrados,
  );
  const dropPosto = criarDropdownCorporativo({
    id: "modal-colab-posto",
    ariaLabel: "Posto mensal",
    larguraTotal: true,
    disabled: dadosBloqueados,
    opcoes: opcoesPosto,
    value: colabEditando ? colabEditando.postoPadrao || "" : "",
  });

  const dropCargo = criarDropdownCorporativo({
    id: "modal-colab-cargo",
    ariaLabel: "Cargo",
    larguraTotal: true,
    disabled: dadosBloqueados,
    value: cargoInicial,
    opcoes: [
      { valor: "", rotulo: "Não informado" },
      ...CARGOS_PP.map((c) => ({ valor: c.id, rotulo: c.nome })),
    ],
    onChange: (novoCargo) => {
      const next = montarOpcoesGrupos(novoCargo, dropGrupo.value);
      dropGrupo.setOpcoes(next.opcoes, next.selId);
      const ehGestao = ehCargoGestao(novoCargo);
      const temOpcaoGestao = opcoesPosto.some((opt) => opt.valor === "Gestão");
      if (ehGestao && !dropPosto.value && temOpcaoGestao) {
        dropPosto.setValue("Gestão");
      } else if (!ehGestao && dropPosto.value === "Gestão") {
        dropPosto.setValue("");
      }
    },
  });

  const postosOperacionais = listarPostosOperacionaisOrdenados(postosCadastrados);
  const profRascunho = {};
  const prefRascunho = new Set();
  for (const p of postosOperacionais) {
    const nivel = colabEditando ? obterProficienciaColaborador(colabEditando, p) : "";
    if (nivel) profRascunho[p] = nivel;
    if (colabEditando && ehPostoPreferencialColaborador(colabEditando, p)) {
      prefRascunho.add(p);
    }
  }

  const checkCftv = criarEl("input", {
    attrs: {
      id: "modal-colab-cftv",
      type: "checkbox",
      checked: profRascunho.CFTV === "domina" || (colabEditando && colabEditando.habilitadoCftv)
        ? ""
        : undefined,
      disabled: dadosBloqueados ? "" : undefined,
    },
  });

  const resumoProfTitulo = criarEl("span");
  const listaProfModal = criarEl("div", { className: "prof-modal-lista" });

  const renderizarLinhasProfModal = () => {
    const qtdAvaliados = Object.values(profRascunho).filter(Boolean).length;
    const qtdPrefs = prefRascunho.size;
    const partesTitulo = [];
    if (qtdPrefs > 0) partesTitulo.push(`${qtdPrefs} pref.`);
    if (qtdAvaliados > 0) partesTitulo.push(`${qtdAvaliados}/${postosOperacionais.length}`);
    resumoProfTitulo.textContent =
      partesTitulo.length > 0
        ? `Proficiência e preferências (${partesTitulo.join(" · ")})`
        : "Proficiência e preferências (opcional)";

    listaProfModal.replaceChildren(
      ...postosOperacionais.map((posto) => {
        const nivelAtual = profRascunho[posto] || "";
        const ehPref = prefRascunho.has(posto);
        return criarEl("div", { className: "prof-modal-linha" }, [
          criarEl("span", { className: "prof-modal-posto", text: posto }),
          criarControleProficienciaPills(nivelAtual, {
            preferencial: ehPref,
            disabled: dadosBloqueados,
            onAlternarPreferencial: () => {
              if (prefRascunho.has(posto)) {
                prefRascunho.delete(posto);
              } else {
                prefRascunho.add(posto);
                profRascunho[posto] = "domina";
                if (posto.trim().toLowerCase() === "cftv") checkCftv.checked = true;
              }
              renderizarLinhasProfModal();
            },
            onAlterar: (novoNivel) => {
              if (novoNivel) profRascunho[posto] = novoNivel;
              else delete profRascunho[posto];
              if (novoNivel !== "domina") prefRascunho.delete(posto);
              if (posto.trim().toLowerCase() === "cftv") {
                checkCftv.checked = novoNivel === "domina";
              }
              renderizarLinhasProfModal();
            },
          }),
        ]);
      }),
    );
  };

  checkCftv.addEventListener("change", () => {
    if (checkCftv.checked) {
      profRascunho.CFTV = "domina";
    } else if (profRascunho.CFTV === "domina") {
      delete profRascunho.CFTV;
      prefRascunho.delete("CFTV");
    }
    renderizarLinhasProfModal();
  });

  renderizarLinhasProfModal();

  const btnMarcarTodosDomina = criarEl("button", {
    className: "btn-link-micro",
    text: "Marcar todos operacionais (exceto CFTV e Self Checkout) como Domina",
    attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
  });
  btnMarcarTodosDomina.addEventListener("click", () => {
    for (const p of postosOperacionais) {
      const norm = p
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLowerCase();
      if (norm === "cftv" || norm === "self checkout" || norm === "selfcheckout") continue;
      profRascunho[p] = "domina";
    }
    renderizarLinhasProfModal();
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
        dropCargo.wrap,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Grupo", attrs: { for: "modal-colab-grupo" } }),
        dropGrupo.wrap,
      ]),
    ]),
    criarEl("div", { className: "grade-duas-colunas" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Turno padrão",
          attrs: { for: "modal-colab-turno" },
        }),
        dropTurno.wrap,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Posto mensal (opcional)",
          attrs: { for: "modal-colab-posto" },
        }),
        dropPosto.wrap,
      ]),
    ]),
    criarEl("div", { className: "campo-grupo" }, [
      criarEl("label", { className: "check-linha" }, [
        checkCftv,
        criarEl("span", { text: "Habilitado para CFTV (Domina CFTV)" }),
      ]),
      criarEl("span", {
        className: "campo-ajuda",
        text: "Normalmente Prevenção Nível 2 (outros cargos continuam permitidos em exceção).",
      }),
    ]),
    criarEl("details", { className: "acordeao-legal" }, [
      criarEl("summary", { className: "acordeao-titulo" }, [resumoProfTitulo]),
      criarEl("div", { className: "formulario bloco-espacado" }, [
        criarEl("p", {
          className: "campo-ajuda",
          text: "Toque em Domina, Treino ou Não sabe para orientar as sugestões da Escala do Dia. Toque novamente no botão ativo para limpar.",
        }),
        criarEl("div", { className: "acoes-linha" }, [btnMarcarTodosDomina]),
        listaProfModal,
      ]),
    ]),
  ]);

  form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (dadosBloqueados) return;
    const payload = {
      nome: inputNome.value,
      matricula: inputMatricula.value,
      cargo: dropCargo.value,
      grupoId: dropGrupo.value,
      turnoPadrao: dropTurno.value,
      postoPadrao: dropPosto.value,
      habilitadoCftv: checkCftv.checked,
      proficienciaPostos: { ...profRascunho },
      postosPreferenciais: Array.from(prefRascunho),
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

    const dropTurnoMes = criarDropdownCorporativo({
      id: "modal-mensal-turno",
      ariaLabel: "Turno no mês",
      compacto: true,
      larguraTotal: true,
      disabled: dadosBloqueados,
      value: regMes.turno || "",
      opcoes: [
        { valor: "", rotulo: "Usar padrão" },
        ...TURNOS_VALIDOS.map((tId) => ({ valor: tId, rotulo: ROTULOS_TURNO[tId] })),
      ],
    });

    const dropPostoMes = criarDropdownCorporativo({
      id: "modal-mensal-posto",
      ariaLabel: "Posto no mês",
      compacto: true,
      larguraTotal: true,
      disabled: dadosBloqueados,
      value: regMes.posto || "",
      opcoes: criarOpcoesPostosEquipe(regMes.posto || "", postosCadastrados),
    });

    const btnSalvarMes = criarEl("button", {
      className: "btn btn-secundario btn-compacto",
      text: "Aplicar neste mês",
      attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
    });
    btnSalvarMes.addEventListener("click", () => {
      onSalvarAlocacaoMensal({
        colaboradorId: colabEditando.id,
        mesISO: inputMes.value,
        turno: dropTurnoMes.value,
        posto: dropPostoMes.value,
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
                onAtualizarEstadoEquipe({ confirmandoRemocaoMensalMes: mISO });
              });
              return criarEl("span", { className: "posto-tag" }, [
                criarEl("span", { text: partes.join(" · ") }),
                btnRem,
              ]);
            }),
          )
        : null;

    let confRemMensalEl = null;
    if (
      estadoEquipe.confirmandoRemocaoMensalMes &&
      mesesLista.some(([m]) => m === estadoEquipe.confirmandoRemocaoMensalMes)
    ) {
      const mesAlvo = estadoEquipe.confirmandoRemocaoMensalMes;
      const btnCancM = criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Cancelar",
        attrs: { type: "button" },
      });
      btnCancM.addEventListener("click", () => {
        onAtualizarEstadoEquipe({ confirmandoRemocaoMensalMes: null });
      });
      const btnConfM = criarEl("button", {
        className: "btn btn-perigo btn-compacto",
        text: "Remover",
        attrs: { type: "button" },
      });
      btnConfM.addEventListener("click", () => {
        onAtualizarEstadoEquipe({ confirmandoRemocaoMensalMes: null });
        onRemoverAlocacaoMensal({ colaboradorId: colabEditando.id, mesISO: mesAlvo });
      });
      confRemMensalEl = criarEl("div", { className: "caixa-confirmacao perigo" }, [
        criarEl("p", {
          className: "caixa-confirmacao-texto",
          text: `Remover a definição mensal de ${formatarMesCurto(mesAlvo)}?`,
        }),
        criarEl("div", { className: "acoes-linha" }, [btnCancM, btnConfM]),
      ]);
    }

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
              dropTurnoMes.wrap,
            ]),
            criarEl("div", { className: "campo-grupo" }, [
              criarEl("label", {
                className: "campo-rotulo",
                text: "Posto no mês",
                attrs: { for: "modal-mensal-posto" },
              }),
              dropPostoMes.wrap,
            ]),
          ]),
          criarEl("div", { className: "acoes-linha" }, [btnSalvarMes]),
          tagsMeses,
          confRemMensalEl,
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
   Exportado para reutilização direta também na tela Escala do Dia.
   ========================================================= */
export function renderModalAusencias(modalEl, contexto, gruposPorId, fecharModal) {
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
    const dropColab = criarDropdownCorporativo({
      id: "modal-aus-colab",
      ariaLabel: "Colaborador",
      larguraTotal: true,
      value: colabAlvo.id,
      opcoes: ativosOrdenados.map((c) => ({
        valor: c.id,
        rotulo: `${encurtarNomeColaborador(c.nome)}${c.matricula ? ` (${c.matricula})` : ""}`,
      })),
      onChange: (novoId) => {
        onAtualizarEstadoEquipe({
          modalAusenciaColabId: novoId,
          erroModal: null,
          excecaoForm: { ...exc, conflitoPendente: null, trocaEmEdicao: null },
        });
      },
    });

    corpoFilhos.push(
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Colaborador", attrs: { for: "modal-aus-colab" } }),
        dropColab.wrap,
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
    let dropTipoOutras = null;
    if (abaAus === "outras") {
      dropTipoOutras = criarDropdownCorporativo({
        id: "modal-aus-tipo-outro",
        ariaLabel: "Motivo",
        larguraTotal: true,
        disabled: dadosBloqueados,
        value: tipoEfetivo,
        opcoes: OPCOES_OUTRAS_AUSENCIAS,
        onChange: (novoTipo) => {
          onAtualizarEstadoEquipe({
            excecaoForm: { ...exc, tipo: novoTipo, conflitoPendente: null },
          });
        },
      });
      campoTipoOutras = criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Motivo",
          attrs: { for: "modal-aus-tipo-outro" },
        }),
        dropTipoOutras.wrap,
      ]);
    }

    const dataIniVal = exc.dataInicio || dataHojeISO;
    const dataFimVal = exc.dataFim || dataIniVal;

    const { wrap: wrapInicio, input: inputInicio } = criarSeletorDataEstilizado({
      id: "modal-aus-inicio",
      value: dataIniVal,
      dataHojeISO,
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
      dataHojeISO,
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
      const tipoFinal = dropTipoOutras ? dropTipoOutras.value : tipoEfetivo;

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
      dataHojeISO,
      larguraTotal: true,
      disabled: dadosBloqueados,
      onChange: (v) => onAtualizarEstadoEquipe({ erroModal: null, excecaoForm: { ...exc, trocaDataFolga: v } }),
    });

    const { wrap: wrapTrabalho, input: inputTrabalho } = criarSeletorDataEstilizado({
      id: "modal-troca-trab",
      value: exc.trocaDataTrabalho || "",
      placeholder: "Selecionar dia",
      dataHojeISO,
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

        const chaveAus = `${colabAlvo.id}:${item.dataInicio}:${item.dataFim}`;
        const confirmandoAus = estadoEquipe.confirmandoRemocaoAusenciaKey === chaveAus;
        let acaoRemEl = null;
        if (confirmandoAus) {
          const btnNao = criarEl("button", {
            className: "btn-link-micro",
            text: "Não",
            attrs: { type: "button" },
          });
          btnNao.addEventListener("click", () => {
            onAtualizarEstadoEquipe({ confirmandoRemocaoAusenciaKey: null });
          });
          const btnSim = criarEl("button", {
            className: "btn-link-micro perigo",
            text: "Sim, remover",
            attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
          });
          btnSim.addEventListener("click", () => {
            onAtualizarEstadoEquipe({ confirmandoRemocaoAusenciaKey: null });
            if (ehPeriodo) {
              onRemoverPeriodoExcecoes({ colaboradorId: colabAlvo.id, datas: item.datas });
            } else {
              onRemoverExcecao({ colaboradorId: colabAlvo.id, dataISO: item.dataInicio });
            }
          });
          acaoRemEl = criarEl("div", { className: "confirmacao-inline-mini" }, [btnNao, btnSim]);
        } else {
          const btnRem = criarEl("button", {
            className: "btn-link-micro perigo",
            text: "Remover",
            attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
          });
          btnRem.addEventListener("click", () => {
            onAtualizarEstadoEquipe({ confirmandoRemocaoAusenciaKey: chaveAus });
          });
          acaoRemEl = btnRem;
        }

        return criarEl("li", { className: "excecao-item" }, [
          criarEl("div", { className: "excecao-info" }, [
            criarEl("strong", { className: "excecao-data", text: dataTxt }),
            criarEl("span", { className: "excecao-tipo", text: tipoTxt }),
            item.obs ? criarEl("span", { className: "ausente-obs", text: item.obs }) : null,
          ]),
          acaoRemEl,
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

  const dropModo = criarDropdownCorporativo({
    id: "modal-import-modo",
    ariaLabel: "Modo de importação",
    compacto: true,
    larguraTotal: true,
    disabled: dadosBloqueados,
    value: imp.modo || "mesclar",
    opcoes: [
      { valor: "mesclar", rotulo: "Atualizar existentes e adicionar novos" },
      { valor: "apenas_novos", rotulo: "Apenas adicionar novos" },
    ],
    onChange: (novoModo) => {
      onAtualizarEstadoEquipe({
        importacao: { ...imp, texto: textarea.value, modo: novoModo },
      });
    },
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
      dropModo.wrap,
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
      onImportarListaColaboradores({ itens, modo: dropModo.value });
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

  const subAbaAtiva =
    estadoEquipe.subAba === "ausencias"
      ? "ausencias"
      : estadoEquipe.subAba === "proficiencia"
        ? "proficiencia"
        : "equipe";

  // Calcula lista geral de todas as ausências registradas (ativas/futuras + histórico)
  const colabsPorId = new Map(dadosLocais.colaboradores.map((c) => [c.id, c]));
  const todasAusenciasAgrupadas = [];
  for (const [colabId, mapaExc] of Object.entries(dadosLocais.excecoes || {})) {
    const colab = colabsPorId.get(colabId);
    if (!colab) continue;
    const agrupadas = agruparExcecoesPorPeriodo(listarExcecoesOrdenadas(mapaExc));
    for (const item of agrupadas) {
      todasAusenciasAgrupadas.push({ ...item, colab });
    }
  }
  todasAusenciasAgrupadas.sort((a, b) =>
    a.dataInicio < b.dataInicio ? -1 : a.dataInicio > b.dataInicio ? 1 : 0,
  );
  const ausenciasAtivasFuturas = todasAusenciasAgrupadas.filter((x) => x.dataFim >= dataHojeISO);
  const ausenciasPassadas = todasAusenciasAgrupadas
    .filter((x) => x.dataFim < dataHojeISO)
    .reverse();

  const alternadorSubAba = criarEl(
    "div",
    {
      className: "cal-alternador alternador-tres",
      attrs: { role: "tablist", "aria-label": "Visão da Equipe" },
    },
    [
      { id: "equipe", rotulo: `Colaboradores (${ativos.length})` },
      { id: "proficiencia", rotulo: "Proficiência" },
      { id: "ausencias", rotulo: `Ausências (${ausenciasAtivasFuturas.length})` },
    ].map((op) => {
      const btn = criarEl("button", {
        className: "cal-alternador-btn",
        text: op.rotulo,
        attrs: {
          type: "button",
          role: "tab",
          "aria-selected": subAbaAtiva === op.id ? "true" : "false",
          "aria-pressed": subAbaAtiva === op.id ? "true" : "false",
        },
      });
      btn.addEventListener("click", () => {
        onAtualizarEstadoEquipe({ subAba: op.id, mensagem: null });
      });
      return btn;
    }),
  );

  container.append(
    criarEl("section", { className: "painel" }, [
      criarEl("div", { className: "secao-cabecalho" }, [
        criarEl("div", {}, [
          criarEl("h2", { className: "titulo-secao", text: "Equipe e Ausências" }),
          criarEl("p", {
            className: "campo-ajuda",
            text: `${ativos.length} ativo(s)${inativos.length > 0 ? ` · ${inativos.length} inativo(s)` : ""} · ${ausenciasAtivasFuturas.length} ausência(s) ativa(s)`,
          }),
        ]),
        criarEl("div", { className: "equipe-topo-acoes" }, [
          btnImportar,
          btnRegistrarAusencia,
          btnNovo,
        ]),
      ]),
      alternadorSubAba,
    ]),
  );

  if (subAbaAtiva === "proficiencia") {
    const postosOp = listarPostosOperacionaisOrdenados(postosCadastrados);
    const profModo =
      estadoEquipe.profModo === "colaborador"
        ? "colaborador"
        : estadoEquipe.profModo === "matriz"
          ? "matriz"
          : "posto";

    const ativosOp = ativos
      .filter((c) => {
        const g = gruposPorId.get(c.grupoId) || null;
        return obterPerfilColaborador(c, g) !== "gestao";
      })
      .sort((a, b) =>
        encurtarNomeColaborador(a.nome).localeCompare(
          encurtarNomeColaborador(b.nome),
          "pt-BR",
          { sensitivity: "base" },
        ),
      );

    const alternadorModoProf = criarEl(
      "div",
      {
        className: "cal-alternador alternador-tres prof-modo-alternador",
        attrs: { role: "tablist", "aria-label": "Modo de visualização de proficiência" },
      },
      [
        { id: "posto", rotulo: "Por posto" },
        { id: "colaborador", rotulo: "Por colaborador" },
        { id: "matriz", rotulo: "Matriz" },
      ].map((op) => {
        const ativo = profModo === op.id;
        const btn = criarEl("button", {
          className: "cal-alternador-btn",
          text: op.rotulo,
          attrs: {
            type: "button",
            role: "tab",
            "aria-selected": ativo ? "true" : "false",
            "aria-pressed": ativo ? "true" : "false",
          },
        });
        btn.addEventListener("click", () => {
          onAtualizarEstadoEquipe({
            profModo: op.id,
            profFiltroPostoColab: "todos",
          });
        });
        return btn;
      }),
    );

    if (profModo === "matriz") {
      const resumosPorId = new Map();
      for (const c of ativosOp) {
        resumosPorId.set(c.id, resumirProficienciaColaborador(c, postosOp));
      }

      const filtroMatriz = estadoEquipe.profMatrizFiltro || "todos";
      const ordemMatriz = estadoEquipe.profMatrizOrdem === "lacunas" ? "lacunas" : "nome";

      let qtdComLacunas = 0;
      let qtdN1 = 0;
      let qtdN2 = 0;
      for (const c of ativosOp) {
        if (resumosPorId.get(c.id).lacunas > 0) qtdComLacunas += 1;
        if (c.cargo === "auxiliar_1") qtdN1 += 1;
        else if (c.cargo === "auxiliar_2") qtdN2 += 1;
      }

      const colabsMatriz = ativosOp
        .filter((c) => {
          if (filtroMatriz === "lacunas") return resumosPorId.get(c.id).lacunas > 0;
          if (filtroMatriz === "auxiliar_1") return c.cargo === "auxiliar_1";
          if (filtroMatriz === "auxiliar_2") return c.cargo === "auxiliar_2";
          return true;
        })
        .sort((a, b) => {
          if (ordemMatriz === "lacunas") {
            const rA = resumosPorId.get(a.id);
            const rB = resumosPorId.get(b.id);
            if (rB.lacunas !== rA.lacunas) return rB.lacunas - rA.lacunas;
          }
          return encurtarNomeColaborador(a.nome).localeCompare(
            encurtarNomeColaborador(b.nome),
            "pt-BR",
            { sensitivity: "base" },
          );
        });

      const btnExportarPlanilha = criarEl(
        "button",
        {
          className: "btn btn-secundario btn-compacto",
          attrs: {
            type: "button",
            title: "Baixar planilha CSV compatível com Microsoft Excel",
            disabled: colabsMatriz.length === 0 ? "" : undefined,
          },
        },
        [
          criarIconeLucide("download", { tamanho: 14 }),
          criarEl("span", { text: "Exportar planilha (.csv)" }),
        ],
      );
      btnExportarPlanilha.addEventListener("click", () => {
        const csvConteudo = gerarCsvMatrizProficiencia(colabsMatriz, postosOp, gruposPorId);
        const blob = new Blob([csvConteudo], { type: "text/csv;charset=utf-8;" });
        const urlObj = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = urlObj;
        link.download = `gestor-pp-matriz-proficiencia-${dataHojeISO}.csv`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(urlObj), 1000);
        onAtualizarEstadoEquipe({
          mensagem: `Planilha exportada com ${colabsMatriz.length} colaborador(es) e ${postosOp.length} postos.`,
          tipoMensagem: "sucesso",
        });
      });

      const chipsFiltroMatriz = criarEl(
        "div",
        { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar matriz" } },
        [
          { id: "todos", rotulo: `Todos (${ativosOp.length})` },
          { id: "lacunas", rotulo: `Falta treinar (${qtdComLacunas})` },
          { id: "auxiliar_1", rotulo: `Nível 1 (${qtdN1})` },
          { id: "auxiliar_2", rotulo: `Nível 2 (${qtdN2})` },
        ].map((op) => {
          const ativo = filtroMatriz === op.id;
          const btn = criarEl("button", {
            className: ativo ? "chip-filtro ativo" : "chip-filtro",
            text: op.rotulo,
            attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
          });
          btn.addEventListener("click", () => {
            onAtualizarEstadoEquipe({ profMatrizFiltro: op.id });
          });
          return btn;
        }),
      );

      const btnOrdemMatriz = criarEl("button", {
        className: ordemMatriz === "lacunas" ? "chip-filtro ativo" : "chip-filtro",
        text: ordemMatriz === "lacunas" ? "Ordem: Mais lacunas" : "Ordem: A–Z",
        attrs: {
          type: "button",
          title: "Alternar ordenação entre alfabética e quem mais precisa treinar",
        },
      });
      btnOrdemMatriz.addEventListener("click", () => {
        onAtualizarEstadoEquipe({
          profMatrizOrdem: ordemMatriz === "lacunas" ? "nome" : "lacunas",
        });
      });

      const legendaMatriz = criarEl("div", { className: "prof-matriz-legenda" }, [
        criarEl("span", { className: "prof-matriz-leg-item" }, [
          criarEl("span", { className: "prof-matriz-swatch pref" }, [
            criarIconeLucide("star", { tamanho: 10, preenchido: true }),
          ]),
          criarEl("span", { text: "Preferencial" }),
        ]),
        criarEl("span", { className: "prof-matriz-leg-item" }, [
          criarEl("span", { className: "prof-matriz-swatch domina", text: "✓" }),
          criarEl("span", { text: "Domina" }),
        ]),
        criarEl("span", { className: "prof-matriz-leg-item" }, [
          criarEl("span", { className: "prof-matriz-swatch treino", text: "T" }),
          criarEl("span", { text: "Treino" }),
        ]),
        criarEl("span", { className: "prof-matriz-leg-item" }, [
          criarEl("span", { className: "prof-matriz-swatch nao-apto", text: "✕" }),
          criarEl("span", { text: "Não sabe" }),
        ]),
        criarEl("span", { className: "prof-matriz-leg-item" }, [
          criarEl("span", { className: "prof-matriz-swatch sem-aval", text: "·" }),
          criarEl("span", { text: "Sem avaliação" }),
        ]),
        criarEl("span", {
          className: "campo-ajuda",
          text: "Toque em uma célula para alterar o nível.",
        }),
      ]);

      const totaisDominaPosto = postosOp.map(() => 0);

      let tabelaMatrizEl = null;
      if (colabsMatriz.length > 0 && postosOp.length > 0) {
        const linhasCorpo = colabsMatriz.map((colab) => {
          const resumo = resumosPorId.get(colab.id);
          const g = gruposPorId.get(colab.grupoId);
          const cargoSigla = colab.cargo === "auxiliar_2" ? "N2" : colab.cargo === "auxiliar_1" ? "N1" : "";

          const btnNome = criarEl("button", {
            className: "btn-nome-prof-link prof-matriz-nome-btn",
            text: encurtarNomeColaborador(colab.nome),
            attrs: {
              type: "button",
              title: `Abrir perfil completo de ${encurtarNomeColaborador(colab.nome)}`,
            },
          });
          btnNome.addEventListener("click", () => {
            onAtualizarEstadoEquipe({
              profModo: "colaborador",
              profColabSelecionadoId: colab.id,
              profFiltroPostoColab: "todos",
            });
          });

          const celulas = resumo.detalhes.map((det, idx) => {
            if (det.nivel === "domina") totaisDominaPosto[idx] += 1;

            let cls = "prof-matriz-cel-btn sem-aval";
            let rotuloNivel = "Sem avaliação";
            let conteudo = [criarEl("span", { text: "·" })];

            if (det.nivel === "domina" && det.preferencial) {
              cls = "prof-matriz-cel-btn pref";
              rotuloNivel = "Domina (Preferencial)";
              conteudo = [criarIconeLucide("star", { tamanho: 12, preenchido: true })];
            } else if (det.nivel === "domina") {
              cls = "prof-matriz-cel-btn domina";
              rotuloNivel = "Domina";
              conteudo = [criarEl("span", { text: "✓" })];
            } else if (det.nivel === "treinamento") {
              cls = "prof-matriz-cel-btn treino";
              rotuloNivel = "Em treinamento";
              conteudo = [criarEl("span", { text: "T" })];
            } else if (det.nivel === "nao_apto") {
              cls = "prof-matriz-cel-btn nao-apto";
              rotuloNivel = "Não sabe";
              conteudo = [criarEl("span", { text: "✕" })];
            }

            const btnCel = criarEl(
              "button",
              {
                className: cls,
                attrs: {
                  type: "button",
                  title: `${encurtarNomeColaborador(colab.nome)} · ${det.posto}: ${rotuloNivel} (clique para alterar)`,
                  "aria-label": `${encurtarNomeColaborador(colab.nome)} em ${det.posto}: ${rotuloNivel}`,
                  disabled: dadosBloqueados ? "" : undefined,
                },
              },
              conteudo,
            );
            btnCel.addEventListener("click", () => {
              if (typeof contexto.onSalvarProficienciaPosto === "function") {
                contexto.onSalvarProficienciaPosto({
                  colaboradorId: colab.id,
                  posto: det.posto,
                  nivel: proximoNivelCicloMatriz(det.nivel),
                });
              }
            });

            return criarEl("td", { className: "prof-matriz-td-cel" }, [btnCel]);
          });

          return criarEl("tr", {}, [
            criarEl("th", { className: "prof-matriz-col-nome", attrs: { scope: "row" } }, [
              criarEl("div", { className: "prof-matriz-pessoa-wrap" }, [
                btnNome,
                criarEl("span", {
                  className: "prof-matriz-pessoa-meta",
                  text: [cargoSigla, g ? g.nome : ""].filter(Boolean).join(" · "),
                }),
              ]),
            ]),
            ...celulas,
            criarEl("td", { className: "prof-matriz-td-total" }, [
              criarEl("span", {
                className: resumo.completo ? "prof-pill-mini completo" : "prof-pill-mini domina",
                text: `${resumo.domina}/${resumo.totalPostos}`,
              }),
            ]),
          ]);
        });

        const linhaRodape = criarEl("tr", { className: "prof-matriz-rodape" }, [
          criarEl("th", {
            className: "prof-matriz-col-nome",
            text: "Cobertura (Domina)",
            attrs: { scope: "row" },
          }),
          ...totaisDominaPosto.map((qtd, idx) =>
            criarEl("td", {
              className:
                qtd < 3 ? "prof-matriz-td-cel prof-cobertura-baixa" : "prof-matriz-td-cel",
              text: String(qtd),
              attrs: {
                title: `${postosOp[idx]}: ${qtd} colaborador(es) dominam este posto`,
              },
            }),
          ),
          criarEl("td", {
            className: "prof-matriz-td-total",
            text: `${colabsMatriz.length}`,
            attrs: { title: `${colabsMatriz.length} colaborador(es) exibido(s)` },
          }),
        ]);

        tabelaMatrizEl = criarEl("div", { className: "prof-matriz-scroll" }, [
          criarEl("table", { className: "prof-matriz-tabela" }, [
            criarEl("thead", {}, [
              criarEl("tr", {}, [
                criarEl("th", {
                  className: "prof-matriz-col-nome",
                  text: "Colaborador",
                  attrs: { scope: "col" },
                }),
                ...postosOp.map((p) =>
                  criarEl("th", {
                    className: "prof-matriz-th-posto",
                    text: abreviarRotuloPostoMatriz(p),
                    attrs: { scope: "col", title: p },
                  }),
                ),
                criarEl("th", {
                  className: "prof-matriz-th-total",
                  text: "Domina",
                  attrs: { scope: "col" },
                }),
              ]),
            ]),
            criarEl("tbody", {}, linhasCorpo),
            criarEl("tfoot", {}, [linhaRodape]),
          ]),
        ]);
      } else {
        tabelaMatrizEl = criarEl("p", {
          className: "texto-suave",
          text:
            ativosOp.length === 0
              ? "Nenhum auxiliar ativo cadastrado para montar a matriz."
              : "Nenhum colaborador encontrado neste filtro.",
        });
      }

      container.append(
        criarEl("section", { className: "painel equipe-busca-barra" }, [
          criarEl("div", { className: "prof-modo-barra" }, [
            alternadorModoProf,
            btnExportarPlanilha,
          ]),
          criarEl("div", { className: "prof-modo-barra" }, [
            chipsFiltroMatriz,
            btnOrdemMatriz,
          ]),
        ]),
        criarEl("section", { className: "painel" }, [
          criarEl("div", { className: "equipe-secao-cargo-topo" }, [
            criarEl("h3", {
              className: "equipe-secao-cargo-titulo",
              text: "Matriz de Proficiência",
            }),
            criarEl("span", {
              className: "campo-ajuda",
              text: `${colabsMatriz.length} colaborador(es) × ${postosOp.length} postos`,
            }),
          ]),
          legendaMatriz,
          tabelaMatrizEl,
        ]),
      );
    } else if (profModo === "colaborador") {
      const resumosPorId = new Map();
      for (const c of ativosOp) {
        resumosPorId.set(c.id, resumirProficienciaColaborador(c, postosOp));
      }

      const colabSel = estadoEquipe.profColabSelecionadoId
        ? ativosOp.find((c) => c.id === estadoEquipe.profColabSelecionadoId) || null
        : null;

      if (colabSel) {
        const resumoColab = resumosPorId.get(colabSel.id);
        const idxAtual = ativosOp.findIndex((c) => c.id === colabSel.id);
        const anterior = idxAtual > 0 ? ativosOp[idxAtual - 1] : null;
        const proximo = idxAtual >= 0 && idxAtual < ativosOp.length - 1 ? ativosOp[idxAtual + 1] : null;
        const gColab = gruposPorId.get(colabSel.grupoId) || null;
        const filtroPostoColab = estadoEquipe.profFiltroPostoColab || "todos";

        const btnVoltar = criarEl("button", {
          className: "btn btn-secundario btn-compacto",
          text: "‹ Resumo da equipe",
          attrs: { type: "button" },
        });
        btnVoltar.addEventListener("click", () => {
          onAtualizarEstadoEquipe({
            profColabSelecionadoId: null,
            profFiltroPostoColab: "todos",
          });
        });

        const dropTrocarColab = criarDropdownCorporativo({
          id: "prof-colab-select",
          value: colabSel.id,
          compacto: true,
          ariaLabel: "Escolher colaborador para ver proficiência",
          className: "prof-colab-dropdown",
          opcoes: ativosOp.map((c) => {
            const r = resumosPorId.get(c.id);
            const sufixo = r.lacunas > 0 ? ` (${r.domina}/${r.totalPostos})` : " (Completo)";
            return {
              valor: c.id,
              rotulo: `${encurtarNomeColaborador(c.nome)}${sufixo}`,
            };
          }),
          onChange: (novoId) => {
            onAtualizarEstadoEquipe({
              profColabSelecionadoId: novoId || null,
              profFiltroPostoColab: "todos",
            });
          },
        });

        const btnPrevColab = criarEl("button", {
          className: "btn-icone-nav",
          text: "‹",
          attrs: {
            type: "button",
            title: anterior ? `Anterior: ${encurtarNomeColaborador(anterior.nome)}` : "Primeiro da lista",
            "aria-label": "Colaborador anterior",
            disabled: anterior ? undefined : "",
          },
        });
        btnPrevColab.addEventListener("click", () => {
          if (anterior) {
            onAtualizarEstadoEquipe({
              profColabSelecionadoId: anterior.id,
              profFiltroPostoColab: "todos",
            });
          }
        });

        const btnNextColab = criarEl("button", {
          className: "btn-icone-nav",
          text: "›",
          attrs: {
            type: "button",
            title: proximo ? `Próximo: ${encurtarNomeColaborador(proximo.nome)}` : "Último da lista",
            "aria-label": "Próximo colaborador",
            disabled: proximo ? undefined : "",
          },
        });
        btnNextColab.addEventListener("click", () => {
          if (proximo) {
            onAtualizarEstadoEquipe({
              profColabSelecionadoId: proximo.id,
              profFiltroPostoColab: "todos",
            });
          }
        });

        const metaColabPartes = [];
        if (colabSel.cargo) metaColabPartes.push(obterRotuloCargo(colabSel.cargo, { curto: true }));
        if (gColab) metaColabPartes.push(`Grupo ${gColab.nome}`);
        if (colabSel.turnoPadrao) metaColabPartes.push(ROTULOS_TURNO[colabSel.turnoPadrao]);
        if (colabSel.postoPadrao) metaColabPartes.push(`Padrão: ${colabSel.postoPadrao}`);

        const kpisColab = [
          criarEl("span", {
            className: resumoColab.completo ? "prof-pill-mini completo" : "prof-pill-mini domina",
            text: `Domina: ${resumoColab.domina}/${resumoColab.totalPostos}`,
          }),
          resumoColab.treinamento > 0
            ? criarEl("span", {
                className: "prof-pill-mini treino",
                text: `Em treino: ${resumoColab.treinamento}`,
              })
            : null,
          resumoColab.naoApto > 0
            ? criarEl("span", {
                className: "prof-pill-mini nao-apto",
                text: `Não sabe: ${resumoColab.naoApto}`,
              })
            : null,
          resumoColab.semAvaliacao > 0
            ? criarEl("span", {
                className: "prof-pill-mini sem-aval",
                text: `Sem avaliação: ${resumoColab.semAvaliacao}`,
              })
            : null,
          resumoColab.preferenciais > 0
            ? criarEl("span", { className: "prof-pill-mini pref" }, [
                criarIconeLucide("star", { tamanho: 11, preenchido: true }),
                criarEl("span", { text: `${resumoColab.preferenciais} preferencial(is)` }),
              ])
            : null,
        ];

        const opcoesFiltroPosto = [
          { id: "todos", rotulo: `Todos (${resumoColab.totalPostos})` },
          { id: "lacunas", rotulo: `Falta treinar (${resumoColab.lacunas})` },
          { id: "domina", rotulo: `Domina (${resumoColab.domina})` },
          { id: "treinamento", rotulo: `Treino (${resumoColab.treinamento})` },
          { id: "nao_apto", rotulo: `Não sabe (${resumoColab.naoApto})` },
          { id: "sem_avaliacao", rotulo: `Sem avaliação (${resumoColab.semAvaliacao})` },
          { id: "preferencial", rotulo: `Preferenciais (${resumoColab.preferenciais})`, icone: "star" },
        ];

        const chipsFiltroPosto = criarEl(
          "div",
          { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar postos do colaborador" } },
          opcoesFiltroPosto.map((op) => {
            const ativo = filtroPostoColab === op.id;
            const filhos = op.icone
              ? [
                  criarIconeLucide(op.icone, { tamanho: 13, preenchido: ativo, className: "chip-icone" }),
                  criarEl("span", { text: op.rotulo }),
                ]
              : [criarEl("span", { text: op.rotulo })];
            const btn = criarEl(
              "button",
              {
                className: ativo ? "chip-filtro ativo" : "chip-filtro",
                attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
              },
              filhos,
            );
            btn.addEventListener("click", () => {
              onAtualizarEstadoEquipe({ profFiltroPostoColab: op.id });
            });
            return btn;
          }),
        );

        const detalhesFiltrados = resumoColab.detalhes.filter((det) => {
          if (filtroPostoColab === "todos") return true;
          if (filtroPostoColab === "lacunas") return det.nivel !== "domina";
          if (filtroPostoColab === "preferencial") return det.preferencial;
          if (filtroPostoColab === "sem_avaliacao") return !det.nivel;
          return det.nivel === filtroPostoColab;
        });

        const listaPostosColab =
          detalhesFiltrados.length > 0
            ? criarEl(
                "ul",
                { className: "lista-linhas" },
                detalhesFiltrados.map((det) =>
                  criarEl("li", { className: "equipe-linha-limpa" }, [
                    criarEl("div", { className: "alocacao-resumo-pessoa" }, [
                      criarEl("strong", {
                        className: "alocacao-nome",
                        text: det.posto,
                      }),
                      !det.nivel
                        ? criarEl("p", { className: "colab-meta", text: "Sem avaliação" })
                        : null,
                    ]),
                    criarControleProficienciaPills(det.nivel, {
                      preferencial: det.preferencial,
                      disabled: dadosBloqueados,
                      onAlternarPreferencial: () => {
                        if (typeof contexto.onAlternarPostoPreferencial === "function") {
                          contexto.onAlternarPostoPreferencial({
                            colaboradorId: colabSel.id,
                            posto: det.posto,
                          });
                        }
                      },
                      onAlterar: (novoNivel) => {
                        if (typeof contexto.onSalvarProficienciaPosto === "function") {
                          contexto.onSalvarProficienciaPosto({
                            colaboradorId: colabSel.id,
                            posto: det.posto,
                            nivel: novoNivel,
                          });
                        }
                      },
                    }),
                  ]),
                ),
              )
            : criarEl("p", {
                className: "texto-suave",
                text: "Nenhum posto neste filtro para este colaborador.",
              });

        container.append(
          criarEl("section", { className: "painel equipe-busca-barra" }, [
            criarEl("div", { className: "prof-modo-barra" }, [
              alternadorModoProf,
              btnVoltar,
            ]),
            criarEl("div", { className: "prof-colab-nav" }, [
              btnPrevColab,
              dropTrocarColab.wrap,
              btnNextColab,
            ]),
          ]),
          criarEl("section", { className: "painel" }, [
            criarEl("div", { className: "prof-colab-cabecalho" }, [
              criarEl("div", { className: "alocacao-resumo-pessoa" }, [
                criarEl("h3", {
                  className: "equipe-secao-cargo-titulo",
                  text: encurtarNomeColaborador(colabSel.nome),
                }),
                metaColabPartes.length > 0
                  ? criarEl("p", { className: "colab-meta", text: metaColabPartes.join(" · ") })
                  : null,
              ]),
              criarEl("div", { className: "prof-colab-kpis" }, kpisColab),
            ]),
            chipsFiltroPosto,
            listaPostosColab,
          ]),
        );
      } else {
        const filtroLacuna = estadoEquipe.profFiltroLacuna || "todos";
        let qtdComLacunas = 0;
        let qtdComTreino = 0;
        let qtdComNaoSabe = 0;
        let qtdCompletos = 0;
        for (const c of ativosOp) {
          const r = resumosPorId.get(c.id);
          if (r.lacunas > 0) qtdComLacunas += 1;
          if (r.treinamento > 0) qtdComTreino += 1;
          if (r.naoApto > 0) qtdComNaoSabe += 1;
          if (r.completo) qtdCompletos += 1;
        }

        const dropIrColab = criarDropdownCorporativo({
          id: "prof-resumo-select-colab",
          value: "",
          compacto: true,
          ariaLabel: "Escolher colaborador para abrir resumo completo",
          className: "prof-colab-dropdown",
          opcoes: [
            { valor: "", rotulo: "Ir direto para um colaborador..." },
            ...ativosOp.map((c) => {
              const r = resumosPorId.get(c.id);
              return {
                valor: c.id,
                rotulo: `${encurtarNomeColaborador(c.nome)} (${r.domina}/${r.totalPostos})`,
              };
            }),
          ],
          onChange: (idEscolhido) => {
            if (idEscolhido) {
              onAtualizarEstadoEquipe({
                profColabSelecionadoId: idEscolhido,
                profFiltroPostoColab: "todos",
              });
            }
          },
        });

        const chipsLacuna = criarEl(
          "div",
          { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar resumo da equipe" } },
          [
            { id: "todos", rotulo: `Todos (${ativosOp.length})` },
            { id: "lacunas", rotulo: `Falta treinar (${qtdComLacunas})` },
            { id: "treino", rotulo: `Em treino (${qtdComTreino})` },
            { id: "nao_apto", rotulo: `Não sabe (${qtdComNaoSabe})` },
            { id: "completos", rotulo: `Completos (${qtdCompletos})` },
          ].map((op) => {
            const ativo = filtroLacuna === op.id;
            const btn = criarEl("button", {
              className: ativo ? "chip-filtro ativo" : "chip-filtro",
              text: op.rotulo,
              attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
            });
            btn.addEventListener("click", () => {
              onAtualizarEstadoEquipe({ profFiltroLacuna: op.id });
            });
            return btn;
          }),
        );

        const listaFiltradaColabs = ativosOp
          .filter((c) => {
            const r = resumosPorId.get(c.id);
            if (filtroLacuna === "lacunas") return r.lacunas > 0;
            if (filtroLacuna === "treino") return r.treinamento > 0;
            if (filtroLacuna === "nao_apto") return r.naoApto > 0;
            if (filtroLacuna === "completos") return r.completo;
            return true;
          })
          .sort((a, b) => {
            if (filtroLacuna === "lacunas" || filtroLacuna === "nao_apto" || filtroLacuna === "treino") {
              const rA = resumosPorId.get(a.id);
              const rB = resumosPorId.get(b.id);
              if (rB.lacunas !== rA.lacunas) return rB.lacunas - rA.lacunas;
            }
            return encurtarNomeColaborador(a.nome).localeCompare(
              encurtarNomeColaborador(b.nome),
              "pt-BR",
              { sensitivity: "base" },
            );
          });

        const listaResumoEl =
          listaFiltradaColabs.length > 0
            ? criarEl(
                "ul",
                { className: "lista-linhas" },
                listaFiltradaColabs.map((colab) => {
                  const r = resumosPorId.get(colab.id);
                  const g = gruposPorId.get(colab.grupoId);
                  const metaPartes = [];
                  if (colab.cargo) metaPartes.push(obterRotuloCargo(colab.cargo, { curto: true }));
                  if (g) metaPartes.push(g.nome);
                  if (colab.turnoPadrao) metaPartes.push(ROTULOS_TURNO[colab.turnoPadrao]);

                  const pillsResumo = [
                    criarEl("span", {
                      className: r.completo ? "prof-pill-mini completo" : "prof-pill-mini domina",
                      text: r.completo
                        ? `${r.domina}/${r.totalPostos} Completo`
                        : `${r.domina}/${r.totalPostos} Domina`,
                    }),
                    r.treinamento > 0
                      ? criarEl("span", {
                          className: "prof-pill-mini treino",
                          text: `${r.treinamento} Treino`,
                        })
                      : null,
                    r.naoApto > 0
                      ? criarEl("span", {
                          className: "prof-pill-mini nao-apto",
                          text: `${r.naoApto} Não sabe`,
                        })
                      : null,
                    r.semAvaliacao > 0
                      ? criarEl("span", {
                          className: "prof-pill-mini sem-aval",
                          text: `${r.semAvaliacao} Sem aval.`,
                        })
                      : null,
                    r.preferenciais > 0
                      ? criarEl("span", { className: "prof-pill-mini pref" }, [
                          criarIconeLucide("star", { tamanho: 11, preenchido: true }),
                          criarEl("span", { text: String(r.preferenciais) }),
                        ])
                      : null,
                  ];

                  const btnAbrir = criarEl(
                    "button",
                    {
                      className: "prof-resumo-btn",
                      attrs: {
                        type: "button",
                        "aria-label": `Ver todos os postos de ${encurtarNomeColaborador(colab.nome)}`,
                      },
                    },
                    [
                      criarEl("div", { className: "alocacao-resumo-pessoa" }, [
                        criarEl("strong", {
                          className: "alocacao-nome",
                          text: encurtarNomeColaborador(colab.nome),
                        }),
                        criarEl("p", { className: "colab-meta", text: metaPartes.join(" · ") }),
                      ]),
                      criarEl("div", { className: "prof-resumo-direita" }, [
                        criarEl("div", { className: "prof-resumo-pills" }, pillsResumo),
                        criarEl("span", { className: "prof-resumo-seta", text: "›", attrs: { "aria-hidden": "true" } }),
                      ]),
                    ],
                  );
                  btnAbrir.addEventListener("click", () => {
                    onAtualizarEstadoEquipe({
                      profColabSelecionadoId: colab.id,
                      profFiltroPostoColab: "todos",
                    });
                  });

                  return criarEl("li", { className: "prof-resumo-item" }, [btnAbrir]);
                }),
              )
            : criarEl("p", {
                className: "texto-suave",
                text:
                  ativosOp.length === 0
                    ? "Nenhum auxiliar ativo cadastrado para avaliar."
                    : "Nenhum colaborador encontrado neste filtro.",
              });

        container.append(
          criarEl("section", { className: "painel equipe-busca-barra" }, [
            criarEl("div", { className: "prof-modo-barra" }, [
              alternadorModoProf,
              dropIrColab.wrap,
            ]),
            chipsLacuna,
          ]),
          criarEl("section", { className: "painel" }, [
            criarEl("div", { className: "equipe-secao-cargo-topo" }, [
              criarEl("h3", {
                className: "equipe-secao-cargo-titulo",
                text: "Proficiência por colaborador",
              }),
              criarEl("span", {
                className: "campo-ajuda",
                text: `${qtdCompletos} completos · ${qtdComLacunas} com postos a treinar`,
              }),
            ]),
            listaResumoEl,
          ]),
        );
      }
    } else {
      const postoSel = postosOp.some((p) => p === estadoEquipe.profPostoSelecionado)
        ? estadoEquipe.profPostoSelecionado
        : postosOp[0] || "CFTV";
      const filtroNivel = estadoEquipe.profFiltroNivel || "todos";

      let qtdPref = 0;
      let qtdDomina = 0;
      let qtdTreino = 0;
      let qtdNaoSabe = 0;
      let qtdSemAval = 0;
      for (const c of ativosOp) {
        if (ehPostoPreferencialColaborador(c, postoSel)) qtdPref += 1;
        const nv = obterProficienciaColaborador(c, postoSel);
        if (nv === "domina") qtdDomina += 1;
        else if (nv === "treinamento") qtdTreino += 1;
        else if (nv === "nao_apto") qtdNaoSabe += 1;
        else qtdSemAval += 1;
      }

      const chipsPostos = criarEl(
        "div",
        { className: "chips-filtro", attrs: { role: "group", "aria-label": "Escolher posto" } },
        postosOp.map((p) => {
          const ativo = p === postoSel;
          const btn = criarEl("button", {
            className: ativo ? "chip-filtro ativo" : "chip-filtro",
            text: p,
            attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
          });
          btn.addEventListener("click", () => {
            onAtualizarEstadoEquipe({ profPostoSelecionado: p });
          });
          return btn;
        }),
      );

      const opcoesNivel = [
        { id: "todos", rotulo: `Todos (${ativosOp.length})`, icone: null },
        { id: "preferencial", rotulo: `Preferenciais (${qtdPref})`, icone: "star" },
        { id: "domina", rotulo: `Domina (${qtdDomina})`, icone: null },
        { id: "treinamento", rotulo: `Treino (${qtdTreino})`, icone: null },
        { id: "nao_apto", rotulo: `Não sabe (${qtdNaoSabe})`, icone: null },
        { id: "sem_avaliacao", rotulo: `Sem avaliação (${qtdSemAval})`, icone: null },
      ];

      const chipsNivel = criarEl(
        "div",
        { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar por nível" } },
        opcoesNivel.map((op) => {
          const ativo = filtroNivel === op.id;
          const filhosChip = op.icone
            ? [
                criarIconeLucide(op.icone, { tamanho: 13, preenchido: ativo, className: "chip-icone" }),
                criarEl("span", { text: op.rotulo }),
              ]
            : [criarEl("span", { text: op.rotulo })];
          const btn = criarEl(
            "button",
            {
              className: ativo ? "chip-filtro ativo" : "chip-filtro",
              attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
            },
            filhosChip,
          );
          btn.addEventListener("click", () => {
            onAtualizarEstadoEquipe({ profFiltroNivel: op.id });
          });
          return btn;
        }),
      );

      const filtradosProf = ativosOp.filter((c) => {
        const nv = obterProficienciaColaborador(c, postoSel);
        if (filtroNivel === "todos") return true;
        if (filtroNivel === "preferencial") return ehPostoPreferencialColaborador(c, postoSel);
        if (filtroNivel === "sem_avaliacao") return !nv;
        return nv === filtroNivel;
      });

      const listaProfEl =
        filtradosProf.length > 0
          ? criarEl(
              "ul",
              { className: "lista-linhas" },
              filtradosProf.map((colab) => {
                const g = gruposPorId.get(colab.grupoId);
                const nivelAtual = obterProficienciaColaborador(colab, postoSel);
                const ehPref = ehPostoPreferencialColaborador(colab, postoSel);
                const metaPartes = [];
                if (colab.cargo) metaPartes.push(obterRotuloCargo(colab.cargo, { curto: true }));
                if (g) metaPartes.push(g.nome);
                if (colab.turnoPadrao) metaPartes.push(ROTULOS_TURNO[colab.turnoPadrao]);

                const btnNomeColab = criarEl("button", {
                  className: "btn-nome-prof-link",
                  text: encurtarNomeColaborador(colab.nome),
                  attrs: {
                    type: "button",
                    title: `Ver todos os postos de ${encurtarNomeColaborador(colab.nome)}`,
                  },
                });
                btnNomeColab.addEventListener("click", () => {
                  onAtualizarEstadoEquipe({
                    profModo: "colaborador",
                    profColabSelecionadoId: colab.id,
                    profFiltroPostoColab: "todos",
                  });
                });

                return criarEl("li", { className: "equipe-linha-limpa" }, [
                  criarEl("div", { className: "alocacao-resumo-pessoa" }, [
                    btnNomeColab,
                    criarEl("p", { className: "colab-meta", text: metaPartes.join(" · ") }),
                  ]),
                  criarControleProficienciaPills(nivelAtual, {
                    preferencial: ehPref,
                    disabled: dadosBloqueados,
                    onAlternarPreferencial: () => {
                      if (typeof contexto.onAlternarPostoPreferencial === "function") {
                        contexto.onAlternarPostoPreferencial({
                          colaboradorId: colab.id,
                          posto: postoSel,
                        });
                      }
                    },
                    onAlterar: (novoNivel) => {
                      if (typeof contexto.onSalvarProficienciaPosto === "function") {
                        contexto.onSalvarProficienciaPosto({
                          colaboradorId: colab.id,
                          posto: postoSel,
                          nivel: novoNivel,
                        });
                      }
                    },
                  }),
                ]);
              }),
            )
          : criarEl("p", {
              className: "texto-suave",
              text:
                ativosOp.length === 0
                  ? "Nenhum auxiliar ativo cadastrado para avaliar."
                  : "Nenhum colaborador corresponde ao filtro selecionado.",
            });

      container.append(
        criarEl("section", { className: "painel equipe-busca-barra" }, [
          criarEl("div", { className: "prof-modo-barra" }, [
            alternadorModoProf,
            criarEl("p", {
              className: "campo-ajuda",
              text: "Toque no nome de uma pessoa para ver todos os postos dela.",
            }),
          ]),
          chipsPostos,
          chipsNivel,
        ]),
        criarEl("section", { className: "painel" }, [
          criarEl("div", { className: "equipe-secao-cargo-topo" }, [
            criarEl("h3", {
              className: "equipe-secao-cargo-titulo",
              text: postoSel,
            }),
            criarEl("span", {
              className: "campo-ajuda",
              text: `${qtdDomina} dominam · ${qtdTreino} treino · ${qtdNaoSabe} não sabem`,
            }),
          ]),
          listaProfEl,
        ]),
      );
    }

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
    return;
  }

  if (subAbaAtiva === "ausencias") {
    const filtroTipoAus = estadoEquipe.filtroTipoAusencia || "todas";
    const opcoesTipoAus = [
      { id: "todas", rotulo: "Todas" },
      { id: "atestado", rotulo: "Atestado" },
      { id: "ferias", rotulo: "Férias" },
      { id: "outras", rotulo: "Outras" },
      { id: "troca", rotulo: "Troca" },
    ];

    const passaFiltroTipo = (item) => {
      if (filtroTipoAus === "todas") return true;
      if (filtroTipoAus === "troca") return Boolean(item.trocaId);
      if (item.trocaId) return false;
      if (filtroTipoAus === "atestado") return item.tipo === "atestado";
      if (filtroTipoAus === "ferias") return item.tipo === "ferias";
      return item.tipo !== "atestado" && item.tipo !== "ferias";
    };

    const chipsTipoAus = criarEl(
      "div",
      { className: "chips-filtro", attrs: { role: "group", "aria-label": "Filtrar ausências por tipo" } },
      opcoesTipoAus.map((op) => {
        const ativo = filtroTipoAus === op.id;
        const btn = criarEl("button", {
          className: ativo ? "chip-filtro ativo" : "chip-filtro",
          text: op.rotulo,
          attrs: { type: "button", "aria-pressed": ativo ? "true" : "false" },
        });
        btn.addEventListener("click", () => {
          onAtualizarEstadoEquipe({ filtroTipoAusencia: op.id });
        });
        return btn;
      }),
    );

    const montarListaGeral = (lista) =>
      criarEl(
        "ul",
        { className: "lista-linhas" },
        lista.map((item) => {
          const ehPeriodo = item.datas.length > 1;
          const dataTxt = ehPeriodo
            ? `${formatarDataBR(item.dataInicio)} a ${formatarDataBR(item.dataFim)} (${item.datas.length} dias)`
            : formatarDataBR(item.dataInicio);
          const tipoTxt = item.trocaId
            ? item.tipo === "trabalho_extra"
              ? "Troca (trabalha)"
              : "Troca (folga)"
            : ROTULOS_EXCECAO[item.tipo] || item.tipo;
          const grupo = gruposPorId.get(item.colab.grupoId);
          const metaTxt = [
            dataTxt,
            tipoTxt,
            grupo ? `Grupo ${grupo.nome}` : null,
          ]
            .filter(Boolean)
            .join(" · ");

          const chaveAusGeral = `${item.colab.id}:${item.dataInicio}:${item.dataFim}`;
          const confirmandoAusGeral =
            estadoEquipe.confirmandoRemocaoAusenciaKey === chaveAusGeral;
          let acaoGeralEl = null;
          if (confirmandoAusGeral) {
            const btnNao = criarEl("button", {
              className: "btn-link-micro",
              text: "Não",
              attrs: { type: "button" },
            });
            btnNao.addEventListener("click", () => {
              onAtualizarEstadoEquipe({ confirmandoRemocaoAusenciaKey: null });
            });
            const btnSim = criarEl("button", {
              className: "btn-link-micro perigo",
              text: "Sim, remover",
              attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
            });
            btnSim.addEventListener("click", () => {
              onAtualizarEstadoEquipe({ confirmandoRemocaoAusenciaKey: null });
              if (ehPeriodo) {
                contexto.onRemoverPeriodoExcecoes({
                  colaboradorId: item.colab.id,
                  datas: item.datas,
                });
              } else {
                contexto.onRemoverExcecao({
                  colaboradorId: item.colab.id,
                  dataISO: item.dataInicio,
                });
              }
            });
            acaoGeralEl = criarEl("div", { className: "confirmacao-inline-mini" }, [
              btnNao,
              btnSim,
            ]);
          } else {
            const btnRem = criarEl("button", {
              className: "btn-link-micro perigo",
              text: "Remover",
              attrs: { type: "button", disabled: dadosBloqueados ? "" : undefined },
            });
            btnRem.addEventListener("click", () => {
              onAtualizarEstadoEquipe({ confirmandoRemocaoAusenciaKey: chaveAusGeral });
            });
            acaoGeralEl = btnRem;
          }

          return criarEl("li", { className: "equipe-linha-limpa" }, [
            criarEl("div", { className: "alocacao-resumo-pessoa" }, [
              criarEl("strong", {
                className: "alocacao-nome",
                text: encurtarNomeColaborador(item.colab.nome),
              }),
              criarEl("p", { className: "colab-meta", text: metaTxt }),
              item.obs ? criarEl("span", { className: "ausente-obs", text: item.obs }) : null,
            ]),
            acaoGeralEl,
          ]);
        }),
      );

    const ativasFiltradas = ausenciasAtivasFuturas.filter(passaFiltroTipo);
    const passadasFiltradas = ausenciasPassadas.filter(passaFiltroTipo);

    container.append(
      criarEl("section", { className: "painel equipe-busca-barra" }, [chipsTipoAus]),
      criarEl("section", { className: "painel" }, [
        criarEl("h3", {
          className: "equipe-secao-cargo-titulo",
          text: `Ativas e futuras (${ativasFiltradas.length})`,
        }),
        ativasFiltradas.length > 0
          ? montarListaGeral(ativasFiltradas)
          : criarEl("p", {
              className: "texto-suave",
              text: 'Nenhuma ausência ativa ou futura registrada. Clique em "+ Registrar ausência" para adicionar.',
            }),
        passadasFiltradas.length > 0
          ? criarEl("details", { className: "acordeao-legal bloco-espacado" }, [
              criarEl("summary", {
                className: "acordeao-titulo",
                text: `Histórico anterior (${passadasFiltradas.length})`,
              }),
              montarListaGeral(passadasFiltradas),
            ])
          : null,
      ]),
    );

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
    return;
  }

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

  const dropFiltroTurno = criarDropdownCorporativo({
    id: "eq-filtro-turno",
    ariaLabel: "Filtrar por horário padrão",
    compacto: true,
    className: "filtro-cargo-select",
    value: turnoFiltroAtivo,
    opcoes: [
      { valor: "todos", rotulo: "Todos os horários" },
      { valor: "abertura", rotulo: "Abertura (07:45 às 17:40)" },
      { valor: "intermedio", rotulo: "Intermédio (09:00 às 19:00)" },
      { valor: "fechamento", rotulo: "Fechamento (11:00 às 20:54)" },
      { valor: "sem_turno", rotulo: "Sem horário definido" },
    ],
    onChange: (novoTurno) => {
      onAtualizarEstadoEquipe({ filtroTurno: novoTurno });
    },
  });

  const linhaFiltrosPerfilTurno = criarEl("div", { className: "equipe-filtros-linha" }, [
    chipsPerfil,
    dropFiltroTurno.wrap,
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

    const montarLinhaColaborador = (colab) => {
      const grupo = gruposPorId.get(colab.grupoId) || null;
      const mapaExc = (dadosLocais.excecoes && dadosLocais.excecoes[colab.id]) || {};
      const totalExcFuturas = Object.keys(mapaExc).filter((d) => d >= dataHojeISO).length;

      const metaPartes = [];
      if (grupo) metaPartes.push(grupo.nome);
      if (colab.turnoPadrao) metaPartes.push(ROTULOS_TURNO[colab.turnoPadrao]);
      if (colab.postoPadrao) metaPartes.push(colab.postoPadrao);
      if (totalExcFuturas > 0) {
        metaPartes.push(`${totalExcFuturas} ausência(s)`);
      }

      const tagsNome = [
        criarEl("strong", {
          className: "alocacao-nome",
          text: encurtarNomeColaborador(colab.nome),
        }),
      ];
      if (colab.habilitadoCftv) {
        tagsNome.push(criarEl("span", { className: "tag-cftv-sutil", text: "Hab. CFTV" }));
      }
      if (!colab.ativo) {
        tagsNome.push(criarEl("span", { className: "pill-inativo", text: "Inativo" }));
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
            criarEl("div", { className: "alocacao-identidade" }, tagsNome),
            criarEl("p", { className: "colab-meta", text: metaPartes.join(" · ") }),
          ]),
          criarEl("div", { className: "equipe-linha-acoes" }, [btnAusencias, btnEditar]),
        ],
      );
    };

    const secoesCargos = [];
    for (const defCargo of ORDEM_CARGOS_EQUIPE) {
      const doCargo = filtrados.filter((c) => (c.cargo || "") === defCargo.id);
      if (doCargo.length === 0) continue;
      secoesCargos.push(
        criarEl("section", { className: "painel equipe-secao-cargo" }, [
          criarEl("div", { className: "equipe-secao-cargo-topo" }, [
            criarEl("h3", {
              className: "equipe-secao-cargo-titulo",
              text: defCargo.titulo,
            }),
            criarEl("span", {
              className: "campo-ajuda",
              text: `${doCargo.length} ${doCargo.length === 1 ? "pessoa" : "pessoas"}`,
            }),
          ]),
          criarEl("ul", { className: "lista-linhas" }, doCargo.map(montarLinhaColaborador)),
        ]),
      );
    }

    areaLista.replaceChildren(...secoesCargos);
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
