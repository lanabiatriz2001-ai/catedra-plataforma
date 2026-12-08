#!/usr/bin/env node
// Auditoria da direção de arte (docs/direcao-de-arte.md, seção "Números que a checagem mede").
//
// Lê o CSS e o HTML da interface e conta, regra por regra, as ocorrências que contrariam o
// contrato. Não altera nada: o artigo que inspirou o método manda auditar primeiro e consertar
// uma coisa de cada vez, com a dona dizendo "pode". A saída é ordenada pelo que mais aparece na
// tela (arquivo do host antes dos satélites, regra com mais casos antes).
//
// Uso:  node scripts/auditar-direcao-de-arte.mjs             → relatório, sai 0
//       node scripts/auditar-direcao-de-arte.mjs --estrito   → sai 1 se alguma regra "dura" falhar
//       node scripts/auditar-direcao-de-arte.mjs --json      → saída para outro script
//       node scripts/auditar-direcao-de-arte.mjs --raiz D    → audita a pasta D (caso isolado)
//       node scripts/auditar-direcao-de-arte.mjs --autoteste → roda os casos gravados abaixo, sai 1 se algum errar
//
// Regras duras são as que o DESIGN.md já proíbe sem exceção (faixa lateral, halo, CDN, largura
// animada). As outras são medidas de deriva: crescem quando uma sessão escreve estilo na mão.

import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const args = new Set(argv);
const iRaiz = argv.indexOf('--raiz');
const RAIZ_PADRAO = iRaiz >= 0 ? argv[iRaiz + 1] : join(dirname(fileURLToPath(import.meta.url)), '..');

// Peso de tela: quanto do tempo da pessoa cada arquivo ocupa. O host é tudo; o leitor de lei e
// o de jurisprudência vêm em seguida; o resto é visita.
const PESO = {
  'Catedra.dc.html': 10, 'catedra-ui.css': 10,
  'legis-web.html': 6, 'juris-web.html': 6,
  'prioridade-web.html': 3, 'segunda-fase-web.html': 3, 'ritos-web.html': 2,
  'pecas-web.html': 2, 'area-web.html': 2, 'satellite-base.css': 4,
};

// Linhas que DEFINEM tokens não contam como hex solto: é ali que o hex deve morar.
const ehDefinicaoDeToken = (linha) => /--[\w-]+\s*:/.test(linha) && !/[{;]\s*(color|background[\w-]*|border[\w-]*|outline[\w-]*|box-shadow|fill|stroke)\s*:/.test(linha);

// Exceções DECLARADAS, com o motivo — o equivalente do "mantido como está" do documento.
// Para acrescentar uma, registre a decisão também em docs/direcao-de-arte.md, seção Decisões.
const EXCECOES = [
  { regra: 'faixa-lateral', arquivo: 'legis-web.html', trecho: '.rdr .par{',
    motivo: 'recuo tipográfico do parágrafo de lei (estrutura do texto, não cartão)' },
  { regra: 'cdn', arquivo: 'Catedra.dc.html', trecho: "sc.src='https://accounts.google.com/gsi/client'",
    motivo: 'backup no Google Drive: carregado só quando a pessoa pede o backup, que já exige rede; sem rede falha com mensagem e o app segue (confirmado pela dona em 08/12/2026)' },
];

// ---- Pré-processamento ---------------------------------------------------------------------
// Comentário não é estilo: um "/* antes era transition: width */" não pode reprovar nem inflar a
// medida. Troca cada caractere do comentário por espaço e mantém as quebras de linha, para o
// deslocamento e o número de linha dos achados continuarem certos.
const apagar = (m) => m.replace(/[^\n]/g, ' ');
function semComentarios(fonte, arq) {
  if (arq.endsWith('.css')) return fonte.replace(/\/\*[\s\S]*?\*\//g, apagar);
  // No HTML: comentário de HTML em qualquer lugar; comentário de CSS só dentro de <style>.
  // (Fora do <style>, "/*" aparece em código e atributo — accept="image/*" — e não abre comentário.)
  return fonte
    .replace(/<!--[\s\S]*?-->/g, apagar)
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, a, corpo, f) => a + corpo.replace(/\/\*[\s\S]*?\*\//g, apagar) + f);
}

// ---- Halo: sombra por sombra -------------------------------------------------------------------
// Divide no nível de cima (vírgula fora de parênteses) e olha cada sombra: deslocamento 0 0,
// desfoque > 0 e uma cor que não seja neutra. "0 0 0 3px" (desfoque zero) é anel de estado.
function partesNoTopo(txt, sep) {
  const out = []; let prof = 0, ini = 0;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (c === '(') prof++; else if (c === ')') prof--;
    else if (prof === 0 && (sep === ',' ? c === ',' : /\s/.test(c))) { out.push(txt.slice(ini, i)); ini = i + 1; }
  }
  out.push(txt.slice(ini));
  return out.map((s) => s.trim()).filter(Boolean);
}
const COMPRIMENTO = /^-?(\d+(\.\d+)?|\.\d+)(px|rem|em)?$/i;
const NEUTRA = /^(transparent|black|white|#000(0{3})?|#fff(f{3})?|rgba?\(\s*(0\s*,\s*0\s*,\s*0|255\s*,\s*255\s*,\s*255)\b.*\))$/i;
function ehHalo(sombra) {
  const t = partesNoTopo(sombra, ' ').filter((p) => p.toLowerCase() !== 'inset');
  const nums = t.filter((p) => COMPRIMENTO.test(p)).map(parseFloat);
  const cores = t.filter((p) => !COMPRIMENTO.test(p));
  if (nums.length < 3 || !cores.length) return false;
  const [x, y, desfoque] = nums;
  return x === 0 && y === 0 && desfoque > 0 && !NEUTRA.test(cores[0]);
}
function* acharHalos(texto) {
  for (const m of texto.matchAll(/box-shadow\s*:([^;"{}]*)/gi)) {
    for (const s of partesNoTopo(m[1], ',')) if (ehHalo(s)) yield { index: m.index, trecho: 'box-shadow: ' + s };
  }
}

// ---- Rede: por elemento e por mecanismo, não por extensão de arquivo -------------------------
// Com protocolo (https://) ou sem (//cdn…, que num site servido por https puxa da rede do mesmo jeito).
const REMOTO = /^\s*["'`]?(https?:)?\/\/(?!localhost|127\.0\.0\.1)/i;
function* acharRede(texto) {
  // <script src="https://…"> — qualquer URL remota, com ou sem extensão.
  for (const m of texto.matchAll(/<script\b[^>]*?\bsrc\s*=\s*(["']?)([^"'\s>]+)\1/gi))
    if (REMOTO.test(m[2])) yield { index: m.index, trecho: m[0] };
  // <link href="https://…"> — o rel decide, não a extensão: stylesheet e modulepreload sempre;
  // preload só quando o "as" é script, folha ou fonte (preload de imagem não é dependência proibida).
  for (const m of texto.matchAll(/<link\b[^>]*>/gi)) {
    const rel = /\brel\s*=\s*["']?([^"'>]+)/i.exec(m[0]), href = /\bhref\s*=\s*(["']?)([^"'\s>]+)\1/i.exec(m[0]);
    const como = /\bas\s*=\s*["']?([\w-]+)/i.exec(m[0]);
    if (!rel || !href || !REMOTO.test(href[2])) continue;
    const proibido = /\b(stylesheet|modulepreload)\b/i.test(rel[1])
      || (/\bpreload\b/i.test(rel[1]) && como && /^(script|style|font)$/i.test(como[1]));
    if (proibido) yield { index: m.index, trecho: m[0] };
  }
  // Script injetado por código: só o .src de um elemento criado como script.
  for (const m of texto.matchAll(/createElement\(\s*["'`]script["'`]\s*\)[^;]{0,80};?[\s\S]{0,240}?\.src\s*=\s*["'`](https?:)?\/\/(?!localhost)/gi))
    yield { index: m.index, trecho: m[0] };
  // CSS: @import remoto e fonte remota no @font-face.
  for (const m of texto.matchAll(/@import\s+(url\()?["']?(https?:)?\/\/|url\(\s*["']?(https?:)?\/\/(?!localhost)[^)]*\.(woff2?|ttf|otf|eot)|fonts\.googleapis/gi))
    yield { index: m.index, trecho: m[0] };
}

const REGRAS = [
  {
    id: 'faixa-lateral', dura: true,
    nome: 'Faixa colorida de 2–6 px num lado só do cartão',
    re: /border-(left|right)\s*:\s*[2-6]px\s+solid\s+(?!transparent|var\(--border)/gi,
  },
  {
    id: 'halo', dura: true,
    nome: 'Halo de cor com deslocamento zero (cada sombra da declaração)',
    achar: acharHalos,
  },
  {
    id: 'cdn', dura: true,
    nome: 'Script, folha ou fonte vindos de rede',
    achar: acharRede,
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
    // Abreviadas e por extenso (background-image, border-top, outline-color…).
    re: /(color|background[\w-]*|border[\w-]*|outline[\w-]*|box-shadow|fill|stroke)\s*:[^;"{}]*#[0-9a-f]{3,8}\b/gi,
    filtroLinha: (l) => !ehDefinicaoDeToken(l),
    // var(--x, #hex) é o padrão exigido nos satélites (página aberta avulsa): não conta.
    limpar: (t) => t.replace(/var\(--[\w-]+\s*,\s*#[0-9a-f]{3,8}\s*\)/gi, (m) => 'var()' + '\n'.repeat((m.match(/\n/g) || []).length)),
  },
  {
    id: 'px-fonte', dura: false,
    nome: 'Tamanho de fonte em px no host e na folha que ele carrega (quebra o fontScale)',
    re: /font-size\s*:\s*\d+(\.\d+)?px/gi,
    soArquivos: ['Catedra.dc.html', 'catedra-ui.css'],
  },
];

function auditar(raiz) {
  const achados = [];
  const arquivos = Object.keys(PESO).filter((f) => existsSync(join(raiz, f)));
  for (const arq of arquivos) {
    const fonte = semComentarios(readFileSync(join(raiz, arq), 'utf8'), arq);
    for (const r of REGRAS) {
      if (r.soArquivos && !r.soArquivos.includes(arq)) continue;
      let n = 0; const exemplos = [];
      // Casa o TEXTO INTEIRO: uma declaração quebrada em várias linhas é uma declaração só.
      // A linha do achado sai do deslocamento; filtro e exceção olham a linha onde ele começa.
      const texto = r.limpar ? r.limpar(fonte) : fonte;
      const linhas = texto.split('\n');
      const inicios = [0]; for (let i = 0; i < texto.length; i++) if (texto[i] === '\n') inicios.push(i + 1);
      const linhaDe = (pos) => { let lo = 0, hi = inicios.length - 1; while (lo < hi) { const md = (lo + hi + 1) >> 1; if (inicios[md] <= pos) lo = md; else hi = md - 1; } return lo; };
      const encontrados = r.achar ? r.achar(texto) : [...texto.matchAll(r.re)].map((m) => ({ index: m.index, trecho: m[0] }));
      for (const a of encontrados) {
        const i = linhaDe(a.index); const linha = linhas[i];
        if (r.filtroLinha && !r.filtroLinha(linha)) continue;
        if (EXCECOES.some((x) => x.regra === r.id && x.arquivo === arq && linha.includes(x.trecho))) continue;
        n++; if (exemplos.length < 3) exemplos.push(`${arq}:${i + 1}  ${a.trecho.replace(/\s+/g, ' ').slice(0, 70)}`);
      }
      if (n) achados.push({ regra: r.id, nome: r.nome, dura: r.dura, arquivo: arq, n, peso: PESO[arq], exemplos });
    }
  }
  // Ordem do artigo: o que mais aparece na tela primeiro.
  return achados.sort((a, b) => (b.dura - a.dura) || (b.n * b.peso - a.n * a.peso));
}

// ---- Casos gravados ----------------------------------------------------------------------------
// Cada caso que uma revisão já levantou fica aqui, com o resultado esperado. "espera" lista as
// contagens por regra; regra ausente = 0. Rodar com --autoteste antes de mexer numa regra.
const CASOS = [
  // rede
  ['fonte remota por @font-face', 'catedra-ui.css', '@font-face { font-family: X; src: url("https://cdn.example/font.woff2"); }', { cdn: 1 }],
  ['fonte local', 'catedra-ui.css', '@font-face { font-family: X; src: url("./fonts/x.woff2"); }', {}],
  ['<script> remoto sem extensão', 'area-web.html', '<script src="https://cdn.example/client"></script>', { cdn: 1 }],
  ['<script> remoto com extensão', 'area-web.html', '<script src="https://cdn.example/x.js"></script>', { cdn: 1 }],
  ['<script> local', 'area-web.html', '<script src="./x.js"></script>', {}],
  ['<link stylesheet> remoto sem extensão', 'area-web.html', '<link href="https://cdn.example/css2?family=X" rel="stylesheet">', { cdn: 1 }],
  ['<link rel=icon> remoto não é dependência de estilo', 'area-web.html', '<link rel="icon" href="https://example.com/favicon">', {}],
  ['script injetado por código', 'area-web.html', "<script>const sc=document.createElement('script'); sc.src='https://cdn.example/x.js';</script>", { cdn: 1 }],
  ['script injetado em várias linhas', 'area-web.html', '<script>const sc = document.createElement("script");\n  sc.async = true;\n  sc.src = "https://cdn.example/x.js";</script>', { cdn: 1 }],
  ['<script> sem protocolo (//cdn)', 'area-web.html', '<script src="//cdn.example/client.js"></script>', { cdn: 1 }],
  ['<link stylesheet> sem protocolo', 'area-web.html', '<link rel="stylesheet" href="//cdn.example/x.css">', { cdn: 1 }],
  ['script injetado sem protocolo', 'area-web.html', "<script>const s=document.createElement('script'); s.src='//cdn.example/x.js';</script>", { cdn: 1 }],
  ['@import sem protocolo', 'catedra-ui.css', '@import url("//cdn.example/x.css");', { cdn: 1 }],
  ['fonte sem protocolo', 'catedra-ui.css', '@font-face { font-family: X; src: url(//cdn.example/f.woff2); }', { cdn: 1 }],
  ['preload de imagem remota', 'area-web.html', '<link rel="preload" as="image" href="https://example.com/cover.png">', {}],
  ['preload de fonte remota', 'area-web.html', '<link rel="preload" as="font" href="https://cdn.example/f.woff2" crossorigin>', { cdn: 1 }],
  ['preload de script remoto', 'area-web.html', '<link rel="preload" href="https://cdn.example/x" as="script">', { cdn: 1 }],
  ['imagem remota', 'area-web.html', "<script>const img = new Image(); img.src='https://example.com/cover.png';</script>", {}],
  ['iframe remoto', 'area-web.html', "<script>const f=document.createElement('iframe'); f.src='https://example.com/x';</script>", {}],
  // halo
  ['halo sem espalhamento', 'catedra-ui.css', '.a { box-shadow: 0 0 12px var(--accent); }', { halo: 1 }],
  ['halo com espalhamento zero', 'catedra-ui.css', '.a { box-shadow: 0 0 12px 0 var(--accent); }', { halo: 1 }],
  ['halo depois de outra sombra', 'catedra-ui.css', '.a { box-shadow: 0 1px 2px #000, 0 0 12px var(--accent); }', { halo: 1, 'hex-solto': 1 }],
  ['halo com a cor primeiro', 'catedra-ui.css', '.a { box-shadow: var(--accent) 0 0 12px; }', { halo: 1 }],
  ['anel de estado', 'catedra-ui.css', '.a { box-shadow: 0 0 0 3px var(--accent-ring); }', {}],
  ['sombra preta de gaveta', 'catedra-ui.css', '.a { box-shadow: 0 0 40px rgba(0,0,0,.35); }', {}],
  ['elevação com deslocamento', 'catedra-ui.css', '.a { box-shadow: 0 8px 22px rgba(16,24,40,.06); }', {}],
  // largura animada
  ['transição de width numa linha', 'catedra-ui.css', '.a { transition: opacity .2s, width .2s; }', { 'largura-animada': 1 }],
  ['transição de width em duas linhas', 'catedra-ui.css', '.a {\n  transition: opacity .2s,\n    width .2s;\n}', { 'largura-animada': 1 }],
  ['chave entre transition e width', 'legis-web.html', '<style>.a{transition:none} .b{width:10px}</style>', {}],
  // comentários
  ['width só no comentário de CSS', 'catedra-ui.css', '/* Old implementation: transition: width .2s; */\n.a { transition: transform .2s; }', {}],
  ['halo só no comentário de <style>', 'area-web.html', '<style>/* box-shadow: 0 0 12px var(--accent); */ .a{color:var(--ink)}</style>', {}],
  ['regra só em comentário de HTML', 'area-web.html', '<!-- <script src="https://cdn.example/x.js"></script> -->', {}],
  ['"/*" fora do <style> não apaga código', 'area-web.html', '<input accept="image/*"><style>.a{transition:width .2s}</style><!-- fim */ -->', { 'largura-animada': 1 }],
  ['linha certa depois de comentário longo', 'catedra-ui.css', '/* um\n dois\n três */\n.a { transition: width .2s; }', { 'largura-animada': 1 }],
  // hex e fonte
  ['hex em propriedades por extenso', 'catedra-ui.css', '.a { background-image:linear-gradient(90deg,#ea580c,transparent);border-top:1px solid #ea580c }', { 'hex-solto': 2 }],
  ['hex como fallback de var()', 'catedra-ui.css', '.a { color: var(--ink, #1f1c17); }', {}],
  ['font-size em px na folha do host', 'catedra-ui.css', '.a { font-size: 13px; }', { 'px-fonte': 1 }],
];

function autoteste() {
  let erros = 0;
  for (const [nome, arq, conteudo, espera] of CASOS) {
    const d = mkdtempSync(join(tmpdir(), 'auditar-da-'));
    try {
      writeFileSync(join(d, arq), conteudo + '\n');
      const obtido = {}; for (const a of auditar(d)) obtido[a.regra] = (obtido[a.regra] || 0) + a.n;
      const chaves = new Set([...Object.keys(obtido), ...Object.keys(espera)]);
      const ok = [...chaves].every((k) => (obtido[k] || 0) === (espera[k] || 0));
      if (!ok) erros++;
      console.log(`${ok ? '✓' : '✗'} ${nome}${ok ? '' : `  esperado ${JSON.stringify(espera)}, obtido ${JSON.stringify(obtido)}`}`);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }
  console.log(`\n${CASOS.length - erros}/${CASOS.length} casos certos`);
  return erros;
}

if (args.has('--autoteste')) process.exit(autoteste() ? 1 : 0);

const achados = auditar(RAIZ_PADRAO);
if (args.has('--json')) {
  process.stdout.write(JSON.stringify(achados, null, 2) + '\n');
} else {
  console.log(`Auditoria da direção de arte · ${Object.keys(PESO).filter((f) => existsSync(join(RAIZ_PADRAO, f))).length} arquivos\n`);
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
