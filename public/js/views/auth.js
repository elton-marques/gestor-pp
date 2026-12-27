/**
 * Tela corporativa de autenticação (Setup inicial do Admin, Login obrigatório e
 * Troca obrigatória de senha provisória). 100% DOM seguro (CSP estrita).
 */

import { criarEl } from "../ui.js";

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

  const cabecalhoMarca = criarEl("div", { className: "auth-marca" }, [
    criarEl("img", {
      className: "auth-icone",
      attrs: { src: "./icons/icon-64.png", width: "44", height: "44", alt: "" },
    }),
    criarEl("div", {}, [
      criarEl("h1", { className: "auth-titulo", text: "Escala Builder" }),
      criarEl("p", { className: "auth-subtitulo", text: "Prevenção de Perdas · Acesso Restrito" }),
    ]),
  ]);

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

  let corpoCard = [];

  if (modo === "setup") {
    const inputNome = criarEl("input", {
      className: "campo-input",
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
      className: "campo-input",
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
      className: "campo-input",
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
      className: "campo-input",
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
          className: "campo-input",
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

    const form = criarEl("form", { className: "formulario" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Seu nome", attrs: { for: "auth-setup-nome" } }),
        inputNome,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Usuário de acesso", attrs: { for: "auth-setup-user" } }),
        inputUser,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Senha forte", attrs: { for: "auth-setup-senha" } }),
        inputSenha,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Confirmar senha", attrs: { for: "auth-setup-conf" } }),
        inputConf,
      ]),
      inputCodigo
        ? criarEl("div", { className: "campo-grupo" }, [
            criarEl("label", {
              className: "campo-rotulo",
              text: "Código de ativação",
              attrs: { for: "auth-setup-codigo" },
            }),
            inputCodigo,
          ])
        : null,
      criarEl("button", {
        className: "btn btn-primario btn-bloco",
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

    corpoCard = [
      criarEl("h2", { className: "titulo-secao", text: "Configuração inicial do Administrador" }),
      criarEl("p", {
        className: "texto-suave",
        text: "Crie a primeira conta administradora para proteger a equipe na nuvem. Depois desta etapa, apenas administradores poderão criar novos acessos.",
      }),
      feedbackErro,
      feedbackMsg,
      form,
    ];
  } else if (modo === "trocar_senha") {
    const inputAtual = criarEl("input", {
      className: "campo-input",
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
      className: "campo-input",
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
      className: "campo-input",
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

    const form = criarEl("form", { className: "formulario" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Senha atual (provisória)",
          attrs: { for: "auth-troca-atual" },
        }),
        inputAtual,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Nova senha pessoal",
          attrs: { for: "auth-troca-nova" },
        }),
        inputNova,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", {
          className: "campo-rotulo",
          text: "Confirmar nova senha",
          attrs: { for: "auth-troca-conf" },
        }),
        inputConf,
      ]),
      criarEl("button", {
        className: "btn btn-primario btn-bloco",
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

    corpoCard = [
      criarEl("h2", { className: "titulo-secao", text: "Defina sua senha pessoal" }),
      criarEl("p", {
        className: "texto-suave",
        text: `Olá, ${usuario?.nomeExibicao || usuario?.username || "gestor"}. Por segurança, troque a senha provisória antes de acessar a escala.`,
      }),
      feedbackErro,
      feedbackMsg,
      form,
    ];
  } else {
    const inputUser = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "auth-login-user",
        type: "text",
        maxlength: "32",
        autocomplete: "username",
        placeholder: "Seu usuário",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });
    const inputSenha = criarEl("input", {
      className: "campo-input",
      attrs: {
        id: "auth-login-senha",
        type: "password",
        maxlength: "128",
        autocomplete: "current-password",
        placeholder: "Sua senha",
        required: "",
        disabled: carregando ? "" : undefined,
      },
    });

    const form = criarEl("form", { className: "formulario" }, [
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Usuário", attrs: { for: "auth-login-user" } }),
        inputUser,
      ]),
      criarEl("div", { className: "campo-grupo" }, [
        criarEl("label", { className: "campo-rotulo", text: "Senha", attrs: { for: "auth-login-senha" } }),
        inputSenha,
      ]),
      criarEl("button", {
        className: "btn btn-primario btn-bloco",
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

    corpoCard = [
      criarEl("h2", { className: "titulo-secao", text: "Entrar na escala" }),
      criarEl("p", {
        className: "texto-suave",
        text: "Acesso exclusivo para gestores autorizados. Caso não tenha conta, solicite ao administrador.",
      }),
      feedbackErro,
      feedbackMsg,
      form,
    ];
  }

  const card = criarEl("section", { className: "auth-card" }, [
    cabecalhoMarca,
    criarEl("div", { className: "auth-corpo" }, corpoCard),
    criarEl("p", {
      className: "auth-rodape",
      text: "Ferramenta independente e não oficial · Desenvolvido por Elton Marques",
    }),
  ]);

  container.append(card);
}
