/**
 * Orquestrador principal do Escala Builder (Prevenção de Perdas).
 * 4 abas com deslize suave: Dia, Semana, Equipe e Configurações.
 */

import {
  obterDataLocalHoje,
  validarFeriadosConfig,
  validarGruposConfig,
} from "./motor.js";
import {
  adicionarColaborador,
  adicionarPosto,
  alternarAtivoColaborador,
  apagarDadosLocais,
  atualizarColaborador,
  carregarDadosLocais,
  criarDadosVazios,
  criarTrocaFolga,
  definirMinimoEquipeDia,
  editarTrocaFolga,
  importarBackupAtomico,
  limparAjustesDia,
  limparAlocacaoDia,
  removerExcecao,
  removerPeriodoExcecoes,
  removerPosto,
  salvarAlocacaoDia,
  salvarExcecaoPeriodo,
  salvarObservacaoDia,
  solicitarPersistenciaArmazenamento,
} from "./storage.js";
import { renderDia } from "./views/dia.js";
import { renderSemana } from "./views/semana.js";
import { renderEquipe } from "./views/equipe.js";
import { renderConfig } from "./views/config.js";

const VERSAO_APP = "1.1.0";
const CHAVE_TEMA = "escala-gestor-pp:tema";
const CHAVE_AVISO_VISTO = "escala-gestor-pp:aviso-visto";
const CHAVE_APP_INSTALADO = "escala-gestor-pp:app-instalado";
const CHAVE_ULTIMA_SESSAO = "escala-gestor-pp:ultima-sessao";
const DURACAO_SESSAO_MS = 30 * 60 * 1000;
const DURACAO_SPLASH_MS = 780;
const ORDEM_ABAS = ["dia", "semana", "equipe", "config"];

const hojeInicial = obterDataLocalHoje();

const estado = {
  abaAtiva: "dia",
  temaPreferencia: "escuro",
  dataHojeISO: hojeInicial,
  gruposConfig: null,
  feriados: {},
  dadosLocais: criarDadosVazios(),
  dadosBloqueados: false,
  telaDia: {
    dataSelecionada: hojeInicial,
    filtroTurno: "todos",
    filtroCategoria: "todas",
    filtroCargo: "todos",
    editandoAlocacaoColabId: null,
    mensagem: null,
    tipoMensagem: "sucesso",
  },
  telaSemana: {
    dataReferenciaISO: hojeInicial,
  },
  telaEquipe: {
    busca: "",
    filtroGrupo: "todos",
    mostrarInativos: false,
    formularioAberto: false,
    editandoId: null,
    formNome: "",
    formMatricula: "",
    formCargo: "auxiliar_1",
    formGrupoId: "d1",
    formTurnoPadrao: "abertura",
    formPostoPadrao: "",
    colaboradorExcecoesId: null,
    excecaoForm: {
      modo: "excecao",
      dataInicio: hojeInicial,
      usarPeriodo: false,
      dataFim: hojeInicial,
      tipo: "folga_banco_horas",
      obs: "",
      conflitoPendente: null,
      trocaEmEdicao: null,
      trocaDataFolga: hojeInicial,
      trocaDataTrabalho: "",
      trocaObs: "",
    },
    mensagem: null,
    tipoMensagem: "sucesso",
  },
  telaConfig: {
    backupPendente: null,
    confirmandoLimpeza: false,
    mensagem: null,
    tipoMensagem: "sucesso",
  },
  eventoInstalacaoPWA: null,
  swAguardando: null,
};

const elConteudo = document.getElementById("conteudo-principal");
const elBtnMarcaInicio = document.getElementById("btn-marca-inicio");
const elSubtituloApp = document.getElementById("subtitulo-app");
const elBannerAlerta = document.getElementById("banner-alerta");
const elBannerPrimeiraAbertura = document.getElementById("banner-primeira-abertura");
const elBtnFecharAviso = document.getElementById("btn-fechar-aviso");
const elBannerAtualizacao = document.getElementById("banner-atualizacao");
const elBtnAtualizarApp = document.getElementById("btn-atualizar-app");
const elSplashAbertura = document.getElementById("splash-abertura");
const elNavIndicador = document.getElementById("nav-indicador");
const botoesNav = Array.from(document.querySelectorAll(".nav-item[data-aba]"));

let timerMeiaNoite = null;
let atualizacaoSolicitada = false;
let recarregouPorAtualizacao = false;
let registroSW = null;
let atualizarAoEncontrarSW = false;
let timerAtualizarMarca = null;
let elTrilhoAbas = null;
let paineisAbas = null;
let navegandoProgramaticamente = false;
let timerFimNavegacao = null;
let timerTransicaoTema = null;

function prefereMovimentoReduzido() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function obterStorageSeguro() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function obterGruposValidosIds() {
  return Array.isArray(estado.gruposConfig?.grupos)
    ? estado.gruposConfig.grupos.map((g) => g.id)
    : null;
}

function mostrarAlerta(mensagem, tipo = "aviso") {
  elBannerAlerta.textContent = mensagem;
  elBannerAlerta.className = tipo === "erro" ? "banner-alerta erro" : "banner-alerta";
  elBannerAlerta.hidden = false;
}

function limparAlerta() {
  elBannerAlerta.textContent = "";
  elBannerAlerta.hidden = true;
}

function criarRodapeApp() {
  const rodape = document.createElement("footer");
  rodape.className = "rodape-app";

  const titulo = document.createElement("p");
  titulo.className = "rodape-texto";
  titulo.textContent = "Escala Builder · Prevenção de Perdas";

  const aviso = document.createElement("p");
  aviso.className = "rodape-aviso";
  aviso.textContent =
    "Ferramenta independente e não oficial. Dados salvos somente neste aparelho. Em caso de dúvida, confirme na escala oficial.";

  rodape.append(titulo, aviso);
  return rodape;
}

function atualizarCabecalho() {
  const ativos = estado.dadosLocais.colaboradores.filter((c) => c.ativo !== false).length;
  elSubtituloApp.textContent =
    ativos > 0
      ? `Prevenção de Perdas · ${ativos} ${ativos === 1 ? "ativo" : "ativos"}`
      : "Prevenção de Perdas";
}

function resetarScrollAbasInativas() {
  if (!paineisAbas) return;
  for (const abaId of ORDEM_ABAS) {
    if (abaId !== estado.abaAtiva && paineisAbas[abaId]?.painel) {
      paineisAbas[abaId].painel.scrollTop = 0;
    }
  }
}

function alinharTrilhoNaAbaAtiva(suave = false) {
  if (!elTrilhoAbas) return;
  const idx = ORDEM_ABAS.indexOf(estado.abaAtiva);
  if (idx === -1) return;
  const largura = elTrilhoAbas.clientWidth;
  if (largura <= 0) return;

  const destino = idx * largura;
  if (suave && !prefereMovimentoReduzido()) {
    navegandoProgramaticamente = true;
    if (timerFimNavegacao !== null) clearTimeout(timerFimNavegacao);
    timerFimNavegacao = setTimeout(() => {
      navegandoProgramaticamente = false;
      timerFimNavegacao = null;
      resetarScrollAbasInativas();
    }, 480);
    elTrilhoAbas.scrollTo({ left: destino, behavior: "smooth" });
  } else {
    elTrilhoAbas.scrollLeft = destino;
    resetarScrollAbasInativas();
  }
}

function atualizarNavegacao(duranteArraste = false) {
  const idxAtivo = Math.max(0, ORDEM_ABAS.indexOf(estado.abaAtiva));
  for (const botao of botoesNav) {
    const ativo = botao.dataset.aba === estado.abaAtiva;
    botao.setAttribute("aria-current", ativo ? "page" : "false");
  }
  if (elNavIndicador) {
    elNavIndicador.dataset.indice = String(idxAtivo);
    if (!duranteArraste) {
      elNavIndicador.classList.remove("arrastando");
      elNavIndicador.style.transform = "";
    }
  }
  if (paineisAbas) {
    for (const abaId of ORDEM_ABAS) {
      const painelObj = paineisAbas[abaId];
      if (painelObj && painelObj.painel) {
        painelObj.painel.inert = abaId !== estado.abaAtiva;
      }
    }
  }
}

function garantirTrilhoAbas() {
  if (elTrilhoAbas && elTrilhoAbas.parentElement === elConteudo) {
    return;
  }

  const trilho = document.createElement("div");
  trilho.className = "abas-trilho";

  const mapa = {};
  for (const abaId of ORDEM_ABAS) {
    const painel = document.createElement("div");
    painel.className = "aba-painel";
    painel.dataset.aba = abaId;

    const interno = document.createElement("div");
    interno.className = "aba-painel-interno";

    painel.append(interno, criarRodapeApp());
    trilho.append(painel);
    mapa[abaId] = { painel, interno };
  }

  trilho.addEventListener(
    "scroll",
    () => {
      const largura = trilho.clientWidth;
      if (largura <= 0) return;

      const progresso = Math.max(
        0,
        Math.min(ORDEM_ABAS.length - 1, trilho.scrollLeft / largura),
      );
      if (elNavIndicador) {
        elNavIndicador.classList.add("arrastando");
        elNavIndicador.style.transform = `translate3d(${progresso * 100}%, 0, 0)`;
      }

      if (navegandoProgramaticamente) return;
      const idx = Math.round(progresso);
      const novaAba = ORDEM_ABAS[idx];
      if (novaAba && novaAba !== estado.abaAtiva) {
        estado.abaAtiva = novaAba;
        atualizarNavegacao(true);
      }
    },
    { passive: true },
  );

  trilho.addEventListener("scrollend", () => {
    navegandoProgramaticamente = false;
    if (timerFimNavegacao !== null) {
      clearTimeout(timerFimNavegacao);
      timerFimNavegacao = null;
    }
    const largura = trilho.clientWidth;
    if (largura > 0) {
      const idx = Math.max(
        0,
        Math.min(ORDEM_ABAS.length - 1, Math.round(trilho.scrollLeft / largura)),
      );
      const novaAba = ORDEM_ABAS[idx];
      if (novaAba && novaAba !== estado.abaAtiva) {
        estado.abaAtiva = novaAba;
      }
    }
    if (elNavIndicador) {
      elNavIndicador.classList.remove("arrastando");
      elNavIndicador.style.transform = "";
    }
    atualizarNavegacao();
    resetarScrollAbasInativas();
  });

  elTrilhoAbas = trilho;
  paineisAbas = mapa;
  elConteudo.replaceChildren(trilho);
  alinharTrilhoNaAbaAtiva(false);
}

function navegarParaAba(novaAba) {
  if (!ORDEM_ABAS.includes(novaAba)) return;

  if (novaAba === estado.abaAtiva) {
    const ativo = paineisAbas && paineisAbas[novaAba];
    if (ativo && ativo.painel) {
      ativo.painel.scrollTo({
        top: 0,
        behavior: prefereMovimentoReduzido() ? "instant" : "smooth",
      });
    }
    return;
  }

  estado.abaAtiva = novaAba;
  atualizarNavegacao();
  garantirTrilhoAbas();
  alinharTrilhoNaAbaAtiva(true);
}

function estaEmModoStandalone() {
  return (
    (typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches) ||
    window.navigator.standalone === true
  );
}

function lerAppJaInstalado() {
  try {
    return window.localStorage.getItem(CHAVE_APP_INSTALADO) === "1";
  } catch {
    return false;
  }
}

function salvarAppJaInstalado(valor) {
  try {
    if (valor) {
      window.localStorage.setItem(CHAVE_APP_INSTALADO, "1");
    } else {
      window.localStorage.removeItem(CHAVE_APP_INSTALADO);
    }
  } catch {
    // Ignora indisponibilidade de localStorage
  }
}

async function acionarInstalacaoPWA() {
  const evento = estado.eventoInstalacaoPWA;
  if (!evento) return;
  try {
    evento.prompt();
    await evento.userChoice;
  } catch {
    // Usuário cancelou ou navegador bloqueou o prompt
  } finally {
    estado.eventoInstalacaoPWA = null;
    renderizarAbas("config");
  }
}

function renderizarAbas(apenasAba = null) {
  atualizarCabecalho();
  atualizarNavegacao();
  garantirTrilhoAbas();

  const deveRenderizar = (aba) => !apenasAba || apenasAba === aba;
  const gruposValidosIds = obterGruposValidosIds();

  if (deveRenderizar("dia")) {
    renderDia(paineisAbas.dia.interno, {
      gruposConfig: estado.gruposConfig,
      feriados: estado.feriados,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      estadoDia: estado.telaDia,
      onAtualizarEstadoDia: (parcial) => {
        estado.telaDia = { ...estado.telaDia, ...parcial };
        renderizarAbas("dia");
      },
      onSalvarAlocacao: (params) => {
        try {
          estado.dadosLocais = salvarAlocacaoDia(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: null,
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao salvar alocação.",
            tipoMensagem: "erro",
          };
          renderizarAbas("dia");
        }
      },
      onLimparAlocacao: (params) => {
        try {
          estado.dadosLocais = limparAlocacaoDia(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaDia = {
            ...estado.telaDia,
            editandoAlocacaoColabId: null,
            mensagem: "Alocação restaurada para o padrão do colaborador.",
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao restaurar alocação.",
            tipoMensagem: "erro",
          };
          renderizarAbas("dia");
        }
      },
      onSalvarObservacaoDia: (params) => {
        try {
          estado.dadosLocais = salvarObservacaoDia(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          renderizarAbas("dia");
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao salvar observação do dia.",
            tipoMensagem: "erro",
          };
          renderizarAbas("dia");
        }
      },
      onLimparAjustesDia: ({ dataISO }) => {
        try {
          estado.dadosLocais = limparAjustesDia(obterStorageSeguro(), estado.dadosLocais, {
            dataISO,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaDia = {
            ...estado.telaDia,
            editandoAlocacaoColabId: null,
            mensagem: "Todos os ajustes pontuais deste dia foram restaurados.",
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao limpar ajustes do dia.",
            tipoMensagem: "erro",
          };
          renderizarAbas("dia");
        }
      },
      onIrParaEquipe: () => {
        estado.telaEquipe = {
          ...estado.telaEquipe,
          formularioAberto: true,
          editandoId: null,
          colaboradorExcecoesId: null,
        };
        renderizarAbas("equipe");
        navegarParaAba("equipe");
      },
    });
  }

  if (deveRenderizar("semana")) {
    renderSemana(paineisAbas.semana.interno, {
      gruposConfig: estado.gruposConfig,
      feriados: estado.feriados,
      dadosLocais: estado.dadosLocais,
      dataHojeISO: estado.dataHojeISO,
      estadoSemana: estado.telaSemana,
      onAtualizarEstadoSemana: (parcial) => {
        estado.telaSemana = { ...estado.telaSemana, ...parcial };
        renderizarAbas("semana");
      },
      onAbrirDia: (dataISO) => {
        estado.telaDia = {
          ...estado.telaDia,
          dataSelecionada: dataISO,
          editandoAlocacaoColabId: null,
          mensagem: null,
        };
        renderizarAbas("dia");
        navegarParaAba("dia");
      },
      onIrParaEquipe: () => {
        estado.telaEquipe = {
          ...estado.telaEquipe,
          formularioAberto: true,
          editandoId: null,
          colaboradorExcecoesId: null,
        };
        renderizarAbas("equipe");
        navegarParaAba("equipe");
      },
    });
  }

  if (deveRenderizar("equipe")) {
    renderEquipe(paineisAbas.equipe.interno, {
      gruposConfig: estado.gruposConfig,
      feriados: estado.feriados,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      estadoEquipe: estado.telaEquipe,
      onAtualizarEstadoEquipe: (parcial) => {
        estado.telaEquipe = { ...estado.telaEquipe, ...parcial };
        renderizarAbas("equipe");
      },
      onAdicionarColaborador: (payload) => {
        try {
          const { dados, colaborador } = adicionarColaborador(
            obterStorageSeguro(),
            estado.dadosLocais,
            {
              ...payload,
              gruposValidosIds,
              bloqueado: estado.dadosBloqueados,
            },
          );
          estado.dadosLocais = dados;
          estado.telaEquipe = {
            ...estado.telaEquipe,
            formularioAberto: false,
            editandoId: null,
            formNome: "",
            formMatricula: "",
            formCargo: "auxiliar_1",
            formPostoPadrao: "",
            mensagem: `${colaborador.nome} adicionado(a) à equipe.`,
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao adicionar colaborador.",
            tipoMensagem: "erro",
          };
          renderizarAbas("equipe");
        }
      },
      onAtualizarColaborador: (payload) => {
        try {
          estado.dadosLocais = atualizarColaborador(obterStorageSeguro(), estado.dadosLocais, {
            ...payload,
            gruposValidosIds,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaEquipe = {
            ...estado.telaEquipe,
            formularioAberto: false,
            editandoId: null,
            mensagem: "Dados do colaborador atualizados.",
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao atualizar colaborador.",
            tipoMensagem: "erro",
          };
          renderizarAbas("equipe");
        }
      },
      onAlternarAtivoColaborador: ({ colaboradorId, ativo }) => {
        try {
          estado.dadosLocais = alternarAtivoColaborador(
            obterStorageSeguro(),
            estado.dadosLocais,
            {
              colaboradorId,
              ativo,
              gruposValidosIds,
              bloqueado: estado.dadosBloqueados,
            },
          );
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: ativo
              ? "Colaborador reativado na equipe."
              : "Colaborador desativado. O histórico de exceções foi preservado.",
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao alterar status.",
            tipoMensagem: "erro",
          };
          renderizarAbas("equipe");
        }
      },
      onSalvarExcecaoPeriodo: (params) => {
        try {
          estado.dadosLocais = salvarExcecaoPeriodo(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem:
              params.inicioISO === params.fimISO
                ? "Exceção registrada com sucesso."
                : "Período de exceções registrado com sucesso.",
            tipoMensagem: "sucesso",
            excecaoForm: {
              ...estado.telaEquipe.excecaoForm,
              obs: "",
              conflitoPendente: null,
            },
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao salvar exceção.",
            tipoMensagem: "erro",
          };
          renderizarAbas("equipe");
        }
      },
      onCriarTroca: (params) => {
        try {
          estado.dadosLocais = criarTrocaFolga(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            feriados: estado.feriados,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: "Troca de folga registrada com sucesso.",
            tipoMensagem: "sucesso",
            excecaoForm: {
              ...estado.telaEquipe.excecaoForm,
              trocaDataTrabalho: "",
              trocaObs: "",
            },
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao registrar troca.",
            tipoMensagem: "erro",
          };
          renderizarAbas("equipe");
        }
      },
      onEditarTroca: (params) => {
        try {
          estado.dadosLocais = editarTrocaFolga(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            feriados: estado.feriados,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: "Troca de folga atualizada.",
            tipoMensagem: "sucesso",
            excecaoForm: {
              ...estado.telaEquipe.excecaoForm,
              trocaEmEdicao: null,
              trocaDataTrabalho: "",
              trocaObs: "",
            },
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao atualizar troca.",
            tipoMensagem: "erro",
          };
          renderizarAbas("equipe");
        }
      },
      onRemoverExcecao: (params) => {
        try {
          estado.dadosLocais = removerExcecao(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: "Registro removido.",
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao remover registro.",
            tipoMensagem: "erro",
          };
          renderizarAbas("equipe");
        }
      },
      onRemoverPeriodoExcecoes: (params) => {
        try {
          estado.dadosLocais = removerPeriodoExcecoes(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: "Período removido.",
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao remover período.",
            tipoMensagem: "erro",
          };
          renderizarAbas("equipe");
        }
      },
    });
  }

  if (deveRenderizar("config")) {
    renderConfig(paineisAbas.config.interno, {
      gruposConfig: estado.gruposConfig,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      versaoApp: VERSAO_APP,
      estadoConfig: estado.telaConfig,
      temaAtual: estado.temaPreferencia,
      podeInstalarPWA: Boolean(estado.eventoInstalacaoPWA),
      appInstalado: lerAppJaInstalado(),
      emModoStandalone: estaEmModoStandalone(),
      onAtualizarEstadoConfig: (parcial) => {
        estado.telaConfig = { ...estado.telaConfig, ...parcial };
        renderizarAbas("config");
      },
      onAlterarTema: (novoTema) => {
        definirTema(novoTema);
      },
      onAdicionarPosto: (nomePosto) => {
        try {
          estado.dadosLocais = adicionarPosto(obterStorageSeguro(), estado.dadosLocais, {
            nomePosto,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: `Posto "${nomePosto}" adicionado.`,
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Erro ao adicionar posto.",
            tipoMensagem: "erro",
          };
          renderizarAbas("config");
        }
      },
      onRemoverPosto: (nomePosto) => {
        try {
          estado.dadosLocais = removerPosto(obterStorageSeguro(), estado.dadosLocais, {
            nomePosto,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: `Posto "${nomePosto}" removido das sugestões.`,
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Erro ao remover posto.",
            tipoMensagem: "erro",
          };
          renderizarAbas("config");
        }
      },
      onDefinirMinimoEquipe: (minimo) => {
        try {
          estado.dadosLocais = definirMinimoEquipeDia(obterStorageSeguro(), estado.dadosLocais, {
            minimo,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem:
              minimo === null
                ? "Alerta de mínimo diário desativado."
                : `Alerta semanal configurado para menos de ${minimo} disponíveis.`,
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Valor inválido.",
            tipoMensagem: "erro",
          };
          renderizarAbas("config");
        }
      },
      onImportarBackup: (textoJSON) => {
        try {
          estado.dadosLocais = importarBackupAtomico(
            obterStorageSeguro(),
            textoJSON,
            gruposValidosIds,
          );
          estado.dadosBloqueados = false;
          limparAlerta();
          estado.telaConfig = {
            ...estado.telaConfig,
            backupPendente: null,
            mensagem: "Backup importado com sucesso.",
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            backupPendente: null,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível importar o backup.",
            tipoMensagem: "erro",
          };
          renderizarAbas("config");
        }
      },
      onApagarDados: () => {
        try {
          estado.dadosLocais = apagarDadosLocais(obterStorageSeguro());
          estado.dadosBloqueados = false;
          limparAlerta();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            colaboradorExcecoesId: null,
            formularioAberto: false,
            editandoId: null,
          };
          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoLimpeza: false,
            backupPendente: null,
            mensagem: "Todos os dados locais foram apagados.",
            tipoMensagem: "sucesso",
          };
          renderizarAbas();
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoLimpeza: false,
            mensagem: erro instanceof Error ? erro.message : "Erro ao apagar dados.",
            tipoMensagem: "erro",
          };
          renderizarAbas("config");
        }
      },
      onInstalarPWA: acionarInstalacaoPWA,
    });
  }
}

/* =========================================================
   TEMA, SPLASH, ACORDEÕES, SERVICE WORKER E CICLO DE VIDA
   ========================================================= */

function resolverTemaEfetivo(preferencia) {
  if (preferencia === "claro") return "claro";
  if (preferencia === "sistema") {
    const prefereClaro =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: light)").matches;
    return prefereClaro ? "claro" : "escuro";
  }
  return "escuro";
}

function aplicarTema(preferencia) {
  const efetivo = resolverTemaEfetivo(preferencia);
  document.documentElement.setAttribute("data-tema", efetivo);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", efetivo === "claro" ? "#f6f7f9" : "#090a0c");
  }
}

function definirTema(preferencia) {
  const valido = ["escuro", "claro", "sistema"].includes(preferencia) ? preferencia : "escuro";
  estado.temaPreferencia = valido;
  try {
    window.localStorage.setItem(CHAVE_TEMA, valido);
  } catch {
    // Ignora indisponibilidade de localStorage
  }

  if (!prefereMovimentoReduzido()) {
    document.documentElement.classList.add("tema-transicao");
    if (timerTransicaoTema !== null) clearTimeout(timerTransicaoTema);
    timerTransicaoTema = setTimeout(() => {
      document.documentElement.classList.remove("tema-transicao");
      timerTransicaoTema = null;
    }, 360);
  }

  aplicarTema(valido);
}

function configurarTema() {
  let salvo = "escuro";
  try {
    const lido = window.localStorage.getItem(CHAVE_TEMA);
    if (lido === "escuro" || lido === "claro" || lido === "sistema") {
      salvo = lido;
    }
  } catch {
    salvo = "escuro";
  }
  estado.temaPreferencia = salvo;
  aplicarTema(salvo);

  if (typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const listener = () => {
      if (estado.temaPreferencia === "sistema") {
        aplicarTema("sistema");
      }
    };
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", listener);
    }
  }
}

function configurarAvisoPrimeiraAbertura() {
  let jaVisto = false;
  try {
    jaVisto = window.localStorage.getItem(CHAVE_AVISO_VISTO) === "1";
  } catch {
    jaVisto = false;
  }

  if (!jaVisto) {
    elBannerPrimeiraAbertura.hidden = false;
  }

  elBtnFecharAviso.addEventListener("click", () => {
    elBannerPrimeiraAbertura.hidden = true;
    try {
      window.localStorage.setItem(CHAVE_AVISO_VISTO, "1");
    } catch {
      // Ignora indisponibilidade de localStorage
    }
  });
}

function configurarAnimacaoAcordeoes() {
  const animacoes = new WeakMap();

  document.addEventListener(
    "click",
    (evento) => {
      if (prefereMovimentoReduzido()) return;
      const alvo = evento.target instanceof Element ? evento.target : null;
      if (!alvo) return;
      const summary = alvo.closest("summary.acordeao-titulo");
      if (!summary) return;
      const details = summary.parentElement;
      if (!details || details.tagName !== "DETAILS" || typeof details.animate !== "function") {
        return;
      }

      evento.preventDefault();

      const animAnterior = animacoes.get(details);
      if (animAnterior) animAnterior.cancel();

      const alturaInicial = details.getBoundingClientRect().height;
      const estaAbrindo = !details.open;

      if (estaAbrindo) {
        details.open = true;
        const alturaFinal = details.scrollHeight;
        details.classList.add("animando");
        const anim = details.animate(
          [{ height: `${alturaInicial}px` }, { height: `${alturaFinal}px` }],
          { duration: 230, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
        animacoes.set(details, anim);
        anim.onfinish = () => {
          details.classList.remove("animando");
          animacoes.delete(details);
        };
        anim.oncancel = () => {
          details.classList.remove("animando");
        };
      } else {
        const estilo = window.getComputedStyle(details);
        const extras =
          parseFloat(estilo.paddingTop) +
          parseFloat(estilo.paddingBottom) +
          parseFloat(estilo.borderTopWidth) +
          parseFloat(estilo.borderBottomWidth);
        const alturaFechada = Math.ceil(summary.getBoundingClientRect().height + extras);
        details.classList.add("animando");
        const anim = details.animate(
          [{ height: `${alturaInicial}px` }, { height: `${alturaFechada}px` }],
          { duration: 190, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
        animacoes.set(details, anim);
        anim.onfinish = () => {
          details.open = false;
          details.classList.remove("animando");
          animacoes.delete(details);
        };
        anim.oncancel = () => {
          details.classList.remove("animando");
        };
      }
    },
    true,
  );
}

function exibirBannerAtualizacao(worker) {
  estado.swAguardando = worker;
  if (elBannerAtualizacao) {
    elBannerAtualizacao.hidden = false;
  }
}

function ativarAtualizacaoSW(worker) {
  if (!worker) return;
  atualizacaoSolicitada = true;
  if (elBtnAtualizarApp) {
    elBtnAtualizarApp.disabled = true;
    elBtnAtualizarApp.textContent = "Atualizando...";
  }
  worker.postMessage({ tipo: "ATIVAR_ATUALIZACAO" });
}

async function voltarAoDiaEAtualizar() {
  if (elBtnMarcaInicio) {
    elBtnMarcaInicio.classList.add("atualizando");
    setTimeout(() => {
      elBtnMarcaInicio.classList.remove("atualizando");
    }, 320);
  }

  if (estado.swAguardando) {
    ativarAtualizacaoSW(estado.swAguardando);
    return;
  }

  const hojeAtual = obterDataLocalHoje();
  if (hojeAtual !== estado.dataHojeISO) {
    estado.dataHojeISO = hojeAtual;
  }
  estado.telaDia = {
    ...estado.telaDia,
    dataSelecionada: estado.dataHojeISO,
    mensagem: null,
  };
  renderizarAbas("dia");
  navegarParaAba("dia");

  if (registroSW) {
    atualizarAoEncontrarSW = true;
    if (timerAtualizarMarca !== null) clearTimeout(timerAtualizarMarca);
    try {
      await registroSW.update();
      if (registroSW.waiting) {
        ativarAtualizacaoSW(registroSW.waiting);
        return;
      }
    } catch {
      // Offline ou indisponível
    } finally {
      timerAtualizarMarca = setTimeout(() => {
        atualizarAoEncontrarSW = false;
        timerAtualizarMarca = null;
      }, 6000);
    }
  }
}

function registrarServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  if (elBtnAtualizarApp) {
    elBtnAtualizarApp.addEventListener("click", () => {
      ativarAtualizacaoSW(estado.swAguardando);
    });
  }

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (atualizacaoSolicitada && !recarregouPorAtualizacao) {
      recarregouPorAtualizacao = true;
      window.location.reload();
    }
  });

  window.addEventListener("load", async () => {
    try {
      const registro = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
      registroSW = registro;

      if (registro.waiting) {
        if (atualizarAoEncontrarSW) {
          ativarAtualizacaoSW(registro.waiting);
        } else {
          exibirBannerAtualizacao(registro.waiting);
        }
      }

      registro.addEventListener("updatefound", () => {
        const novoWorker = registro.installing;
        if (!novoWorker) return;
        novoWorker.addEventListener("statechange", () => {
          if (novoWorker.state === "installed" && navigator.serviceWorker.controller) {
            if (atualizarAoEncontrarSW) {
              ativarAtualizacaoSW(novoWorker);
            } else {
              exibirBannerAtualizacao(novoWorker);
            }
          }
        });
      });
    } catch {
      // Não impede o uso caso o SW não registre
    }
  });
}

function configurarInstalacaoPWA() {
  if (estaEmModoStandalone()) {
    salvarAppJaInstalado(true);
  }

  window.addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault();
    salvarAppJaInstalado(false);
    estado.eventoInstalacaoPWA = evento;
    renderizarAbas("config");
  });

  window.addEventListener("appinstalled", () => {
    salvarAppJaInstalado(true);
    estado.eventoInstalacaoPWA = null;
    estado.telaConfig = {
      ...estado.telaConfig,
      mensagem: "Aplicativo instalado com sucesso.",
      tipoMensagem: "sucesso",
    };
    renderizarAbas("config");
  });
}

function agendarViradaMeiaNoite() {
  if (timerMeiaNoite !== null) clearTimeout(timerMeiaNoite);
  const agora = new Date();
  const proximaMeiaNoite = new Date(
    agora.getFullYear(),
    agora.getMonth(),
    agora.getDate() + 1,
    0,
    0,
    2,
  );
  const espera = Math.max(1000, proximaMeiaNoite.getTime() - agora.getTime());
  timerMeiaNoite = setTimeout(() => {
    const novoHoje = obterDataLocalHoje();
    if (novoHoje !== estado.dataHojeISO) {
      const estavaEmHoje = estado.telaDia.dataSelecionada === estado.dataHojeISO;
      estado.dataHojeISO = novoHoje;
      if (estavaEmHoje) {
        estado.telaDia.dataSelecionada = novoHoje;
      }
      renderizarAbas();
    }
    agendarViradaMeiaNoite();
  }, espera);
}

function registrarObservadoresDeCiclo() {
  agendarViradaMeiaNoite();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      const novoHoje = obterDataLocalHoje();
      if (novoHoje !== estado.dataHojeISO) {
        const estavaEmHoje = estado.telaDia.dataSelecionada === estado.dataHojeISO;
        estado.dataHojeISO = novoHoje;
        if (estavaEmHoje) {
          estado.telaDia.dataSelecionada = novoHoje;
        }
        renderizarAbas();
      }
    }
  });
}

function iniciarSplashSeNovaSessao() {
  let novaSessao = false;
  try {
    const salvo = window.localStorage.getItem(CHAVE_ULTIMA_SESSAO);
    if (!salvo) {
      novaSessao = true;
    } else {
      const ultimoTS = Number(salvo);
      novaSessao = !Number.isFinite(ultimoTS) || Date.now() - ultimoTS >= DURACAO_SESSAO_MS;
    }
    window.localStorage.setItem(CHAVE_ULTIMA_SESSAO, String(Date.now()));
  } catch {
    novaSessao = false;
  }

  if (!novaSessao || !elSplashAbertura || prefereMovimentoReduzido()) {
    return () => {};
  }

  elSplashAbertura.classList.remove("saindo");
  elSplashAbertura.hidden = false;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", "#0ea5e9");
  }

  const inicioTS = Date.now();
  return () => {
    const restante = Math.max(0, DURACAO_SPLASH_MS - (Date.now() - inicioTS));
    setTimeout(() => {
      aplicarTema(estado.temaPreferencia);
      elSplashAbertura.classList.add("saindo");
      setTimeout(() => {
        elSplashAbertura.hidden = true;
        elSplashAbertura.classList.remove("saindo");
      }, 320);
    }, restante);
  };
}

async function carregarDadosIniciais() {
  const [respGrupos, respFeriados] = await Promise.all([
    fetch("./data/grupos.json"),
    fetch("./data/feriados.json"),
  ]);

  if (!respGrupos.ok) {
    throw new Error("Não foi possível carregar os grupos de Prevenção de Perdas.");
  }
  if (!respFeriados.ok) {
    throw new Error("Não foi possível carregar o calendário de feriados.");
  }

  const gruposJson = await respGrupos.json();
  const feriadosJson = await respFeriados.json();

  validarGruposConfig(gruposJson);
  validarFeriadosConfig(feriadosJson);

  estado.gruposConfig = gruposJson;
  estado.feriados = feriadosJson;

  const gruposIds = gruposJson.grupos.map((g) => g.id);
  const resultadoLocal = carregarDadosLocais(obterStorageSeguro(), gruposIds);
  estado.dadosLocais = resultadoLocal.dados;
  estado.dadosBloqueados = resultadoLocal.bloqueado;

  if (resultadoLocal.erro) {
    mostrarAlerta(resultadoLocal.erro, resultadoLocal.bloqueado ? "erro" : "aviso");
  }

  solicitarPersistenciaArmazenamento();
}

async function iniciar() {
  configurarTema();
  const encerrarSplash = iniciarSplashSeNovaSessao();
  configurarAvisoPrimeiraAbertura();
  configurarAnimacaoAcordeoes();
  configurarInstalacaoPWA();
  registrarServiceWorker();

  window.addEventListener("resize", () => {
    alinharTrilhoNaAbaAtiva(false);
  });

  for (const botao of botoesNav) {
    botao.addEventListener("click", () => {
      navegarParaAba(botao.dataset.aba);
    });
  }

  if (elBtnMarcaInicio) {
    elBtnMarcaInicio.addEventListener("click", () => {
      voltarAoDiaEAtualizar();
    });
  }

  try {
    limparAlerta();
    await carregarDadosIniciais();
    registrarObservadoresDeCiclo();
    renderizarAbas();
    encerrarSplash();
  } catch (erro) {
    encerrarSplash();
    elSubtituloApp.textContent = "Erro ao carregar";
    mostrarAlerta(
      erro instanceof Error ? erro.message : "Erro inesperado ao carregar o app.",
      "erro",
    );
    elTrilhoAbas = null;
    paineisAbas = null;
    elConteudo.replaceChildren();
    const wrapper = document.createElement("div");
    wrapper.className = "conteudo-simples";
    const interno = document.createElement("div");
    interno.className = "conteudo-simples-interno";
    const cardErro = document.createElement("section");
    cardErro.className = "card";
    const p = document.createElement("p");
    p.className = "texto-suave";
    p.textContent =
      "Não foi possível inicializar o aplicativo. Recarregue a página para tentar novamente.";
    cardErro.append(p);
    interno.append(cardErro);
    wrapper.append(interno, criarRodapeApp());
    elConteudo.append(wrapper);
  }
}

iniciar();
