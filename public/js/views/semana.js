/**
 * Visão semanal (Segunda a Domingo): quantitativo de disponíveis por dia e por turno,
 * destaque de domingos/feriados e alerta opcional de equipe reduzida.
 */

import { somarDias } from "../motor.js";
import { calcularResumoSemana, obterInicioSemanaISO } from "../disponibilidade.js";
import {
  NOMES_DIAS_SEMANA_CURTOS,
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

  // 1. Navegação da semana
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
      ? `Alerta ativo para dias com menos de ${resumoSemana.minimoEquipeDia} disponíveis.`
      : "Toque em um dia para abrir e ajustar a escala detalhada.";

  container.append(
    criarEl("section", { className: "card card-nav-data" }, [
      criarEl("div", { className: "nav-data-topo" }, [
        btnSemAnterior,
        criarEl("div", { className: "nav-data-centro" }, [
          criarEl("h2", { className: "nav-data-titulo", text: tituloPeriodo }),
          btnEstaSemana
            ? criarEl("div", { className: "nav-data-controles" }, [btnEstaSemana])
            : null,
        ]),
        btnSemProxima,
      ]),
      criarEl("p", { className: "campo-ajuda texto-central", text: notaMinimo }),
    ]),
  );

  const totalAtivos = dadosLocais.colaboradores.filter((c) => c.ativo !== false).length;
  if (totalAtivos === 0) {
    const btnEquipe = criarEl("button", {
      className: "btn btn-primario",
      text: "Cadastrar equipe",
      attrs: { type: "button" },
    });
    btnEquipe.addEventListener("click", () => {
      if (typeof onIrParaEquipe === "function") onIrParaEquipe();
    });

    container.append(
      criarEl("section", { className: "card estado-vazio-card" }, [
        criarEl("h2", { className: "titulo-secao", text: "Sem colaboradores ativos" }),
        criarEl("p", {
          className: "texto-suave",
          text: "Cadastre a equipe na aba Equipe para acompanhar o quantitativo diário da semana.",
        }),
        criarEl("div", { className: "acoes-linha" }, [btnEquipe]),
      ]),
    );
    return;
  }

  // 2. Lista de dias (segunda a domingo)
  const listaDias = criarEl(
    "div",
    { className: "semana-lista", attrs: { role: "list", "aria-label": "Dias da semana" } },
    resumoSemana.dias.map((dia) => {
      const ehHoje = dia.data === dataHojeISO;
      const classes = ["semana-dia-btn"];
      if (ehHoje) classes.push("eh-hoje");
      if (dia.ehDomingo) classes.push("eh-domingo");
      if (dia.feriado) classes.push("eh-feriado");
      if (dia.equipeReduzida) classes.push("equipe-reduzida");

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
            ? `${dia.feriado.nome} (Loja fechada)`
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

      const btn = criarEl(
        "button",
        {
          className: classes.join(" "),
          attrs: {
            type: "button",
            role: "listitem",
            "aria-label": `Abrir ${NOMES_DIAS_SEMANA_CURTOS[dia.diaSemana - 1]}, ${formatarDataBR(dia.data)}, ${dia.resumo.totalDisponiveis} disponíveis`,
          },
        },
        [
          criarEl("div", { className: "semana-dia-topo" }, [
            criarEl("div", { className: "semana-dia-data" }, [
              criarEl("strong", {
                className: "semana-dia-nome",
                text: NOMES_DIAS_SEMANA_CURTOS[dia.diaSemana - 1],
              }),
              criarEl("span", {
                className: "semana-dia-num",
                text: formatarDiaMes(dia.data),
              }),
            ]),
            criarEl("div", { className: "semana-dia-total" }, [
              criarEl("strong", {
                className: dia.equipeReduzida
                  ? "semana-total-num reduzido"
                  : "semana-total-num",
                text: String(dia.resumo.totalDisponiveis),
              }),
              criarEl("span", {
                className: "semana-total-rotulo",
                text: dia.resumo.totalDisponiveis === 1 ? "disponível" : "disponíveis",
              }),
            ]),
          ]),
          tags.length > 0 ? criarEl("div", { className: "tags-linha" }, tags) : null,
          criarEl("div", { className: "semana-turnos-linha" }, [
            criarEl("span", {
              className: "semana-turno-pill",
              text: `Ab: ${dia.resumo.porTurno.abertura}`,
            }),
            criarEl("span", {
              className: "semana-turno-pill",
              text: `Int: ${dia.resumo.porTurno.intermedio}`,
            }),
            criarEl("span", {
              className: "semana-turno-pill",
              text: `Fec: ${dia.resumo.porTurno.fechamento}`,
            }),
            criarEl("span", {
              className: "semana-turno-pill ausente",
              text: `Aus: ${dia.resumo.totalIndisponiveis}`,
            }),
          ]),
        ],
      );

      btn.addEventListener("click", () => {
        if (typeof onAbrirDia === "function") {
          onAbrirDia(dia.data);
        }
      });

      return btn;
    }),
  );

  container.append(listaDias);

  if (resumoSemana.dias.some((d) => d.temSemConfirmacao)) {
    container.append(
      criarEl("section", { className: "card card-alerta" }, [
        criarEl("p", {
          className: "texto-suave",
          text: "Alguns dias desta semana têm colaboradores de grupos parciais (D2, D3, HP2 ou I1) sem escala confirmada. Abra o dia para ver os detalhes.",
        }),
      ]),
    );
  }
}
