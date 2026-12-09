# F1 Race Control — Painel de Pistas

Painel interativo de Fórmula 1 em **React + TypeScript + Vite**: escolha a pista, veja o
traçado real visto de cima e as bolinhas das equipes correndo. Sessões
TL1, TL2, TL3, Qualy, Sprint e Corrida, com ajuste de força de equipes e
pilotos.

![Preview](preview.png)

## Design

A interface usa o **Taste Skill 2.5** (`design-taste-frontend`), instalado no
projeto em `.agents/skills/design-taste-frontend` com o CLI `skills`:

```bash
npx skills add Leonxlnx/taste-skill
```

O refresh visual trouxe uma tipografia de transmissão (Barlow Condensed +
Inter + JetBrains Mono), um cabeçalho mais compacto com contexto da sessão,
torre de tempos mais legível (linha do líder, piloto selecionado, pneu,
delta e volta rápida), barra de controle em duas linhas, HUD de pista
redimensionável, cartões de clima/direção com estados mais claros e o menu
de fim de semana em uma folha mais larga. Tudo continua funcionando nos
temas escuro e claro e no layout de 320 px a 1680 px.

## Como rodar

Precisa do Node 18+ instalado.

```bash
npm install
npm run dev
# http://localhost:5173
```

Para gerar a versão de produção:

```bash
npm run build
npm run preview
```

## Funcionalidades

- **24 circuitos** com geometria real (vista de cima), extraída de dados abertos.
- **Sessões**: TL1, TL2, TL3, Qualy, Sprint (~100 km) e Corrida (~305 km, Mônaco 78 voltas).
- **Bolinhas por equipe** animadas na pista, com nome do piloto, anel de líder,
  setas de sentido, linha de largada em xadrez e marcas de setor.
- **Torre de tempos ao vivo**: posição, equipe, composto de pneu, diferença
  (tempo ou voltas atrás) e melhor volta (roxa para a melhor geral). A
  coluna **Δ** mostra o ganho/perda desde a largada com seta animada:
  **↑n verde** (ganhou n posições) ou **↓n vermelho** (perdeu n).
- **Corrida completa**: largada parada em grid de 2 colunas, escalonado
  igual à F1, com semáforo de 5 luzes vermelhas (acende uma por vez e
  apaga para largar); pneus macio/médio/duro, desgaste, pit stops, ar
  sujo e abandonos. Treino e Qualy não têm semáforo.
- **Clima**: seco, nublado ou chuva durante a sessão, afetando ritmo e desgaste.
  O selo de clima mostra também as temperaturas do ar e da pista (°C), que
  derivam devagar (sol esquenta, chuva esfria) e influenciam aderência e
  desgaste.
- **IA de treino livre (TL1/TL2/TL3)**: todos começam nos boxes e saem aos
  poucos, em momentos diferentes. A primeira saída é espalhada pelos
  primeiros ~30% da sessão (ansiosos cedo, calmos depois, alguns esperando
  a pista evoluir) — ninguém fica parado tempo demais: todo mundo
  aproveita a sessão e cumpre o programa. Cada piloto tem um programa de
  3–5 stints (volta de instalação, long run, simulação de classificação)
  e um traço próprio sorteado no reset, então cada sessão é diferente. A
  IA decide a saída olhando tempo restante, clima e previsão (chuva
  chegando = sair agora; chuva agora = esperar a janela seca), temperatura
  da pista (quente = stint mais curto; fria = esperar aderência) e
  tráfego (pista lotada = adiar para buscar volta limpa). O pneu não é
  fixo no planejamento: a cada saída dos boxes a IA escolhe o composto
  pelo clima da hora (seco: macio para volta rápida, médio/duro para long
  run; pista úmida: intermediário; chuva pesada: Wet) — se chover no meio
  do stint, a próxima saída já troca. O programa se adapta à duração
  e ao limite de voltas configurados: sessão curta tem menos stints e
  saídas mais cedo, e no fim da sessão os pilotos priorizam concluir.
  Na torre, quem está nos boxes aparece com a etiqueta **BOXES** e não é
  desenhado na pista. No fim da sessão, todos voltam aos boxes.
  Classificação e corrida não mudam.
- **IA de classificação (Q1/Q2/Q3 e SQ1/SQ2/SQ3)**: a classificação é
  eliminatória em 3 etapas (Q1 corta para 16, Q2 para 10, Q3 com os 10
  restantes; durações 18/15/12 min), com indicador da etapa no HUD. Cada
  piloto planeja tentativas curtas (saída + 1–2 voltas rápidas + entrada)
  com saídas escalonadas e correria no fim de cada etapa; eliminados ficam
  nos boxes mantendo a melhor volta. O pneu de cada tentativa também é
  escolhido na saída pelo clima da hora (mesma regra do treino).
- **Aderência da pista (borracha)**: a pista emborracha com as voltas
  completadas na sessão — até ~0,4 s por volta mais rápido — e a chuva
  lava a borracha (a aderência cai enquanto chove). Valores estimados de
  simulação, não telemetria real.
- **Configuração de treinos livres**: o botão ⚙ Configurar treino (só em
  TL1/TL2/TL3) abre o painel de configuração, com uma aba por sessão —
  cada treino tem a sua configuração, salva no navegador. Dá para escolher
  duração (30/45/60/90 min ou personalizada de 1 a 120), voltas
  (ilimitadas, limite por piloto ou planejadas por equipe), clima (céu
  limpo, parcialmente nublado, nublado, chuva leve/moderada/intensa ou
  variável), temperaturas do ar e da pista, intensidade e probabilidade de
  chuva e a janela em que a chuva começa e termina (modo variável). A
  configuração vale de verdade: a duração controla o cronômetro, o clima
  muda ritmo e desgaste (chuva mais forte custa mais tempo por volta) e a
  IA de treino reage a tudo — antecipa a chuva, adia saída com pista
  quente ou lotada e respeita o limite de voltas.
- **Fim de semana de corrida**: na primeira visita o menu **🏁 Fim de semana**
  abre sozinho; depois fica no cabeçalho e permite criar um fim de semana novo
  ou continuar o salvo. Etapas: escolher um dos 24 circuitos (com comprimento, tempo de
  pole e voltas padrão), formato **Tradicional** (FP1, FP2, FP3,
  Classificação, Corrida) ou **Com Sprint** (FP1, Classificação Sprint,
  Corrida Sprint, Classificação, Corrida), configurar cada sessão
  (duração dos treinos e da classificação, voltas da sprint e da corrida
  — 0 = padrão da pista) e o clima de cada sessão, independente. O clima
  pode ser **automático** (dinâmico, o modo variável existente) ou
  **manual** (sequência de etapas com minuto, condição, chuva e
  temperaturas — aplicada durante a sessão, com temperaturas derivando
  suavemente). Dá para **copiar o clima** de uma sessão para outra. Antes
  de iniciar, um **resumo** mostra circuito, formato, sessões, durações,
  voltas e clima de cada uma. Ao terminar uma sessão, o resultado fica
  guardado e o botão **Próxima sessão** avança o calendário sem reiniciar
  o fim de semana — e o **grid da corrida vem do resultado da
  classificação** (da classificação sprint para a Sprint). Os treinos usam
  a configuração existente (o painel ⚙ Configurar treino), sem duplicar.
  Tudo é salvo no navegador (`f1rc:weekend`): dá para fechar o app e
  continuar depois. Trocar de pista ou sessão manualmente pausa o fim de
  semana (sem apagar); o menu permite continuar de onde parou.
- **Edição manual de posições arrastando**: o botão **✎ Editar** no
  cabeçalho da torre (em TL1/TL2/TL3 e nas corridas) liga o modo de
  edição — aí dá para clicar e arrastar qualquer linha da torre para
  cima ou para baixo e soltar na posição desejada, com linha de
  inserção no ponto de soltura. Também dá para arrastar a bolinha de
  um carro direto na pista: ele fica grudado no traçado e a torre
  reordena em tempo real. HUD e pista usam as mesmas funções
  (`src/simulation/positions.ts`), então tudo fica sincronizado. As
  posições são derivadas, não armazenadas — por isso a solução é
  diferente por sessão: **na corrida**, mover muda o progresso do
  carro na pista (o ritmo, os tempos registrados e o sorteio não são
  tocados; tráfego, DRS, gaps, canvas, chegada e pontos continuam
  coerentes, e outros carros ainda podem ultrapassar depois); **no
  treino**, mover muda só a ordem exibida na torre (os tempos de volta
  continuam valendo, e o gap passa a ser calculado contra a melhor
  volta da sessão). A ordem manual some ao reiniciar a sessão.
  Abandonados e finalizados não podem ser movidos em corrida, e carros
  nos boxes não aparecem na pista para arrastar. O cabeçalho **Dif.**
  da torre é clicável e alterna entre diferença para o líder e
  diferença para o piloto imediatamente à frente.
- **Editar no mapa (com pausa e posição digitada)**: o botão
  **✎ Editar** na barra de opções da pista (em TL1/TL2/TL3 e nas
  corridas) liga o modo de edição do mapa — a simulação pausa na hora
  e só retoma quando sair (o botão **✓ Concluir** na faixa, o botão
  **✎ Editar** de novo ou `Esc`); se a sessão já estava pausada, ela
  continua pausada. Enquanto ativo, o play sai do modo em vez de
  rodar e o **Simular tudo** fica desabilitado. Clicar numa bolinha
  seleciona o carro (anel branco ao redor) e uma faixa dentro da área
  do mapa mostra o carro selecionado e os campos de posição: **Pista**
  (1–22) e, só no treino, **Classif.** (1–22) — no treino, posição na
  pista e classificação são coisas separadas (mover na pista muda só o
  `p`; a classificação muda só a ordem exibida); na corrida há só o
  campo de pista, porque lá as duas são a mesma coisa. Aplicar é
  imediato (`Enter` ou botão **Aplicar**), sem reiniciar. Clicar numa
  área vazia desseleciona; arrastar a bolinha continua movendo o carro
  como antes.
- **Detalhe do piloto ao clicar**: clique numa linha da torre de tempos
  ou numa bolinha na pista para ver os detalhes do piloto no card
  **Detalhe do piloto**, no lugar do antigo card **Eventos da sessão**
  (removido — o motivo do SC/VSC continua aparecendo no card **Direção
  de prova**). O card mostra, em estilo de transmissão e com a cor da
  equipe como acento: posição grande (P1…P22), logo da equipe, código,
  nome, número do carro e equipe, status (Líder, Na pista, Boxes, Volta
  de saída, Abandonou, Finalizou ou Vencedor), melhor e última volta,
  volta atual, pneu com desgaste, paradas, DRS, diferença para o líder
  e ritmo — além do tempo de chegada (corrida, se finalizou) e, no
  treino, stint atual, voltas rápidas feitas e restantes. Tudo ao vivo,
  sem precisar clicar de novo; o botão **✕** fecha o detalhe. A seleção
  é a mesma na torre, na pista e no card, e não interfere no arrastar
  nem no modo de edição do mapa. A linha da torre **não** fica destacada
  ao selecionar — quem mostra o piloto selecionado é o card de detalhe
  (e, no mapa, o anel branco ao redor da bolinha).
- **Detalhe do piloto editável — só na corrida**: no mesmo card dá para mudar o **pneu**
  (Macio/Médio/Duro/**Intermediário**/**Chuva pesada**), o **desgaste do
  pneu** (campo numérico 0–100%, que passa a valer no ritmo das próximas
  voltas pela lógica de pneus existente — 100% força a parada do agente
  de pit na volta seguinte; os tempos já registrados não mudam), o
  **ritmo** (PESSIMO/RUIM/MEDIO/BOM/EXCELENTE), o **modo de condução**
  (Skill: GERENCIANDO PNEU, PRESSIONANDO ou NEUTRO) e a **volta atual** do piloto selecionado — na corrida de
  1 até o total de voltas. A volta fica
  travada quando o piloto abandonou ou finalizou. **No treino e na
  classificação esses campos ficam só para leitura**, com aviso de que a
  IA controla automaticamente (pneu, ritmo, volta, desgaste e DNF) — o
  ritmo e o modo de condução já valem no ritmo real em todas as sessões,
  mas só podem ser trocados na corrida. Abaixo das estatísticas
  o card mostra **o que fazer** — a recomendação da **IA de estratégia**
  (calculada num helper compartilhado a partir de desgaste, volta e
  proximidade simulada). São **5 compostos**:
  S Macio, M Médio, H Duro, I Intermediário e W Chuva pesada (a torre
  mostra a letra I em verde e W em azul). Na corrida, I e W entram por
  escolha manual nos selects e a largada padrão continua S/M/H por
  posição no grid; no treino e na classificação a IA escolhe o composto
  a cada saída dos boxes pelo clima da hora. Os valores de ritmo/desgaste
  deles são estimativas de simulação (I +0,40 s/volta, W +0,85 s/volta).
- **DNF manual (abandono, só na corrida)**: no card **Detalhe do piloto** o botão **🏁 Marcar abandono (DNF)** tira o piloto da
  classificação ativa usando a mesma flag de abandono do motor: ele para
  de correr, não registra novas voltas, não disputa posições e some da
  pista; a torre reordena os demais sozinha e ele passa a aparecer como
  **DNF** (na torre, no card e na classificação final, sem pontos). Os
  tempos e o histórico de antes do abandono são preservados, e ele nunca
  volta sozinho — no treino ele fica nos boxes e o agente não o manda
  sair. O botão **↩ Remover abandono (DNF)** reintegra o piloto: na
  corrida ele retoma do ponto onde parou; no treino volta aos boxes e o
  agente pode mandá-lo sair de novo. Pilotos DNF não podem ser movidos:
  as linhas deles não arrastam na torre, a bolinha some da pista e os
  comandos de posição recusam DNF. O botão **Simular abandono** da
  direção de prova usa o mesmo caminho.
- **Safety car / VSC**: o pelotão se reagrupa, o ritmo cai e o pit fica mais barato.
- **DRS e ultrapassagens**: quem está a menos de 1 s ganha ritmo; mergulhos decidem
  ultrapassagens.
- **Agentes de IA**: estratégia (stints e compostos), pit (janela ideal),
  diretor de prova (bandeiras e neutralizações) e treino livre (saídas dos
  boxes, stints e ajustes).
- **Força das equipes e pilotos**: número digitável do overall do carro e
  de cada piloto (40–100; 22 pilotos, 11 equipes) e presets _Padrão 2026_,
  _Equilíbrio_, _Aleatório_ e _Inverter grid_. Preferências salvas no
  `localStorage`.
- **Nomes editáveis**: clique no nome de uma equipe ou no código de um
  piloto (3 letras) para renomear. Os nomes ficam salvos no navegador e
  valem para a torre de tempos, o desenho da pista e a classificação
  final. O preset _Padrão 2026_ restaura os nomes originais.
- **Logos das equipes**: clique no ícone da equipe no formulário para subir
  uma foto (ou usar o logo padrão) e enquadrar com arrastar e zoom. O logo
  aparece no lugar da bolinha de cor na torre de tempos e na classificação
  final — por exemplo, o cavalo da Ferrari ao lado do nome do piloto. Os
  logos ficam salvos no navegador; os presets não mexem neles.
- **Zoom livre na pista**: roda do mouse dá zoom ancorado no cursor
  (0,25x a 8x), arrastar com o mouse ou o dedo move a pista, pinça no
  toque dá zoom e duplo clique volta ao enquadramento. O zoom é suave:
  roda, botões e slider animam em direção ao zoom pedido (a pinça e o
  reset continuam instantâneos). As bolinhas crescem levemente com o
  zoom (teto de 1,5x) para continuar selecionáveis mesmo ampliado, e a
  roda do mouse não muda o zoom enquanto você arrasta um carro. A barra flutuante
  no rodapé da pista tem botões +/−, slider com a porcentagem, reset (⟲)
  e os atalhos de nomes/setores. Qualquer ponto da pista pode ser trazido
  ao centro da tela. O mapa é limpo: dentro do canvas ficam só o traçado,
  os setores, as setas de sentido, a linha de chegada e as bolinhas dos
  carros (com os códigos, pelo botão **Nomes**) — a marca d'água com o
  selo da sessão foi removida porque duplicava o selo do overlay.
- **Modo "só pista + HUD"**: o botão ⛶ Só pista na barra da pista (ou a
  tecla `F`) esconde todo o resto — controles, equipes, direção de prova,
  resultados, cabeçalho e rodapé — deixando na tela só a pista (ocupando
  o espaço liberado) e a torre de tempos. Para sair, o botão flutuante
  "✕ Sair da tela limpa", a tecla `F` ou `Esc`. Os atalhos de simulação
  (espaço, R, 1–6) continuam funcionando nesse modo.
- **Classificação final com pontos** (25-18-15-12-10-8-6-4-2-1 na corrida,
  8-7-6-5-4-3-2-1 na sprint).
- Velocidade de 1x a 200x, "Simular tudo", pausar/reiniciar, tema claro/escuro,
  layout responsivo.

### Atalhos

| Tecla    | Ação                    |
| -------- | ----------------------- |
| `espaço` | iniciar / pausar        |
| `R`      | reiniciar               |
| `←` `→`  | trocar de pista         |
| `1`…`6`  | trocar de sessão        |
| `F`      | só pista + HUD (liga/desliga) |
| `Esc`    | sair do modo só pista + HUD |

## Estrutura

```
f1-race-control/
├── index.html            # casca da Vite (carrega src/main.tsx)
├── package.json
├── vite.config.ts
├── tsconfig.json
├── preview.png           # captura de tela
├── README.md
└── src/
    ├── main.tsx          # entrada React
    ├── App.tsx           # orquestração: init, loop, atalhos, layout
    ├── index.css         # tema claro/escuro e layout
    ├── types.ts          # tipos compartilhados
    ├── components/       # TrackCanvas, TimingTower, Results, TeamsPanel,
    │                     # Controls, TrackFacts, WeatherBadge, TeamLogoEditor,
    │                     # RaceDirectorPanel, PracticeConfigPanel,
    │                     # DriverControlPanel, WeekendMenu, WeatherStepsEditor
    ├── data/             # tracks.ts, teams.ts, sessions.ts
    ├── simulation/       # engine.ts, race.ts, tyres.ts, weather.ts,
    │                     # events.ts, derived.ts, simBus.ts,
    │                     # practice-config.ts, positions.ts, dnf.ts,
    │                     # strategy-advice.ts, weekend.ts
    ├── ai/               # strategy-agent.ts, pit-agent.ts,
    │                     # overtaking-agent.ts, race-director.ts,
    │                     # practice-agent.ts
    ├── ui/               # canvas-renderer.ts
    ├── hooks/            # useSimTick.ts
    └── services/         # storage.ts (localStorage "f1rc:*")
```

## Como testar a IA de treino livre

1. Rode `npm run dev` e escolha **TL1** (tecla `1`).
2. Dê play em velocidade alta (100x ou 200x).
3. Observe na **torre**: no início quase todos com **BOXES**; os carros vão
   saindo aos poucos e a etiqueta some quando entram na pista. Quem já fez
   volta mantém a melhor volta mesmo parado nos boxes.
4. Observe no **canvas**: a pista começa vazia e vai enchendo; carro nos
   boxes não aparece na pista.
5. Observe o **selo de clima**: temperaturas do ar e da pista mudam devagar;
   com pista quente os stints ficam mais curtos.
6. Reinicie a sessão (`R`) e repita: as saídas, os stints e o clima mudam —
   nenhuma sessão é igual à anterior.
7. **"Simular tudo"** também funciona: a sessão inteira é simulada em
   segundos e o resultado final mostra as melhores voltas de cada piloto.

## Como testar a IA de treino/qualy, o pneu automático e a aderência

1. Rode `npm run dev` e escolha **TL1** (tecla `1`). Dê play em velocidade
   alta (100x ou 200x) e observe na torre: as primeiras saídas agora se
   espalham pelos primeiros ~30% da sessão — no início quase todos com
   **BOXES**, a pista vai enchendo aos poucos, sem todo mundo sair junto.
   Reinicie (`R`) e repita: a ordem das saídas muda a cada sessão.
2. Com a pista **molhada** (card **Estado da pista** → **Molhado**), dê play
   no TL1: os pilotos saem de **Chuva pesada (W)** — confira a letra W na
   torre. Troque para **Intermediário**: as próximas saídas passam a sair
   de **I** (verde na torre). Volte para **Seco**: volta rápida de macio
   (S) e long run de médio/duro (M/H).
3. Escolha a **Qualy** (tecla `4`) e dê play: o HUD mostra a etapa (Q1, Q2,
   Q3); os pilotos fazem tentativas curtas com saídas escalonadas e, ao
   fim de cada etapa, os eliminados ficam nos boxes (Q1 corta para 16, Q2
   para 10) mantendo a melhor volta. Com a pista molhada, as tentativas
   saem de W/I em vez de S.
4. Na **Corrida** (tecla `6`), clique num piloto e confira que dá para
   trocar pneu, ritmo, modo de condução, volta, desgaste e DNF no card
   **Detalhe do piloto**. No TL1 e na Qualy, os mesmos campos aparecem
   desabilitados, com o aviso de IA automática.
5. Aderência: numa sessão longa de treino, compare a melhor volta de um
   piloto no início com a do fim da sessão — com a pista emborrachada as
   voltas ficam até ~0,4 s mais rápidas. Com chuva, a melhora some
   (pista lavada).

## Como testar a configuração de treinos

1. Rode `npm run dev` e escolha **TL1** (tecla `1`).
2. Clique em **⚙ Configurar treino** e configure uma sessão curta e com
   chuva: duração 30 min, clima **chuva moderada**, ar 20° e pista 24°.
   O resumo no fim do painel mostra o que foi configurado.
3. Clique em **▶ Iniciar FP1**: o cronômetro passa a contar 30 min, o
   selo de clima mostra chuva e as temperaturas configuradas, e os
   pilotos saem mais cedo (sessão curta) — observe na torre quem está em
   **BOXES** e quem já está na pista.
4. Volte ao painel e mude para a aba **FP2**: a configuração do FP1
   continua lá, intacta. Configure o FP2 diferente (ex.: 90 min, céu
   limpo, voltas ilimitadas) e inicie — só o FP2 muda.
5. Para o limite de voltas: configure **por piloto, 6 voltas rápidas** e
   inicie. Em velocidade alta, os pilotos cumprem as 6 voltas e ficam
   nos boxes até o fim da sessão.
6. Para a janela de chuva: clima **variável**, probabilidade 80%,
   chuva das 10 às 20 min. Os pilotos antecipam as voltas rápidas antes
   da chuva e esperam a janela seca quando ela chega.
7. Recarregue a página: as configurações continuam salvas.

## Como testar a edição manual de posições (arrastar)

1. Rode `npm run dev` e escolha **TL1** (tecla `1`).
2. Clique em **✎ Editar** no cabeçalho da torre: as linhas ficam
   arrastáveis. Arraste um piloto de P10 para P3 e solte — a torre
   reordena na hora, sem mudar nenhum tempo, com a linha de inserção
   mostrando o ponto de soltura. Desligue o modo de edição e as linhas
   voltam a ficar fixas.
3. Arraste a bolinha de um carro direto na pista: ele acompanha o
   dedo grudado no traçado e a torre reordena em tempo real. Carros
   nos boxes não aparecem na pista para arrastar.
4. Clique no cabeçalho **Dif.** da torre: a coluna alterna entre
   diferença para o líder e diferença para o piloto imediatamente à
   frente; clique de novo para voltar.
5. Troque para **Corrida** (tecla `6`) e dê play: arraste um piloto
   na torre para P1 e veja ele na frente no canvas e na torre, com o
   gap coerente — ele continua correndo normalmente e pode ser
   ultrapassado depois. Arraste uma bolinha na pista e a torre reflete
   a mudança na hora. Abandonados e finalizados não são arrastáveis.
6. Clique em **✎ Editar** na barra de opções da pista (ao lado de
   "Só pista"): a sessão pausa na hora e aparece a faixa de edição no
   topo do mapa. Clique numa bolinha para selecionar o carro (anel
   branco), digite `3` no campo **Pista** e aperte `Enter` — o carro
   vai para P3 na hora. Clique em **✓ Concluir**: se a sessão estava
   rodando, ela retoma; se já estava pausada, continua pausada.
7. No treino (tecla `1`), entre no modo de edição do mapa e selecione
   um carro: aparecem os dois campos. Digite `1` em **Classif.** e
   aplique — a torre reordena, mas a bolinha não muda de lugar na
   pista (a classificação é só a ordem exibida). Digite `20` em
   **Pista** e aplique — agora a bolinha muda de lugar, mas a ordem
   da torre continua a mesma.
8. Com o modo de edição do mapa ativo, clique no play e no **Simular
   tudo**: o play sai do modo de edição e o botão de simular fica
   desabilitado — a sessão não avança enquanto o modo está ativo.
9. Dê zoom com a roda do mouse: o zoom desliza até o valor pedido sem
   pular. Arraste um carro com o zoom em 400% e rode a roda do mouse
   no meio do arraste: o zoom não muda.

## Como testar o detalhe do piloto

1. Rode `npm run dev` e escolha **TL1** (tecla `1`) ou **Corrida** (tecla `6`).
2. Clique numa linha da torre de tempos: a linha **não** fica destacada
   (o destaque da torre foi removido) — quem mostra o piloto é o card
   **Detalhe do piloto** (na coluna da direita, no lugar do antigo
   **Eventos da sessão**), com posição, código, nome, equipe, status,
   melhor e última volta, pneu com desgaste, paradas, DRS, diferença
   para o líder e ritmo.
3. Dê play e observe: tempos, posição, pneu e status mudam ao vivo no
   card, sem precisar clicar de novo.
4. Clique noutro piloto na torre: o detalhe troca na hora. Clique numa
   bolinha na pista (sem arrastar): o detalhe troca para esse piloto
   também — clicar numa bolinha ainda abre o painel de controle do
   piloto sobre o mapa, que continua funcionando como antes.
5. No treino, o card mostra também o stint atual, as voltas rápidas
   feitas e as restantes; na corrida, com o piloto finalizado, mostra o
   tempo de chegada.
6. **Na Corrida** (tecla `6`), no mesmo card, troque o **pneu** (select com os 5 compostos), o
   **ritmo** (select), o **modo de condução** (Skill) e a **volta atual** (digite o número) do piloto
   selecionado e veja a caixa **IA de estratégia** com o que fazer.
   Troque o pneu para **Intermediário** e depois para **Chuva pesada**
   e confira a letra **I** (verde) e **W** (azul) na torre de tempos.
   No **TL1** (tecla `1`) ou na **Qualy** (tecla `4`) esses campos estão
   desabilitados e o card avisa que a IA controla automaticamente — os
   valores mostrados são os que a IA escolheu.
7. Na **Corrida**, no mesmo card, digite `90` no campo de **desgaste** do pneu: a barra
   de desgaste enche e a **IA de estratégia** passa a recomendar
   gerenciar/preservar; nas próximas voltas o piloto fica mais lento
   pelo desgaste, sem mudar os tempos já registrados. Digite `100` e
   veja o agente de pit chamá-lo na volta seguinte.
8. Na **Corrida**, no mesmo card, clique em **🏁 Marcar abandono (DNF)**: o piloto some
   da pista, a torre reordena os demais e ele aparece como **DNF** no
   fim (e o card mostra "DNF" no lugar da posição). Ele não anda mais
   nem registra voltas; tente arrastar a linha dele na torre (modo
   ✎ Editar) — ela não arrasta. Clique em **↩ Remover abandono (DNF)**:
   ele retoma do ponto onde parou. No treino e na qualificação o botão
   de DNF fica desabilitado.
9. Feche com o botão **✕** no card: volta o placeholder pedindo para
   clicar num piloto. O card **Eventos da sessão** não existe mais.

## Como testar a largada e as setas do HUD

1. Rode `npm run dev` e escolha **Corrida** (tecla `6`) ou **Sprint**
   (tecla `5`). Antes do play, os 22 carros estão **parados no grid em
   2 colunas**, escalonados (P1 e P2 lado a lado na frente, P3 e P4
   atrás, e assim por diante), atrás da linha de chegada.
2. Aperte play (botão ou Espaço): o **semáforo de 5 luzes vermelhas**
   aparece sobre a pista e acende uma luz por vez; depois de uma espera
   curta, as luzes apagam e a corrida larga — os carros saem do grid e
   voltam para a linha central da pista.
3. Durante as luzes, aperte play ou Esc: as luzes cancelam e os carros
   voltam a ficar parados no grid. Aperte **R** (reset) ou troque de
   pista/sessão: as luzes também cancelam e o grid é remontado.
4. Clique em **Simular tudo**: as luzes são puladas e a corrida é
   simulada direto até o fim, como antes.
5. No **TL1** (tecla `1`) ou na **Qualy** (tecla `4`) não há semáforo:
   o play começa a sessão direto, como antes.
6. Com a corrida andando, olhe a coluna **Δ** da torre: quem ganhou
   posições desde o grid mostra **↑n verde** com animação de subida;
   quem perdeu mostra **↓n vermelho** com animação de descida; quem
   está na mesma posição mostra **—**. Arraste um piloto na torre (modo
   ✎ Editar): a seta dele muda na hora, comparando com o grid inicial.

## Como testar o fim de semana

1. Rode `npm run dev`: o menu **🏁 Fim de semana** abre sozinho. Escolha
   uma pista (ex.: Interlagos), o formato **Com Sprint** e avance as
   etapas: na etapa de sessões, configure a Classificação Sprint para 12
   min e a Corrida para 20 voltas; na Corrida, troque o clima para
   **Manual** e crie 2 etapas (minuto 0: seco, 26°/38°; minuto 10: chuva
   leve, 22°/30°). Confira o resumo e clique em **🏁 Iniciar fim de
   semana** — o FP1 começa com a configuração dos treinos.
2. Simule o FP1 até o fim (**⏭ Simular tudo**): o resultado é guardado e
   aparece o botão **Próxima sessão: Classificação Sprint →**. Clique e
   simule a classificação sprint: o grid da Sprint vem do resultado dela.
3. Simule a Sprint e a Classificação: o grid da Corrida vem do resultado
   da classificação (compare com a torre da qualificação).
4. Na Corrida, observe o clima mudar aos 10 minutos (a primeira etapa
   manual vira chuva leve) e as temperaturas caindo devagar.
5. Feche e reabra o app: o menu mostra o fim de semana salvo, com as
   sessões concluídas marcadas e o vencedor de cada uma — clique em
   **▶ Continuar fim de semana** para retomar.

## Preferências salvas

As preferências (pista, sessão, velocidade, tema, força, **nomes** e **logos** de equipes
e pilotos, **configuração dos treinos livres**, **fim de semana**, **nomes/setores
no mapa** e se o menu de fim de semana já foi visto) ficam no `localStorage` sob as
chaves `f1rc:*` — as mesmas da versão anterior em JavaScript puro, então os ajustes
de quem já usava o painel continuam valendo.

O menu **🏁 Fim de semana** abre sozinho apenas na primeira visita (ou com
`?menu=1`). Depois disso ele fica no botão do cabeçalho, sem bloquear o
simulador a cada recarga. Para abrir o simulador direto, sem o menu, use
`?nomenu=1`.

## Dados e modelo

- Traçados: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits)
  (dados abertos, licença ODbL). Os arquivos GeoJSON foram reprojetados
  (lon/lat → metros), reamostrados por distância de arco e normalizados em
  `src/data/tracks.ts`.
- Tempos de volta de referência ("pole") são valores aproximados usados como
  base do modelo.
- **A simulação é simplificada**: tempos, gaps e resultados são estimativas,
  não dados oficiais da F1.

## Histórico

- v1: arquivo único `index.html` + `tracks.json`.
- v2: refactor para módulos ES (`src/`, sem build).
- v3 (esta): rebuild em **React + Vite + TypeScript**. A versão modular v2 está
  guardada na branch `backup/modular-2026-12-08`.
