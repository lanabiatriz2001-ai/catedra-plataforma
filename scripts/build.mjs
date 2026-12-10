// scripts/build.mjs — gera a pasta public/ pronta para a Vercel a partir do
// Catedra.dc.html ORIGINAL (que permanece intocado, para não quebrar o
// visualizador desktop do dc-runtime).
//
// O que ele faz:
//  0. Confere a lista de cópia (arquivo ausente é erro) e APAGA public/ inteira: o
//     que sai daqui é só o build da vez, sem sobra de build anterior.
//  1. Lê Catedra.dc.html (a fonte pristina).
//  2. Injeta, logo após <head>: o shim window.claude.complete (que chama a
//     função serverless /api/complete), o <link rel="manifest"> e o registro
//     do service worker (PWA).
//  3. Escreve o resultado em public/index.html.
//  4. Copia support.js, sw.js, manifest.webmanifest e icon.svg para public/.
//  5. Ajusta o sw.js: entrada em index.html (e não Catedra.dc.html), as três
//     listas de precache do U10 (casca, acervo e "baixar tudo") já MEDIDAS em bytes
//     e a versão do cache (hash do conteúdo do deploy, scripts/sw-versao.mjs).

import { cpSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, readdirSync, statSync, rmSync} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execSync } from 'node:child_process';
import { verificarPII } from './verificar-pii.mjs';
import './verificar-cores-ramo.mjs';   // trava: paleta de ramos igual nas 3 fontes
import './verificar-cores-leitura.mjs';   // trava: grade de leitura ativa legível (≥ 4,5:1 texto, ≥ 3:1 identidade)
import './verificar-cores-texto.mjs';   // trava: cor de ramo como texto ≥ 4,5:1 (P16)
import './build-juridico.mjs';   // Termos e Política: docs/juridico/*.md → termos.html, privacidade.html, juridico.js
import { prepararAbertura } from './build-abertura.mjs';   // primeira pintura usa as paletas reais do host
import { compactarLogica } from './compactar-logica.mjs';   // só a lógica inerte perde whitespace na saída
import { lerVendor, PDFJS } from './vendor-libs.mjs';   // React, ReactDOM, supabase-js e PDF.js congelados em vendor/ (sha256)
import { versaoDoCache, MARCADOR_VERSAO, linhaVersao } from './sw-versao.mjs';   // versão do cache do worker = hash do deploy

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');

// Compilar antes de limpar public/: lógica ausente, duplicada ou inválida preserva a saída anterior.
const src = compactarLogica(read('Catedra.dc.html'));

// Supabase (login real + sincronização). URL e chave PUBLISHABLE são PÚBLICAS
// por design — podem ficar no código do navegador. (A secreta, sb_secret_*,
// nunca vai aqui.)
const SUPABASE_URL = 'https://frcnfqxniwzdyykvgqqu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_nCm4a-RzzY8e8jVC9O6Gfg_4V6EOrI2';

// ── libs de terceiros: do REPOSITÓRIO, servidas do nosso domínio ──────────────
// Antes, React/ReactDOM (o support.js os buscava no unpkg em runtime) e o
// supabase-js vinham de CDN a cada carregamento: CDN fora do ar ou bloqueado =
// tela branca, e nada disso sobrevivia offline no PWA. Depois passaram a ser baixadas
// do jsdelivr a CADA BUILD, sem checksum e com o supabase-js flutuando em `@2`. Agora
// moram em vendor/ (versões congeladas, sha256 em vendor/manifesto.json) e o build só
// copia e confere — ver scripts/vendor-libs.mjs. Versões casam com as do support.js.

const pub = join(ROOT, 'public');

/* O QUE VAI PARA public/ POR CÓPIA DIRETA. Arquivo citado aqui que não existe é ERRO, e
   a conferência acontece ANTES de qualquer escrita e de qualquer rede. Antes o laço de
   cópia pulava em silêncio o que faltava: um arquivo renomeado ou apagado saía do deploy
   sem ninguém ver, e o satélite que dependia dele abria quebrado só em produção. */
const COPIAR = ['support.js', 'icon.svg', 'auth.js', 'icon-180.png', 'legis-web.html', 'juris-web.html', 'juris-index.js', 'juris-text.js', 'contas-index.js', 'contas-text.js', 'modelos-edital.js', 'discursivas.js', 'discursivas-textos.js', 'espelhos.js', 'segunda-fase-web.html', 'prioridade-dados.js', 'prioridade-web.html', 'oral.js', 'oral-conteudo.js', 'treino.js', 'sessao-leitor.js', 'tema-satelite.js', 'satellite-base.css', 'leis-catalogo.js', 'busca-unica.js', 'prioridade-calc.js', 'fsrs.js', 'ciclo-magistratura.js', 'ct-dados.js', 'leis-seca.js', 'leis-seca-areas.js', 'questoes-prova.js', 'area-web.html', 'ritos.js', 'pecas.js', 'fluxos.js', 'peca-roteiro.js', 'mapa-grafo.js', 'mapa-processual.js', 'ritos-web.html', 'pecas-web.html', 'incidencia.js', 'area-modulos.js', 'semana-juris.js', 'novidades.js', 'revisao-oficial.js', 'plataformas-questoes.js', 'espelho-sugerido.js', 'redacao-motor.js', 'area-registry.js', 'casos.js', 'leitura-ativa.js', 'enam.js', 'questoes-enam.js', 'catedra-ui.css', 'juridico.js', 'termos.html', 'privacidade.html', 'sobre.html', 'incidencia-verbetes.js', 'offline-estado.js'];
{
  const faltam = COPIAR.filter((f) => !existsSync(join(ROOT, f)));
  if (!existsSync(join(ROOT, 'dados'))) faltam.push('dados/');
  if (faltam.length) {
    console.error('\n✗ BUILD ABORTADO: a lista de cópia do build cita arquivo que não existe:');
    for (const f of faltam) console.error('  · ' + f);
    console.error('\n  Ou o arquivo sumiu do repositório (restaure), ou a lista está velha (tire-o');
    console.error('  de COPIAR em scripts/build.mjs — e da lista do build-macos.mjs).\n');
    process.exit(1);
  }
}

/* DATA FIXADA DO CARIMBO. Sem CATEDRA_BUILD_DATA o carimbo leva o dia do build (UTC), como
   sempre levou na Vercel. A variável existe para a suíte: ela refaz o deploy que está em
   public/ e compara versões, e a data é conteúdo (vai para o index.html e, por ele, para o
   hash do sw.js). Pelo relógio, a CI que atravessava 00:00 UTC via o mesmo conteúdo ganhar
   versão nova (U10/VIRADA em tests/run.mjs). Conferida antes de qualquer escrita: data fora
   de AAAA-MM-DD aborta aqui, em vez de ir para o carimbo ou de cair em silêncio no relógio. */
const DATA_FIXADA = process.env.CATEDRA_BUILD_DATA || '';
if (DATA_FIXADA && !/^\d{4}-\d{2}-\d{2}$/.test(DATA_FIXADA)) {
  console.error('\n✗ BUILD ABORTADO: CATEDRA_BUILD_DATA="' + DATA_FIXADA + '" não é uma data AAAA-MM-DD.\n');
  process.exit(1);
}

/* AS BIBLIOTECAS SÃO CONFERIDAS ANTES DE QUALQUER ESCRITA, junto com a lista de cópia: vendor/
   ausente ou adulterado aborta aqui nomeando o arquivo, e public/ do build anterior fica
   como estava em vez de virar um deploy pela metade. */
const LIBS_VENDOR = lerVendor(ROOT);
// O PDF.js entra pela mesma conferência, mas não vira <script>: o host o pede sob demanda de
// ./vendor/pdfjs/ (window.ctPdfLib) ao importar PDF — antes vinha do cdnjs em tempo de execução.
const PDFJS_VENDOR = lerVendor(ROOT, PDFJS);

/* LIMPA public/ INTEIRA ANTES DE ESCREVER. Antes só public/fonts era apagada: vendor/ era
   criada por cima e dados/ ia por cpSync sem limpar. Como os blocos dos acervos têm hash
   no nome, cada atualização deixava os blocos velhos lá — medido: 248 arquivos em
   public/dados/juris-text contra 62 no repositório, e 104 MB de public/. Tudo isso ia para
   a Vercel. Limpar aqui, antes de escrever qualquer coisa, garante que o que sai é só o
   build da vez. */
rmSync(pub, { recursive: true, force: true });
mkdirSync(join(pub, 'vendor'), { recursive: true });

// D9: o site publicado nunca depende de CDN em runtime — numa rede que bloqueia CDN
// (faculdade, tribunal, sandbox) o app simplesmente não abria. Foi exatamente o que
// aconteceu no ambiente de teste. As bibliotecas saem de vendor/ conferidas pelo sha256;
// arquivo ausente ou adulterado ABORTA o build nomeando o arquivo (lerVendor). Não há mais
// rede nem saída de emergência para CDN aqui: o CT_PERMITE_CDN deixou de existir.
const vendorados = [];
function vendorLocal() {
  return LIBS_VENDOR.map(({ arquivo, pacote, versao, conteudo }) => {
    writeFileSync(join(pub, 'vendor', arquivo), conteudo);
    console.log('  · ' + arquivo + ' do repositório (' + pacote + '@' + versao + ', ' + conteudo.length + ' bytes, sha256 conferido)');
    vendorados.push('./vendor/' + arquivo);
    return `<script src="./vendor/${arquivo}"></script>`;
  });
}

// ── fontes: mesmo tratamento (resolve o offline junto) ──────────────────────
// O CSS do Google Fonts é o mesmo arquivo com URLs .woff2 dentro. Baixamos o CSS,
// puxamos cada .woff2 e reescrevemos as URLs para o nosso domínio. font-display:swap
// já vem do parâmetro &display=swap da própria URL.
const FONTS_CSS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700'
  + '&family=Inter+Tight:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600'
  + '&family=Space+Grotesk:wght@400;500;600;700&family=Spectral:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap';
async function vendorarFontes() {
  /* AS FONTES AGORA VÊM DO REPOSITÓRIO, não do Google.
     Antes esta função baixava as 20 faces a cada build — o que dava certo na web e
     deixava os apps NATIVOS na mão: eles empacotam o Catedra.dc.html direto, sem passar
     por aqui, e lá o <link> do Google continuava. Sem internet, no iPad, a tipografia
     inteira caía para fonte de sistema.
     As faces passaram a morar em ./fonts, declaradas por @font-face no catedra-ui.css —
     que host e satélites já carregam. Então aqui só resta COPIAR, e o build deixa de
     precisar de rede para publicar. O CT_PERMITE_CDN perdeu a função e some. */
  const origem = join(ROOT, 'fonts');
  if (!existsSync(origem)) {
    console.error('\n✗ BUILD ABORTADO: a pasta fonts/ não existe.');
    console.error('  As faces são versionadas no repositório desde que saímos do Google Fonts.');
    console.error('  Sem elas o app publica sem tipografia.\n');
    process.exit(1);
  }
  /* public/ INTEIRA já foi limpa no começo do build (ver acima). A limpeza nasceu aqui,
     só para as fontes: as 48 faces do build antigo (nomes gerados pelo Google, com
     cirílico e vietnamita) ficavam em public/fonts e, como a casca do worker leva tudo
     que está lá, voltavam para o precache — a casca saltou de 37 para 85 arquivos. */
  mkdirSync(join(pub, 'fonts'), { recursive: true });
  const faces = readdirSync(origem).filter((f) => f.endsWith('.woff2'));
  if (!faces.length) {
    console.error('\n✗ BUILD ABORTADO: fonts/ está vazia — o app sairia sem tipografia.\n');
    process.exit(1);
  }
  for (const f of faces) copyFileSync(join(origem, f), join(pub, 'fonts', f));
  /* O fonts.css publicado é gerado a partir do que o catedra-ui.css declara: uma fonte
     só de verdade. Se alguém acrescentar uma face lá, ela aparece aqui sem edição. */
  const ui = readFileSync(join(ROOT, 'catedra-ui.css'), 'utf8');
  const regras = ui.match(/@font-face\{[^}]*\}/g) || [];
  if (!regras.length) {
    console.error('\n✗ BUILD ABORTADO: nenhum @font-face no catedra-ui.css.\n');
    process.exit(1);
  }
  writeFileSync(join(pub, 'fonts.css'), regras.join('\n') + '\n');
  console.log('  · fontes do repositório (' + faces.length + ' faces, sem rede)');
  return './fonts.css';
}

/* Fontes e bibliotecas vêm, as duas, do repositório: o build não pede nada à rede e,
   sem internet, publica igual. (As libs já foram conferidas lá em cima, antes da limpeza.) */
const fontsHref = await vendorarFontes();

// React antes de ReactDOM (que usa o global React), ambos antes do support.js.
const [reactTag, reactDomTag, supabaseTag] = vendorLocal();
// PDF.js: só a cópia (sem <script>, sem casca). Fica no "Baixar tudo" do worker, logo abaixo.
mkdirSync(join(pub, 'vendor', 'pdfjs'), { recursive: true });
for (const { arquivo, pacote, versao, conteudo } of PDFJS_VENDOR) {
  writeFileSync(join(pub, 'vendor', arquivo), conteudo);
  console.log('  · ' + arquivo + ' do repositório (' + pacote + '@' + versao + ', ' + conteudo.length + ' bytes, sha256 conferido, sob demanda)');
}

// Carimbo do build. Sem ele, um relato de bug de testador chega sem dizer QUAL versão
// quebrou — e aí não dá para saber se já foi corrigido. Na Vercel o sha vem do ambiente; a
// data é a do dia, salvo a fixada pela suíte (CATEDRA_BUILD_DATA, conferida lá em cima).
function carimbo() {
  const sha = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7);
  if (sha) return sha;
  try {
    return execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
  } catch (_) {
    return 'local';
  }
}
const BUILD = { versao: carimbo(), data: DATA_FIXADA || new Date().toISOString().slice(0, 10), alvo: 'web' };
console.log('  · build ' + BUILD.versao + ' (' + BUILD.data + ')');

const INJECT = `
<!-- ▼ injetado pelo build de produção — NÃO existe no Catedra.dc.html original ▼ -->
<script>window.CATEDRA_BUILD = ${JSON.stringify(BUILD)}; window.CATEDRA_API_BASE = "";</script>
<link rel="manifest" href="./manifest.webmanifest">
<meta name="theme-color" content="#0f7a57">
<!-- PWA instalável no iPhone (Adicionar à Tela de Início) -->
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Cátedra">
<link rel="apple-touch-icon" href="./icon-180.png">
<!-- React/ReactDOM locais: o support.js os detecta e NÃO busca no unpkg. -->
${reactTag}
${reactDomTag}
<!-- login real + sincronização na nuvem (Supabase) — carregado ANTES do support.js -->
<script>window.CATEDRA_SUPABASE = { url: ${JSON.stringify(SUPABASE_URL)}, key: ${JSON.stringify(SUPABASE_KEY)} };</script>
<!-- Login social e Google Drive: só entram quando configurados no deploy (GOOGLE_CLIENT_ID, OAUTH_PROVIDERS=google,apple). -->
<script>window.CATEDRA_GOOGLE = { clientId: ${JSON.stringify(process.env.GOOGLE_CLIENT_ID || '')} }; window.CATEDRA_OAUTH = ${JSON.stringify((process.env.OAUTH_PROVIDERS || '').split(',').map((s) => s.trim()).filter(Boolean))};</script>
${supabaseTag}
<script src="./auth.js"></script>
<script>
/* Provedor de IA em produção: encaminha o prompt para a função serverless
   (Google Gemini via Vercel). A chave da API fica só no servidor
   (GEMINI_API_KEY) e nunca chega ao navegador do aluno. Com isso, Mentor IA e a
   correção de redação passam a usar a IA de verdade — não o fallback local. */
window.claude = {
  complete: async function (prompt, opts) {
    // A função serverless só atende quem está logado (senão era IA grátis para a
    // internet inteira, na conta da dona do app). Manda o access_token da sessão.
    var token = null;
    try {
      var s = await window.CatedraAuth.client.auth.getSession();
      token = s && s.data && s.data.session && s.data.session.access_token;
    } catch (_) {}
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = 'Bearer ' + token;
    const r = await fetch('/api/complete', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ prompt: prompt }),
      // quem chama pode cancelar a espera (a correção de discursiva faz isso no "Cancelar")
      signal: (opts && opts.signal) || undefined
    });
    if (r.status === 401 || r.status === 403) {
      var j401 = await r.json().catch(function () { return {}; });
      throw new Error(j401.error || 'Entre na sua conta para usar a IA.');
    }
    if (!r.ok) { var jerr = await r.json().catch(function () { return {}; }); throw new Error(jerr.error || ('IA HTTP ' + r.status)); }
    const j = await r.json();
    return j.completion || j.text || '';
  }
};
if ('serviceWorker' in navigator) {
  /* Fora de produção (preview local, Lighthouse em localhost) o sw.js é um interruptor: instala, se
     desinstala e recarrega os clientes para tirar qualquer preview de um worker velho. Registrá-lo a
     cada carga fazia a página recarregar para sempre. Então, fora de produção, só registra quando
     ainda há um controlador antigo a desfazer — a carga seguinte já nasce sem worker e para aí. */
  var ctProd = location.protocol === 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  window.addEventListener('load', function () { if (ctProd || navigator.serviceWorker.controller) navigator.serviceWorker.register('./sw.js').catch(function () {}); });
}
/* U10 — ponte de instalação e de acervo offline para os Ajustes do host.
   Por que aqui e não lá dentro: o navegador dispara 'beforeinstallprompt' UMA vez,
   antes de a interface existir. Quem não segurar o evento neste ponto perde o
   direito de chamar prompt() depois — e o item "Instalar no aparelho" viraria um
   botão que não faz nada. O host só lê window.__catedraInstall / __catedraOffline;
   fora do deploy web (preview local, app do Mac/iPad) eles não existem, e o item
   deve simplesmente não aparecer. */
window.__catedraInstall = (function () {
  var ev = null, ouvintes = [];
  var ua = navigator.userAgent || '';
  var iOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  function jaInstalado() {
    try { if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true; } catch (_) {}
    return navigator.standalone === true;
  }
  var api = {
    plataforma: iOS ? 'ios' : 'outros',
    instalado: jaInstalado(),
    // No iOS não existe prompt nenhum: o caminho é manual, e a instrução abaixo é
    // a única coisa honesta a mostrar.
    promptDisponivel: false,
    instrucao: iOS
      ? 'No Safari, toque em Compartilhar e escolha "Adicionar à Tela de Início".'
      : 'No menu do navegador, escolha "Instalar aplicativo".',
    aoMudar: function (fn) { if (typeof fn === 'function') ouvintes.push(fn); },
    instalar: function () {
      if (!ev) return Promise.resolve('indisponivel');
      var p = ev; ev = null; api.promptDisponivel = false; avisa();
      try { p.prompt(); } catch (_) { return Promise.resolve('indisponivel'); }
      return Promise.resolve(p.userChoice).then(function (r) {
        return (r && r.outcome === 'accepted') ? 'aceito' : 'recusado';
      }).catch(function () { return 'indisponivel'; });
    }
  };
  function avisa() { ouvintes.forEach(function (f) { try { f(api); } catch (_) {} }); }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); ev = e; api.promptDisponivel = true; avisa();
  });
  window.addEventListener('appinstalled', function () {
    api.instalado = true; api.promptDisponivel = false; ev = null; avisa();
  });
  return api;
})();
/* Quanto do acervo já está guardado neste aparelho, e o botão de baixar o resto.
   O worker traz sozinho os ~11 MB do estudo do dia; baixar() acrescenta os ~18 MB
   pesados (texto do JURIS para o simulado de súmulas, perguntas da arguição oral,
   leis das outras áreas), que só descem quando ela manda. estado() devolve
   { prontos, total, bytes, totalBytes, versao, auto:{...} } — o campo "auto" é a parte
   automática, para o Ajuste poder dizer "o dia a dia está pronto" sem uma barra
   eternamente pela metade. baixar() também é o único caminho para quem está com
   "economizar dados" ligado, porque aí o aquecimento automático não roda. */
window.__catedraOffline = (function () {
  // espera: quanto aguardar a resposta do worker depois que ele está pronto
  function fala(msg, espera) {
    return new Promise(function (ok, falha) {
      var sw = navigator.serviceWorker;
      if (!sw) return falha(new Error('sem service worker'));
      sw.ready.then(function (reg) {
        var alvo = reg.active || sw.controller;
        if (!alvo) return falha(new Error('worker não ativo'));
        var canal = new MessageChannel();
        var t = setTimeout(function () { falha(new Error('sem resposta do worker')); }, espera);
        canal.port1.onmessage = function (e) { clearTimeout(t); ok(e.data); };
        alvo.postMessage(msg, [canal.port2]);
      }).catch(falha);
    });
  }
  return {
    estado: function () { return fala({ type: 'ctEstadoOffline' }, 20000).then(function (r) { return (r && r.estado) || null; }); },
    /* O download leva minutos num 4G: com os 20 s do estado, baixar() rejeitava com o worker
       ainda baixando, e o resultado (o que o orçamento de espaço cortou) se perdia. 6 min
       cobrem o teto de 5 min que Chrome e Firefox dão ao evento do worker; passado isso, ele
       foi encerrado e o que desceu fica guardado para a próxima vez. */
    baixar: function () { return fala({ type: 'ctAquecerAcervos' }, 360000).then(function (r) { return (r && r.resultado) || null; }); }
  };
})();
</script>
<!-- ▲ fim do trecho injetado ▲ -->
`;

// D9: as fontes passam a ser servidas do próprio domínio. O <link> do Google e os dois
// preconnect saem — senão o navegador ainda bate lá, e numa rede que bloqueia o Google
// a página trava esperando o CSS.
if (!src.includes('<!-- /ct-abertura -->')) throw new Error('Marcador de abertura ausente no host.');
let out = src.replace('<!-- /ct-abertura -->', '<!-- /ct-abertura -->' + INJECT);
out = prepararAbertura(out);
if (fontsHref) {
  /* O dc.html não tem mais link para o Google (as faces vêm do catedra-ui.css). O
     fonts.css publicado existe para quem carrega o index.html sem o CSS compartilhado —
     e para deixar explícito, no HTML publicado, de onde vem a tipografia. */
  out = out.replace('<head>', '<head><link href="' + fontsHref + '" rel="stylesheet">');
}

writeFileSync(join(pub, 'index.html'), out);

for (const f of COPIAR) {
  if (f === 'legis-web.html' || f === 'juris-web.html') {
    writeFileSync(join(pub, f), read(f).replace('href="./Catedra.dc.html?leitor=', 'href="./index.html?leitor='));
  } else if (f === 'catedra-ui.css') {
    // Comentários ficam no fonte; o CSS publicado mantém as regras sem ocupar o precache.
    const css = readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    writeFileSync(join(pub, f), css);
  } else copyFileSync(join(ROOT, f), join(pub, f));
}
/* Arquivos APOSENTADOS: saíram do repositório, mas um public/ de build antigo ainda os
   teria, e o deploy (e o precache do worker) voltaria a servi-los. Os mapas das Súmulas
   Vinculantes saíram em 25/09/2026, por decisão da dona. */
for (const f of ['juris-mapas-sv.html']) rmSync(join(pub, f), { force: true });
// fatias dos acervos (ct-dados/sw): pasta inteira, nomes com hash
cpSync(join(ROOT, 'dados'), join(pub, 'dados'), { recursive: true });

// manifest: no deploy o start_url é index.html (não Catedra.dc.html) + ícone PNG p/ iOS
{
  const mani = JSON.parse(read('manifest.webmanifest'));
  mani.start_url = './index.html';
  mani.scope = './';
  mani.icons = [
    { src: './icon-180.png', sizes: '180x180', type: 'image/png', purpose: 'any' },
    { src: './icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    { src: './icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
  ];
  writeFileSync(join(pub, 'manifest.webmanifest'), JSON.stringify(mani, null, 2));
}

// ── U10: precache MEDIDO ─────────────────────────────────────────────────────
// O sw.js não chuta tamanho de arquivo nenhum: as listas saem daqui já com o byte
// real de cada arquivo, para que o orçamento de cota lá dentro seja aritmética.
const bytesDe = (rel) => { try { return statSync(join(pub, rel)).size; } catch (_) { return 0; } };
const pastasDeDados = () => {
  try {
    return readdirSync(join(pub, 'dados'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch (_) { return []; }
};

/* CAMADA 1 — a casca, precache bloqueante do install. Só o que o app precisa para
   ABRIR. Antes, os três <script> do <head> e as fontes só entravam no cache DEPOIS
   da primeira navegação — quem instalasse e entrasse no avião em seguida abria o
   app sem eles. */
const casca = [...vendorados, './prioridade-calc.js', './ciclo-magistratura.js', './busca-unica.js', './semana-juris.js',
  // o pacote das fontes oficiais (Central de novidades) também é <script> do <head>: fora da
  // casca, o app instalado abriria offline sem CT_NOVIDADES e a Central diria 'nunca consultada'.
  './novidades.js',
  // C2 e C3 tambem sao <script> do <head>: fora da casca, o app instalado abriria sem
  // o mapa das plataformas e sem o miolo do espelho sugerido.
  './plataformas-questoes.js', './espelho-sugerido.js', './redacao-motor.js', './area-registry.js', './casos.js',
  // leitura ativa (LA1): <script> do <head> do host e do LEGIS — sem ele o app instalado abriria sem CT_LA
  './leitura-ativa.js', './enam.js', './juridico.js', './catedra-ui.css', './icon-180.png',
  // Uso sem internet (Ajustes › Dados): <script> do <head> do host — fora da casca, o app
  // instalado abriria offline sem o cartão que diz justamente o que está guardado
  './offline-estado.js',
  // revisão oficial: <script> do <head> do host, do LEGIS e do JURIS (pacote do sentinela + vocabulário)
  './novidades.js', './revisao-oficial.js'];
if (fontsHref) {
  casca.push('./fonts.css');
  /* Antes este trecho garimpava os subconjuntos LATINOS lendo os comentários `/* latin *\/`
     que o CSS do Google traz, porque ele fatia cada família por unicode-range e o build
     vendorava 48 arquivos — precachear cirílico e vietnamita num app de direito
     brasileiro seria pagar install lento por bytes que ninguém renderiza.
     Agora as faces são versionadas em fonts/ e SÓ as latinas foram trazidas (20, 616 KB).
     Então a filtragem perdeu o objeto: a casca leva o que existe. */
  try {
    for (const f of readdirSync(join(pub, 'fonts')).filter((f) => f.endsWith('.woff2'))) {
      casca.push('./fonts/' + f);
    }
  } catch (_) {}
}
// Manifestos dos acervos fatiados: 3 arquivos de ~1 KB cada. Sem eles guardados, no
// primeiro voo offline o CTDados nem descobre que os blocos existem, dá o acervo por
// indisponível e cai no monolito de 4 MB — que também não está lá. É o arquivo com a
// melhor relação tamanho/estrago do deploy inteiro.
for (const nome of pastasDeDados()) {
  const rel = './dados/' + nome + '/manifesto.json';
  if (bytesDe(rel)) casca.push(rel);
}

/* CAMADA 2 — os acervos, aquecidos DEPOIS de ativar, em ordem de prioridade.
   A ordem é o que se perde primeiro quando a cota do aparelho é apertada:
   quem não couber no orçamento do sw.js é cortado do fim para o começo. */
const acervoOffline = [
  // 1. as telas satélite — sem elas, abrir LEGIS/JURIS/roteiros offline dá tela branca
  // catedra-ui.css já é obrigatória na instalação da casca e só ocupa essa cota uma vez.
  './sessao-leitor.js', './tema-satelite.js', './satellite-base.css', './ritos-web.html', './pecas-web.html', './area-web.html',
  './legis-web.html', './juris-web.html', './segunda-fase-web.html', './prioridade-web.html',
  // 2. os scripts que cada satélite carrega
  './ritos.js', './pecas.js', './fluxos.js', './peca-roteiro.js',
  './mapa-grafo.js', './mapa-processual.js', './area-modulos.js',
  './treino.js', './leis-catalogo.js', './prioridade-dados.js', './incidencia.js', './incidencia-verbetes.js',
  // 3. lei seca em blocos (4,3 MB): é o treino diário, e o acervoLeis() do treino.js
  //    pede o acervo INTEIRO — offline, bloco faltando vira lista de leis vazia,
  //    em silêncio. Vão para o cache de dados, não para o da casca.
  ...(() => {
    try {
      const m = JSON.parse(readFileSync(join(pub, 'dados', 'leis-seca', 'manifesto.json'), 'utf8'));
      return (m.arquivos || []).map((a) => './dados/leis-seca/' + a);
    } catch (_) { return []; }
  })(),
  // 4. os acervos do estudo do dia
  './questoes-prova.js', './questoes-enam.js', './espelhos.js', './oral.js', './modelos-edital.js', './discursivas.js',
  // 5. JURIS: o índice dos 14,6 mil verbetes (busca e navegação offline). O TEXTO
  //    fica de fora — são 10 MB, e é exatamente para isso que ele foi fatiado.
  './juris-index.js',
];
/* CAMADA 3 — os pesados, baixados só quando ela pedir ("Baixar tudo" nos Ajustes,
   via window.__catedraOffline.baixar()). Cada um desbloqueia UMA tela offline e
   custa caro; trazer isso sozinho é que seria estourar a cota do aparelho. */
const acervoSobPedido = [
  './juris-text.js',        // Simulado de súmulas: treino.js monta os itens com __JURIS_TXT__ inteiro
  './oral-conteudo.js',     // as 999 perguntas de banca da arguição oral
  './leis-seca-areas.js',   // as 35 leis das áreas não jurídicas
  './discursivas-textos.js',// enunciados completos e padrões de resposta — a Redação abre prova offline
  // PDF.js (1,4 MB): só serve para importar PDF (gabarito da Redação). Fora da casca e do
  // aquecimento automático por ser grande; o network-first já o guarda no primeiro uso online.
  ...PDFJS.map((f) => './vendor/' + f),
];
const medir = (lista) => lista.map((p) => [p, bytesDe(p)]).filter(([p, b]) => {
  if (!b) console.log('  ⚠ acervo offline ausente do deploy, fora do precache: ' + p);
  return b > 0;
});
const acervos = medir(acervoOffline);
const sobPedido = medir(acervoSobPedido);
const somaAcervo = acervos.reduce((s, [, b]) => s + b, 0);
const somaSobPedido = sobPedido.reduce((s, [, b]) => s + b, 0);
const somaCasca = casca.reduce((s, p) => s + bytesDe(p), 0) + bytesDe('./index.html');
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
console.log('  · precache: casca ' + mb(somaCasca) + ' (' + (casca.length + 1) + ' arquivos) + acervo '
  + mb(somaAcervo) + ' (' + acervos.length + ' arquivos) + sob pedido ' + mb(somaSobPedido)
  + ' (' + sobPedido.length + ' arquivos)');
// Os tetos estão declarados no sw.js; estourá-los não quebra nada (a cauda é cortada
// em silêncio lá), mas passar por isso sem avisar seria perder um acervo sem saber.
const TETO_SW = 15 * 1024 * 1024;
// 34 → 42 MB em 27/08: o textão das discursivas (6,1 MB) entrou no "Baixar tudo" — a
// Redação abre prova completa offline. O teto continua sendo um FREIO real: estourá-lo
// derruba o teste U10, e cada item pesado novo precisa caber ou tirar alguém.
const TETO_PEDIDO_SW = 42 * 1024 * 1024;
if (somaAcervo > TETO_SW) {
  console.log('  ⚠ o acervo offline (' + mb(somaAcervo) + ') passou do orçamento do sw.js ('
    + mb(TETO_SW) + '): a cauda da lista NÃO será baixada. Meça e reordene ACERVO_OFFLINE.');
}
if (somaAcervo + somaSobPedido > TETO_PEDIDO_SW) {
  console.log('  ⚠ acervo + sob pedido (' + mb(somaAcervo + somaSobPedido) + ') passou do orçamento de pedido do sw.js ('
    + mb(TETO_PEDIDO_SW) + '): "Baixar tudo" não trará a cauda.');
}

// sw.js: entrada é index.html (não Catedra.dc.html) e as libs vendoradas entram
// no precache — assim o app instalado abre offline sem depender de CDN nenhum.
// sem sw.js o site sairia sem PWA nem offline — é arquivo obrigatório, não opcional
if (!existsSync(join(ROOT, 'sw.js'))) { console.error('BUILD ABORTADO: sw.js não existe no repositório.'); process.exit(1); }
{
  const sw = read('sw.js')
    .replace(/\.\/Catedra\.dc\.html/g, './index.html')
    .replace('/*__EXTRA_ASSETS__*/', 'ASSETS = ASSETS.concat(' + JSON.stringify(casca) + ');')
    .replace('/*__ACERVOS__*/', 'ACERVOS = ' + JSON.stringify(acervos) + ';')
    .replace('/*__ACERVOS_SOB_PEDIDO__*/', 'ACERVOS_SOB_PEDIDO = ' + JSON.stringify(sobPedido) + ';');
  /* Versão do cache = hash do CONTEÚDO do deploy (ver scripts/sw-versao.mjs). Tem de ser a
     última escrita em public/ antes do sw.js: tudo o que já está lá entra na conta. Sem o
     marcador, o worker publicado ficaria com a versão de desenvolvimento para sempre —
     exatamente o cache que sobrevivia de um deploy ao outro. */
  if (!sw.includes(MARCADOR_VERSAO)) { console.error('BUILD ABORTADO: sw.js sem o marcador ' + MARCADOR_VERSAO + '.'); process.exit(1); }
  const versaoSw = versaoDoCache(pub, sw);
  writeFileSync(join(pub, 'sw.js'), sw.replace(MARCADOR_VERSAO, linhaVersao(versaoSw)));
  console.log('  · service worker: cache catedra-' + versaoSw + ' (hash do conteúdo do deploy)');
}

// Última porta antes da internet: public/ vai inteiro para a Vercel, sem autenticação.
// Se houver marca d'água de PDF (CPF/telefone/nome) em qualquer asset, o build morre aqui.
verificarPII(pub, { rotulo: 'public/' });

console.log('✓ build OK → public/ (index.html + support.js + sw.js + manifest + icon)');
