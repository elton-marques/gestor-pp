/**
 * Visão semanal (Segunda a Domingo) em lista vertical única cronológica:
 * leitura natural de cima para baixo (Seg -> Dom), total de disponíveis com
 * separação clara entre Auxiliares e Gestores, turnos e ausências.
 */

import { somarDias } from "../motor.js";
import { calcularResumoSemana, obterInicioSemanaISO } from "../disponibilidade.js";
import {
  NOMES_DIAS_SEMANA,
  capitalizarPrimeira,
  criarEl,
  formatarDataBR,
  formatarDiaMes,
} from "../ui.js";

export function renderSemana(container, contexto) {
  const {
    gruposConfig,
    feriados,
    dadosLocais,
    dataHojeISO,
    estadoSemana,
    onAtualizarEstadoSemana,
    onAbrirDia,
    onIrParaEquipe,
  } = contexto;

  container.replaceChildren();

  const dataRefISO = estadoSemana.dataReferenciaISO || dataHojeISO;
  const inicioSemanaAtual = obterInicioSemanaISO(dataHojeISO);
  const minimoEquipeDia = dadosLocais.configuracoes?.minimoEquipeDia ?? null;

  const resumoSemana = calcularResumoSemana(dataRefISO, {
    colaboradores: dadosLocais.colaboradores,
    excecoes: dadosLocais.excecoes,
    escalaDiaria: dadosLocais.escalaDiaria,
    gruposConfig,
    feriados,
    minimoEquipeDia,
  });

  const ehSemanaAtual = resumoSemana.inicioSemanaISO === inicioSemanaAtual;

  const btnSemAnterior = criarEl("button", {
    className: "btn-icone-nav",
    text: "‹",
    attrs: { type: "button", "aria-label": "Semana anterior" },
  });
  btnSemAnterior.addEventListener("click", () => {
    onAtualizarEstadoSemana({
      dataReferenciaISO: somarDias(resumoSemana.inicioSemanaISO, -7),
    });
  });

  const btnSemProxima = criarEl("button", {
    className: "btn-icone-nav",
    text: "›",
    attrs: { type: "button", "aria-label": "Próxima semana" },
  });
  btnSemProxima.addEventListener("click", () => {
    onAtualizarEstadoSemana({
      dataReferenciaISO: somarDias(resumoSemana.inicioSemanaISO, 7),
    });
  });

  const btnEstaSemana = !ehSemanaAtual
    ? criarEl("button", {
        className: "btn btn-secundario btn-compacto",
        text: "Esta semana",
        attrs: { type: "button" },
      })
    : null;
  if (btnEstaSemana) {
    btnEstaSemana.addEventListener("click", () => {
      onAtualizarEstadoSemana({ dataReferenciaISO: dataHojeISO });
    });
  }

  const tituloPeriodo = `${formatarDiaMes(resumoSemana.inicioSemanaISO)} a ${formatarDataBR(resumoSemana.fimSemanaISO)}`;
  const notaMinimo =
    resumoSemana.minimoEquipeDia !== null
      ? `Alerta ativo para menos de ${resumoSemana.minimoEquipeDia} auxiliares.`
      : "Toque em um dia para abrir a escala por posto.";

  container.append(
    criarEl("section", { className: "barra-comando-dia" }, [
      criarEl("div", { className: "comando-topo" }, [
        criarEl("div", { className: "nav-data-bloco" }, [
          btnSemAnterior,
          criarEl("h2", { className: "nav-data-titulo", text: tituloPeriodo }),
          btnSemProxima,
          btnEstaSemana,
        ]),
        criarEl("span", { className: "campo-ajuda", text: notaMinimo }),
      ]),
    ]),
  );

  const totalAtivos = dadosLocais.colaboradores.filter((c) => c.ativo !== false).length;
  if (totalAtivos === 0) {
    const btnEquipe = criarEl("button", {
      className: "btn btn-primario",
      text: "Cadastrar ou importar equipe",
      attrs: { type: "button" },
    });
    btnEquipe.addEventListener("click", () => {
      if (typeof onIrParaEquipe === "function") onIrParaEquipe();
    });

    container.append(
      criarEl("section", { className: "painel" }, [
        criarEl("h2", { className: "titulo-secao", text: "Sem colaboradores ativos" }),
        criarEl("p", {
          className: "texto-suave",
          text: "Cadastre ou importe a equipe na aba Equipe para acompanhar o quantitativo diário da semana.",
        }),
        criarEl("div", { className: "acoes-linha" }, [btnEquipe]),
      ]),
    );
    return;
  }

  const listaDias = criarEl(
    "div",
    { className: "semana-lista-vertical", attrs: { role: "list", "aria-label": "Dias da semana" } },
    resumoSemana.dias.map((dia) => {
      const ehHoje = dia.data === dataHojeISO;
      const classes = ["semana-linha-dia"];
      if (ehHoje) classes.push("eh-hoje");
      if (dia.equipeReduzida) classes.push("equipe-reduzida");

      const nomeDia = capitalizarPrimeira(NOMES_DIAS_SEMANA[dia.diaSemana - 1]);
      const tags = [];
      if (ehHoje) {
        tags.push(criarEl("span", { className: "tag-contexto tag-hoje", text: "Hoje" }));
      }
      if (dia.ehDomingo) {
        tags.push(criarEl("span", { className: "tag-contexto tag-domingo", text: "Domingo" }));
      }
      if (dia.feriado) {
        const rotFer =
          dia.feriado.status === "loja_fechada"
            ? `${dia.feriado.nome} (Fechada)`
            : dia.feriado.nome;
        tags.push(criarEl("span", { className: "tag-contexto tag-feriado", text: rotFer }));
      }
      if (dia.equipeReduzida) {
        tags.push(
          criarEl("span", {
            className: "tag-contexto tag-reduzida",
            text: "Equipe reduzida",
          }),
        );
      }
      if (dia.temSemConfirmacao) {
        tags.push(
          criarEl("span", {
            className: "tag-contexto tag-sem-conf",
            text: `${dia.resumo.totalSemConfirmacao} sem conf.`,
          }),
        );
      }

      const totalDisp = dia.resumo.totalDisponiveis;
      const totalAux = dia.resumo.totalOperacaoDisponiveis;
      const totalGest = dia.resumo.totalGestaoDisponiveis;
      const t = dia.resumo.porTurno;

      const partesTurnos = [
        `Abertura ${t.abertura}`,
        `Intermédio ${t.intermedio}`,
        `Fechamento ${t.fechamento}`,
      ];
      if (t.semTurno > 0) {
        partesTurnos.push(`Sem turno ${t.semTurno}`);
      }

      const btn = criarEl(
        "button",
        {
          className: classes.join(" "),
          attrs: {
            type: "button",
            role: "listitem",
            "aria-label": `Abrir ${nomeDia}, ${formatarDataBR(dia.data)}, ${totalDisp} disponíveis (${totalAux} auxiliares e ${totalGest} gestores)`,
          },
        },
        [
          criarEl("div", { className: "semana-col-data" }, [
            criarEl("div", { className: "semana-data-principal" }, [
              criarEl("strong", { className: "semana-dia-nome", text: nomeDia }),
              criarEl("span", { className: "semana-dia-num", text: formatarDiaMes(dia.data) }),
            ]),
            tags.length > 0 ? criarEl("div", { className: "tags-linha" }, tags) : null,
          ]),
          criarEl("div", { className: "semana-col-detalhes" }, [
            criarEl("span", {
              className: "semana-detalhes-turnos",
              text: partesTurnos.join(" · "),
            }),
            criarEl("span", {
              className: "semana-detalhes-ausentes",
              text: `${dia.resumo.totalIndisponiveis} em folga ou ausência`,
            }),
          ]),
          criarEl("div", { className: "semana-col-total" }, [
            criarEl("div", { className: "semana-total-principal" }, [
              criarEl("strong", {
                className: dia.equipeReduzida
                  ? "semana-total-num reduzido"
                  : "semana-total-num",
                text: String(totalDisp),
              }),
              criarEl("span", {
                className: "semana-total-rotulo",
                text: totalDisp === 1 ? "disponível" : "disponíveis",
              }),
            ]),
            criarEl("span", {
              className: "semana-total-sub",
              text: `${totalAux} aux. · ${totalGest} gest.`,
            }),
          ]),
        ],
      );

      btn.addEventListener("click", () => {
        if (typeof onAbrirDia === "function") onAbrirDia(dia.data);
      });

      return btn;
    }),
  );

  container.append(criarEl("section", { className: "painel semana-painel" }, [listaDias]));

  if (resumoSemana.dias.some((d) => d.temSemConfirmacao)) {
    container.append(
      criarEl("section", { className: "painel painel-alerta" }, [
        criarEl("p", {
          className: "texto-suave",
          text: "Alguns dias desta semana têm colaboradores de grupos parciais (D2, D3, HP2 ou I1) sem escala confirmada. Abra o dia para conferir.",
        }),
      ]),
    );
  }
}
