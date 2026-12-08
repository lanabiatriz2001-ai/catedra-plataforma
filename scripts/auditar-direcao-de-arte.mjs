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
//
// Regras duras são as que o DESIGN.md já proíbe sem exceção (faixa lateral, halo, CDN, largura
// animada). As outras são medidas de deriva: crescem quando uma sessão escreve estilo na mão.

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));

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
const ehDefinicaoDeToken = (linha) => /--[\w-]+\s*:/.test(linha) && !/[{;]\s*(color|background|border|box-shadow)\s*:/.test(linha);

// Exceções DECLARADAS, com o motivo — o equivalente do "mantido como está" do documento.
// Para acrescentar uma, registre a decisão também em docs/direcao-de-arte.md, seção Decisões.
const EXCECOES = [
  { regra: 'faixa-lateral', arquivo: 'legis-web.html', trecho: '.rdr .par{',
    motivo: 'recuo tipográfico do parágrafo de lei (estrutura do texto, não cartão)' },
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
    // "0 0 0 3px" é anel de estado e é permitido; o que se pega é desfoque sem deslocamento.
    // Sombra neutra (preto ou branco) de gaveta/brilho não é halo de COR.
    re: /box-shadow\s*:\s*0(px)?\s+0(px)?\s+[1-9]\d*px\s+(?!0|rgba?\(\s*(0\s*,\s*0\s*,\s*0|255\s*,\s*255\s*,\s*255)\b|#000|#fff\b)/gi,
  },
  {
    id: 'cdn', dura: true,
    nome: 'Script, folha ou fonte vindos de rede',
    re: /<(script|link)[^>]+(src|href)=["']https?:\/\/(?!localhost)[^"']+\.(js|css|woff2?)|@import\s+url\(["']?https?:|fonts\.googleapis/gi,
  },
  {
    id: 'largura-animada', dura: true,
    nome: 'Transição de width (barra deve usar transform)',
    re: /transition\s*:[^;"]*\bwidth\b/gi,
  },
  {
    id: 'hex-solto', dura: false,
    nome: 'Hex fixo em cor, fundo, borda ou sombra fora de definição de token',
    re: /(color|background|border|box-shadow|fill|stroke)\s*:[^;"{}]*#[0-9a-f]{3,8}\b/gi,
    filtroLinha: (l) => !ehDefinicaoDeToken(l),
    // var(--x, #hex) é o padrão exigido nos satélites (página aberta avulsa): não conta.
    limpar: (l) => l.replace(/var\(--[\w-]+\s*,\s*#[0-9a-f]{3,8}\s*\)/gi, 'var()'),
  },
  {
    id: 'px-fonte', dura: false,
    nome: 'Tamanho de fonte em px no host (quebra o fontScale)',
    re: /font-size\s*:\s*\d+(\.\d+)?px/gi,
    soArquivos: ['Catedra.dc.html'],
  },
];

function auditar() {
  const achados = [];
  for (const arq of arquivos) {
    const linhas = readFileSync(join(RAIZ, arq), 'utf8').split('\n');
    for (const r of REGRAS) {
      if (r.soArquivos && !r.soArquivos.includes(arq)) continue;
      let n = 0; const exemplos = [];
      linhas.forEach((bruta, i) => {
        if (r.filtroLinha && !r.filtroLinha(bruta)) return;
        if (EXCECOES.some((x) => x.regra === r.id && x.arquivo === arq && bruta.includes(x.trecho))) return;
        const l = r.limpar ? r.limpar(bruta) : bruta;
        const m = l.match(r.re);
        if (m) { n += m.length; if (exemplos.length < 3) exemplos.push(`${arq}:${i + 1}  ${m[0].slice(0, 70)}`); }
      });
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
