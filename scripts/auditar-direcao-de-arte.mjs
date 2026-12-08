#!/usr/bin/env node
// Auditoria da direção de arte (docs/direcao-de-arte.md, seção "Números que a checagem mede").
//
// Lê o CSS e o HTML da interface e conta, regra por regra, as ocorrências que contrariam o
// contrato. Não altera nada: o artigo que inspirou o método manda auditar primeiro e consertar
// uma coisa de cada vez, com a dona dizendo "pode". A saída é ordenada pelo que mais aparece na
// tela (arquivo do host antes dos satélites, regra com mais casos antes).
//
// Uso:  node scripts/auditar-direcao-de-arte.mjs            → relatório, sai 0
//       node scripts/auditar-direcao-de-arte.mjs --estrito  → sai 1 se alguma regra "dura" falhar
//       node scripts/auditar-direcao-de-arte.mjs --json     → saída para outro script
//       node scripts/auditar-direcao-de-arte.mjs --raiz D   → audita a pasta D (caso isolado)
//
// Regras duras são as que o DESIGN.md já proíbe sem exceção (faixa lateral, halo, CDN, largura
// animada). As outras são medidas de deriva: crescem quando uma sessão escreve estilo na mão.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const args = new Set(argv);
// --raiz <pasta> audita outra pasta (casos isolados de teste); o padrão é o repositório.
const iRaiz = argv.indexOf('--raiz');
const RAIZ = iRaiz >= 0 ? argv[iRaiz + 1] : join(dirname(fileURLToPath(import.meta.url)), '..');

// Peso de tela: quanto do tempo da pessoa cada arquivo ocupa. O host é tudo; o leitor de lei e
// o de jurisprudência vêm em seguida; o resto é visita.
const PESO = {
  'Catedra.dc.html': 10, 'catedra-ui.css': 10,
  'legis-web.html': 6, 'juris-web.html': 6,
  'prioridade-web.html': 3, 'segunda-fase-web.html': 3, 'ritos-web.html': 2,
  'pecas-web.html': 2, 'area-web.html': 2, 'satellite-base.css': 4,
};
const arquivos = Object.keys(PESO).filter((f) => existsSync(join(RAIZ, f)));

// Linhas que DEFINEM tokens não contam como hex solto: é ali que o hex deve morar.
const ehDefinicaoDeToken = (linha) => /--[\w-]+\s*:/.test(linha) && !/[{;]\s*(color|background[\w-]*|border[\w-]*|outline[\w-]*|box-shadow|fill|stroke)\s*:/.test(linha);

// Exceções DECLARADAS, com o motivo — o equivalente do "mantido como está" do documento.
// Para acrescentar uma, registre a decisão também em docs/direcao-de-arte.md, seção Decisões.
const EXCECOES = [
  { regra: 'faixa-lateral', arquivo: 'legis-web.html', trecho: '.rdr .par{',
    motivo: 'recuo tipográfico do parágrafo de lei (estrutura do texto, não cartão)' },
  { regra: 'cdn', arquivo: 'Catedra.dc.html', trecho: "sc.src='https://accounts.google.com/gsi/client'",
    motivo: 'backup no Google Drive: carregado só quando a pessoa pede o backup, que já exige rede; sem rede falha com mensagem e o app segue' },
];

const REGRAS = [
  {
    id: 'faixa-lateral', dura: true,
    nome: 'Faixa colorida de 2–6 px num lado só do cartão',
    re: /border-(left|right)\s*:\s*[2-6]px\s+solid\s+(?!transparent|var\(--border)/gi,
  },
  {
    id: 'halo', dura: true,
    nome: 'Halo de cor com deslocamento zero (box-shadow: 0 0 Npx cor)',
    // O que decide é o DESFOQUE: "0 0 0 3px" (desfoque zero) é anel de estado e é permitido;
    // desfoque > 0 sem deslocamento é halo, com ou sem o espalhamento explícito ("0 0 12px 0 cor").
    // Sombra neutra (preto ou branco) de gaveta/brilho não é halo de COR.
    re: /box-shadow\s*:\s*0(px)?\s+0(px)?\s+[1-9]\d*(\.\d+)?px(\s+-?\d+(\.\d+)?(px)?)?\s+(?!rgba?\(\s*(0\s*,\s*0\s*,\s*0|255\s*,\s*255\s*,\s*255)\b|#000\b|#000000\b|#fff\b|#ffffff\b)(?=[a-z#])/gi,
  },
  {
    id: 'cdn', dura: true,
    nome: 'Script, folha ou fonte vindos de rede',
    // Inclui o @font-face: src: url("https://…/fonte.woff2") é o jeito padrão de puxar fonte da rede.
    // E o script injetado por código: só o .src de um elemento criado como script
    // (createElement('script') logo antes); imagem e iframe remotos não são dependência de script.
    re: /createElement\(\s*["'`]script["'`]\s*\)[^;]{0,80};?[\s\S]{0,240}?\.src\s*=\s*["'`]https?:\/\/(?!localhost)|<(script|link)[^>]+(src|href)=["']https?:\/\/(?!localhost)[^"']+\.(js|css|woff2?)|@import\s+(url\()?["']?https?:|url\(\s*["']?https?:\/\/(?!localhost)[^)]*\.(woff2?|ttf|otf|eot)|fonts\.googleapis/gi,
  },
  {
    id: 'largura-animada', dura: true,
    nome: 'Transição de width (barra deve usar transform)',
    // O valor para no fim da declaração: ";", aspas ou chave. Atravessar "}" casava a regra seguinte.
    re: /transition\s*:[^;"{}]*\bwidth\b/gi,
  },
  {
    id: 'hex-solto', dura: false,
    nome: 'Hex fixo em cor, fundo, borda ou sombra fora de definição de token',
    // Abreviadas e por extenso (background-image, border-top, outline-color…): trocar uma pela
    // outra não pode baixar a medida sem tirar a cor fixa.
    re: /(color|background[\w-]*|border[\w-]*|outline[\w-]*|box-shadow|fill|stroke)\s*:[^;"{}]*#[0-9a-f]{3,8}\b/gi,
    filtroLinha: (l) => !ehDefinicaoDeToken(l),
    // var(--x, #hex) é o padrão exigido nos satélites (página aberta avulsa): não conta.
    // Mantém as quebras de linha do trecho trocado, para o número de linha do achado não andar.
    limpar: (t) => t.replace(/var\(--[\w-]+\s*,\s*#[0-9a-f]{3,8}\s*\)/gi, (m) => 'var()' + '\n'.repeat((m.match(/\n/g) || []).length)),
  },
  {
    id: 'px-fonte', dura: false,
    nome: 'Tamanho de fonte em px no host e na folha que ele carrega (quebra o fontScale)',
    re: /font-size\s*:\s*\d+(\.\d+)?px/gi,
    // A folha entra: mover a declaração do HTML para o CSS não pode baixar a medida.
    soArquivos: ['Catedra.dc.html', 'catedra-ui.css'],
  },
];

function auditar() {
  const achados = [];
  for (const arq of arquivos) {
    const fonte = readFileSync(join(RAIZ, arq), 'utf8');
    for (const r of REGRAS) {
      if (r.soArquivos && !r.soArquivos.includes(arq)) continue;
      let n = 0; const exemplos = [];
      // Casa o TEXTO INTEIRO, não linha a linha: uma declaração quebrada em duas linhas
      // ("transition: opacity .2s,\n width .2s") é a mesma declaração. A linha do achado sai
      // do deslocamento; filtro e exceção olham a linha onde o achado começa.
      const texto = r.limpar ? r.limpar(fonte) : fonte;
      const linhas = texto.split('\n');
      const inicios = [0]; for (let i = 0; i < texto.length; i++) if (texto[i] === '\n') inicios.push(i + 1);
      const linhaDe = (pos) => { let lo = 0, hi = inicios.length - 1; while (lo < hi) { const md = (lo + hi + 1) >> 1; if (inicios[md] <= pos) lo = md; else hi = md - 1; } return lo; };
      for (const m of texto.matchAll(r.re)) {
        const i = linhaDe(m.index); const linha = linhas[i];
        if (r.filtroLinha && !r.filtroLinha(linha)) continue;
        if (EXCECOES.some((x) => x.regra === r.id && x.arquivo === arq && linha.includes(x.trecho))) continue;
        n++; if (exemplos.length < 3) exemplos.push(`${arq}:${i + 1}  ${m[0].replace(/\s+/g, ' ').slice(0, 70)}`);
      }
      if (n) achados.push({ regra: r.id, nome: r.nome, dura: r.dura, arquivo: arq, n, peso: PESO[arq], exemplos });
    }
  }
  // Ordem do artigo: o que mais aparece na tela primeiro.
  return achados.sort((a, b) => (b.dura - a.dura) || (b.n * b.peso - a.n * a.peso));
}

const achados = auditar();
if (args.has('--json')) {
  process.stdout.write(JSON.stringify(achados, null, 2) + '\n');
} else {
  console.log(`Auditoria da direção de arte · ${arquivos.length} arquivos\n`);
  for (const r of REGRAS) {
    const meus = achados.filter((a) => a.regra === r.id);
    const total = meus.reduce((s, a) => s + a.n, 0);
    console.log(`${total ? '✗' : '✓'} ${r.dura ? '[dura]' : '[deriva]'} ${r.nome}: ${total}`);
    for (const a of meus.slice(0, 4)) {
      console.log(`    ${a.arquivo}: ${a.n}`);
      for (const e of a.exemplos) console.log(`      ${e}`);
    }
  }
}
const durasFalhas = achados.filter((a) => a.dura).length;
process.exit(args.has('--estrito') && durasFalhas ? 1 : 0);
