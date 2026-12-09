# Fluxo da aplicação

## Entrada

1. A aplicação carrega tema, pista, sessão, equipes, configurações de treino e o fim de semana salvo.
2. Na primeira visita, abre o menu de fim de semana. Depois disso, a entrada é o painel da sessão atual.
3. O cabeçalho permite abrir o fim de semana, alternar entre corrida e equipes e trocar o tema.

## Dois modos de operação

### Sessão manual

`Escolher pista → escolher sessão → ajustar treino (opcional) → iniciar → acompanhar → pausar/retomar → reiniciar ou ver resultado`

- A pista central é a fonte visual da simulação.
- A torre mostra a ordem e permite selecionar um piloto.
- O painel da direita controla clima, bandeiras e o piloto selecionado.
- O mapa permite zoom, pan e edição de posições em TL/corrida.

### Fim de semana

`Criar/continuar → pista → formato → sessões → resumo → iniciar → concluir sessão → próxima sessão → resultado final`

- O calendário define a sessão atual e a próxima etapa.
- A classificação alimenta o grid da Sprint/Corrida.
- Os resultados são persistidos no navegador.
- Trocar pista ou sessão manualmente pausa o fim de semana salvo.

## Estados principais

`Pronto → Rodando → Pausado → Encerrado`

- Corrida nova: o Play passa pelo semáforo de largada.
- Sessão encerrada: Play reinicia a sessão.
- Fim de semana ativo: o banner central informa etapa, progresso e próxima ação.

## Navegação secundária

- `Equipes`: edita nomes, pilotos, números e logos.
- `Só pista`: reduz a tela para pista + HUD; `F` alterna e `Esc` retorna.
- Atalhos: `Espaço` Play/Pausa, `R` Reiniciar, `←/→` trocar pista, `1–6` trocar sessão.

## Regras de UX

- O usuário deve ter uma ação primária clara em cada estado.
- O fim de semana é o fluxo guiado; controles manuais ficam secundários enquanto ele está ativo.
- Clicar numa bolinha apenas seleciona o piloto; controles detalhados ficam no painel lateral.
- Ícones são SVGs consistentes e não usam emojis como controles.
