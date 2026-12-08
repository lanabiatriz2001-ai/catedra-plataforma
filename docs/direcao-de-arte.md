# Cátedra: direção de arte

Documento curto de regras que qualquer sessão consulta **antes** de propor mudança visual.
Adaptado do método de "O que aprendi criando jogos com IA — parte 2" (direção de arte e
coerência visual): escrever a direção, auditar tudo do mesmo jeito, consertar uma coisa por
vez atrás de um interruptor, olhar de novo em outras condições e anotar cada decisão.

Hierarquia: `PRODUCT.md` diz o que o produto é; `DESIGN.md` é o contrato de tokens e
componentes; **este arquivo** diz como manter a coerência ao longo de meses e sessões, e
guarda as decisões da dona. Em conflito, `DESIGN.md` vence nos valores e este vence no processo.

## Por que o Cátedra corre o mesmo risco de um jogo feito por IA

Cada sessão começa do zero e resolve "como é um cartão?" com a resposta mais comum. O
resultado já foi medido aqui: 265 classes `ct-*` contra 3.088 estilos literais (ago/2026),
satélites com oito tamanhos de fonte entre 10,5 e 20 px, 35 faixas laterais, nove regras de
direção órfãs depois de uma uniformização. Cada tela boa sozinha, o conjunto "costurado".

## As direções (escolha já feita)

O artigo manda escolher entre três direções antes de escrever regras. Aqui a escolha existe e é
vinculante; o registro fica para ninguém reabrir:

| Direção | Do que é feita | A favor | Contra | Situação |
|---|---|---|---|---|
| **Vitrine** | cor por matéria e ramo, tipografia grande, hero em gradiente, menos caixas brancas | dá vida a sessões longas; a cor é dado (diz a matéria de relance) | exige disciplina de contraste e de token | **escolhida** (ago/2026) |
| Estrutural | reorganização, sombras, hierarquia sem cor | sóbria | "não mudou nada" | recusada duas vezes |
| Futurista em mockup | vidro, brilho, profundidade | impressiona no mockup | rejeitada ao vivo no app | recusada |

## A ideia em um parágrafo

O Cátedra é uma mesa de estudo jurídico: papel, serifa e cor de matéria. **O que é da banca e
da lei** (espelho, quesito, artigo, verbete) é escrito em serifa calma, alinhado, medido — é o
"construído em grade". **O que é da pessoa** (sua sessão, seu progresso, sua marcação) ganha a
cor da matéria e o gesto da vitrine. Toda peça nova responde de relance: isto é critério da
banca (espelho) ou é trabalho meu (bancada)? Essa pergunta faz mais pela coerência que qualquer
cor.

## Regras

1. **Nada de outro gênero.** Painel de SaaS, gamificação infantil e "técnico" de fantasia não
   entram. Troca: KPI genérico → o número que muda a decisão; troféu colorido → selo que
   quantifica; mono decorativo → mono só onde há medida.
2. **Uma linguagem de superfície.** Um cartão (`.ct-card`), dois degraus de sombra, borda de 1
   px. Destaque muda borda ou topo, não inventa cartão.
3. **Detalhe na altura do elemento mais rico da tela.** O mais rico é o hero da vitrine (display
   30 px, eyebrow, gradiente). O resto tem três níveis: forma da seção, partes (grupo com ponto
   e contador), pequenos detalhes (selo, chip mono). Nenhuma lista longa de linhas iguais sem
   agrupamento.
4. **Uma paleta por direção, um tom para todas.** Oito direções, cada uma com claro e escuro;
   o que as une é a gramática (espelho/bancada/régua) e a cor de matéria, que atravessa todas.
5. **Cor tem função.** Tema, matéria e situação são três trabalhos distintos (`DESIGN.md`,
   Colors). Cor de matéria vira texto só escurecida e com 4,5:1 medido.
6. **A tela mostra o que a pessoa fez.** Sessão registrada, ponteiro do ciclo, marcação na lei,
   "onde parei". Tela vazia tem título, descrição e ação — nunca frase solta.
7. **Grade × crescimento.** Espelho e lei são grade (quesito à esquerda, peso à direita). O
   que cresce de dado da pessoa não finge simetria: nada de anéis decorativos ou espelhamento
   que não represente nada.
8. **Movimento e luz.** Anime só `transform` e `opacity`; respeite `prefers-reduced-motion`.
   Brilho só onde a direção o assume (Neon, Aurora, Holo).
9. **Legível primeiro pela forma.** Estados se distinguem por forma e rótulo além da cor
   (ícone, selo, texto); vermelho×verde nunca é a única pista. Ícone SVG Lucide 16 px.
10. **Números que a checagem mede** — ver abaixo.

## Números que a checagem mede

`node scripts/auditar-direcao-de-arte.mjs` (relatório) · `--estrito` (sai 1 em regra dura) ·
`--json`. Não altera nada. Ordena pelo que mais aparece na tela (host antes de satélite).
Lê cada arquivo inteiro: uma declaração quebrada em várias linhas conta como uma só. Comentário
de CSS e de HTML não conta. O halo é avaliado sombra por sombra; script e folha remotos, pelo
elemento, não pela extensão. `--autoteste` roda os casos que as revisões já levantaram (29 hoje):
rode antes de mexer numa regra, e todo caso novo entra na lista `CASOS` do script.

| Regra | Tipo | Linha de base (08/12/2026) |
|---|---|---|
| Faixa colorida de 2–6 px num lado só | dura | 0 (1 exceção declarada) |
| Halo de cor com deslocamento zero (desfoque > 0, com ou sem espalhamento) | dura | 0 |
| Script, folha ou fonte vindos de rede (inclui `@font-face` e script injetado por código) | dura | 0 (1 exceção declarada: backup no Google Drive) |
| Transição de `width` | dura | **1** — barra da folha da Redação (`.ct-folha-progresso`), primeiro item a consertar |
| Hex fixo fora de definição de token (abreviadas e por extenso) | deriva | 329 |
| `font-size` em px no host e no `catedra-ui.css` | deriva | 70 |

As de deriva não falham: a meta é **só descer**. Sessão que aumenta um desses números explica
por quê no PR.

O que o script estático **não** prova, e por isso continua nos testes de navegador (regra da
casa: teste de aparência mede): contraste calculado ≥ 4,5:1, alvo ≥ 44 px no toque, sombra
esperada por direção (`TEMA a direção "X" PINTA o cartão`), barra visível dentro da trilha.

## Orçamento

Mudança visual não pode custar fluidez. Antes/depois em cada PR visual:
- tamanho do `Catedra.dc.html` e do bundle (`node scripts/build.mjs`);
- LCP pelo Lighthouse (base em `docs/lighthouse-2026-09-23.md`);
- nada de animação contínua fora de `transform`/`opacity`; barras que tiquetaqueiam por horas
  usam `translateX`.

`prefers-reduced-motion` e o modo de baixa estimulação são a "configuração mais baixa": nela o
efeito novo some inteiro e a tela fica igual à de antes.

## Mantidos como estão (sem "melhorias")

- As **oito direções** e seus nomes (Planilha, Tribunal, Fibra, Neon, Aurora, Solar,
  Terminal, Holo) — "amei os 4, pode manter", e depois as quatro futuristas.
- A **paleta de ramos** da vitrine (Constitucional azul, Civil teal, Penal rosé…) e o
  `CT_CORES_RAMO` da web como estrutura canônica.
- O **Início "Vitrine Editorial"** (hero gradiente, cronômetro de vidro, KPIs) — elogiado ao vivo.
- A gramática **espelho / bancada / régua** e suas exceções declaradas no `DESIGN.md`.
- Nativos LEGIS/JURIS seguem a HIG da Apple (`adaptive`); a cor de ramo vale como dado.
- Tema escolhido pela pessoa: nenhuma sincronização desfaz.

## Como uma mudança visual anda

1. **Auditar antes**: rode o script e, para a tela, capture todas as direções do mesmo jeito
   (mesma largura, mesmo dado semeado, claro e escuro, `holo` escuro sempre — é o tema da dona).
2. **Uma mudança por vez**, de preferência atrás de uma preferência ou classe desligável.
3. **Três colunas**: hoje · meio-termo · completa. A coluna do meio decide em uma rodada.
4. **Tamanho real**: captura do app na largura do iPad e do Mac, não miniatura; close do que é novo.
5. **Olhar de novo em outras condições**: escuro, as oito direções, `fontScale` grande,
   iPad no toque, offline, estado vazio, carregando, erro. Cada passada acha o que a anterior não viu.
6. **Vizinhos**: uma tela melhorada faz a do lado parecer pior. Liste quais.
7. **A dona diz "pode"** na tela real instalada (Mac e iPad), não no mockup.
8. **Anote a decisão** abaixo, com data e as palavras dela.

## Decisões (data, palavras da dona)

- 2026-08 · redesign: transformação visual ousada, não reorganização. Não propor redesign só estrutural.
- 2026-08-06 · direções: "amei os 4, pode manter"; vieram +4 futuristas. Não reduzir o número de direções.
- 2026-08-12 · Início: Take 1 "Vitrine Editorial" ("você arrasou"). Não propor outra home sem pedido.
- 2026-08-21 · processo: "esquece o figma — cuida você mesmo do design da plataforma". Não mandar para Figma.
- 2026-08 · mockup aprovado ≠ aprovado no app: a home futurista caiu ao vivo. Validar na tela real.
- 2026-09-01 · faixa lateral colorida proibida; cor tinge a borda e lava o fundo. Não reintroduzir.
- 2026-09-01 · nativos seguem a HIG (`adaptive`). Não forçar a vitrine web no SwiftUI.
- 2026-09-09 · ciclo, não calendário: o planner é volta com ponteiro. Não desenhar o automático como semana.
- 2026-09-24 · Ajustes só em "Mais opções". Não recolocar fixo no menu.
- 2026-12-08 · exceção declarada: recuo de 2 px do parágrafo de lei em `legis-web.html` (`.rdr .par`)
  é estrutura do texto, não faixa de cartão.
- 2026-12-08 · exceção declarada: o script do Google (`accounts.google.com/gsi/client`) carregado em
  `_gdriveToken`. "pode manter a exceção do Google Drive". Só entra quando a pessoa pede o backup no
  Drive, que já exige rede; sem rede falha com mensagem e o app segue offline. Não remover a exceção
  nem tratar o carregador como regressão.

## Pedidos prontos (para colar numa sessão)

**Auditoria de uma tela.** "Rode `scripts/auditar-direcao-de-arte.mjs` e capture a tela X nas
oito direções, claro e escuro, na largura do iPad, com o mesmo dado semeado. Classifique cada
bloco como adequado, limítrofe ou inadequado contra `docs/direcao-de-arte.md`, com a menor
mudança que conserta. Ordene pelo quanto aparece na tela e marque consertos que valem para
várias telas. Não altere nada."

**Uma mudança.** "Item N da auditoria. Construa atrás de uma classe desligável. Mostre hoje,
meio-termo e completa em captura de tamanho real, e o efeito no tamanho do bundle. Pergunte
antes de ligar por padrão."

**Nova passada.** "Passada no escuro com `fontScale` grande no iPad: todas as telas do menu.
Liste o que destoa entre telas, ordenado por importância, com um conserto sugerido para cada.
Não altere nada."
