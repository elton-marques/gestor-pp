/**
 * Orquestrador principal do Gestor PP (Console Operacional de Prevenção de Perdas).
 * Sidebar fixa no desktop + navegação inferior própria no celular.
 */

import {
  obterDataLocalHoje,
  validarFeriadosConfig,
  validarGruposConfig,
} from "./motor.js";
import {
  adicionarColaborador,
  adicionarMissaoCatalogo,
  adicionarPosto,
  alternarAtivoColaborador,
  alternarPostoPreferencial,
  apagarDadosLocais,
  atualizarColaborador,
  carregarDadosLocais,
  criarDadosVazios,
  criarTrocaFolga,
  definirMinimoEquipeDia,
  editarTrocaFolga,
  excluirColaborador,
  importarBackupAtomico,
  importarListaColaboradores,
  limparAjustesDia,
  limparAlocacaoDia,
  removerAlocacaoMensal,
  removerExcecao,
  removerMissaoCatalogo,
  removerMissaoDia,
  removerPeriodoExcecoes,
  removerPosto,
  restaurarPostosPadrao,
  salvarAlocacaoDia,
  salvarAlocacaoMensal,
  salvarDadosLocais,
  salvarExcecaoPeriodo,
  salvarMissaoDia,
  salvarObservacaoDia,
  salvarProficienciaPosto,
  solicitarPersistenciaArmazenamento,
} from "./storage.js";
import {
  apagarDadosNuvemApi,
  atualizarUsuarioApi,
  carregarDadosNuvemApi,
  criarAdminInicialApi,
  criarUsuarioApi,
  excluirUsuarioApi,
  fazerLoginApi,
  fazerLogoutApi,
  listarUsuariosApi,
  obterSessaoApi,
  salvarDadosNuvemApi,
  trocarMinhaSenhaApi,
} from "./api.js";
import { renderDia } from "./views/dia.js";
import { renderSemana } from "./views/semana.js";
import { renderEquipe } from "./views/equipe.js";
import { renderConfig } from "./views/config.js";
import { renderTelaAuth } from "./views/auth.js";
import { HORARIO_ABERTURA_0700_ID } from "./disponibilidade.js";
import { criarEl, encurtarNomeColaborador, fecharPopoversAbertos } from "./ui.js";

const VERSAO_APP = "2.12.0";
const CHAVE_TEMA = "escala-gestor-pp:tema";
const CHAVE_AVISO_VISTO = "escala-gestor-pp:aviso-visto";
const CHAVE_APP_INSTALADO = "escala-gestor-pp:app-instalado";
const CHAVE_ULTIMA_SESSAO = "escala-gestor-pp:ultima-sessao";
const DURACAO_SESSAO_MS = 30 * 60 * 1000;
const DURACAO_SPLASH_MS = 720;
const ORDEM_ABAS = ["dia", "semana", "equipe", "config"];

const hojeInicial = obterDataLocalHoje();

const estado = {
  abaAtiva: "dia",
  temaPreferencia: "claro",
  dataHojeISO: hojeInicial,
  gruposConfig: null,
  feriados: {},
  dadosLocais: criarDadosVazios(),
  dadosBloqueados: false,
  auth: {
    verificado: false,
    autenticado: false,
    precisaSetup: false,
    requerCodigoSetup: false,
    usuario: null,
    carregando: false,
    erro: null,
    mensagem: null,
  },
  nuvem: {
    ativa: false,
    versao: 0,
    atualizadoEm: null,
    atualizadoPor: null,
    status: "sincronizado", // "sincronizado" | "salvando" | "offline" | "conflito"
    migracaoLocalPendente: false,
  },
  telaDia: {
    dataSelecionada: hojeInicial,
    filtroTurno: "todos",
    filtroCategoria: "todas",
    filtroCargo: "todos",
    modalPosto: null,
    modalQrf: null,
    modalMissao: null,
    confirmacao: null,
    modalAusenciaAberto: false,
    ausenciaColabId: null,
    erroModalAusencia: null,
    confirmandoRemocaoAusenciaKey: null,
    ausenciaForm: {
      aba: "atestado",
      dataInicio: hojeInicial,
      usarPeriodo: false,
      dataFim: hojeInicial,
      tipo: "atestado",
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
  telaSemana: {
    dataReferenciaISO: hojeInicial,
  },
  telaEquipe: {
    subAba: "equipe",
    filtroTipoAusencia: "todas",
    profModo: "posto",
    profPostoSelecionado: "CFTV",
    profFiltroNivel: "todos",
    profColabSelecionadoId: null,
    profFiltroLacuna: "todos",
    profFiltroPostoColab: "todos",
    profMatrizFiltro: "todos",
    profMatrizOrdem: "nome",
    busca: "",
    filtroPerfil: "todos",
    filtroTurno: "todos",
    filtroGrupo: "todos",
    mostrarInativos: false,
    modalAberto: null,
    modalColaboradorId: null,
    modalAusenciaColabId: null,
    modalAusenciaGlobal: false,
    confirmandoExclusaoId: null,
    confirmandoRemocaoAusenciaKey: null,
    confirmandoRemocaoMensalMes: null,
    erroModal: null,
    mesMensalSelecionado: hojeInicial.slice(0, 7),
    importacao: {
      texto: "",
      modo: "mesclar",
      previa: null,
    },
    excecaoForm: {
      aba: "atestado",
      dataInicio: hojeInicial,
      usarPeriodo: false,
      dataFim: hojeInicial,
      tipo: "atestado",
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
    secaoAtiva: "conta",
    backupPendente: null,
    confirmandoLimpeza: false,
    confirmandoRemocaoPosto: null,
    confirmandoRemocaoMissao: null,
    confirmandoRestaurarPostos: false,
    usuarios: null,
    redefinindoSenhaUsuarioId: null,
    confirmandoExclusaoUsuarioId: null,
    mensagem: null,
    tipoMensagem: "sucesso",
  },
  eventoInstalacaoPWA: null,
  swAguardando: null,
};

const elTelaAuth = document.getElementById("tela-auth");
const elConsoleShell = document.getElementById("console-shell");
const elNavMobile = document.getElementById("nav-mobile");
const elSidebarConta = document.getElementById("sidebar-conta");
const elBannerMigracao = document.getElementById("banner-migracao");
const elConteudo = document.getElementById("conteudo-principal");
const elBtnMarcaInicio = document.getElementById("btn-marca-inicio");
const elBtnMarcaSidebar = document.getElementById("btn-marca-sidebar");
const elSubtituloApp = document.getElementById("subtitulo-app");
const elSidebarResumo = document.getElementById("sidebar-resumo-equipe");
const elBannerAlerta = document.getElementById("banner-alerta");
const elBannerPrimeiraAbertura = document.getElementById("banner-primeira-abertura");
const elBtnFecharAviso = document.getElementById("btn-fechar-aviso");
const elBannerAtualizacao = document.getElementById("banner-atualizacao");
const elBtnAtualizarApp = document.getElementById("btn-atualizar-app");
const elSplashAbertura = document.getElementById("splash-abertura");
const elModalApp = document.getElementById("modal-app");
const botoesNav = Array.from(document.querySelectorAll(".nav-item[data-aba]"));

let timerMeiaNoite = null;
let timerPollingNuvem = null;
let syncEmAndamento = false;
let syncPendente = false;
let syncForcarPendente = false;
let atualizacaoSolicitada = false;
let recarregouPorAtualizacao = false;
let registroSW = null;
let atualizarAoEncontrarSW = false;
let timerAtualizarMarca = null;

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

  const creditos = document.createElement("p");
  creditos.className = "rodape-texto";
  creditos.append(document.createTextNode(`Gestor PP v${VERSAO_APP} · Desenvolvido por `));
  const link = document.createElement("a");
  link.className = "link-discreto";
  link.href = "https://eltonmarques.com";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Elton Marques";
  creditos.append(link);

  const divisor = document.createElement("span");
  divisor.className = "rodape-divisor";
  divisor.setAttribute("aria-hidden", "true");

  const aviso = document.createElement("p");
  aviso.className = "rodape-aviso";
  aviso.textContent =
    "Ferramenta independente e não oficial. Acesso restrito por login individual com sincronização na nuvem. Em caso de dúvida, confirme na escala oficial.";

  rodape.append(creditos, divisor, aviso);
  return rodape;
}

function atualizarBannerMigracao() {
  if (!elBannerMigracao) return;
  const qtdLocais = estado.dadosLocais.colaboradores.length;
  if (!estado.auth.autenticado || !estado.nuvem.migracaoLocalPendente || qtdLocais === 0) {
    elBannerMigracao.hidden = true;
    elBannerMigracao.replaceChildren();
    return;
  }

  const btnEnviar = criarEl("button", {
    className: "btn btn-primario btn-compacto",
    text: "Enviar equipe para a nuvem",
    attrs: { type: "button" },
  });
  btnEnviar.addEventListener("click", async () => {
    btnEnviar.disabled = true;
    btnEnviar.textContent = "Enviando...";
    await agendarSyncNuvem({ forcarSobrescrita: true });
    estado.nuvem.migracaoLocalPendente = false;
    atualizarBannerMigracao();
    renderizarAbaAtiva();
  });

  elBannerMigracao.replaceChildren(
    criarEl("div", { className: "banner-aviso-conteudo" }, [
      criarEl("p", {
        className: "banner-aviso-texto",
        text: `Encontramos ${qtdLocais} colaborador(es) salvos neste aparelho e a nuvem ainda está vazia. Envie agora para sincronizar com o computador da gestão e outros aparelhos.`,
      }),
      btnEnviar,
    ]),
  );
  elBannerMigracao.hidden = false;
}

function atualizarCabecalho() {
  const ativos = estado.dadosLocais.colaboradores.filter((c) => c.ativo !== false).length;
  const textoStatus =
    estado.nuvem.status === "salvando"
      ? "Salvando na nuvem..."
      : estado.nuvem.status === "offline"
        ? "Offline (cache local)"
        : ativos > 0
          ? `${ativos} ${ativos === 1 ? "ativo" : "ativos"} · Nuvem`
          : "Nuvem conectada";

  if (elSubtituloApp) {
    elSubtituloApp.textContent =
      ativos > 0 ? `Prevenção de Perdas · ${ativos} ativos` : "Prevenção de Perdas";
  }
  if (elSidebarResumo) {
    elSidebarResumo.textContent = textoStatus;
  }
  if (elSidebarConta) {
    if (estado.auth.autenticado && estado.auth.usuario) {
      const btnSairSide = criarEl("button", {
        className: "btn-link-micro",
        text: "Sair",
        attrs: { type: "button" },
      });
      btnSairSide.addEventListener("click", () => executarLogout());
      elSidebarConta.replaceChildren(
        criarEl("div", { className: "sidebar-conta-info" }, [
          criarEl("strong", {
            className: "sidebar-conta-nome",
            text: estado.auth.usuario.nomeExibicao,
          }),
          criarEl("span", {
            className: "sidebar-conta-user",
            text: `@${estado.auth.usuario.username}`,
          }),
        ]),
        btnSairSide,
      );
    } else {
      elSidebarConta.replaceChildren();
    }
  }
  atualizarBannerMigracao();
}

function exibirInterfaceAutenticada(mostrar) {
  if (elConsoleShell) elConsoleShell.hidden = !mostrar;
  if (elNavMobile) elNavMobile.hidden = !mostrar;
  if (elTelaAuth) elTelaAuth.hidden = mostrar;
}

function renderizarFluxoAuth() {
  exibirInterfaceAutenticada(false);
  if (!elTelaAuth) return;

  const modo = estado.auth.precisaSetup
    ? "setup"
    : estado.auth.autenticado && estado.auth.usuario?.trocarSenhaObrigatorio
      ? "trocar_senha"
      : "login";

  renderTelaAuth(elTelaAuth, {
    modo,
    usuario: estado.auth.usuario,
    requerCodigoSetup: estado.auth.requerCodigoSetup,
    carregando: estado.auth.carregando,
    erro: estado.auth.erro,
    mensagem: estado.auth.mensagem,
    onSetup: async ({ nomeExibicao, username, senha, confirmarSenha, codigoSetup }) => {
      if (senha !== confirmarSenha) {
        estado.auth.erro = "As senhas digitadas não conferem.";
        renderizarFluxoAuth();
        return;
      }
      estado.auth.carregando = true;
      estado.auth.erro = null;
      renderizarFluxoAuth();

      const res = await criarAdminInicialApi({ username, nomeExibicao, senha, codigoSetup });
      estado.auth.carregando = false;
      if (!res.ok) {
        estado.auth.erro = res.erro;
        renderizarFluxoAuth();
        return;
      }
      estado.auth.autenticado = true;
      estado.auth.precisaSetup = false;
      estado.auth.usuario = res.dados.usuario;
      estado.auth.erro = null;
      await concluirEntradaAutenticada();
    },
    onLogin: async ({ username, senha }) => {
      estado.auth.carregando = true;
      estado.auth.erro = null;
      renderizarFluxoAuth();

      const res = await fazerLoginApi({ username, senha });
      estado.auth.carregando = false;
      if (!res.ok) {
        estado.auth.erro = res.erro;
        renderizarFluxoAuth();
        return;
      }
      estado.auth.autenticado = true;
      estado.auth.precisaSetup = false;
      estado.auth.usuario = res.dados.usuario;
      estado.auth.erro = null;
      if (estado.auth.usuario.trocarSenhaObrigatorio) {
        renderizarFluxoAuth();
        return;
      }
      await concluirEntradaAutenticada();
    },
    onTrocarSenha: async ({ senhaAtual, novaSenha, confirmarSenha }) => {
      if (novaSenha !== confirmarSenha) {
        estado.auth.erro = "A confirmação da nova senha não confere.";
        renderizarFluxoAuth();
        return;
      }
      estado.auth.carregando = true;
      estado.auth.erro = null;
      renderizarFluxoAuth();

      const res = await trocarMinhaSenhaApi({ senhaAtual, novaSenha });
      estado.auth.carregando = false;
      if (!res.ok) {
        estado.auth.erro = res.erro;
        renderizarFluxoAuth();
        return;
      }
      estado.auth.usuario = res.dados.usuario;
      estado.auth.erro = null;
      await concluirEntradaAutenticada();
    },
    onSair: () => executarLogout(),
  });
}

async function executarLogout(mensagemAviso = null) {
  if (timerPollingNuvem !== null) {
    clearInterval(timerPollingNuvem);
    timerPollingNuvem = null;
  }
  await fazerLogoutApi();
  estado.auth = {
    ...estado.auth,
    autenticado: false,
    usuario: null,
    carregando: false,
    erro: null,
    mensagem: mensagemAviso,
  };
  estado.nuvem = {
    ativa: false,
    versao: 0,
    atualizadoEm: null,
    atualizadoPor: null,
    status: "sincronizado",
    migracaoLocalPendente: false,
  };
  estado.telaConfig.usuarios = null;
  limparAlerta();
  renderizarFluxoAuth();
}

async function carregarDadosDaNuvem({ silencioso = false } = {}) {
  const res = await carregarDadosNuvemApi();
  if (!res.ok) {
    if (res.status === 401) {
      await executarLogout("Sua sessão foi encerrada. Faça login novamente.");
      return false;
    }
    if (res.offline) {
      estado.nuvem.status = "offline";
      atualizarCabecalho();
      if (!silencioso) {
        mostrarAlerta("Sem conexão com a nuvem. Exibindo últimos dados salvos neste aparelho.", "aviso");
      }
      return false;
    }
    if (!silencioso) {
      mostrarAlerta(res.erro || "Erro ao carregar dados da nuvem.", "erro");
    }
    return false;
  }

  estado.nuvem.ativa = true;
  estado.nuvem.status = "sincronizado";
  const versaoRemota = Number(res.dados.versao || 0);
  const dadosRemotos = res.dados.dados;

  if (dadosRemotos && versaoRemota > 0) {
    const mudou = versaoRemota !== estado.nuvem.versao;
    estado.nuvem.versao = versaoRemota;
    estado.nuvem.atualizadoEm = res.dados.atualizadoEm || null;
    estado.nuvem.atualizadoPor = res.dados.atualizadoPor || null;
    estado.nuvem.migracaoLocalPendente = false;

    const gruposIds = obterGruposValidosIds();
    const precisaPersistirMigracaoProf =
      Array.isArray(dadosRemotos.colaboradores) &&
      dadosRemotos.colaboradores.some((c) => c && c.proficienciaInicializada !== true);
    try {
      estado.dadosLocais = salvarDadosLocais(obterStorageSeguro(), dadosRemotos, {
        gruposValidosIds: gruposIds,
        permitirSobrescreverBloqueado: true,
      });
      estado.dadosBloqueados = false;
    } catch {
      estado.dadosLocais = dadosRemotos;
    }

    if (precisaPersistirMigracaoProf) {
      agendarSyncNuvem();
    }

    if (mudou && !silencioso) {
      limparAlerta();
    }
    return mudou;
  }

  // Nuvem ainda está vazia: preserva os dados locais existentes e oferece migração em 1 clique
  estado.nuvem.versao = 0;
  estado.nuvem.atualizadoEm = null;
  estado.nuvem.atualizadoPor = null;
  if (estado.dadosLocais.colaboradores.length > 0) {
    estado.nuvem.migracaoLocalPendente = true;
  }
  return false;
}

async function agendarSyncNuvem({ forcarSobrescrita = false } = {}) {
  if (!estado.auth.autenticado) return;
  if (syncEmAndamento) {
    syncPendente = true;
    if (forcarSobrescrita) syncForcarPendente = true;
    return;
  }

  syncEmAndamento = true;
  estado.nuvem.status = "salvando";
  atualizarCabecalho();

  try {
    const res = await salvarDadosNuvemApi({
      dados: estado.dadosLocais,
      versaoBase: estado.nuvem.versao,
      forcarSobrescrita,
    });

    if (res.ok) {
      estado.nuvem.ativa = true;
      estado.nuvem.versao = Number(res.dados.versao || estado.nuvem.versao + 1);
      estado.nuvem.atualizadoEm = res.dados.atualizadoEm || null;
      estado.nuvem.atualizadoPor = res.dados.atualizadoPor || estado.auth.usuario?.username || null;
      estado.nuvem.status = "sincronizado";
      estado.nuvem.migracaoLocalPendente = false;
      limparAlerta();
    } else if (res.status === 401) {
      await executarLogout("Sua sessão expirou ou foi encerrada. Faça login novamente.");
      return;
    } else if (res.status === 409 && res.dados && res.dados.dados) {
      estado.nuvem.versao = Number(res.dados.versao || estado.nuvem.versao);
      estado.nuvem.atualizadoEm = res.dados.atualizadoEm || null;
      estado.nuvem.atualizadoPor = res.dados.atualizadoPor || null;
      estado.nuvem.status = "sincronizado";
      try {
        estado.dadosLocais = salvarDadosLocais(obterStorageSeguro(), res.dados.dados, {
          gruposValidosIds: obterGruposValidosIds(),
          permitirSobrescreverBloqueado: true,
        });
      } catch {
        estado.dadosLocais = res.dados.dados;
      }
      mostrarAlerta(res.erro || "Outro gestor atualizou a escala antes. Dados sincronizados.", "aviso");
      renderizarAbaAtiva();
    } else if (res.offline) {
      estado.nuvem.status = "offline";
      mostrarAlerta(
        "Sem conexão com a nuvem. Alteração salva localmente; clique em Sincronizar quando a internet voltar.",
        "aviso",
      );
    } else {
      estado.nuvem.status = "offline";
      mostrarAlerta(res.erro || "Não foi possível salvar na nuvem.", "erro");
    }
  } finally {
    syncEmAndamento = false;
    atualizarCabecalho();
    if (syncPendente) {
      const forcarProx = syncForcarPendente;
      syncPendente = false;
      syncForcarPendente = false;
      agendarSyncNuvem({ forcarSobrescrita: forcarProx });
    }
  }
}

async function carregarListaUsuariosAdmin() {
  if (!estado.auth.autenticado || estado.auth.usuario?.papel !== "admin") return;
  const res = await listarUsuariosApi();
  if (!res.ok) {
    if (res.status === 401) {
      await executarLogout("Sessão expirada.");
      return;
    }
    estado.telaConfig = {
      ...estado.telaConfig,
      mensagem: res.erro || "Não foi possível carregar os usuários.",
      tipoMensagem: "erro",
    };
    renderizarAbaAtiva();
    return;
  }
  estado.telaConfig = {
    ...estado.telaConfig,
    usuarios: res.dados.usuarios || [],
  };
  if (estado.abaAtiva === "config") {
    renderizarAbaAtiva();
  }
}

function iniciarPollingNuvem() {
  if (timerPollingNuvem !== null) clearInterval(timerPollingNuvem);
  timerPollingNuvem = setInterval(async () => {
    if (
      !estado.auth.autenticado ||
      document.visibilityState !== "visible" ||
      syncEmAndamento ||
      estado.nuvem.migracaoLocalPendente ||
      (elModalApp && elModalApp.open)
    ) {
      return;
    }
    const mudou = await carregarDadosDaNuvem({ silencioso: true });
    if (mudou) {
      renderizarAbaAtiva();
    }
  }, 30000);
}

async function concluirEntradaAutenticada() {
  exibirInterfaceAutenticada(true);
  await carregarDadosDaNuvem({ silencioso: false });
  iniciarPollingNuvem();
  renderizarAbaAtiva();
  if (estado.auth.usuario?.papel === "admin") {
    carregarListaUsuariosAdmin();
  }
}

function atualizarNavegacao() {
  for (const botao of botoesNav) {
    const ativo = botao.dataset.aba === estado.abaAtiva;
    botao.setAttribute("aria-current", ativo ? "page" : "false");
  }
}

function resetarEstadoVisualAba(aba, { preservarDataDia = false } = {}) {
  fecharPopoversAbertos();
  if (elModalApp && elModalApp.open) {
    elModalApp.close();
  }

  estado.telaDia.modalPosto = null;
  estado.telaDia.modalQrf = null;
  estado.telaDia.modalMissao = null;
  estado.telaDia.confirmacao = null;
  estado.telaDia.modalAusenciaAberto = false;
  estado.telaDia.erroModalAusencia = null;
  estado.telaDia.confirmandoRemocaoAusenciaKey = null;
  estado.telaEquipe.modalAberto = null;
  estado.telaEquipe.modalColaboradorId = null;
  estado.telaEquipe.modalAusenciaColabId = null;
  estado.telaEquipe.modalAusenciaGlobal = false;
  estado.telaEquipe.confirmandoExclusaoId = null;
  estado.telaEquipe.confirmandoRemocaoAusenciaKey = null;
  estado.telaEquipe.confirmandoRemocaoMensalMes = null;
  estado.telaEquipe.erroModal = null;

  if (aba === "dia") {
    estado.telaDia = {
      ...estado.telaDia,
      dataSelecionada: preservarDataDia ? estado.telaDia.dataSelecionada : estado.dataHojeISO,
      filtroTurno: "todos",
      filtroCategoria: "todas",
      filtroCargo: "todos",
      modalPosto: null,
      modalQrf: null,
      modalMissao: null,
      confirmacao: null,
      modalAusenciaAberto: false,
      erroModalAusencia: null,
      confirmandoRemocaoAusenciaKey: null,
      mensagem: null,
    };
  } else if (aba === "semana") {
    estado.telaSemana = {
      dataReferenciaISO: estado.dataHojeISO,
    };
  } else if (aba === "equipe") {
    estado.telaEquipe = {
      ...estado.telaEquipe,
      subAba: "equipe",
      filtroTipoAusencia: "todas",
      profModo: "posto",
      profFiltroNivel: "todos",
      profColabSelecionadoId: null,
      profFiltroLacuna: "todos",
      profFiltroPostoColab: "todos",
      profMatrizFiltro: "todos",
      profMatrizOrdem: "nome",
      busca: "",
      filtroPerfil: "todos",
      filtroTurno: "todos",
      filtroGrupo: "todos",
      mostrarInativos: false,
      modalAberto: null,
      modalColaboradorId: null,
      modalAusenciaColabId: null,
      modalAusenciaGlobal: false,
      confirmandoExclusaoId: null,
      erroModal: null,
      mensagem: null,
    };
  } else if (aba === "config") {
    estado.telaConfig = {
      ...estado.telaConfig,
      secaoAtiva: "conta",
      backupPendente: null,
      confirmandoLimpeza: false,
      confirmandoRemocaoPosto: null,
      confirmandoRemocaoMissao: null,
      confirmandoRestaurarPostos: false,
      redefinindoSenhaUsuarioId: null,
      confirmandoExclusaoUsuarioId: null,
      mensagem: null,
      tipoMensagem: "sucesso",
    };
    if (estado.auth.usuario?.papel === "admin") {
      carregarListaUsuariosAdmin();
    }
  }
}

function navegarParaAba(novaAba, opcoes = {}) {
  if (!ORDEM_ABAS.includes(novaAba)) return;
  resetarEstadoVisualAba(novaAba, opcoes);
  estado.abaAtiva = novaAba;
  atualizarNavegacao();
  renderizarAbaAtiva();
  window.scrollTo({ top: 0, behavior: "instant" });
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
    if (valor) window.localStorage.setItem(CHAVE_APP_INSTALADO, "1");
    else window.localStorage.removeItem(CHAVE_APP_INSTALADO);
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
    // Usuário cancelou
  } finally {
    estado.eventoInstalacaoPWA = null;
    if (estado.abaAtiva === "config") renderizarAbaAtiva();
  }
}

function renderizarAbaAtiva() {
  atualizarCabecalho();
  atualizarNavegacao();

  const container = document.createElement("div");
  container.className = "console-container";
  const gruposValidosIds = obterGruposValidosIds();

  if (estado.abaAtiva === "dia") {
    renderDia(container, {
      gruposConfig: estado.gruposConfig,
      feriados: estado.feriados,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      estadoDia: estado.telaDia,
      modalEl: elModalApp,
      onAtualizarEstadoDia: (parcial) => {
        estado.telaDia = { ...estado.telaDia, ...parcial };
        renderizarAbaAtiva();
      },
      onSalvarAlocacao: (params) => {
        try {
          estado.dadosLocais = salvarAlocacaoDia(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaDia = { ...estado.telaDia, mensagem: null };
          agendarSyncNuvem();
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao salvar alocação.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onDefinirAbertura0700: ({ dataISO, colaboradorId, ehDiaEspecial = false }) => {
        try {
          let atual = estado.dadosLocais;
          const alocDia = atual.escalaDiaria?.[dataISO]?.alocacoes || {};
          const horarioNormalAbertura = ehDiaEspecial ? "dom_0845" : "";

          // Restaura eventual outro colaborador que estava às 07:00 de volta ao horário padrão da Abertura
          for (const [idExistente, reg] of Object.entries(alocDia)) {
            if (
              idExistente !== colaboradorId &&
              reg &&
              reg.turno === "abertura" &&
              reg.horario === HORARIO_ABERTURA_0700_ID
            ) {
              atual = salvarAlocacaoDia(obterStorageSeguro(), atual, {
                dataISO,
                colaboradorId: idExistente,
                turno: reg.turno,
                posto: reg.posto || "",
                obs: reg.obs || "",
                horario: horarioNormalAbertura,
                intervalo: reg.intervalo || "",
                bloqueado: estado.dadosBloqueados,
              });
            }
          }

          if (colaboradorId) {
            const regAlvo = atual.escalaDiaria?.[dataISO]?.alocacoes?.[colaboradorId];
            if (!regAlvo || regAlvo.turno !== "abertura") {
              throw new Error("Aloque o colaborador na Abertura antes de defini-lo para 07:00.");
            }
            atual = salvarAlocacaoDia(obterStorageSeguro(), atual, {
              dataISO,
              colaboradorId,
              turno: "abertura",
              posto: regAlvo.posto || "",
              obs: regAlvo.obs || "",
              horario: HORARIO_ABERTURA_0700_ID,
              intervalo: regAlvo.intervalo || "",
              bloqueado: estado.dadosBloqueados,
            });
          }

          estado.dadosLocais = atual;
          estado.telaDia = { ...estado.telaDia, mensagem: null };
          agendarSyncNuvem();
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem:
              erro instanceof Error ? erro.message : "Erro ao definir responsável pela abertura 07:00.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onAplicarSugestoesTurno: ({ dataISO, alocacoes }) => {
        try {
          let atual = estado.dadosLocais;
          for (const item of alocacoes || []) {
            atual = salvarAlocacaoDia(obterStorageSeguro(), atual, {
              dataISO,
              colaboradorId: item.colaboradorId,
              turno: item.turno,
              posto: item.posto,
              obs: item.obs || "",
              horario: item.horario || "",
              intervalo: item.intervalo || "",
              bloqueado: estado.dadosBloqueados,
            });
          }
          estado.dadosLocais = atual;
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: `${(alocacoes || []).length} sugestão(ões) aplicada(s) no turno.`,
            tipoMensagem: "sucesso",
          };
          agendarSyncNuvem();
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao aplicar sugestões.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onLimparAlocacao: ({ dataISO, colaboradorId, manterModal = false }) => {
        try {
          estado.dadosLocais = limparAlocacaoDia(obterStorageSeguro(), estado.dadosLocais, {
            dataISO,
            colaboradorId,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaDia = {
            ...estado.telaDia,
            modalPosto: manterModal ? estado.telaDia.modalPosto : null,
            mensagem: null,
          };
          agendarSyncNuvem();
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao remover alocação.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onSalvarObservacaoDia: (params) => {
        try {
          estado.dadosLocais = salvarObservacaoDia(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao salvar observação do dia.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onLimparAjustesDia: ({ dataISO }) => {
        try {
          estado.dadosLocais = limparAjustesDia(obterStorageSeguro(), estado.dadosLocais, {
            dataISO,
            bloqueado: estado.dadosBloqueados,
          });
          estado.telaDia = {
            ...estado.telaDia,
            modalPosto: null,
            modalMissao: null,
            mensagem: "Escala do dia limpa. Os colaboradores voltaram para disponíveis sem posto.",
            tipoMensagem: "sucesso",
          };
          agendarSyncNuvem();
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao limpar escala do dia.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onSalvarMissaoDia: (params) => {
        try {
          estado.dadosLocais = salvarMissaoDia(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaDia = {
            ...estado.telaDia,
            modalMissao: null,
            mensagem: `Missão "${params.nome}" salva na escala do dia.`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            modalMissao: estado.telaDia.modalMissao
              ? {
                  ...estado.telaDia.modalMissao,
                  erro: erro instanceof Error ? erro.message : "Erro ao salvar missão.",
                }
              : null,
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverMissaoDia: ({ dataISO, missaoId }) => {
        try {
          estado.dadosLocais = removerMissaoDia(obterStorageSeguro(), estado.dadosLocais, {
            dataISO,
            missaoId,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaDia = {
            ...estado.telaDia,
            confirmacao: null,
            mensagem: "Missão removida da escala do dia.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            mensagem: erro instanceof Error ? erro.message : "Erro ao remover missão.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onSalvarExcecaoPeriodo: (params) => {
        try {
          estado.dadosLocais = salvarExcecaoPeriodo(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaDia = {
            ...estado.telaDia,
            modalAusenciaAberto: false,
            erroModalAusencia: null,
            mensagem:
              params.inicioISO === params.fimISO
                ? "Ausência registrada com sucesso."
                : "Período de ausência registrado com sucesso.",
            tipoMensagem: "sucesso",
            ausenciaForm: { ...estado.telaDia.ausenciaForm, obs: "", conflitoPendente: null },
          };
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            erroModalAusencia: erro instanceof Error ? erro.message : "Erro ao salvar ausência.",
          };
        }
        renderizarAbaAtiva();
      },
      onCriarTroca: (params) => {
        try {
          estado.dadosLocais = criarTrocaFolga(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            feriados: estado.feriados,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaDia = {
            ...estado.telaDia,
            modalAusenciaAberto: false,
            erroModalAusencia: null,
            mensagem: "Troca de folga registrada com sucesso.",
            tipoMensagem: "sucesso",
            ausenciaForm: {
              ...estado.telaDia.ausenciaForm,
              trocaDataTrabalho: "",
              trocaObs: "",
            },
          };
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            erroModalAusencia: erro instanceof Error ? erro.message : "Erro ao registrar troca.",
          };
        }
        renderizarAbaAtiva();
      },
      onEditarTroca: (params) => {
        try {
          estado.dadosLocais = editarTrocaFolga(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            feriados: estado.feriados,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaDia = {
            ...estado.telaDia,
            modalAusenciaAberto: false,
            erroModalAusencia: null,
            mensagem: "Troca de folga atualizada.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            erroModalAusencia: erro instanceof Error ? erro.message : "Erro ao atualizar troca.",
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverExcecao: (params) => {
        try {
          estado.dadosLocais = removerExcecao(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaDia = { ...estado.telaDia, erroModalAusencia: null };
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            erroModalAusencia: erro instanceof Error ? erro.message : "Erro ao remover registro.",
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverPeriodoExcecoes: (params) => {
        try {
          estado.dadosLocais = removerPeriodoExcecoes(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaDia = { ...estado.telaDia, erroModalAusencia: null };
        } catch (erro) {
          estado.telaDia = {
            ...estado.telaDia,
            erroModalAusencia: erro instanceof Error ? erro.message : "Erro ao remover período.",
          };
        }
        renderizarAbaAtiva();
      },
      onIrParaEquipe: () => {
        estado.telaEquipe = {
          ...estado.telaEquipe,
          modalAberto: null,
        };
        navegarParaAba("equipe");
      },
    });
  } else if (estado.abaAtiva === "semana") {
    renderSemana(container, {
      gruposConfig: estado.gruposConfig,
      feriados: estado.feriados,
      dadosLocais: estado.dadosLocais,
      dataHojeISO: estado.dataHojeISO,
      estadoSemana: estado.telaSemana,
      onAtualizarEstadoSemana: (parcial) => {
        estado.telaSemana = { ...estado.telaSemana, ...parcial };
        renderizarAbaAtiva();
      },
      onAbrirDia: (dataISO) => {
        estado.telaDia = {
          ...estado.telaDia,
          dataSelecionada: dataISO,
          modalPosto: null,
          mensagem: null,
        };
        navegarParaAba("dia", { preservarDataDia: true });
      },
      onIrParaEquipe: () => {
        navegarParaAba("equipe");
      },
    });
  } else if (estado.abaAtiva === "equipe") {
    renderEquipe(container, {
      gruposConfig: estado.gruposConfig,
      feriados: estado.feriados,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      estadoEquipe: estado.telaEquipe,
      modalEl: elModalApp,
      onAtualizarEstadoEquipe: (parcial) => {
        estado.telaEquipe = { ...estado.telaEquipe, ...parcial };
        renderizarAbaAtiva();
      },
      onAdicionarColaborador: (payload) => {
        try {
          const { dados, colaborador } = adicionarColaborador(
            obterStorageSeguro(),
            estado.dadosLocais,
            { ...payload, gruposValidosIds, bloqueado: estado.dadosBloqueados },
          );
          estado.dadosLocais = dados;
          agendarSyncNuvem();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            modalAberto: null,
            modalColaboradorId: null,
            erroModal: null,
            mensagem: `${encurtarNomeColaborador(colaborador.nome)} adicionado(a) à equipe.`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao adicionar colaborador.",
          };
        }
        renderizarAbaAtiva();
      },
      onAtualizarColaborador: (payload) => {
        try {
          estado.dadosLocais = atualizarColaborador(obterStorageSeguro(), estado.dadosLocais, {
            ...payload,
            gruposValidosIds,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            modalAberto: null,
            modalColaboradorId: null,
            confirmandoExclusaoId: null,
            erroModal: null,
            mensagem: "Dados do colaborador atualizados.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao atualizar colaborador.",
          };
        }
        renderizarAbaAtiva();
      },
      onAlternarAtivoColaborador: ({ colaboradorId, ativo }) => {
        try {
          estado.dadosLocais = alternarAtivoColaborador(
            obterStorageSeguro(),
            estado.dadosLocais,
            { colaboradorId, ativo, gruposValidosIds, bloqueado: estado.dadosBloqueados },
          );
          agendarSyncNuvem();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            modalAberto: null,
            modalColaboradorId: null,
            confirmandoExclusaoId: null,
            mensagem: ativo
              ? "Colaborador reativado na equipe."
              : "Colaborador desativado. O histórico foi preservado.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao alterar status.",
          };
        }
        renderizarAbaAtiva();
      },
      onExcluirColaborador: ({ colaboradorId, nome }) => {
        try {
          estado.dadosLocais = excluirColaborador(obterStorageSeguro(), estado.dadosLocais, {
            colaboradorId,
            gruposValidosIds,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            modalAberto: null,
            modalColaboradorId: null,
            confirmandoExclusaoId: null,
            mensagem: `${nome} foi excluído(a) permanentemente.`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            confirmandoExclusaoId: null,
            erroModal: erro instanceof Error ? erro.message : "Erro ao excluir colaborador.",
          };
        }
        renderizarAbaAtiva();
      },
      onImportarListaColaboradores: ({ itens, modo }) => {
        try {
          const { dados, resumo } = importarListaColaboradores(
            obterStorageSeguro(),
            estado.dadosLocais,
            { itens, modo, gruposValidosIds, bloqueado: estado.dadosBloqueados },
          );
          estado.dadosLocais = dados;
          agendarSyncNuvem();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            modalAberto: null,
            erroModal: null,
            importacao: { texto: "", modo: "mesclar", previa: null },
            mensagem: `Importação concluída: ${resumo.adicionados} adicionado(s) e ${resumo.atualizados} atualizado(s).`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao importar lista.",
          };
        }
        renderizarAbaAtiva();
      },
      onSalvarAlocacaoMensal: (params) => {
        try {
          estado.dadosLocais = salvarAlocacaoMensal(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            gruposValidosIds,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: null,
          };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao salvar definição mensal.",
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverAlocacaoMensal: (params) => {
        try {
          estado.dadosLocais = removerAlocacaoMensal(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            gruposValidosIds,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaEquipe = { ...estado.telaEquipe, erroModal: null };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao remover definição mensal.",
          };
        }
        renderizarAbaAtiva();
      },
      onSalvarExcecaoPeriodo: (params) => {
        try {
          estado.dadosLocais = salvarExcecaoPeriodo(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            modalAberto: null,
            erroModal: null,
            mensagem:
              params.inicioISO === params.fimISO
                ? "Ausência registrada com sucesso."
                : "Período registrado com sucesso.",
            tipoMensagem: "sucesso",
            excecaoForm: { ...estado.telaEquipe.excecaoForm, obs: "", conflitoPendente: null },
          };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao salvar registro.",
          };
        }
        renderizarAbaAtiva();
      },
      onCriarTroca: (params) => {
        try {
          estado.dadosLocais = criarTrocaFolga(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            feriados: estado.feriados,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            modalAberto: null,
            erroModal: null,
            mensagem: "Troca de folga registrada com sucesso.",
            tipoMensagem: "sucesso",
            excecaoForm: {
              ...estado.telaEquipe.excecaoForm,
              trocaDataTrabalho: "",
              trocaObs: "",
            },
          };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao registrar troca.",
          };
        }
        renderizarAbaAtiva();
      },
      onEditarTroca: (params) => {
        try {
          estado.dadosLocais = editarTrocaFolga(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            feriados: estado.feriados,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            modalAberto: null,
            erroModal: null,
            mensagem: "Troca de folga atualizada.",
            tipoMensagem: "sucesso",
            excecaoForm: {
              ...estado.telaEquipe.excecaoForm,
              trocaEmEdicao: null,
              trocaDataTrabalho: "",
              trocaObs: "",
            },
          };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao atualizar troca.",
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverExcecao: (params) => {
        try {
          estado.dadosLocais = removerExcecao(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaEquipe = { ...estado.telaEquipe, erroModal: null };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao remover registro.",
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverPeriodoExcecoes: (params) => {
        try {
          estado.dadosLocais = removerPeriodoExcecoes(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaEquipe = { ...estado.telaEquipe, erroModal: null };
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            erroModal: erro instanceof Error ? erro.message : "Erro ao remover período.",
          };
        }
        renderizarAbaAtiva();
      },
      onSalvarProficienciaPosto: (params) => {
        try {
          estado.dadosLocais = salvarProficienciaPosto(obterStorageSeguro(), estado.dadosLocais, {
            ...params,
            gruposValidosIds,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao salvar proficiência.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onAlternarPostoPreferencial: (params) => {
        try {
          estado.dadosLocais = alternarPostoPreferencial(
            obterStorageSeguro(),
            estado.dadosLocais,
            {
              ...params,
              gruposValidosIds,
              bloqueado: estado.dadosBloqueados,
            },
          );
          agendarSyncNuvem();
        } catch (erro) {
          estado.telaEquipe = {
            ...estado.telaEquipe,
            mensagem: erro instanceof Error ? erro.message : "Erro ao salvar posto preferencial.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
    });
  } else if (estado.abaAtiva === "config") {
    renderConfig(container, {
      gruposConfig: estado.gruposConfig,
      dadosLocais: estado.dadosLocais,
      dadosBloqueados: estado.dadosBloqueados,
      dataHojeISO: estado.dataHojeISO,
      versaoApp: VERSAO_APP,
      estadoConfig: estado.telaConfig,
      usuario: estado.auth.usuario,
      nuvem: estado.nuvem,
      temaAtual: estado.temaPreferencia,
      podeInstalarPWA: Boolean(estado.eventoInstalacaoPWA),
      appInstalado: lerAppJaInstalado(),
      emModoStandalone: estaEmModoStandalone(),
      onAtualizarEstadoConfig: (parcial) => {
        estado.telaConfig = { ...estado.telaConfig, ...parcial };
        renderizarAbaAtiva();
      },
      onAlterarTema: (novoTema) => {
        definirTema(novoTema);
      },
      onSincronizarAgora: async () => {
        const mudou = await carregarDadosDaNuvem({ silencioso: false });
        estado.telaConfig = {
          ...estado.telaConfig,
          mensagem: mudou
            ? "Dados atualizados com a versão mais recente da nuvem."
            : "Tudo já está sincronizado com a nuvem.",
          tipoMensagem: "sucesso",
        };
        renderizarAbaAtiva();
      },
      onTrocarMinhaSenha: async ({ senhaAtual, novaSenha, confirmarSenha }) => {
        if (novaSenha !== confirmarSenha) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: "A confirmação da nova senha não confere.",
            tipoMensagem: "erro",
          };
          renderizarAbaAtiva();
          return;
        }
        const res = await trocarMinhaSenhaApi({ senhaAtual, novaSenha });
        if (!res.ok) {
          if (res.status === 401) {
            await executarLogout("Sessão expirada.");
            return;
          }
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: res.erro || "Não foi possível alterar a senha.",
            tipoMensagem: "erro",
          };
          renderizarAbaAtiva();
          return;
        }
        estado.auth.usuario = res.dados.usuario;
        estado.telaConfig = {
          ...estado.telaConfig,
          mensagem: "Sua senha foi alterada com sucesso. Outros dispositivos foram desconectados.",
          tipoMensagem: "sucesso",
        };
        renderizarAbaAtiva();
      },
      onSairConta: () => executarLogout("Você saiu da sua conta."),
      onCarregarUsuarios: () => carregarListaUsuariosAdmin(),
      onCriarUsuario: async (payload) => {
        const res = await criarUsuarioApi(payload);
        if (!res.ok) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: res.erro || "Não foi possível criar o usuário.",
            tipoMensagem: "erro",
          };
          renderizarAbaAtiva();
          return;
        }
        estado.telaConfig = {
          ...estado.telaConfig,
          mensagem: `Acesso @${res.dados.usuario.username} criado com sucesso.`,
          tipoMensagem: "sucesso",
        };
        await carregarListaUsuariosAdmin();
      },
      onAtualizarUsuario: async (id, payload) => {
        const res = await atualizarUsuarioApi(id, payload);
        if (!res.ok) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: res.erro || "Não foi possível atualizar o usuário.",
            tipoMensagem: "erro",
          };
          renderizarAbaAtiva();
          return;
        }
        estado.telaConfig = {
          ...estado.telaConfig,
          redefinindoSenhaUsuarioId: null,
          mensagem: payload.novaSenhaTemporaria
            ? "Senha provisória redefinida e sessões encerradas."
            : "Conta atualizada com sucesso.",
          tipoMensagem: "sucesso",
        };
        await carregarListaUsuariosAdmin();
      },
      onExcluirUsuario: async (id) => {
        const res = await excluirUsuarioApi(id);
        if (!res.ok) {
          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoExclusaoUsuarioId: null,
            mensagem: res.erro || "Não foi possível excluir o usuário.",
            tipoMensagem: "erro",
          };
          renderizarAbaAtiva();
          return;
        }
        estado.telaConfig = {
          ...estado.telaConfig,
          confirmandoExclusaoUsuarioId: null,
          mensagem: "Conta excluída permanentemente.",
          tipoMensagem: "sucesso",
        };
        await carregarListaUsuariosAdmin();
      },
      onAdicionarPosto: (nomePosto) => {
        try {
          estado.dadosLocais = adicionarPosto(obterStorageSeguro(), estado.dadosLocais, {
            nomePosto,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: `Posto "${nomePosto}" adicionado.`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Erro ao adicionar posto.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverPosto: (nomePosto) => {
        try {
          estado.dadosLocais = removerPosto(obterStorageSeguro(), estado.dadosLocais, {
            nomePosto,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoRemocaoPosto: null,
            mensagem: `Posto "${nomePosto}" removido.`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Erro ao remover posto.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onRestaurarPostosPadrao: () => {
        try {
          estado.dadosLocais = restaurarPostosPadrao(obterStorageSeguro(), estado.dadosLocais, {
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoRestaurarPostos: false,
            mensagem: "Os postos padrão da Prevenção de Perdas foram restaurados.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Erro ao restaurar postos.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onAdicionarMissaoCatalogo: (nomeMissao) => {
        try {
          estado.dadosLocais = adicionarMissaoCatalogo(obterStorageSeguro(), estado.dadosLocais, {
            nomeMissao,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: `Missão "${nomeMissao}" adicionada ao catálogo.`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Erro ao adicionar missão.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onRemoverMissaoCatalogo: (nomeMissao) => {
        try {
          estado.dadosLocais = removerMissaoCatalogo(obterStorageSeguro(), estado.dadosLocais, {
            nomeMissao,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoRemocaoMissao: null,
            mensagem: `Missão "${nomeMissao}" removida do catálogo.`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Erro ao remover missão.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onDefinirMinimoEquipe: (minimo) => {
        try {
          estado.dadosLocais = definirMinimoEquipeDia(obterStorageSeguro(), estado.dadosLocais, {
            minimo,
            bloqueado: estado.dadosBloqueados,
          });
          agendarSyncNuvem();
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem:
              minimo === null
                ? "Alerta de mínimo diário desativado."
                : `Alerta semanal configurado para menos de ${minimo} disponíveis.`,
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            mensagem: erro instanceof Error ? erro.message : "Valor inválido.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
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
          agendarSyncNuvem({ forcarSobrescrita: true });
          estado.telaConfig = {
            ...estado.telaConfig,
            backupPendente: null,
            mensagem: "Backup importado e enviado para a nuvem com sucesso.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            backupPendente: null,
            mensagem: erro instanceof Error ? erro.message : "Não foi possível importar o backup.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onApagarDados: async () => {
        try {
          if (estado.auth.autenticado) {
            const resDel = await apagarDadosNuvemApi();
            if (!resDel.ok) {
              estado.telaConfig = {
                ...estado.telaConfig,
                confirmandoLimpeza: false,
                mensagem: resDel.erro || "Não foi possível apagar os dados da nuvem.",
                tipoMensagem: "erro",
              };
              renderizarAbaAtiva();
              return;
            }
            estado.nuvem.versao = 0;
            estado.nuvem.atualizadoEm = null;
            estado.nuvem.atualizadoPor = null;
            estado.nuvem.migracaoLocalPendente = false;
          }
          estado.dadosLocais = apagarDadosLocais(obterStorageSeguro());
          estado.dadosBloqueados = false;
          limparAlerta();
          estado.telaEquipe = {
            ...estado.telaEquipe,
            modalAberto: null,
            modalColaboradorId: null,
            modalAusenciaColabId: null,
            confirmandoExclusaoId: null,
            erroModal: null,
          };
          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoLimpeza: false,
            backupPendente: null,
            mensagem: "Todos os dados da nuvem e do aparelho foram apagados.",
            tipoMensagem: "sucesso",
          };
        } catch (erro) {
          estado.telaConfig = {
            ...estado.telaConfig,
            confirmandoLimpeza: false,
            mensagem: erro instanceof Error ? erro.message : "Erro ao apagar dados.",
            tipoMensagem: "erro",
          };
        }
        renderizarAbaAtiva();
      },
      onInstalarPWA: acionarInstalacaoPWA,
    });
  }

  elConteudo.replaceChildren(container, criarRodapeApp());
}

/* =========================================================
   TEMA, SPLASH, SERVICE WORKER E CICLO DE VIDA
   ========================================================= */

function resolverTemaEfetivo(preferencia) {
  if (preferencia === "escuro") return "escuro";
  if (preferencia === "sistema") {
    const prefereEscuro =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    return prefereEscuro ? "escuro" : "claro";
  }
  return "claro";
}

function aplicarTema(preferencia) {
  const efetivo = resolverTemaEfetivo(preferencia);
  document.documentElement.setAttribute("data-tema", efetivo);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", efetivo === "escuro" ? "#0f172a" : "#f4f6fa");
  }
}

function definirTema(preferencia) {
  const valido = ["claro", "escuro", "sistema"].includes(preferencia) ? preferencia : "claro";
  estado.temaPreferencia = valido;
  try {
    window.localStorage.setItem(CHAVE_TEMA, valido);
  } catch {
    // Ignora
  }
  aplicarTema(valido);
}

function configurarTema() {
  let salvo = "claro";
  try {
    const lido = window.localStorage.getItem(CHAVE_TEMA);
    if (lido === "escuro" || lido === "claro" || lido === "sistema") {
      salvo = lido;
    }
  } catch {
    salvo = "claro";
  }
  estado.temaPreferencia = salvo;
  aplicarTema(salvo);

  if (typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", () => {
        if (estado.temaPreferencia === "sistema") aplicarTema("sistema");
      });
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
      // Ignora
    }
  });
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

async function voltarAoDiaEAtualizar(botaoEl) {
  if (botaoEl) {
    botaoEl.classList.add("atualizando");
    setTimeout(() => botaoEl.classList.remove("atualizando"), 260);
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
  estado.abaAtiva = "dia";
  renderizarAbaAtiva();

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
      // Offline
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
        if (atualizarAoEncontrarSW) ativarAtualizacaoSW(registro.waiting);
        else exibirBannerAtualizacao(registro.waiting);
      }

      registro.addEventListener("updatefound", () => {
        const novoWorker = registro.installing;
        if (!novoWorker) return;
        novoWorker.addEventListener("statechange", () => {
          if (novoWorker.state === "installed" && navigator.serviceWorker.controller) {
            if (atualizarAoEncontrarSW) ativarAtualizacaoSW(novoWorker);
            else exibirBannerAtualizacao(novoWorker);
          }
        });
      });
    } catch {
      // Não impede o uso online
    }
  });
}

function configurarInstalacaoPWA() {
  if (estaEmModoStandalone()) salvarAppJaInstalado(true);

  window.addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault();
    salvarAppJaInstalado(false);
    estado.eventoInstalacaoPWA = evento;
    if (estado.abaAtiva === "config") renderizarAbaAtiva();
  });

  window.addEventListener("appinstalled", () => {
    salvarAppJaInstalado(true);
    estado.eventoInstalacaoPWA = null;
    estado.telaConfig = {
      ...estado.telaConfig,
      mensagem: "Aplicativo instalado com sucesso.",
      tipoMensagem: "sucesso",
    };
    if (estado.abaAtiva === "config") renderizarAbaAtiva();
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
      if (estavaEmHoje) estado.telaDia.dataSelecionada = novoHoje;
      renderizarAbaAtiva();
    }
    agendarViradaMeiaNoite();
  }, espera);
}

function registrarObservadoresDeCiclo() {
  agendarViradaMeiaNoite();
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible") {
      const novoHoje = obterDataLocalHoje();
      if (novoHoje !== estado.dataHojeISO) {
        const estavaEmHoje = estado.telaDia.dataSelecionada === estado.dataHojeISO;
        estado.dataHojeISO = novoHoje;
        if (estavaEmHoje) estado.telaDia.dataSelecionada = novoHoje;
        if (estado.auth.autenticado) renderizarAbaAtiva();
      }
      if (
        estado.auth.autenticado &&
        !syncEmAndamento &&
        !estado.nuvem.migracaoLocalPendente &&
        !(elModalApp && elModalApp.open)
      ) {
        const mudou = await carregarDadosDaNuvem({ silencioso: true });
        if (mudou) renderizarAbaAtiva();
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

  const inicioTS = Date.now();
  return () => {
    const restante = Math.max(0, DURACAO_SPLASH_MS - (Date.now() - inicioTS));
    setTimeout(() => {
      aplicarTema(estado.temaPreferencia);
      elSplashAbertura.classList.add("saindo");
      setTimeout(() => {
        elSplashAbertura.hidden = true;
        elSplashAbertura.classList.remove("saindo");
      }, 300);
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
  configurarInstalacaoPWA();
  registrarServiceWorker();

  if (elModalApp) {
    elModalApp.addEventListener("click", (evento) => {
      if (evento.target === elModalApp) {
        elModalApp.close();
        estado.telaEquipe.modalAberto = null;
        estado.telaDia.modalPosto = null;
        estado.telaDia.modalQrf = null;
        estado.telaDia.confirmacao = null;
        estado.telaDia.modalAusenciaAberto = false;
        estado.telaDia.erroModalAusencia = null;
        estado.telaDia.confirmandoRemocaoAusenciaKey = null;
      }
    });
    elModalApp.addEventListener("cancel", () => {
      estado.telaEquipe.modalAberto = null;
      estado.telaDia.modalPosto = null;
      estado.telaDia.modalQrf = null;
      estado.telaDia.confirmacao = null;
      estado.telaDia.modalAusenciaAberto = false;
      estado.telaDia.erroModalAusencia = null;
      estado.telaDia.confirmandoRemocaoAusenciaKey = null;
    });
  }

  for (const botao of botoesNav) {
    botao.addEventListener("click", () => {
      navegarParaAba(botao.dataset.aba);
    });
  }

  if (elBtnMarcaInicio) {
    elBtnMarcaInicio.addEventListener("click", () => voltarAoDiaEAtualizar(elBtnMarcaInicio));
  }
  if (elBtnMarcaSidebar) {
    elBtnMarcaSidebar.addEventListener("click", () => voltarAoDiaEAtualizar(elBtnMarcaSidebar));
  }

  try {
    limparAlerta();
    await carregarDadosIniciais();
    registrarObservadoresDeCiclo();

    const sessaoRes = await obterSessaoApi();
    if (!sessaoRes.ok) {
      estado.auth.verificado = true;
      estado.auth.autenticado = false;
      estado.auth.erro = sessaoRes.offline
        ? "Sem conexão para verificar seu login. Conecte-se à internet e tente novamente."
        : sessaoRes.erro || "Não foi possível verificar o acesso.";
      renderizarFluxoAuth();
      encerrarSplash();
      return;
    }

    estado.auth.verificado = true;
    estado.auth.precisaSetup = Boolean(sessaoRes.dados.precisaSetup);
    estado.auth.requerCodigoSetup = Boolean(sessaoRes.dados.requerCodigoSetup);
    estado.auth.autenticado = Boolean(sessaoRes.dados.autenticado);
    estado.auth.usuario = sessaoRes.dados.usuario || null;

    if (
      estado.auth.precisaSetup ||
      !estado.auth.autenticado ||
      estado.auth.usuario?.trocarSenhaObrigatorio
    ) {
      renderizarFluxoAuth();
      encerrarSplash();
      return;
    }

    await concluirEntradaAutenticada();
    encerrarSplash();
  } catch (erro) {
    encerrarSplash();
    if (elSubtituloApp) elSubtituloApp.textContent = "Erro ao carregar";
    mostrarAlerta(
      erro instanceof Error ? erro.message : "Erro inesperado ao carregar o app.",
      "erro",
    );
    const container = document.createElement("div");
    container.className = "console-container";
    const painelErro = document.createElement("section");
    painelErro.className = "painel";
    const p = document.createElement("p");
    p.className = "texto-suave";
    p.textContent =
      "Não foi possível inicializar o aplicativo. Recarregue a página para tentar novamente.";
    painelErro.append(p);
    container.append(painelErro);
    elConteudo.replaceChildren(container, criarRodapeApp());
  }
}

iniciar();
