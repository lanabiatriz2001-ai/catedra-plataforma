/* REDAÇÃO — MESA DE PROVA (03/10/2026)
   A etapa de responder discursiva: questão ao lado da folha, papel primeiro, folha pautada
   e espelho com quesitos. Spec: docs/superpowers/specs/2026-10-03-redacao-mesa-de-prova-design.md
   Cada bloco roda em contexto próprio (relógio fixo, storage isolado). */

export const ENUN = 'TJ-SP · Juiz Substituto · 2025 — VUNESP\n\nConsidere a seguinte situação hipotética: o autor obteve tutela antecipada antecedente e o réu não recorreu. Responda, em até 30 linhas:\n\na) Há estabilização da tutela?\nb) Qual o prazo da ação de revisão?\nc) Forma-se coisa julgada?';
export const GAB = 'Instruções gerais da banca.\n1. Reconhece a estabilização da tutela, art. 304 do CPC [escala: 0,00/0,10/0,20/0,30]\n2. Indica o prazo de dois anos, art. 304, § 5º, do CPC [escala: 0,00/0,10/0,20/0,30]\n3. Afasta a coisa julgada, art. 304, § 6º, do CPC (0,40 ponto)';

export async function novoContexto(pageDaSuite, viewport) {
  const ctx = await pageDaSuite.context().browser().newContext({ viewport: viewport || { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('ERRO NA PÁGINA:', e.message));
  const t = new Date(); t.setHours(14, 0, 0, 0);
  await page.clock.install({ time: t });
  return { ctx, page };
}

export async function semear(page, base, extra) {
  await page.goto(base + '/__semente');
  await page.evaluate(({ ENUN, GAB, extra }) => {
    localStorage.clear();
    const set = (k, v) => localStorage.setItem('catedra:' + k, typeof v === 'string' ? v : JSON.stringify(v));
    set('auth', '1'); set('onboarded', '1'); set('areaEstudo', 'juridica');
    set('edital', [{ disc: 'Direito Processual Civil', peso: 2, questoes: 10, topics: [{ name: 'Tutela provisória', done: false, subs: [] }] }]);
    set('redEnunciado', JSON.stringify(ENUN)); set('redGabarito', JSON.stringify(GAB));
    Object.keys(extra || {}).forEach(k => set(k, JSON.stringify(extra[k])));
  }, { ENUN, GAB, extra: extra || {} });
}

export async function abrirRedacao(page, base, arquivo) {
  await page.goto(base + '/' + (arquivo || 'Catedra.dc.html'));
  await page.waitForFunction(() => typeof window.__catedraGoView === 'function');
  await page.evaluate(() => window.__catedraGoView('redacao'));
  await page.waitForSelector('[data-red="mesa"]', { timeout: 8000 });
}

const caixa = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);

export async function testarRedacaoMesa(pageDaSuite, base, ok, opcoes = {}) {
  const R = 'MESA [' + (opcoes.motor || 'chromium') + '] ';
  const blocos = [arranjo, retomarBanco, papel, folha, espelho, conferencia, acessivel, revisao, pendencias];
  const so = process.env.CT_BLOCO;   // CT_BLOCO=pendencias roda só um bloco, para o ciclo curto
  for (const b of blocos) {
    if (so && b.name !== so) continue;
    try { await b(pageDaSuite, base, ok, R, opcoes); }
    catch (e) { ok(false, R + b.name + ' exceção: ' + e.message); }
  }
}

async function arranjo(pageDaSuite, base, ok, R) {
  const { ctx, page } = await novoContexto(pageDaSuite);
  try {
    await semear(page, base); await abrirRedacao(page, base);
    let q = await caixa(page, '[data-red="questao"]'), f = await caixa(page, '[data-red="folha"]'), e = await caixa(page, '[data-red="espelho"]');
    ok(!!q && !!f && Math.abs(q.y - f.y) < 4 && f.x > q.x + q.w - 2, R + '1280: questão e folha lado a lado, mesmo topo');
    ok(!!e && e.y >= Math.max(q.y + q.h, f.y + f.h) - 2 && e.w > q.w + f.w - 4, R + '1280: faixa do espelho abaixo, em largura total');
    ok((await page.textContent('[data-red="chip-limite"]')).includes('30 linhas'), R + 'chip do limite de linhas vem do enunciado');
    ok((await page.textContent('[data-red="chip-comandos"]')).includes('3 comandos'), R + 'chip conta os comandos do enunciado');
    ok(await page.evaluate(() => !!document.querySelector('[data-red="questao"] #red-disciplina')), R + 'seletor de disciplina mora na coluna da questão');
    ok(await page.locator('[data-red="editar-questao"]').count() === 1, R + 'questão colada pode ser editada');
    await page.click('[data-red="editar-questao"]');
    ok(await page.locator('[data-red="questao"] textarea').count() === 1, R + 'editar abre o enunciado num campo');
    await page.click('[data-red="editar-questao"]');
    await page.click('[data-red="marcas-toggle"]');
    ok(await page.locator('[data-red="questao"] :text("Nada marcado ainda")').count() === 1, R + 'marcações abrem dentro da coluna da questão');
    await page.screenshot({ path: 'tests/_capturas/mesa-1280.png', fullPage: true }).catch(() => {});

    await page.setViewportSize({ width: 768, height: 1024 }); await page.waitForTimeout(400);
    q = await caixa(page, '[data-red="questao"]'); f = await caixa(page, '[data-red="folha"]');
    ok(f.y >= q.y + q.h - 2 && Math.abs(f.x - q.x) < 4, R + '768: empilhado, questão acima da folha');
    await page.click('[data-red="questao-toggle"]'); await page.waitForTimeout(200);
    const q2 = await caixa(page, '[data-red="questao"]');
    ok(q2.h < q.h / 2, R + '768: questão recolhe e sobra só o cabeçalho');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), R + '768: nada estoura na horizontal');
    await page.screenshot({ path: 'tests/_capturas/mesa-768.png', fullPage: true }).catch(() => {});
  } finally { await ctx.close(); }

}

async function retomarBanco(pageDaSuite, base, ok, R) {
  const { ctx, page } = await novoContexto(pageDaSuite);
  const resposta = 'Rascunho da resposta à prova do banco.';
  const espelhoGuardado = p => p.getByRole('button', { name: 'Ver mesmo assim', exact: true });
  let dados;
  try {
    await semear(page, base, { redEnunciado: '', redGabarito: '' });
    await page.goto(base + '/Catedra.dc.html');
    await page.waitForFunction(() => typeof window.__catedraGoView === 'function');
    await page.evaluate(() => window.__catedraGoView('redacao'));
    const prova = page.locator('.ct-card-prova').filter({ hasText: /\d+ quesitos/ }).first();
    const id = await prova.getAttribute('data-id');
    // O relógio fica parado enquanto o clique abre a prova, antes do autosave de 500 ms.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await prova.click({ force: true });
    await espelhoGuardado(page).waitFor();
    ok(await lerStore(page, 'redProvaId') === id && !!await lerStore(page, 'redEnunciado'),
      R + 'abrir a prova grava o identificador junto do enunciado antes do autosave');
    await page.clock.resume();
    const enunciado = await page.textContent('#ct-enun');
    ok(await page.locator('[data-red="editar-questao"]').count() === 0, R + 'questão do banco não mostra "Editar questão"');

    await page.click('[data-red="modo-digitar"]');
    await page.fill('[data-red="folha"] textarea', resposta);
    await page.clock.runFor(1500);
    dados = await page.evaluate(() => Object.fromEntries(
      ['redProvaId', 'redEnunciado', 'redGabarito', 'redText', 'redTextTs'].map(k => [k, localStorage.getItem('catedra:' + k)])));

    await abrirRedacao(page, base);
    ok(await page.inputValue('[data-red="folha"] textarea') === resposta
      && await page.textContent('#ct-enun') === enunciado, R + 'reabrir a prova do banco preserva a resposta e o enunciado');
    ok(await page.locator('[data-red="editar-questao"]').count() === 0
      && await espelhoGuardado(page).count() === 1
      && await page.locator('[data-red="gab-quesito"]').count() === 0, R + 'reabrir mantém o enunciado oficial protegido e guarda os quesitos até uma ação explícita');

    const trocar = page.getByRole('button', { name: 'Trocar de prova', exact: true });
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    page.once('dialog', d => d.dismiss());
    await trocar.click({ force: true });
    ok(await lerStore(page, 'redProvaId') === id && await lerStore(page, 'redText') === resposta,
      R + 'cancelar a troca mantém o identificador e a resposta');
    page.once('dialog', d => d.accept());
    await trocar.click({ force: true });
    ok(await lerStore(page, 'redProvaId') === '' && await lerStore(page, 'redEnunciado') === '',
      R + 'confirmar a troca limpa o identificador junto do enunciado antes do autosave');
    await page.clock.resume();
  } finally { await ctx.close(); }

  const outro = await novoContexto(pageDaSuite);
  try {
    await semear(outro.page, base);
    await abrirRedacao(outro.page, base);
    await outro.page.click('[data-red="editar-questao"]');
    await outro.page.evaluate(dados => {
      Object.entries(dados).forEach(([k, v]) => localStorage.setItem('catedra:' + k, v));
      window.dispatchEvent(new CustomEvent('catedra:synced'));
    }, dados);
    await outro.page.locator('[data-red="folha"] textarea').waitFor();
    ok(await outro.page.inputValue('[data-red="folha"] textarea') === resposta
      && await outro.page.locator('[data-red="editar-questao"]').count() === 0
      && await espelhoGuardado(outro.page).count() === 1
      && await outro.page.locator('[data-red="gab-quesito"]').count() === 0, R + 'a prova do banco que chega pela sincronização entra com o espelho guardado e o enunciado protegido');
    if (await espelhoGuardado(outro.page).count()) {
      outro.page.once('dialog', d => d.accept());
      await espelhoGuardado(outro.page).click();
    }
    await outro.page.locator('[data-red="gab-quesito"]').first().waitFor();
    await outro.page.evaluate(() => window.dispatchEvent(new CustomEvent('catedra:synced')));
    ok(await outro.page.locator('[data-red="gab-quesito"]').count() > 0, R + 'revelar o espelho funciona e uma sincronização sem mudança na prova respeita a escolha');
  } finally { await outro.ctx.close(); }
}

const lerStore = (page, k) => page.evaluate(k => { try { return JSON.parse(localStorage.getItem('catedra:' + k)); } catch (_) { return null; } }, k);

async function papel(pageDaSuite, base, ok, R) {
  let { ctx, page } = await novoContexto(pageDaSuite);
  try {
    await semear(page, base); await abrirRedacao(page, base);
    ok(await page.getAttribute('[data-red="modo-mao"]', 'aria-pressed') === 'true', R + 'questão nova abre em "À mão"');
    ok(await page.locator('[data-red="folha"] textarea').count() === 0, R + 'à mão não mostra campo de digitar');
    ok((await page.textContent('[data-red="crono"]')).trim() === '00:00', R + 'cronômetro parado em 00:00 antes de começar');
    await page.clock.runFor(5000);
    ok((await page.textContent('[data-red="crono"]')).trim() === '00:00', R + 'cronômetro à mão não anda sozinho');
    await page.click('[data-red="crono-btn"]'); await page.clock.runFor(65000);
    // o relógio instalado continua correndo em tempo real entre os passos: 01:05 ou 01:06
    ok(/^01:0[56]$/.test((await page.textContent('[data-red="crono"]')).trim()), R + '"Começar" faz o tempo andar com o relógio');
    await page.click('[data-red="crono-btn"]');
    const pausado = (await page.textContent('[data-red="crono"]')).trim();
    await page.clock.runFor(30000);
    ok((await page.textContent('[data-red="crono"]')).trim() === pausado, R + '"Pausar" congela o tempo');
    await page.clock.runFor(1500);
    ok(Math.abs((await lerStore(page, 'redTempoMs')) - 65000) < 3000, R + 'tempo pausado é salvo');
    // Review Focus 1: fechar com o cronômetro andando não perde o que passou — e sem gravar a cada tique
    await page.click('[data-red="crono-btn"]'); await page.clock.runFor(40000);
    ok(Math.abs((await lerStore(page, 'redTempoMs')) - 65000) < 3000, R + 'cronômetro andando não regrava o tempo salvo (não acorda a sincronização)');
    ok(+(await page.evaluate(() => localStorage.getItem('catedra:_redCronoDesde'))) > 0, R + 'o início do trecho em curso fica numa chave local');
    // à mão, a tela apaga enquanto se escreve no papel: o relógio é de parede e não pausa
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.clock.runFor(60000);
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.clock.runFor(1500);
    const sg = t => t.split(':').reduce((x, y) => x * 60 + (+y), 0);
    const apagada = (await page.textContent('[data-red="crono"]')).trim();
    ok(sg(apagada) >= 165 && sg(apagada) <= 180, R + 'à mão, tela apagada não para o cronômetro (' + apagada + ')');
    // fechar sem aviso (sem visibilitychange) e reabrir: o trecho em curso é recuperado
    await abrirRedacao(page, base);
    // relógio de parede: recarregar leva tempo real (mais sob carga), e esse tempo conta
    const voltou = (await page.textContent('[data-red="crono"]')).trim();
    ok(sg(voltou) >= sg(apagada) && sg(voltou) <= sg(apagada) + 90, R + 'tempo em curso volta depois de recarregar (' + apagada + ' → ' + voltou + ')');
    ok((await page.evaluate(() => localStorage.getItem('catedra:_redCronoDesde'))) === null, R + 'depois de recuperar, a chave do trecho em curso sai');
    // sair da view pausa
    await page.click('[data-red="crono-btn"]'); await page.clock.runFor(2000);
    const antes = (await page.textContent('[data-red="crono"]')).trim();
    await page.evaluate(() => window.__catedraGoView('inicio')); await page.clock.runFor(20000);
    await page.evaluate(() => window.__catedraGoView('redacao')); await page.waitForSelector('[data-red="crono"]');
    const seg = t => t.split(':').reduce((a, x) => a * 60 + (+x), 0);
    const depois = (await page.textContent('[data-red="crono"]')).trim();
    ok(seg(depois) - seg(antes) <= 2, R + 'sair da Redação pausa o cronômetro (' + antes + ' → ' + depois + ')');
  } finally { await ctx.close(); }

  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base, { redText: 'Rascunho digitado em outra sessão.', redTextTs: Date.now() - 3600e3, redTempoMs: 120000 });
    await abrirRedacao(page, base);
    ok(await page.getAttribute('[data-red="modo-digitar"]', 'aria-pressed') === 'true', R + 'com rascunho digitado abre em "Digitar"');
    ok(/manuscrita/i.test(await page.textContent('[data-red="sugestao-papel"]')), R + 'digitando, a tela sugere o papel');
    ok((await page.textContent('[data-red="crono"]')).trim() === '02:00', R + 'tempo do rascunho volta com ele');
    // Review Focus 3: trocar de modo não apaga nem envia o rascunho
    await page.click('[data-red="modo-mao"]'); await page.click('[data-red="modo-digitar"]');
    ok((await page.inputValue('[data-red="folha"] textarea')) === 'Rascunho digitado em outra sessão.', R + 'trocar de modo preserva o texto digitado');
    await page.clock.runFor(1500);
    ok((await lerStore(page, 'redText')) === 'Rascunho digitado em outra sessão.', R + 'trocar de modo não mexe no rascunho salvo');
    // digitando, o cronômetro começa na primeira tecla
    await page.locator('[data-red="folha"] textarea').pressSequentially(' x'); await page.clock.runFor(10000);
    ok((await page.textContent('[data-red="crono"]')).trim() !== '02:00' && /^02:1[012]$/.test((await page.textContent('[data-red="crono"]')).trim()), R + 'digitar a primeira tecla dispara o cronômetro');
  } finally { await ctx.close(); }

  // a faixa do rascunho só existe enquanto o texto é o que veio do disco: contexto próprio
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base, { redText: 'Rascunho digitado em outra sessão.', redTextTs: Date.now() - 3600e3, redTempoMs: 120000 });
    await abrirRedacao(page, base);
    page.once('dialog', d => d.accept());
    await page.click('button:has-text("Começar do zero")'); await page.clock.runFor(1500);
    ok((await lerStore(page, 'redTempoMs')) === 0 && (await page.textContent('[data-red="crono"]')).trim() === '00:00', R + '"Começar do zero" zera o tempo junto com o rascunho');
    await page.waitForTimeout(300);
    ok(/^\s*0 \/ 30 linhas/.test((await page.textContent('[data-red="linhas"]')).replace(/\s+/g, ' ')), R + 'contador de linhas acompanha o texto que some sem tecla (' + (await page.textContent('[data-red="linhas"]')).replace(/\s+/g, ' ').trim() + ')');
  } finally { await ctx.close(); }
}

// A medição da folha vem um quadro depois da tecla, e a pintura depois dela: espera o rótulo mudar, não um
// tempo fixo (300 ms não bastaram no WebKit da CI — PR #210).
const esperaLinhas = (page, re) => page.waitForFunction(src => new RegExp(src).test(((document.querySelector('[data-red="linhas"]') || {}).textContent || '').replace(/\s+/g, ' ')), re.source, { timeout: 8000 }).catch(() => {}).then(() => page.waitForTimeout(450));   // + a transição de cor da barra (.2s)
async function folha(pageDaSuite, base, ok, R) {
  const linha = 'uma linha de prova com onze palavras bem curtas aqui sim';   // 11 palavras, cabe na medida de 62ch
  const texto = n => Array.from({ length: n }, () => linha).join('\n');
  const { ctx, page } = await novoContexto(pageDaSuite);
  try {
    await semear(page, base, { redText: texto(5), redTextTs: Date.now() - 60e3 }); await abrirRedacao(page, base);
    await page.waitForSelector('[data-red="pauta"]', { timeout: 4000 }).catch(() => {});   // a medição vem depois da pintura
    const m = await page.evaluate(() => { const t = document.querySelector('[data-red="folha"] textarea'); const cs = getComputedStyle(t);
      const passo = /(\d+(?:\.\d+)?)px\)?\s*$/.exec(cs.backgroundSize) || /(\d+(?:\.\d+)?)px/.exec(cs.backgroundSize.split(' ').pop());
      return { lh: parseFloat(cs.lineHeight), bg: cs.backgroundImage, passo: passo ? parseFloat(passo[1]) : null }; });
    ok(/gradient/.test(m.bg) && m.passo != null && Math.abs(m.passo - m.lh) < 0.6, R + 'pauta desenhada no passo exato da linha do texto');
    const lt = (await page.textContent('[data-red="linhas"]')).replace(/\s+/g, ' ');
    ok(lt.includes('5 / 30 linhas'), R + 'contador mostra as linhas escritas contra o limite (' + lt.trim() + ')');
    ok(await page.locator('[data-red="pauta"] > *').count() >= 30, R + 'numeração cobre pelo menos o limite da banca');
    await page.screenshot({ path: 'tests/_capturas/mesa-folha.png', fullPage: true }).catch(() => {});
    const cor = () => page.evaluate(() => getComputedStyle(document.querySelector('[data-red="barra"] > div')).backgroundColor);
    const tok = n => page.evaluate(n => { const d = document.createElement('div'); d.style.background = 'var(' + n + ')'; document.querySelector('[data-red="folha"]').appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; }, n);
    ok(await cor() === await tok('--accent'), R + 'barra na cor do tema dentro do limite');
    // A barra PINTA a fração certa: mede o pedaço do preenchimento que fica dentro da trilha (presença no DOM
    // não prova; uma largura inline que brigue com o translateX tira a barra da trilha e o DOM continua lá).
    const visivel = () => page.evaluate(() => { const t = document.querySelector('[data-red="barra"]').getBoundingClientRect();
      const b = document.querySelector('[data-red="barra"] > div').getBoundingClientRect();
      const dentro = Math.max(0, Math.min(t.right, b.right) - Math.max(t.left, b.left));
      return { frac: t.width ? dentro / t.width : -1, esquerda: Math.abs(Math.max(t.left, b.left) - t.left) < 1 }; });
    const anima = () => page.evaluate(() => getComputedStyle(document.querySelector('[data-red="barra"] > div')).transitionProperty);
    let v = await visivel();
    ok(Math.abs(v.frac - 5 / 30) < 0.02 && v.esquerda, R + 'barra pinta 5/30 da trilha, encostada à esquerda (' + v.frac.toFixed(3) + ')');
    ok(!/\bwidth\b/.test(await anima()), R + 'barra anima transform, nunca width (' + await anima() + ')');
    await page.fill('[data-red="folha"] textarea', texto(28)); await esperaLinhas(page, /faltam 2/);
    ok(await cor() === await tok('--warn') && /faltam 2/.test(await page.textContent('[data-red="linhas"]')), R + 'perto do limite a barra avisa e o rótulo diz quantas faltam');
    v = await visivel();
    ok(Math.abs(v.frac - 28 / 30) < 0.02, R + 'barra pinta 28/30 da trilha (' + v.frac.toFixed(3) + ')');
    await page.fill('[data-red="folha"] textarea', texto(32)); await esperaLinhas(page, /passou 2/);
    ok(await cor() === await tok('--danger') && /passou 2/.test(await page.textContent('[data-red="linhas"]')), R + 'acima do limite a barra e o rótulo dizem quanto passou');
    v = await visivel();
    ok(Math.abs(v.frac - 1) < 0.01, R + 'acima do limite a barra enche a trilha e não vaza (' + v.frac.toFixed(3) + ')');
    ok(/Salvo às \d{2}:\d{2}/.test(await page.textContent('[data-red="salvo"]')), R + 'a folha diz a hora em que salvou');
    // modo foco
    const nav = () => page.evaluate(() => { const a = document.querySelector('aside'); const r = a.getBoundingClientRect(); return r.width * r.height; });
    ok(await nav() > 0, R + 'navegação visível fora do foco');
    await page.click('[data-red="foco"]'); await page.waitForTimeout(200);
    ok(await nav() === 0 && await page.locator('[data-red="questao"]').isVisible() && await page.locator('[data-red="folha"]').isVisible(), R + 'foco esconde a navegação e mantém questão e folha');
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    ok(await nav() > 0, R + 'Esc sai do foco');
    // folha estreita: estimativa por palavras, sem numeração
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400);
    await page.fill('[data-red="folha"] textarea', texto(4)); await esperaLinhas(page, /4 \/ 30 linhas/);
    ok(/4 \/ 30 linhas/.test((await page.textContent('[data-red="linhas"]')).replace(/\s+/g, ' ')) && await page.locator('[data-red="pauta"]').count() === 0, R + 'em tela estreita vale a estimativa e a numeração some');
  } finally { await ctx.close(); }

  const s = await novoContexto(pageDaSuite);
  try {
    await semear(s.page, base, { redEnunciado: 'Disserte sobre tutela provisória.', redText: 'Um texto qualquer.', redTextTs: Date.now() });
    await abrirRedacao(s.page, base);
    ok(await s.page.locator('[data-red="barra"]').count() === 0 && /^\s*\d+ linhas?/.test(await s.page.textContent('[data-red="linhas"]')), R + 'sem limite no enunciado: sem barra e sem "/ L"');
  } finally { await s.ctx.close(); }
}

async function espelho(pageDaSuite, base, ok, R) {
  const { ctx, page } = await novoContexto(pageDaSuite);
  try {
    await semear(page, base, { redText: 'Texto digitado.', redTextTs: Date.now() }); await abrirRedacao(page, base);
    await page.evaluate(() => { const c = window.__catedraApp; c.setState({ redEspelhoOculto: true }); }); await page.waitForTimeout(200);
    const est = (await page.textContent('[data-red="gab-estado"]')).replace(/\s+/g, ' ');
    ok(/3 quesitos/.test(est) && /1,00 ponto/.test(est) && /pronto para corrigir/.test(est), R + 'espelho guardado diz quantos quesitos e pontos reconheceu');
    ok(!/estabilização/.test(await page.textContent('[data-red="espelho"]')), R + 'espelho guardado não entrega o conteúdo dos quesitos');
    page.once('dialog', d => d.accept());
    await page.click('button:has-text("Ver mesmo assim")'); await page.waitForTimeout(200);
    ok(await page.getAttribute('[data-red="gab-vista-quesitos"]', 'aria-pressed') === 'true' && await page.locator('[data-red="gab-quesito"]').count() === 3, R + 'aberto, o espelho lista os 3 quesitos');
    ok(/0,30/.test(await page.textContent('[data-red="gab-quesito"] >> nth=0')) && /0,40/.test(await page.textContent('[data-red="gab-quesito"] >> nth=2')), R + 'cada quesito mostra a pontuação máxima');
    await page.click('[data-red="gab-vista-texto"]');
    ok(await page.locator('[data-red="espelho"] textarea').count() === 1, R + 'vista Texto mostra o espelho editável');
    await page.fill('[data-red="espelho"] textarea', 'A resposta deve reconhecer a estabilização da tutela e afastar a coisa julgada.'); await page.waitForTimeout(200);
    ok(/prosa/i.test(await page.textContent('[data-red="gab-estado"]')) && await page.locator('[data-red="gab-vista-quesitos"]').count() === 0, R + 'espelho em prosa avisa e fica só na vista Texto');
    await page.fill('[data-red="espelho"] textarea', ''); await page.waitForTimeout(200);
    ok(/Falta o espelho/.test(await page.textContent('[data-red="gab-estado"]')), R + 'sem espelho, a faixa diz que falta');
    // importação: erro fica na faixa, com role=alert
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('button:has-text("Importar PDF/TXT")')]);
    await fc.setFiles({ name: 'espelho.pdf', mimeType: 'application/pdf', buffer: Buffer.from('isto não é um pdf') });
    await page.waitForSelector('[data-red="espelho"] [role="alert"]', { timeout: 8000 });
    ok(/Não consegui ler espelho\.pdf/.test(await page.textContent('[data-red="espelho"] [role="alert"]')), R + 'falha de importação aparece na faixa do espelho');
    const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('button:has-text("Importar PDF/TXT")')]);
    await fc2.setFiles({ name: 'espelho.txt', mimeType: 'text/plain', buffer: Buffer.from('1. Reconhece a estabilização da tutela (0,50 ponto)\n2. Afasta a coisa julgada material (0,50 ponto)') });
    await page.waitForFunction(() => /espelho\.txt importado/.test((document.querySelector('[data-red="espelho"]') || {}).textContent || ''), null, { timeout: 8000 });
    ok(/2 quesitos/.test(await page.textContent('[data-red="gab-estado"]')), R + 'importação diz o arquivo e atualiza a contagem');
  } finally { await ctx.close(); }
}

async function conferencia(pageDaSuite, base, ok, R) {
  let { ctx, page } = await novoContexto(pageDaSuite);
  try {
    await semear(page, base); await abrirRedacao(page, base);
    await page.evaluate(() => window.__catedraApp.setState({ redEspelhoOculto: true }));
    await page.click('[data-red="crono-btn"]'); await page.clock.runFor(600000);
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-item"]');
    // O relógio instalado também acompanha o tempo real entre os comandos. Sob carga,
    // o clique pode terminar em 10:01; o contrato é congelar esse instante, não arredondá-lo.
    const terminado = (await page.textContent('[data-red="crono"]')).trim();
    const tempoTerminado = await page.evaluate(() => window.__catedraApp.state.redTempoMs);
    await page.clock.runFor(30000);
    ok(tempoTerminado >= 600000 && (await page.textContent('[data-red="crono"]')).trim() === terminado, R + '"Terminei" congela o tempo (' + terminado + ')');
    ok(await page.locator('[data-red="conf-item"]').count() === 3, R + 'conferência abre um item por quesito');
    const ops = await page.locator('[data-red="conf-item"] >> nth=0').locator('[data-red="conf-opcao"]').allTextContents();
    ok(ops.map(s => s.trim()).join('|') === '0,00|0,10|0,20|0,30', R + 'quesito com escala só oferece os degraus da banca');
    const ops3 = await page.locator('[data-red="conf-item"] >> nth=2').locator('[data-red="conf-opcao"]').allTextContents();
    ok(ops3.map(s => s.trim()).join('|') === '0,00|0,20|0,40', R + 'quesito sem escala oferece zero, metade e cheio');
    ok(await page.isDisabled('[data-red="conf-registrar"]'), R + 'registrar fica desabilitado enquanto falta quesito');
    const marcar = (i, txt) => page.locator('[data-red="conf-item"] >> nth=' + i).locator('[data-red="conf-opcao"]', { hasText: txt }).click();
    await marcar(0, '0,30'); await marcar(1, '0,10');
    ok(/0,40 \/ 1,00/.test(await page.textContent('[data-red="conf-soma"]')) && /falta 1/.test(await page.textContent('[data-red="conf-soma"]')), R + 'soma acompanha e diz quantos faltam');
    await marcar(2, '0,40');
    await page.screenshot({ path: 'tests/_capturas/mesa-conferencia.png', fullPage: true }).catch(() => {});
    await page.fill('[data-red="linhas-mao"]', '33');
    ok(/passou 3 linhas/.test(await page.textContent('[data-red="linhas-mao-msg"]')), R + 'linhas informadas acima do limite avisam quanto passou');
    await page.fill('[data-red="linhas-mao"]', '28');
    ok(/dentro do limite/.test(await page.textContent('[data-red="linhas-mao-msg"]')), R + 'linhas dentro do limite são confirmadas');
    ok(!(await page.isDisabled('[data-red="conf-registrar"]')), R + 'com tudo marcado, registrar habilita');
    await page.click('[data-red="conf-registrar"]'); await page.waitForTimeout(400);
    ok(/8[.,]0/.test(await page.textContent('.ct-hero')), R + 'etapa 3 abre com a nota proporcional (0,80 de 1,00 → 8,0)');
    ok(/Conferência própria/i.test(await page.textContent('.ct-hero')), R + 'o resultado diz que é conferência própria');
    const corpo = await page.textContent('main');
    ok(!/Critérios/.test(corpo) && !/Pontos fortes/.test(corpo) && !/A melhorar/.test(corpo), R + 'blocos que dependem de IA não aparecem');
    await page.clock.runFor(1500);
    const h = await page.evaluate(() => JSON.parse(localStorage.getItem('catedra:red') || '[]')[0]);
    ok(!!h && h.origem === 'conferencia-propria' && h.nota === 8 && h.tempoMs === tempoTerminado && h.linhas === 28 && h.texto === '', R + 'histórico guarda nota, tempo e linhas da conferência');
    const ev = await lerStore(page, 'redHist');
    ok(Array.isArray(ev) && ev.length === 1 && ev[0].quesitos.length === 3 && ev[0].quesitos[1].nota === 0.1, R + 'a evolução recebe a nota por quesito');
    ok((await lerStore(page, 'redTempoMs')) === 0, R + 'depois de registrar, o cronômetro zera');
    await page.screenshot({ path: 'tests/_capturas/mesa-resultado-proprio.png', fullPage: true }).catch(() => {});
    page.once('dialog', d => d.accept());
    await page.click('button:has-text("Nova prova")'); await page.waitForTimeout(300);
    const rot = (await page.locator('[data-id^="rd"]').first().textContent()).replace(/\s+/g, ' ');
    ok(/à mão/.test(rot) && /28 linhas/.test(rot) && !/0 palavras/.test(rot), R + 'no histórico, a conferência aparece como feita à mão, com linhas e tempo (' + rot.trim().slice(0, 90) + ')');
    await page.locator('[data-id^="rd"]').first().click(); await page.waitForTimeout(300);
    ok(/Conferência própria/i.test(await page.textContent('.ct-hero')), R + 'conferência reabre pelo histórico');
  } finally { await ctx.close(); }

  // Review Focus 2 e 4: números repetidos; espelho trocado no meio
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base, { redGabarito: '1. Reconhece a estabilização da tutela antecipada (0,50 ponto)\n1. Afasta a formação de coisa julgada (0,50 ponto)' });
    await abrirRedacao(page, base);
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-item"]');
    await page.locator('[data-red="conf-item"] >> nth=0').locator('[data-red="conf-opcao"]', { hasText: '0,50' }).click();
    ok(await page.locator('[data-red="conf-item"] >> nth=1').locator('[data-red="conf-opcao"][aria-pressed="true"]').count() === 0, R + 'quesitos com o mesmo número não se marcam juntos');
    await page.click('[data-red="gab-vista-texto"]');
    await page.fill('[data-red="espelho"] textarea', '1. Quesito novo com outro conteúdo qualquer (1,00 ponto)'); await page.waitForTimeout(200);
    await page.click('[data-red="gab-vista-quesitos"]');
    ok(await page.locator('[data-red="conf-opcao"][aria-pressed="true"]').count() === 0 && await page.isDisabled('[data-red="conf-registrar"]'), R + 'trocar o espelho descarta as notas marcadas');
  } finally { await ctx.close(); }

  // Review Focus 5: espelho em prosa, nota única
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base, { redGabarito: 'A resposta deve reconhecer a estabilização da tutela e afastar a coisa julgada.' });
    await abrirRedacao(page, base);
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-unica"]');
    ok(await page.isDisabled('[data-red="conf-registrar"]'), R + 'nota única vazia não registra');
    await page.fill('[data-red="conf-unica"]', '12'); ok(await page.isDisabled('[data-red="conf-registrar"]'), R + 'nota única fora de 0 a 10 não registra');
    await page.fill('[data-red="conf-unica"]', '7,5'); ok(!(await page.isDisabled('[data-red="conf-registrar"]')), R + 'nota única aceita vírgula');
    await page.click('[data-red="conf-registrar"]'); await page.waitForTimeout(400);
    ok(/7[.,]5/.test(await page.textContent('.ct-hero')), R + 'nota única vira a nota do resultado');
  } finally { await ctx.close(); }

  // sem espelho: não há o que conferir
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base, { redGabarito: '' }); await abrirRedacao(page, base);
    ok(/Colar ou importar o padrão/.test(await page.textContent('[data-red="terminei"]')), R + 'sem espelho, o botão pede o padrão antes de conferir');
    await page.click('[data-red="terminei"]'); await page.waitForTimeout(200);
    ok(await page.locator('[data-red="espelho"] textarea').count() === 1 && await page.locator('[data-red="conf-registrar"]').count() === 0, R + 'sem espelho, abre o campo para colar e não a conferência');
  } finally { await ctx.close(); }
}

async function acessivel(pageDaSuite, base, ok, R) {
  const medir = () => page.evaluate(() => {
    // cor em rgb(...) ou color(srgb r g b) (é como o navegador serializa color-mix) → [r,g,b] 0–255
    const rgb = c => { const m = c.match(/[\d.]+/g).map(Number); return /color\(srgb/.test(c) ? m.slice(0, 3).map(v => v * 255) : m.slice(0, 3); };
    const lum = c => { const m = rgb(c); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    const fundo = el => { let e = el; while (e) { const cs = getComputedStyle(e);
      // fundo em gradiente (botão primário, herói): devolve TODAS as paradas — o contraste que vale é o pior
      if (/gradient/.test(cs.backgroundImage)) { const cores = cs.backgroundImage.match(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g) || []; if (cores.length) return cores; }
      const b = cs.backgroundColor; const m = b.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] >= 0.99)) return b; e = e.parentElement; } return 'rgb(255,255,255)'; };
    const sels = ['[data-red="crono-btn"]', '[data-red="crono"]', '[data-red="modo-mao"]', '[data-red="modo-digitar"]', '[data-red="gab-estado"]', '[data-red="terminei"]', '.ct-folha-mao .ct-nota', '[data-red="marcas-toggle"]', '[data-red="chip-limite"]'];
    return sels.map(s => { const el = document.querySelector(s); if (!el) return { s, falta: true };
      const a = lum(getComputedStyle(el).color); const fs = [].concat(fundo(el)); const r = Math.min(...fs.map(f => { const b = lum(f); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }));
      const bx = el.getBoundingClientRect(); return { s, r: Math.round(r * 100) / 100, h: Math.round(bx.height), w: Math.round(bx.width) }; });
  });
  let page;
  for (const esquema of ['light', 'dark']) {
    const ctx = await pageDaSuite.context().browser().newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, colorScheme: esquema });
    page = await ctx.newPage(); const t = new Date(); t.setHours(14, 0, 0, 0); await page.clock.install({ time: t });
    try {
      await semear(page, base);
      if (esquema === 'dark') await page.evaluate(() => localStorage.setItem('catedra:dark', '1'));   // o app guarda o escuro nesta chave
      await abrirRedacao(page, base);
      const m = await medir();
      for (const x of m) {
        ok(!x.falta && x.r >= 4.5, R + esquema + ': contraste de ' + x.s + ' ≥ 4,5:1 (mediu ' + (x.falta ? 'ausente' : x.r) + ')');
      }
      for (const x of m.filter(x => /modo-|terminei|marcas-toggle|crono-btn/.test(x.s))) ok(x.h >= 44, R + esquema + ': alvo de ' + x.s + ' ≥ 44 px (mediu ' + x.h + ')');
      await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-opcao"]');
      await page.locator('[data-red="conf-opcao"]').first().click();
      const marcado = await page.evaluate(() => { const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const v3 = /color\(srgb/.test(c) ? m.slice(0, 3).map(v => v * 255) : m.slice(0, 3); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(v3[0]) + 0.7152 * f(v3[1]) + 0.0722 * f(v3[2]); };
        const b = document.querySelector('[data-red="conf-opcao"][aria-pressed="true"]'); const cs = getComputedStyle(b); const x = lum(cs.color), y = lum(cs.backgroundColor); return Math.round((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) * 100) / 100; });
      ok(marcado >= 4.5, R + esquema + ': degrau marcado da conferência ≥ 4,5:1 (mediu ' + marcado + ')');
      const alvos = await page.evaluate(() => [...document.querySelectorAll('[data-red="conf-opcao"], [data-red="gab-vista-quesitos"], [data-red="gab-vista-texto"], [data-red="linhas-mao"]')].map(b => Math.round(b.getBoundingClientRect().height)));
      ok(alvos.every(h => h >= 44), R + esquema + ': degraus da conferência ≥ 44 px (mínimo ' + Math.min(...alvos) + ')');
      ok(await page.evaluate(() => [...document.querySelectorAll('[data-red="mesa"] button, [data-red="espelho"] button, [data-red="mesa"] input, [data-red="mesa"] textarea, [data-red="espelho"] input')].every(e => (e.textContent || '').trim() || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || (e.id && document.querySelector('label[for="' + e.id + '"]')))), R + esquema + ': todo controle da mesa tem nome');
      ok(await page.evaluate(() => !/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(document.querySelector('[data-red="mesa"]').textContent + document.querySelector('[data-red="espelho"]').textContent)), R + esquema + ': nenhum emoji como ícone');
    } finally { await ctx.close(); }
  }
  // movimento reduzido: a barra de linhas não anima
  const ctx = await pageDaSuite.context().browser().newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  page = await ctx.newPage();
  try {
    await semear(page, base, { redText: 'Um texto digitado para a barra existir.', redTextTs: Date.now() }); await abrirRedacao(page, base);
    await page.waitForSelector('[data-red="barra"]');
    ok(await page.evaluate(() => { const b = document.querySelector('[data-red="barra"] > div'); return getComputedStyle(b).transitionDuration.split(',').every(d => parseFloat(d) < 0.01); }), R + 'movimento reduzido: a barra não anima');
  } finally { await ctx.close(); }
}

// Achados da revisão final do ramo (03/10/2026)
async function revisao(pageDaSuite, base, ok, R) {
  // questão maior que a janela, lado a lado: a coluna rola por dentro e nada fica inalcançável
  let { ctx, page } = await novoContexto(pageDaSuite);
  try {
    const longo = ENUN + '\n\n' + Array.from({ length: 60 }, (_, i) => 'Parágrafo ' + (i + 1) + ' da situação hipotética, com fatos suficientes para ocupar mais de uma linha na coluna da questão.').join('\n\n');
    await semear(page, base, { redEnunciado: longo }); await abrirRedacao(page, base);
    const q = await page.evaluate(() => { const e = document.querySelector('[data-red="questao"]'); return { oy: getComputedStyle(e).overflowY, sh: e.scrollHeight, ch: e.clientHeight, vh: window.innerHeight }; });
    ok(q.oy === 'auto' && q.sh > q.ch && q.ch <= q.vh, R + 'questão longa rola dentro da coluna (overflow ' + q.oy + ', ' + q.sh + ' > ' + q.ch + ')');
    await page.locator('#red-disciplina').scrollIntoViewIfNeeded();
    ok(await page.evaluate(() => { const r = document.querySelector('#red-disciplina').getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!el && (el.id === 'red-disciplina' || !!el.closest('#red-disciplina')); }), R + 'com questão longa, o seletor de disciplina continua alcançável');
  } finally { await ctx.close(); }

  // a única mudança no submitRed: a entrada do histórico leva o tempo da resposta
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    const resp = Array.from({ length: 12 }, () => 'A tutela antecipada antecedente estabiliza-se quando não há recurso, nos termos do art. 304 do CPC.').join(' ');
    await semear(page, base, { redText: resp, redTextTs: Date.now() - 1000, redTempoMs: 300000 }); await abrirRedacao(page, base);
    await page.click('[data-red="folha"] .ct-folha-rodape .ct-btn');
    await page.waitForFunction(() => { try { return JSON.parse(localStorage.getItem('catedra:red') || '[]').length > 0; } catch (_) { return false; } }, null, { timeout: 60000 });
    const h = await page.evaluate(() => JSON.parse(localStorage.getItem('catedra:red'))[0]);
    ok(Math.abs(h.tempoMs - 300000) < 3000 && h.origem !== 'conferencia-propria' && h.words > 40, R + 'correção digitada grava o tempo da resposta no histórico (' + h.tempoMs + ' ms)');
  } finally { await ctx.close(); }
}

// Pendências da mesa (03/10/2026): voltar da conferência, notas que não somem em silêncio, espelho que
// vira prosa no meio da digitação, rascunho que chega depois do boot, foco de verdade, hover do "Recolher".
async function pendencias(pageDaSuite, base, ok, R) {
  const app = (page, f, arg) => page.evaluate(f, arg);
  const marcar = (page, i, txt) => page.locator('[data-red="conf-item"] >> nth=' + i).locator('[data-red="conf-opcao"]', { hasText: txt }).click();
  const crono = async page => (await page.textContent('[data-red="crono"]')).trim();

  // 1 · voltar a escrever depois de "Terminei"
  let { ctx, page } = await novoContexto(pageDaSuite);
  try {
    let dialogos = 0, aceitar = true;
    page.on('dialog', d => { dialogos++; return aceitar ? d.accept() : d.dismiss(); });
    await semear(page, base); await abrirRedacao(page, base);
    await app(page, () => window.__catedraApp.setState({ redEspelhoOculto: true }));
    await page.click('[data-red="crono-btn"]'); await page.clock.runFor(60000);
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-item"]');
    const parado = await crono(page);
    const bx = await caixa(page, '[data-red="conf-voltar"]');
    ok(!!bx && bx.h >= 44 && bx.w > 0, R + 'conferência tem "Voltar a escrever", com alvo ≥ 44 px (mediu ' + (bx ? Math.round(bx.h) : 'ausente') + ')');
    await page.click('[data-red="conf-voltar"]'); await page.waitForTimeout(200);
    ok(dialogos === 0 && await page.locator('[data-red="conf-item"]').count() === 0, R + 'sem nota marcada, voltar a escrever sai da conferência sem perguntar');
    ok(await page.locator('button:has-text("Ver mesmo assim")').count() === 1 && !/estabilização/.test(await page.textContent('[data-red="espelho"]')), R + 'voltar a escrever guarda de novo o espelho que estava guardado');
    await page.clock.runFor(20000);
    ok(await crono(page) === parado && parado !== '00:00' && await app(page, () => !window.__catedraApp.state.redCronoOn), R + 'voltar a escrever mantém o tempo e não retoma o cronômetro sozinho (' + parado + ')');
    ok(!(await page.isDisabled('[data-red="terminei"]')) && !(await page.isDisabled('[data-red="crono-btn"]')), R + 'de volta à escrita, cronômetro e "Terminei" ficam disponíveis');
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-item"]');
    await marcar(page, 0, '0,30');
    aceitar = false; await page.click('[data-red="conf-voltar"]'); await page.waitForTimeout(200);
    ok(dialogos === 1 && await page.locator('[data-red="conf-opcao"][aria-pressed="true"]').count() === 1, R + 'com nota marcada, voltar pede confirmação e recusar mantém a conferência');
    aceitar = true; await page.click('[data-red="conf-voltar"]'); await page.waitForTimeout(200);
    ok(dialogos === 2 && await page.locator('[data-red="conf-item"]').count() === 0 && await app(page, () => Object.keys(window.__catedraApp.state.redConf || {}).length === 0), R + 'confirmando, sai da conferência e descarta as notas');

    // 2 · trocar de modo não descarta notas em silêncio
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-item"]');
    dialogos = 0; await page.click('[data-red="modo-digitar"]'); await page.waitForTimeout(200);
    ok(dialogos === 0 && await page.getAttribute('[data-red="modo-digitar"]', 'aria-pressed') === 'true', R + 'trocar de modo sem nota marcada não pergunta');
    await page.click('[data-red="modo-mao"]');
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-item"]');
    await marcar(page, 1, '0,10');
    aceitar = false; dialogos = 0; await page.click('[data-red="modo-digitar"]'); await page.waitForTimeout(200);
    ok(dialogos === 1 && await page.getAttribute('[data-red="modo-mao"]', 'aria-pressed') === 'true' && await page.locator('[data-red="conf-opcao"][aria-pressed="true"]').count() === 1, R + 'trocar de modo com nota marcada pergunta, e recusar não muda nada');
    aceitar = true; await page.click('[data-red="modo-digitar"]'); await page.waitForTimeout(200);
    ok(dialogos === 2 && await page.getAttribute('[data-red="modo-digitar"]', 'aria-pressed') === 'true' && await page.locator('[data-red="conf-item"]').count() === 0, R + 'confirmando, troca de modo e a conferência fecha');
  } finally { await ctx.close(); }

  // 3 · espelho editado até virar prosa no meio da conferência
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base); await abrirRedacao(page, base);
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-item"]');
    await page.click('[data-red="gab-vista-texto"]');
    const ta = page.locator('[data-red="espelho"] textarea');
    await ta.click(); await page.evaluate(() => { document.querySelector('[data-red="espelho"] textarea').__marca = 1; });
    await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Backspace');
    const prosa = 'A resposta deve reconhecer a estabilização da tutela e afastar a coisa julgada.';
    await page.keyboard.type(prosa, { delay: 5 }); await page.waitForTimeout(200);
    const fim = await page.evaluate(() => { const t = document.querySelector('[data-red="espelho"] textarea'); return t ? { v: t.value, foco: document.activeElement === t, mesmo: t.__marca === 1 } : null; });
    ok(!!fim && fim.v === prosa && fim.foco && fim.mesmo, R + 'espelho que vira prosa na conferência: o campo continua montado e com foco até o fim (' + JSON.stringify(fim).slice(0, 80) + ')');
    ok(await page.locator('[data-red="conf-unica"]').count() === 1 && await page.locator('[data-red="conf-padrao"]').count() === 0, R + 'conferência em prosa com o campo aberto: pede a nota única e não duplica o padrão');
  } finally { await ctx.close(); }
  // prosa desde o início: a cópia de leitura continua lá (ninguém escolheu a vista Texto)
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base, { redGabarito: 'A resposta deve reconhecer a estabilização da tutela e afastar a coisa julgada.' }); await abrirRedacao(page, base);
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-unica"]');
    const c = await caixa(page, '[data-red="conf-padrao"]');
    ok(!!c && c.h > 0 && await page.locator('[data-red="espelho"] textarea').count() === 0, R + 'espelho em prosa desde o início: conferência mostra o padrão só para leitura');
  } finally { await ctx.close(); }

  // 4 · rascunho que chega depois do boot
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base); await abrirRedacao(page, base);
    ok(await page.getAttribute('[data-red="modo-mao"]', 'aria-pressed') === 'true', R + 'sem rascunho, abre em "À mão" (ponto de partida)');
    const chega = txt => app(page, txt => { localStorage.setItem('catedra:redText', JSON.stringify(txt)); localStorage.setItem('catedra:redTextTs', JSON.stringify(Date.now())); window.__catedraApp._rehydrateFromLocal(); return window.__catedraApp.state.redText; }, txt);
    ok(await chega('Rascunho que veio de outro aparelho.') === 'Rascunho que veio de outro aparelho.', R + 'a reidratação traz o rascunho para o estado');
    await page.waitForTimeout(300);
    ok(await page.getAttribute('[data-red="modo-digitar"]', 'aria-pressed') === 'true' && (await page.inputValue('[data-red="folha"] textarea')) === 'Rascunho que veio de outro aparelho.', R + 'rascunho que chega depois do boot passa a tela para "Digitar" e aparece');
    // quem escolheu o modo à mão nesta sessão não é empurrado de volta
    await page.click('[data-red="modo-mao"]');
    await app(page, () => window.__catedraApp.setState({ redText: '' })); await page.waitForTimeout(150);
    await app(page, () => window.__catedraApp.setState({ redText: 'Outro texto vindo de fora.' })); await page.waitForTimeout(300);
    ok(await page.getAttribute('[data-red="modo-mao"]', 'aria-pressed') === 'true', R + 'depois de escolher "À mão", texto que chega de fora não troca o modo');
  } finally { await ctx.close(); }
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base); await abrirRedacao(page, base);
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-item"]');
    await app(page, () => window.__catedraApp.setState({ redText: 'Texto vindo de fora no meio da conferência.' })); await page.waitForTimeout(300);
    ok(await page.getAttribute('[data-red="modo-mao"]', 'aria-pressed') === 'true' && await page.locator('[data-red="conf-item"]').count() === 3, R + 'texto que chega durante a conferência não tira a pessoa dela');
  } finally { await ctx.close(); }
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base, { redText: 'Rascunho digitado em outra sessão.', redTextTs: Date.now() - 3600e3 }); await abrirRedacao(page, base);
    await page.click('[data-red="modo-mao"]');
    await page.click('button:has-text("Continuar")'); await page.waitForTimeout(400);
    ok(await page.getAttribute('[data-red="modo-digitar"]', 'aria-pressed') === 'true' && await page.evaluate(() => { const t = document.querySelector('[data-red="folha"] textarea'); return !!t && document.activeElement === t; }), R + '"Continuar" do rascunho salvo passa para "Digitar" e põe o cursor na folha');
  } finally { await ctx.close(); }

  // 5 · modo foco esconde a barra do topo e a navegação inferior
  const area = (page, sel) => page.evaluate(s => { const e = document.querySelector(s); if (!e) return -1; const r = e.getBoundingClientRect(); return Math.round(r.width * r.height); }, sel);
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    ({ ctx, page } = await novoContexto(pageDaSuite, vp));
    const L = R + vp.width + ': ';
    try {
      await semear(page, base, { redText: 'Um texto digitado.', redTextTs: Date.now() }); await abrirRedacao(page, base);
      const sels = vp.width < 700 ? ['.ct-topbar', '.ct-bnav'] : ['.ct-topbar', 'aside'];
      const fora = []; for (const s of sels) fora.push(await area(page, s));
      ok(fora.every(a => a > 0), L + 'fora do foco, cabeçalho e navegação ocupam área (' + sels.join(', ') + ': ' + fora.join(', ') + ')');
      await page.click('[data-red="foco"]'); await page.waitForTimeout(200);
      const dentro = []; for (const s of sels) dentro.push(await area(page, s));
      ok(dentro.every(a => a === 0), L + 'no foco, cabeçalho e navegação somem (' + dentro.join(', ') + ')');
      const sair = await caixa(page, '[data-red="foco"]');
      ok(!!sair && sair.w * sair.h > 0 && sair.h >= 44 && await page.locator('[data-red="foco"]').isVisible() && await page.locator('[data-red="folha"] textarea').isVisible(), L + 'no foco, o botão de sair e a folha continuam visíveis');
      ok(await app(page, () => typeof window.__catedraApp._redFocoEsc === 'function'), L + 'no foco, o Esc está escutando');
      await page.click('[data-red="foco"]'); await page.waitForTimeout(200);
      const depois = []; for (const s of sels) depois.push(await area(page, s));
      ok(depois.every(a => a > 0) && await app(page, () => !window.__catedraApp._redFocoEsc), L + 'saindo do foco, tudo volta e o listener do Esc é removido');
    } finally { await ctx.close(); }
  }

  // 6 · "Recolher" no hover mantém contraste sobre o herói
  ({ ctx, page } = await novoContexto(pageDaSuite, { width: 768, height: 1024 }));
  try {
    await semear(page, base); await abrirRedacao(page, base);
    const medirHover = () => page.evaluate(() => {
      const num = c => { const m = c.match(/[\d.]+/g).map(Number); const srgb = /color\(srgb/.test(c); return { rgb: srgb ? m.slice(0, 3).map(v => v * 255) : m.slice(0, 3), a: m.length > 3 ? m[3] : 1 }; };
      const lum = v3 => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(v3[0]) + 0.7152 * f(v3[1]) + 0.0722 * f(v3[2]); };
      const el = document.querySelector('[data-red="questao-toggle"]');
      // sobe juntando as camadas translúcidas até achar um fundo opaco ou um gradiente (todas as paradas: vale a pior)
      const camadas = []; let bases = [[255, 255, 255]]; let e = el;
      while (e) { const cs = getComputedStyle(e);
        if (/gradient/.test(cs.backgroundImage)) { const cores = cs.backgroundImage.match(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g) || []; if (cores.length) { bases = cores.map(c => num(c).rgb); break; } }
        const b = num(cs.backgroundColor); if (b.a >= 0.99) { bases = [b.rgb]; break; } if (b.a > 0) camadas.push(b);
        e = e.parentElement; }
      const txt = num(getComputedStyle(el).color).rgb; const a = lum(txt);
      const r = Math.min(...bases.map(base => { let c = base; for (let i = camadas.length - 1; i >= 0; i--) { const k = camadas[i]; c = c.map((v, j) => k.rgb[j] * k.a + v * (1 - k.a)); } const b = lum(c); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }));
      return { r: Math.round(r * 100) / 100, camadas: camadas.length, inline: el.getAttribute('style') || '', h: Math.round(el.getBoundingClientRect().height) };
    });
    const antes = await medirHover();
    await page.hover('[data-red="questao-toggle"]'); await page.waitForTimeout(250);
    const hov = await medirHover();
    ok(antes.r >= 4.5 && hov.r >= 4.5, R + '"Recolher" tem contraste ≥ 4,5:1 parado e no hover (mediu ' + antes.r + ' e ' + hov.r + ')');
    ok(hov.camadas >= 1 && hov.h >= 44 && !/color/.test(hov.inline), R + '"Recolher" responde ao hover com fundo translúcido, sem cor inline (' + hov.camadas + ' camada, ' + hov.h + ' px)');
    await page.screenshot({ path: 'tests/_capturas/mesa-recolher-hover.png' }).catch(() => {});
  } finally { await ctx.close(); }

  // 7 · rótulos: "no limite" e quesito de máximo zero
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    const linha = 'uma linha de prova com onze palavras bem curtas aqui sim';
    await semear(page, base, { redText: Array.from({ length: 30 }, () => linha).join('\n'), redTextTs: Date.now() - 60e3 }); await abrirRedacao(page, base);
    await esperaLinhas(page, /30 \/ 30 linhas/);
    const rot = (await page.textContent('[data-red="linhas"]')).replace(/\s+/g, ' ').trim();
    ok(/30 \/ 30 linhas · no limite/.test(rot) && !/faltam 0/.test(rot), R + 'com as linhas exatamente no limite, o rótulo diz "no limite" (' + rot + ')');
    const ops = await app(page, () => { const c = window.__catedraApp; return { zero: c._redConfOpcoes({ max: 0 }), um: c._redConfOpcoes({ max: 1 }), esc: c._redConfOpcoes({ max: 0.3, escala: [0, 0.1, 0.3] }) }; });
    ok(ops.zero.length === 1 && ops.zero[0] === 0 && ops.um.join('|') === '0|0.5|1' && ops.esc.join('|') === '0|0.1|0.3', R + 'quesito de máximo zero oferece uma opção só; os demais seguem iguais (' + JSON.stringify(ops.zero) + ')');
  } finally { await ctx.close(); }

  // 9 · regenerar o espelho sugerido limpa as notas marcadas no antigo
  ({ ctx, page } = await novoContexto(pageDaSuite));
  try {
    await semear(page, base, { redGabarito: '', redProvaId: 'x-sem-espelho' }); await abrirRedacao(page, base);
    // _aiText é trocada inteira: a chamada não passa por window.claude (onde mora o consentimento da IA)
    await app(page, () => { const c = window.__catedraApp; c.setState({ redModoProva: true }); c.__ger = 0;
      c._aiText = async () => { c.__ger++; return JSON.stringify({ total: 1, quesitos: [
        { quesito: 'Reconhece a estabilização da tutela antecipada antecedente (geração ' + c.__ger + ')', pontos: 0.5, fundamento: 'art. 304 do CPC' },
        { quesito: 'Afasta a formação de coisa julgada material', pontos: 0.5, fundamento: 'art. 304, § 6º, do CPC' }] }); }; });
    await page.waitForTimeout(200);
    await page.click('button:has-text("Gerar espelho sugerido")');
    await page.waitForFunction(() => /ESPELHO SUGERIDO/.test(window.__catedraApp.state.redGabarito || ''), null, { timeout: 8000 });
    await page.click('[data-red="terminei"]'); await page.waitForSelector('[data-red="conf-item"]');
    ok(await page.locator('[data-red="conf-item"]').count() === 2, R + 'espelho sugerido abre a conferência com os quesitos gerados');
    await marcar(page, 0, '0,50');
    ok(await app(page, () => { const s = window.__catedraApp.state; return s.redConferindo && Object.keys(s.redConf || {}).length === 1; }), R + 'nota marcada sobre o espelho sugerido (ponto de partida)');
    await page.click('button:has-text("Regenerar")');
    await page.waitForFunction(() => window.__catedraApp.__ger === 2 && !window.__catedraApp.state.espSugBusy, null, { timeout: 8000 });
    await page.waitForTimeout(200);
    const s = await app(page, () => { const s = window.__catedraApp.state; return { conf: Object.keys(s.redConf || {}).length, conferindo: !!s.redConferindo, g2: /geração 2/.test(s.redGabarito || '') }; });
    ok(s.conf === 0 && !s.conferindo && s.g2 && await page.locator('[data-red="conf-item"]').count() === 0, R + 'regenerar o espelho sugerido limpa as notas e fecha a conferência (' + JSON.stringify(s) + ')');
  } finally { await ctx.close(); }
}
