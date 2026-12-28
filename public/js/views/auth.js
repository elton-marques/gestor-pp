/**
 * Tela corporativa de autenticação em layout dividido (split-screen no desktop,
 * cartão limpo no celular). 100% DOM seguro (CSP estrita), com alternador de
 * visualização de senha e suporte a Setup inicial, Login e Troca obrigatória.
 */

import { criarEl } from "../ui.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function criarIconeSvg(caminhos, tamanho = 18) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(tamanho));
  svg.setAttribute("height", String(tamanho));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.9");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");

  for (const def of caminhos) {
    const el = document.createElementNS(SVG_NS, def.tag || "path");
    for (const [k, v] of Object.entries(def.attrs || {})) {
      el.setAttribute(k, String(v));
    }
    svg.append(el);
  }
  return svg;
}

function iconeUsuario() {
  return criarIconeSvg([
    { tag: "path", attrs: { d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" } },
    { tag: "circle", attrs: { cx: 12, cy: 7, r: 4 } },
  ]);
}

function iconeCadeado() {
  return criarIconeSvg([
    { tag: "rect", attrs: { width: 18, height: 11, x: 3, y: 11, rx: 2, ry: 2 } },
    { tag: "path", attrs: { d: "M7 11V7a5 5 0 0 1 10 0v4" } },
  ]);
}

function iconeOlho(aberto) {
  if (aberto) {
    return criarIconeSvg([
      { tag: "path", attrs: { d: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" } },
      { tag: "circle", attrs: { cx: 12, cy: 12, r: 3 } },
    ]);
  }
  return criarIconeSvg([
    { tag: "path", attrs: { d: "M9.88 9.88a3 3 0 1 0 4.24 4.24" } },
    { tag: "path", attrs: { d: "M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" } },
    { tag: "path", attrs: { d: "M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61" } },
    { tag: "line", attrs: { x1: 2, x2: 22, y1: 2, y2: 22 } },
  ]);
}

function iconeDestaque(tipo) {
  if (tipo === "postos") {
    return criarIconeSvg([
      { tag: "rect", attrs: { x: 3, y: 4, width: 18, height: 16, rx: 2 } },
      { tag: "path", attrs: { d: "M8 10h8M8 14h5" } },
    ]);
  }
  if (tipo === "nuvem") {
    return criarIconeSvg([
      { tag: "path", attrs: { d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" } },
    ]);
  }
  return criarIconeSvg([
    { tag: "path", attrs: { d: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" } },
    { tag: "path", attrs: { d: "m9 12 2 2 4-4" } },
  ]);
}

function criarCampoComIcone(inputEl, iconeEl, { ehSenha = false, disabled = false } = {}) {
  const wrap = criarEl("div", { className: "auth-input-wrap" }, [
    criarEl("span", { className: "auth-input-icone", attrs: { "aria-hidden": "true" } }, [
      iconeEl,
    ]),
    inputEl,
  ]);

  if (ehSenha) {
    let visivel = false;
    const btnOlho = criarEl(
      "button",
      {
        className: "auth-btn-olho",
        attrs: {
          type: "button",
          "aria-label": "Mostrar senha",
          "aria-pressed": "false",
          disabled: disabled ? "" : undefined,
        },
      },
      [iconeOlho(true)],
    );
    btnOlho.addEventListener("click", () => {
      visivel = !visivel;
      inputEl.type = visivel ? "text" : "password";
      btnOlho.setAttribute("aria-label", visivel ? "Ocultar senha" : "Mostrar senha");
      btnOlho.setAttribute("aria-pressed", visivel ? "true" : "false");
      btnOlho.replaceChildren(iconeOlho(!visivel));
    });
    wrap.append(btnOlho);
  }

  return wrap;
}

export function renderTelaAuth(container, contexto) {
  const {
    modo, // "setup" | "login" | "trocar_senha"
    usuario,
    requerCodigoSetup = false,
    carregando = false,
    erro = null,
    mensagem = null,
    onSetup,
    onLogin,
    onTrocarSenha,
    onSair,
  } = contexto;

  container.replaceChildren();

  const feedbackErro = erro
    ? criarEl("div", { className: "feedback-inline erro", attrs: { role: "alert" } }, [
        criarEl("span", { text: erro }),
      ])
    : null;

  const feedbackMsg = mensagem
    ? criarEl("div", { className: "feedback-inline sucesso", attrs: { role: "status" } }, [
        criarEl("span", { text: mensagem }),
      ])
    : null;

  let corpoForm = [];

  if (modo === "setup") {
    const inputNome = criarEl("input", {
      className: "campo-input auth-input",
      attrs: {
        id: "auth-setup-nome",
        type: "text",
        maxlength: "60",
        autocomplete: "name",
        placeholder: "Ex.: Elton",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });
    const inputUser = criarEl("input", {
      className: "campo-input auth-input",
      attrs: {
        id: "auth-setup-user",
        type: "text",
        maxlength: "32",
        autocomplete: "username",
        placeholder: "Ex.: elton (letras minúsculas e números)",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });
    const inputSenha = criarEl("input", {
      className: "campo-input auth-input com-acao",
      attrs: {
        id: "auth-setup-senha",
        type: "password",
        minlength: "8",
        maxlength: "128",
        autocomplete: "new-password",
        placeholder: "Mínimo de 8 caracteres",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });
    const inputConf = criarEl("input", {
      className: "campo-input auth-input com-acao",
      attrs: {
        id: "auth-setup-conf",
        type: "password",
        minlength: "8",
        maxlength: "128",
        autocomplete: "new-password",
        placeholder: "Repita a senha",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });
    const inputCodigo = requerCodigoSetup
      ? criarEl("input", {
          className: "campo-input auth-input com-acao",
          attrs: {
            id: "auth-setup-codigo",
            type: "password",
            autocomplete: "one-time-code",
            placeholder: "Código de ativação inicial",
            required: "",
            disabled: carregando ? "" : undefined,
          },
        })
      : null;

    const form = criarEl("form", { className: "formulario auth-form" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Seu nome",
          attrs: { for: "auth-setup-nome" },
        }),
        criarCampoComIcone(inputNome, iconeUsuario()),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Usuário de acesso",
          attrs: { for: "auth-setup-user" },
        }),
        criarCampoComIcone(inputUser, iconeUsuario()),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Senha forte",
          attrs: { for: "auth-setup-senha" },
        }),
        criarCampoComIcone(inputSenha, iconeCadeado(), { ehSenha: true, disabled: carregando }),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Confirmar senha",
          attrs: { for: "auth-setup-conf" },
        }),
        criarCampoComIcone(inputConf, iconeCadeado(), { ehSenha: true, disabled: carregando }),
      ]),
      inputCodigo
        ? criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", {
              className: "campo-rotulo",
              text: "Código de ativação",
              attrs: { for: "auth-setup-codigo" },
            }),
            criarCampoComIcone(inputCodigo, iconeCadeado(), {
              ehSenha: true,
              disabled: carregando,
            }),
          ])
        : null,
      criarEl("button", {
        className: "btn btn-primario btn-bloco auth-btn-submit",
        text: carregando ? "Criando conta..." : "Criar conta Administrador",
        attrs: { type: "submit", disabled: carregando ? "" : undefined },
      }),
    ]);

    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (carregando) return;
      onSetup({
        nomeExibicao: inputNome.value,
        username: inputUser.value,
        senha: inputSenha.value,
        confirmarSenha: inputConf.value,
        codigoSetup: inputCodigo ? inputCodigo.value : "",
      });
    });

    corpoForm = [
      criarEl("div", { className: "auth-cabecalho-form" }, [
        criarEl("span", { className: "auth-kicker", text: "Primeiro acesso" }),
        criarEl("h2", { className: "auth-form-titulo", text: "Configuração inicial" }),
        criarEl("p", {
          className: "auth-form-desc",
          text: "Crie a conta administradora para proteger os dados da equipe na nuvem. Depois desta etapa, somente administradores poderão criar novos acessos.",
        }),
      ]),
      feedbackErro,
      feedbackMsg,
      form,
    ];
  } else if (modo === "trocar_senha") {
    const inputAtual = criarEl("input", {
      className: "campo-input auth-input com-acao",
      attrs: {
        id: "auth-troca-atual",
        type: "password",
        autocomplete: "current-password",
        placeholder: "Senha provisória atual",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });
    const inputNova = criarEl("input", {
      className: "campo-input auth-input com-acao",
      attrs: {
        id: "auth-troca-nova",
        type: "password",
        minlength: "8",
        maxlength: "128",
        autocomplete: "new-password",
        placeholder: "Nova senha (mínimo 8 caracteres)",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });
    const inputConf = criarEl("input", {
      className: "campo-input auth-input com-acao",
      attrs: {
        id: "auth-troca-conf",
        type: "password",
        minlength: "8",
        maxlength: "128",
        autocomplete: "new-password",
        placeholder: "Repita a nova senha",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });

    const btnSair = criarEl("button", {
      className: "btn btn-secundario btn-bloco",
      text: "Sair",
      attrs: { type: "button", disabled: carregando ? "" : undefined },
    });
    btnSair.addEventListener("click", () => onSair());

    const form = criarEl("form", { className: "formulario auth-form" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Senha atual (provisória)",
          attrs: { for: "auth-troca-atual" },
        }),
        criarCampoComIcone(inputAtual, iconeCadeado(), { ehSenha: true, disabled: carregando }),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Nova senha pessoal",
          attrs: { for: "auth-troca-nova" },
        }),
        criarCampoComIcone(inputNova, iconeCadeado(), { ehSenha: true, disabled: carregando }),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Confirmar nova senha",
          attrs: { for: "auth-troca-conf" },
        }),
        criarCampoComIcone(inputConf, iconeCadeado(), { ehSenha: true, disabled: carregando }),
      ]),
      criarEl("button", {
        className: "btn btn-primario btn-bloco auth-btn-submit",
        text: carregando ? "Salvando..." : "Definir senha e entrar",
        attrs: { type: "submit", disabled: carregando ? "" : undefined },
      }),
      btnSair,
    ]);

    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (carregando) return;
      onTrocarSenha({
        senhaAtual: inputAtual.value,
        novaSenha: inputNova.value,
        confirmarSenha: inputConf.value,
      });
    });

    corpoForm = [
      criarEl("div", { className: "auth-cabecalho-form" }, [
        criarEl("span", { className: "auth-kicker", text: "Segurança da conta" }),
        criarEl("h2", { className: "auth-form-titulo", text: "Defina sua senha pessoal" }),
        criarEl("p", {
          className: "auth-form-desc",
          text: `Olá, ${usuario?.nomeExibicao || usuario?.username || "gestor"}. Por segurança, substitua a senha provisória antes de acessar o painel.`,
        }),
      ]),
      feedbackErro,
      feedbackMsg,
      form,
    ];
  } else {
    const inputUser = criarEl("input", {
      className: "campo-input auth-input",
      attrs: {
        id: "auth-login-user",
        type: "text",
        maxlength: "32",
        autocomplete: "username",
        placeholder: "Digite seu usuário",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });
    const inputSenha = criarEl("input", {
      className: "campo-input auth-input com-acao",
      attrs: {
        id: "auth-login-senha",
        type: "password",
        maxlength: "128",
        autocomplete: "current-password",
        placeholder: "Digite sua senha",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });

    const form = criarEl("form", { className: "formulario auth-form" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Usuário",
          attrs: { for: "auth-login-user" },
        }),
        criarCampoComIcone(inputUser, iconeUsuario()),
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Senha",
          attrs: { for: "auth-login-senha" },
        }),
        criarCampoComIcone(inputSenha, iconeCadeado(), { ehSenha: true, disabled: carregando }),
      ]),
      criarEl("button", {
        className: "btn btn-primario btn-bloco auth-btn-submit",
        text: carregando ? "Entrando..." : "Entrar",
        attrs: { type: "submit", disabled: carregando ? "" : undefined },
      }),
    ]);

    form.addEventListener("submit", (evento) => {
      evento.preventDefault();
      if (carregando) return;
      onLogin({
        username: inputUser.value,
        senha: inputSenha.value,
      });
    });

    corpoForm = [
      criarEl("div", { className: "auth-cabecalho-form" }, [
        criarEl("span", { className: "auth-kicker", text: "Acesso restrito" }),
        criarEl("h2", { className: "auth-form-titulo", text: "Acesse sua conta" }),
        criarEl("p", {
          className: "auth-form-desc",
          text: "Informe suas credenciais de gestão para continuar.",
        }),
      ]),
      feedbackErro,
      feedbackMsg,
      form,
      criarEl("p", {
        className: "auth-ajuda-acesso",
        text: "Não possui acesso ou esqueceu sua senha? Solicite ao administrador do setor.",
      }),
    ];
  }

  // Painel esquerdo institucional (visível no desktop)
  const destaques = [
    {
      icone: "postos",
      titulo: "Cobertura por posto e QRF",
      texto: "Organize Gestão, CFTV, P1 a P8, Móveis e Self Checkout com horários de QRF em tempo real.",
    },
    {
      icone: "nuvem",
      titulo: "Sincronizado na nuvem",
      texto: "A mesma escala atualizada no computador da gestão e no celular da liderança.",
    },
    {
      icone: "seguranca",
      titulo: "Acesso exclusivo da gestão",
      texto: "Contas individuais controladas pelo administrador, sem páginas públicas.",
    },
  ];

  const painelMarca = criarEl("aside", { className: "auth-painel-marca" }, [
    criarEl("div", { className: "auth-brand-topo" }, [
      criarEl("img", {
        className: "auth-brand-icone",
        attrs: { src: "./icons/icon-64.png", width: "42", height: "42", alt: "" },
      }),
      criarEl("div", {}, [
        criarEl("span", { className: "auth-brand-nome", text: "Escala Builder" }),
        criarEl("span", { className: "auth-brand-setor", text: "Prevenção de Perdas" }),
      ]),
    ]),
    criarEl("div", { className: "auth-brand-centro" }, [
      criarEl("h1", {
        className: "auth-hero-titulo",
        text: "Gestão diária da escala em um só lugar.",
      }),
      criarEl("p", {
        className: "auth-hero-subtitulo",
        text: "Visualize rapidamente quem trabalha, quem folga e cubra todos os postos essenciais sem depender de controles espalhados.",
      }),
      criarEl(
        "ul",
        { className: "auth-destaques" },
        destaques.map((d) =>
          criarEl("li", { className: "auth-destaque-item" }, [
            criarEl("span", { className: "auth-destaque-icone", attrs: { "aria-hidden": "true" } }, [
              iconeDestaque(d.icone),
            ]),
            criarEl("div", { className: "auth-destaque-texto" }, [
              criarEl("strong", { text: d.titulo }),
              criarEl("span", { text: d.texto }),
            ]),
          ]),
        ),
      ),
    ]),
    criarEl("p", {
      className: "auth-brand-rodape",
      text: "Ferramenta independente e não oficial · Desenvolvido por Elton Marques",
    }),
  ]);

  // Cabeçalho compacto exibido apenas em telas menores (celular/tablet)
  const marcaMobile = criarEl("div", { className: "auth-marca-mobile" }, [
    criarEl("img", {
      className: "auth-icone",
      attrs: { src: "./icons/icon-64.png", width: "42", height: "42", alt: "" },
    }),
    criarEl("div", {}, [
      criarEl("span", { className: "auth-titulo", text: "Escala Builder" }),
      criarEl("p", { className: "auth-subtitulo", text: "Prevenção de Perdas" }),
    ]),
  ]);

  const painelForm = criarEl("main", { className: "auth-painel-form" }, [
    criarEl("div", { className: "auth-form-caixa" }, [
      marcaMobile,
      criarEl("div", { className: "auth-corpo" }, corpoForm),
      criarEl("p", { className: "auth-rodape-mobile" }, [
        document.createTextNode("Ferramenta independente e não oficial · Desenvolvido por "),
        criarEl("a", {
          className: "link-discreto",
          text: "Elton Marques",
          attrs: {
            href: "https://eltonmarques.com",
            target: "_blank",
            rel: "noopener noreferrer",
          },
        }),
      ]),
    ]),
  ]);

  container.append(criarEl("div", { className: "auth-layout" }, [painelMarca, painelForm]));
}
