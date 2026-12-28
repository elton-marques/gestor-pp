# Gestor PP

PWA independente, não oficial e offline-first para gestão da equipe, proficiência em postos, ausências, QRF e escala diária de **Prevenção de Perdas**.

- **Acesso em produção:** [https://gestorpp.eltonmarques.com](https://gestorpp.eltonmarques.com) (acesso restrito por login individual).

## Principais recursos
- **Escala do Dia:** montagem orientada por posto com sugestões inteligentes (posto mensal, postos preferenciais e proficiência), alertas de cobertura para postos essenciais (segunda a sábado vs. domingos e feriados), reforço em qualquer posto, quadro cronológico de QRF do dia, ausências organizadas e cópia pronta para WhatsApp.
- **Visão Semanal:** lista vertical cronológica de segunda a domingo com total de auxiliares e gestores, destaque de domingos/feriados e alerta configurável de equipe reduzida.
- **Equipe:** cadastro e importação em lote (Excel/CSV) nos 10 grupos de Prevenção de Perdas (`D1–D4`, `HP1`, `HP2`, `I1` para Operação e `X`, `Y`, `Z` para Gestão), matriz de proficiência e postos preferenciais em 1 clique, além de gestão completa de ausências, períodos e trocas.
- **Configurações:** organizado em abas (`Conta`, `Operação`, `Aparência`, `Dados` e `Legal e Sobre`), com contas individuais gerenciadas pelo Administrador, tema claro/escuro/automático, backup JSON com prévia e Política de Privacidade (LGPD).

## Segurança, privacidade e integridade
- **Banco em nuvem protegido por login individual:** sincronização via Cloudflare Worker + D1 com acesso restrito à gestão (sem páginas públicas), cache local em `escala-gestor-pp:*` e zero credenciais no código.
- **Sem projeção de semanas não confirmadas:** os grupos `D2`, `D3`, `HP2` e `I1` têm vigência confirmada até `03/01/2027` e aparecem na seção **Escala não confirmada para esta data** após esse limite.

## Desenvolvimento e testes
```powershell
npm test
```

Não há etapa de build nem dependências externas. Para publicar na Cloudflare Workers:
```powershell
npx --yes wrangler deploy
```
