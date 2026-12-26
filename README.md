# Escala Builder

PWA independente, não oficial e offline-first para gestão da escala diária e disponibilidade da equipe de **Prevenção de Perdas**.

## Principais recursos
- **Dia:** visualiza quem está disponível, quem está de folga/ausente (com motivo) e quem está sem escala confirmada na data selecionada; permite filtrar por turno (`Abertura`, `Intermédio`, `Fechamento`) e categoria (`Masculino`, `Feminino`), ajustar alocação do dia sem alterar o turno padrão e copiar a escala pronta para WhatsApp.
- **Semana:** visão de segunda a domingo com total disponível por dia e por turno, destaque de domingos/feriados e alerta configurável de equipe reduzida.
- **Equipe:** cadastro local de colaboradores nos 7 grupos de Prevenção de Perdas (`D1`, `D2`, `D3`, `D4`, `HP1`, `HP2`, `I1`), desativação preservando histórico e gestão de exceções, períodos consecutivos e troca de folga atômica por colaborador.
- **Configurações:** tema escuro/claro/automático, cadastro opcional de postos, alerta de mínimo diário, backup JSON atômico com prévia, limpeza total e avisos de privacidade (LGPD).

## Privacidade e integridade das escalas
- **100% local:** nenhum nome de colaborador ou escala sai do aparelho. Tudo fica no `localStorage` (`escala-gestor-pp:*`).
- **Sem projeção de semanas não confirmadas:** os grupos `D2`, `D3`, `HP2` e `I1` têm vigência confirmada até `03/01/2027` e aparecem na seção **Escala não confirmada para esta data** após esse limite.

## Desenvolvimento e testes
```powershell
npm test
```

Não há etapa de build nem dependências externas. Para publicar na Cloudflare Workers Static Assets quando o domínio/conta estiver definido:
```powershell
npx --yes wrangler deploy
```
