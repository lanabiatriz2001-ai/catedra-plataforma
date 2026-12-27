/* Apostila HTML → PDF A3, pelo fluxo que a pessoa usa. PDF.js abre o arquivo
   baixado e confere texto, links e vetores, sem dependências ou rede. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const URL_FONTE = 'https://referencia.invalid/consulta?tema=processual#secao';
const TEXTO_RECORTADO = 'A fundamentação exige atenção à questão jurídica.';
const TEXTO_FORA = 'Controle de constitucionalidade';
const TEXTO_FINAL = 'Encerramento da apostila após a paginação.';
const PARAGRAFOS = Array.from({ length: 72 }, (_, i) =>
  '<p>Notas de leitura ' + (i + 1) + ' · Releia o trecho e anote o ponto que você deseja revisar.</p>').join('');
const HTML = `<!doctype html><!-- saved from url=(0046)https://referencia.invalid/material/index.html -->
<html lang="pt-BR"><head><meta charset="utf-8"><title>Material processual</title></head><body>
<script>document.body.append('Execução indevida da importação');</script>
<form action="https://referencia.invalid/dados"><main>
  <h1>${TEXTO_FORA}</h1>
  <p>Esta introdução pertence à apostila integral. <a href="#fim">Ir ao final</a></p>
  <p>${TEXTO_RECORTADO} <a href="../consulta?tema=processual#secao">Consultar a fonte</a></p>
  <img src="https://referencia.invalid/imagem.png" alt="Figura"
    onerror="document.body.append('Execução indevida da imagem')">
  ${PARAGRAFOS}
  <p id="fim">${TEXTO_FINAL}</p>
</main><button>Controle de formulário</button></form>
</body></html>`;
const ARQUIVO = { name: 'material-processual.html', mimeType: 'text/html', buffer: Buffer.from(HTML, 'utf8') };

async function lerPdf(arquivo) {
  // Os arquivos UMD locais compartilham a biblioteca e o worker pela global do
  // Node. Carregamos aqui para manter a abertura das outras suítes independente.
  await import('../vendor/pdfjs/pdf.worker.min.js');
  await import('../vendor/pdfjs/pdf.min.js');
  const { getDocument, OPS, VerbosityLevel } = globalThis.pdfjsLib;
  const tarefa = getDocument({
    data: new Uint8Array(await readFile(arquivo)),
    disableFontFace: true,
    useSystemFonts: false,
    verbosity: VerbosityLevel.ERRORS
  });
  try {
    const pdf = await tarefa.promise;
    const folhas = [];
    for (let numero = 1; numero <= pdf.numPages; numero++) {
      const folha = await pdf.getPage(numero);
      const texto = await folha.getTextContent();
      const anotacoes = await folha.getAnnotations();
      const operadores = await folha.getOperatorList();
      const contagem = (ops) => operadores.fnArray.filter(operador => ops.includes(operador)).length;
      const links = anotacoes.filter(anotacao => anotacao.subtype === 'Link');
      const destinos = [];
      for (const link of links) {
        if (link.dest) {
          const destino = Array.isArray(link.dest) ? link.dest : await pdf.getDestination(link.dest);
          if (destino) destinos.push(await pdf.getPageIndex(destino[0]));
        }
      }
      folhas.push({
        tamanho: [folha.view[2] - folha.view[0], folha.view[3] - folha.view[1]],
        texto: texto.items.map(item => item.str).join(' ').replace(/\s+/g, ' ').trim(),
        links,
        destinos,
        marcas: anotacoes.filter(anotacao => anotacao.subtype === 'Highlight').length,
        setas: anotacoes.filter(anotacao => anotacao.subtype === 'Line').length,
        preenchimentos: contagem([OPS.fill, OPS.eoFill, OPS.fillStroke]),
        caminhos: contagem([OPS.constructPath]),
        imagens: contagem([OPS.paintImageXObject, OPS.paintInlineImageXObject]),
      });
    }
    return folhas;
  } finally {
    await tarefa.destroy();
  }
}

async function baixarPdf(pagina) {
  const [download] = await Promise.all([
    pagina.waitForEvent('download', { timeout: 12000 }),
    pagina.locator('#apostila-exportar').click(),
  ]);
  assert.match(download.suggestedFilename(), /\.pdf$/i, 'a exportação fornece um arquivo .pdf');
  assert.equal(await download.failure(), null, 'o navegador salvou o PDF');
  return lerPdf(await download.path());
}

function formatoA3(folhas) {
  const larguraA3 = 297 * 72 / 25.4;
  const alturaA3 = 420 * 72 / 25.4;
  return folhas.length > 0 && folhas.every(({ tamanho: [largura, altura] }) =>
    Math.abs(largura - larguraA3) < 1 && Math.abs(altura - alturaA3) < 1);
}

function linkClicavel(folhas) {
  return folhas.some(({ tamanho, links }) => links.some(({ url, rect }) =>
    url === URL_FONTE && rect[0] >= 0 && rect[1] >= 0
    && rect[2] <= tamanho[0] && rect[3] <= tamanho[1]
    && rect[2] > rect[0] && rect[3] > rect[1]));
}

function textoInteiro(folhas) {
  return folhas.map(folha => folha.texto).join(' ');
}

function total(folhas, chave) {
  return folhas.reduce((soma, folha) => soma + folha[chave], 0);
}

async function entradaPelosAjustes(pagina, base, ok, rotulo) {
  await pagina.goto(base + '/__semente');
  await pagina.evaluate(() => {
    localStorage.setItem('catedra:auth', '1');
    localStorage.setItem('catedra:onboarded', '1');
  });
  await pagina.goto(base + '/Catedra.dc.html');
  await pagina.waitForFunction(() => !!window.__catedraApp, null, { timeout: 20000 });

  const ajustes = pagina.locator('#ct-nav-mais button[data-view="ajustes"]');
  if (!(await ajustes.isVisible())) await pagina.getByRole('button', { name: 'Mostrar mais opções' }).click();
  await ajustes.click();
  await pagina.getByRole('button', { name: 'Dados e backup' }).click();
  const abrir = pagina.getByRole('button', { name: 'Abrir Apostilas', exact: true });
  await abrir.click();

  const dialogo = pagina.getByRole('dialog', { name: 'Apostilas', exact: true });
  const editor = dialogo.frameLocator('iframe[title="Editor de apostilas"]');
  const titulo = editor.getByRole('heading', { name: 'Apostilas em A3', exact: true });
  await titulo.waitFor({ state: 'visible' });
  ok(await dialogo.isVisible(), rotulo + 'Ajustes → Dados e backup abre o editor de apostilas');

  await editor.locator('#apostila-arquivo').setInputFiles(ARQUIVO);
  const trecho = editor.locator('#apostila-previa').getByText(TEXTO_RECORTADO, { exact: false }).first();
  await trecho.waitFor({ state: 'visible' });
  await dialogo.getByRole('button', { name: 'Voltar ao Cátedra' }).click();
  await dialogo.waitFor({ state: 'hidden' });
  await abrir.click();
  await trecho.waitFor({ state: 'visible' });
  ok(await trecho.isVisible(), rotulo + 'voltar aos Ajustes e reabrir mantém o material da sessão');
}

async function trocarArquivo(pagina, ok, rotulo) {
  const imagem = await pagina.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const contexto = canvas.getContext('2d');
    contexto.fillRect(0, 0, 32, 32);
    return canvas.toDataURL();
  });
  await pagina.evaluate(() => {
    const ler = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      if (this.name !== 'figura.html') return ler.call(this);
      return new Promise(resolve => {
        window.__terminarImportacao = () => resolve(ler.call(this));
      });
    };
  });
  await pagina.locator('#apostila-arquivo').setInputFiles({
    name: 'figura.html',
    mimeType: 'text/html',
    buffer: Buffer.from('<h1>Figura para revisão</h1><img alt="Diagrama" src="' + imagem + '">')
  });
  await pagina.waitForFunction(() => !!window.__terminarImportacao);
  ok(await pagina.locator('#apostila-exportar').isDisabled(), rotulo + 'bloqueia a exportação enquanto troca o HTML');
  await pagina.evaluate(() => { window.__terminarImportacao(); });
  const figura = pagina.locator('#apostila-previa img');
  await figura.waitFor({ state: 'visible' });
  await pagina.locator('#apostila-seta').click();
  await figura.click();
  ok(await figura.evaluate(no => getComputedStyle(no.parentElement, '::before').content.includes('→')),
    rotulo + 'a seta fica visível na prévia da imagem');
  const pdf = await baixarPdf(pagina);
  ok(textoInteiro(pdf).includes('Figura para revisão') && total(pdf, 'imagens') === 1 && total(pdf, 'caminhos') > 0,
    rotulo + 'o novo PDF inclui a imagem incorporada e sua seta');
}

async function porOrigem(browser, ok, base, origem, rotulo) {
  const contexto = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1280, height: 900 },
  });
  try {
    const pedidosExternos = [];
    await contexto.route('https://referencia.invalid/**', rota => rota.abort());
    contexto.on('request', pedido => {
      if (pedido.url().startsWith('https://referencia.invalid/')) pedidosExternos.push(pedido.url());
    });
    const pagina = await contexto.newPage();
    pagina.setDefaultTimeout(5000);
    await pagina.goto(base + '/apostilas-web.html');
    const previa = pagina.locator('#apostila-previa');
    const paragrafo = previa.locator('p').filter({ hasText: TEXTO_RECORTADO });
    await pagina.locator('#apostila-arquivo').setInputFiles(ARQUIVO);
    await paragrafo.waitFor({ state: 'visible' });

    const integral = await baixarPdf(pagina);
    ok(integral.length > 1 && formatoA3(integral),
      rotulo + 'o documento longo se divide em páginas A3 (297 × 420 mm)');
    const integralTexto = textoInteiro(integral);
    ok(integralTexto.includes(TEXTO_RECORTADO) && integralTexto.includes(TEXTO_FORA),
      rotulo + 'o texto integral com acentuação é pesquisável');
    ok(integral.at(-1).texto.includes(TEXTO_FINAL), rotulo + 'a última frase aparece na última página');
    ok(linkClicavel(integral), rotulo + 'o PDF integral mantém a área clicável e o endereço do link');
    ok(integral[0].destinos.includes(integral.length - 1),
      rotulo + 'o link interno da primeira página aponta para a última página');

    await pagina.locator('#apostila-capturar').click();
    await paragrafo.click({ position: { x: 12, y: 8 } });
    ok(await paragrafo.evaluate(elemento => {
      const estilo = getComputedStyle(elemento);
      return estilo.outlineStyle === 'solid' && parseFloat(estilo.outlineWidth) >= 2;
    }), rotulo + 'o elemento capturado ganha contorno visível na prévia');
    const recorte = await baixarPdf(pagina);
    const recorteTexto = textoInteiro(recorte);
    ok(formatoA3(recorte) && recorteTexto.includes(TEXTO_RECORTADO) && !recorteTexto.includes(TEXTO_FORA),
      rotulo + 'a captura exporta só o elemento escolhido com texto pesquisável em A3');
    ok(linkClicavel(recorte), rotulo + 'o recorte mantém o link clicável');

    await paragrafo.evaluate(elemento => {
      const trecho = 'fundamentação exige';
      const walker = document.createTreeWalker(elemento, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const indice = walker.currentNode.data.indexOf(trecho);
        if (indice < 0) continue;
        const intervalo = document.createRange();
        intervalo.setStart(walker.currentNode, indice);
        intervalo.setEnd(walker.currentNode, indice + trecho.length);
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(intervalo);
        return;
      }
      throw new Error('O trecho para o marca-texto não está visível.');
    });
    await pagina.locator('#apostila-marca').click();
    const marca = paragrafo.locator('mark').filter({ hasText: 'fundamentação exige' });
    ok(await marca.evaluate(elemento => elemento.getBoundingClientRect().width > 0
      && getComputedStyle(elemento).backgroundColor !== 'rgba(0, 0, 0, 0)'),
    rotulo + 'a seleção ganha fundo de marca-texto na prévia');
    const marcado = await baixarPdf(pagina);
    ok(total(marcado, 'marcas') > total(recorte, 'marcas')
      || total(marcado, 'preenchimentos') > total(recorte, 'preenchimentos'),
    rotulo + 'o marca-texto chega ao PDF como anotação ou vetor');

    await pagina.locator('#apostila-seta').click();
    await paragrafo.click({ position: { x: 12, y: 8 } });
    ok(await paragrafo.evaluate(elemento => getComputedStyle(elemento, '::before').content.includes('→')),
      rotulo + 'a prévia desenha a seta ao lado do elemento');
    const comSeta = await baixarPdf(pagina);
    ok(total(comSeta, 'setas') > total(marcado, 'setas') || total(comSeta, 'caminhos') > total(marcado, 'caminhos'),
      rotulo + 'a seta chega ao PDF como anotação ou vetor');
    ok(textoInteiro(comSeta).includes(TEXTO_RECORTADO) && linkClicavel(comSeta),
      rotulo + 'as anotações preservam a busca e o link do recorte');
    await pagina.locator('#apostila-desfazer').click();
    const desfeito = await baixarPdf(pagina);
    ok(total(desfeito, 'setas') === total(marcado, 'setas')
      && total(desfeito, 'caminhos') === total(marcado, 'caminhos')
      && total(desfeito, 'preenchimentos') === total(marcado, 'preenchimentos'),
    rotulo + 'desfazer retira a última seta do arquivo');

    await pagina.locator('#apostila-pagina').click();
    const restaurado = await baixarPdf(pagina);
    ok(textoInteiro(restaurado).includes(TEXTO_FORA) && textoInteiro(restaurado).includes(TEXTO_RECORTADO),
      rotulo + 'voltar à página inteira recupera o material fora do recorte');

    ok(!integralTexto.includes('Execução indevida') && !integralTexto.includes('Controle de formulário')
      && await previa.getByText('Execução indevida', { exact: false }).count() === 0
      && pedidosExternos.length === 0,
    rotulo + 'a importação conserva o conteúdo do formulário e remove os controles, scripts e a imagem remota');

    await trocarArquivo(pagina, ok, rotulo);
    if (origem === 'http') await entradaPelosAjustes(pagina, base, ok, rotulo);
  } finally {
    await contexto.close();
  }
}

export async function testarApostilasHtmlPdf(browser, ok, { motor, origens }) {
  for (const [base, origem] of origens) {
    const rotulo = 'APOSTILAS [' + motor + '] [' + origem + '] ';
    try { await porOrigem(browser, ok, base, origem, rotulo); }
    catch (erro) { ok(false, rotulo + String(erro.message).split('\n')[0]); }
  }
}

if (path.resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const { iniciarServidor, lancarNavegador } = await import('./_infra.mjs');
  const { srv, url } = await iniciarServidor(RAIZ, +(process.env.CT_PORT || 8151));
  const { browser, motor } = await lancarNavegador();
  const ok = (condicao, descricao) => {
    console.log((condicao ? '✓ ' : '✗ ') + descricao);
    if (!condicao) process.exitCode = 1;
  };
  try {
    const baseArquivo = pathToFileURL(RAIZ).href.replace(/\/$/, '');
    await testarApostilasHtmlPdf(browser, ok, { motor, origens: [[url, 'http'], [baseArquivo, 'file']] });
  } finally {
    await browser.close();
    srv.close();
  }
}
