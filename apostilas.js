(function () {
  'use strict';

  const el = nome => document.getElementById('apostila-' + nome);
  const previa = el('previa');
  const origem = el('origem');
  const arquivo = el('arquivo');
  const status = el('status');
  const ferramentas = { capturar: el('capturar'), marca: el('marca'), seta: el('seta') };
  const blocos = 'article aside blockquote dd div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section table tbody td th thead tr ul'.split(' ');
  const alvos = new Set('article aside blockquote dd div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header img li main nav p pre section table td th'.split(' '));
  const permitidos = new Set(blocos.concat('a abbr b br cite code dfn em i img kbd mark q s samp small span strong sub sup time u var'.split(' ')));
  const descartar = new Set('applet audio base button canvas embed iframe input link math meta noscript object script select source style svg template textarea title video'.split(' '));
  const imagemLocal = /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+=*$/i;
  const instrucoes = {
    capturar: 'Toque em um elemento para incluí-lo no PDF.',
    marca: 'Selecione palavras ou toque em um bloco para destacá-lo.',
    seta: 'Toque no elemento que a seta deve apontar.'
  };

  let modo = '';
  let titulo = '';
  let nomePdf = '';
  let origemHtml = '';
  let rascunho = null;
  let capturados = [];
  let alvosAtuais = [];
  let historico = [];
  let selecaoGuardada = null;
  let foco = null;
  let lendo = false;
  let gerando = false;
  let importacao = 0;

  function avisar(mensagem, erro) {
    status.textContent = mensagem;
    status.toggleAttribute('data-erro', Boolean(erro));
  }

  function urlWeb(valor) {
    try {
      const url = new URL(valor);
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch (_) {}
    return '';
  }

  function destinoDe(href, base) {
    if (!href || href.length > 4096 || /[\u0000-\u001f\u007f]/.test(href)) return '';
    if (href.startsWith('#')) {
      try { return decodeURIComponent(href); } catch (_) { return href; }
    }
    if (/^mailto:[^\s]+$/i.test(href)) return href;
    if (!base && href.startsWith('//')) return urlWeb('https:' + href);
    try { return urlWeb(new URL(href, base || undefined).href); } catch (_) { return ''; }
  }

  function importar(html) {
    // O conteúdo do template é inerte. A prévia recebe uma árvore nova, sem CSS da origem,
    // handlers, formulários ou recursos remotos. Só imagens raster já embutidas entram.
    const molde = document.createElement('template');
    molde.innerHTML = html;
    const raiz = document.createDocumentFragment();
    const elementos = [];
    const links = [];
    const destinos = new Map();
    let lidos = 0;

    function copiar(no, pai, nivel) {
      lidos++;
      if (lidos > 26000 || nivel > 100) throw new Error('O HTML tem elementos demais. Salve uma parte menor para abrir aqui.');
      if (no.nodeType === Node.TEXT_NODE) {
        pai.appendChild(document.createTextNode(no.data));
        return;
      }
      if (no.nodeType !== Node.ELEMENT_NODE) return;
      const tag = no.localName;
      if (no.namespaceURI !== 'http://www.w3.org/1999/xhtml' || descartar.has(tag) ||
          no.hasAttribute('hidden') || no.style.display === 'none' || no.style.visibility === 'hidden') return;
      if (!permitidos.has(tag)) {
        for (const filho of no.childNodes) copiar(filho, pai, nivel + 1);
        return;
      }
      if (tag === 'img' && !imagemLocal.test(no.getAttribute('src') || '')) {
        const alt = no.getAttribute('alt');
        if (alt) pai.appendChild(document.createTextNode(alt));
        return;
      }

      const limpo = document.createElement(tag);
      if (alvos.has(tag)) {
        limpo.dataset.apAlvo = elementos.length;
        elementos.push(limpo);
      }
      const id = no.getAttribute('id') || (tag === 'a' ? no.getAttribute('name') : '');
      if (id && id.length <= 250 && !destinos.has(id)) {
        limpo.id = 'apostila-destino-' + destinos.size;
        limpo.dataset.apDestino = id;
        destinos.set(id, limpo);
      }
      if (tag === 'a') links.push({ no: limpo, href: (no.getAttribute('href') || '').trim() });
      if (tag === 'img') {
        limpo.alt = no.getAttribute('alt') || '';
        limpo.src = no.getAttribute('src');
      }
      if (tag === 'ol' || tag === 'li') {
        const atributo = tag === 'ol' ? 'start' : 'value';
        const valor = no.getAttribute(atributo);
        if (valor && /^-?\d{1,7}$/.test(valor)) limpo.setAttribute(atributo, valor);
        if (tag === 'ol' && no.hasAttribute('reversed')) limpo.reversed = true;
      }
      if (tag === 'td' || tag === 'th') {
        if (no.colSpan > 1) limpo.colSpan = Math.min(no.colSpan, 30);
        if (no.rowSpan > 1) limpo.rowSpan = Math.min(no.rowSpan, 30);
      }
      for (const filho of no.childNodes) copiar(filho, limpo, nivel + 1);
      if (tag === 'img') {
        const suporte = document.createElement('span');
        suporte.className = 'apostila-imagem';
        suporte.appendChild(limpo);
        pai.appendChild(suporte);
      } else pai.appendChild(limpo);
    }

    for (const no of molde.content.childNodes) copiar(no, raiz, 0);
    if (!raiz.textContent.trim() && !raiz.querySelector('img')) throw new Error('Este arquivo não tem texto ou imagens incorporadas para exportar.');
    const salvoDe = html.slice(0, 4096).match(/<!--\s*saved from url=\(\d+\)([^\s]+)\s*-->/i);
    return {
      raiz, elementos, links, destinos,
      titulo: (molde.content.querySelector('title')?.textContent || raiz.querySelector('h1')?.textContent || '').trim().slice(0, 200),
      origem: urlWeb(molde.content.querySelector('base[href]')?.getAttribute('href') || '') ||
        urlWeb(salvoDe?.[1] || '') ||
        urlWeb(molde.content.querySelector('link[rel~="canonical"][href]')?.getAttribute('href') || '')
    };
  }

  function baseAtual() {
    const preenchida = origem.value.trim();
    return preenchida ? urlWeb(preenchida) : origemHtml;
  }

  function atualizarLinks() {
    if (!rascunho) return;
    const base = baseAtual();
    for (const { no, href } of rascunho.links) {
      const link = destinoDe(href, base);
      no.removeAttribute('href');
      no.removeAttribute('target');
      if (link.startsWith('#')) {
        const alvo = rascunho.destinos.get(link.slice(1));
        if (alvo) no.href = '#' + alvo.id;
      } else if (link) {
        no.href = link;
        no.target = '_blank';
        no.rel = 'noopener noreferrer';
      }
      no.dataset.apLink = link;
    }
  }

  function nomeArquivo(nome) {
    const base = nome.replace(/\.html?$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim();
    return (base.slice(0, 110) || 'apostila') + '-A3.pdf';
  }

  async function lerHtml(file) {
    const bytes = await file.arrayBuffer();
    const inicio = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
    if (inicio[0] === 255 && inicio[1] === 254) return new TextDecoder('utf-16le').decode(bytes);
    if (inicio[0] === 254 && inicio[1] === 255) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (_) {
      const amostra = new TextDecoder().decode(bytes.slice(0, 2048));
      const charset = amostra.match(/charset\s*=\s*["']?([\w-]+)/i);
      try { return new TextDecoder(charset ? charset[1] : 'windows-1252').decode(bytes); }
      catch (_) { return new TextDecoder('windows-1252').decode(bytes); }
    }
  }

  arquivo.addEventListener('change', async () => {
    const file = arquivo.files[0];
    arquivo.value = '';
    if (!file || gerando) return;
    const vez = ++importacao;
    lendo = true;
    definirModo('');
    atualizarControles();
    try {
      if (!/\.html?$/i.test(file.name) && file.type !== 'text/html') throw new Error('Escolha um arquivo .html ou .htm.');
      if (file.size > 8 * 1024 * 1024) throw new Error('O limite é de 8 MB por arquivo HTML.');
      avisar('Abrindo o arquivo…');
      const html = await lerHtml(file);
      if (vez !== importacao) return;
      const material = importar(html);
      rascunho = material;
      origemHtml = material.origem;
      origem.value = origemHtml;
      titulo = material.titulo || file.name.replace(/\.html?$/i, '');
      nomePdf = nomeArquivo(file.name);
      capturados = [];
      historico = [];
      alvosAtuais = [];
      selecaoGuardada = null;
      previa.replaceChildren(material.raiz);
      previa.hidden = false;
      el('vazio').hidden = true;
      el('arquivo-nome').textContent = titulo;
      atualizarLinks();
      const faltaOrigem = !baseAtual() && material.links.some(({ href }) =>
        href && !/^(#|\/\/|[a-z][\w+.-]*:)/i.test(href));
      if (faltaOrigem) {
        origem.closest('details').open = true;
        avisar('Informe o endereço da página para preservar os links relativos.');
      } else avisar('Arquivo aberto. Você pode editar ou exportar.');
    } catch (erro) {
      if (vez === importacao) avisar(erro.message || 'Não foi possível abrir o arquivo.', true);
    } finally {
      if (vez === importacao) {
        lendo = false;
        atualizarControles();
      }
    }
  });

  origem.addEventListener('input', atualizarLinks);

  function atualizarControles() {
    const ocupado = lendo || gerando;
    for (const botao of Object.values(ferramentas)) botao.disabled = !rascunho || ocupado;
    el('exportar').disabled = !rascunho || ocupado;
    el('desfazer').disabled = !historico.length || ocupado;
    el('pagina').hidden = !capturados.length;
    el('pagina').disabled = ocupado;
    el('aplicar').disabled = ocupado;
    origem.disabled = ocupado;
    arquivo.disabled = gerando;
    el('resumo').textContent = capturados.length
      ? capturados.length + (capturados.length === 1 ? ' elemento capturado' : ' elementos capturados')
      : 'Página inteira';
  }

  function atualizarFoco(no) {
    if (foco) foco.removeAttribute('data-ap-foco');
    foco = no;
    if (foco) foco.setAttribute('data-ap-foco', '');
  }

  function definirModo(novo) {
    modo = novo;
    atualizarFoco(null);
    for (const [nome, botao] of Object.entries(ferramentas)) botao.setAttribute('aria-pressed', String(nome === modo));
    el('alvo').hidden = !modo;
    if (!modo) {
      previa.removeAttribute('data-modo');
      return;
    }
    previa.dataset.modo = modo;
    const seletor = el('elemento');
    if (!alvosAtuais.length) {
      const opcoes = document.createDocumentFragment();
      alvosAtuais = rascunho.elementos.filter(no => no.localName === 'img' || no.querySelector('img') || no.textContent.trim());
      for (const no of alvosAtuais) {
        const nome = no.localName === 'img' ? 'Imagem' : no.matches('h1,h2,h3,h4,h5,h6') ? 'Título' : no.matches('p,pre,li,td,th') ? 'Trecho' : 'Bloco';
        const resumo = (no.alt || no.textContent).trim().replace(/\s+/g, ' ').slice(0, 85);
        opcoes.appendChild(new Option(resumo ? nome + ' · ' + resumo : nome, no.dataset.apAlvo));
      }
      seletor.replaceChildren(opcoes);
    }
    el('alvo').hidden = !alvosAtuais.length;
    avisar(instrucoes[modo]);
  }

  function faixaSelecionada() {
    const selecao = window.getSelection();
    if (!selecao || !selecao.rangeCount || selecao.isCollapsed) return null;
    const faixa = selecao.getRangeAt(0);
    return previa.contains(faixa.startContainer) && previa.contains(faixa.endContainer) ? faixa : null;
  }

  document.addEventListener('selectionchange', () => {
    const faixa = faixaSelecionada();
    if (faixa) selecaoGuardada = faixa.cloneRange();
  });
  previa.addEventListener('pointerdown', () => { selecaoGuardada = null; });

  function faixaDo(no) {
    const faixa = document.createRange();
    faixa.selectNodeContents(no);
    return faixa;
  }

  function marcar(faixa) {
    if (!faixa || faixa.collapsed) return false;
    const textos = document.createTreeWalker(previa, NodeFilter.SHOW_TEXT);
    const segmentos = [];
    for (let no = textos.nextNode(); no; no = textos.nextNode()) {
      if (!no.data.trim() || no.parentElement.closest('mark') || !faixa.intersectsNode(no)) continue;
      const inicio = faixa.startContainer === no ? faixa.startOffset : 0;
      const fim = faixa.endContainer === no ? faixa.endOffset : no.length;
      if (inicio < fim && no.data.slice(inicio, fim).trim()) segmentos.push({ no, inicio, fim });
    }
    const marcas = [];
    for (const { no, inicio, fim } of segmentos) {
      if (fim < no.length) no.splitText(fim);
      const parte = inicio > 0 ? no.splitText(inicio) : no;
      const marca = document.createElement('mark');
      parte.replaceWith(marca);
      marca.appendChild(parte);
      marcas.push(marca);
    }
    selecaoGuardada = null;
    window.getSelection()?.removeAllRanges();
    if (!marcas.length) return false;
    historico.push(() => {
      for (const marca of marcas) {
        const pai = marca.parentNode;
        marca.replaceWith(...marca.childNodes);
        pai.normalize();
      }
    });
    return true;
  }

  function definirCapturas(lista) {
    for (const no of capturados) no.removeAttribute('data-ap-capturado');
    capturados = lista;
    for (const no of capturados) no.setAttribute('data-ap-capturado', '');
  }

  function capturar(no) {
    if (capturados.some(pai => pai.contains(no))) return false;
    const anteriores = capturados;
    definirCapturas(anteriores.filter(filho => !no.contains(filho)).concat(no));
    historico.push(() => definirCapturas(anteriores));
    return true;
  }

  function incluirSeta(no) {
    if (no.hasAttribute('data-ap-seta')) return false;
    no.setAttribute('data-ap-seta', '');
    historico.push(() => no.removeAttribute('data-ap-seta'));
    return true;
  }

  function aplicar(acao, alvo, faixa) {
    if (lendo || gerando) return;
    const aplicado = acao === 'marca' ? marcar(faixa || faixaDo(alvo))
      : acao === 'capturar' ? capturar(alvo) : incluirSeta(alvo);
    definirModo('');
    atualizarControles();
    const mensagens = {
      capturar: ['Elemento incluído no PDF.', 'O elemento já está nas capturas.'],
      marca: ['Trecho destacado.', 'Selecione um trecho de texto para destacar.'],
      seta: ['Seta adicionada.', 'O elemento já tem uma seta.']
    };
    avisar(mensagens[acao][aplicado ? 0 : 1]);
  }

  for (const [nome, botao] of Object.entries(ferramentas)) {
    botao.addEventListener('click', () => {
      const faixa = faixaSelecionada() || selecaoGuardada;
      if (nome === 'marca' && faixa && previa.contains(faixa.commonAncestorContainer)) aplicar(nome, null, faixa);
      else if (modo === nome) {
        definirModo('');
        avisar('Ferramenta desativada.');
      } else definirModo(nome);
      if (!modo && nome !== 'marca') selecaoGuardada = null;
    });
  }

  previa.addEventListener('pointermove', evento => {
    if (!modo || evento.pointerType === 'touch') return;
    const no = evento.target.closest('[data-ap-alvo]');
    if (no !== foco) atualizarFoco(no);
  });
  previa.addEventListener('pointerleave', () => atualizarFoco(null));
  previa.addEventListener('click', evento => {
    if (!modo) return;
    const alvo = evento.target.closest('[data-ap-alvo]');
    const faixa = modo === 'marca' && faixaSelecionada();
    if (alvo || faixa) {
      evento.preventDefault();
      aplicar(modo, alvo, faixa);
    }
  });
  el('elemento').addEventListener('change', () => {
    const no = rascunho.elementos[el('elemento').value];
    if (!no) return;
    atualizarFoco(no);
    no.scrollIntoView({ block: 'nearest' });
  });
  el('aplicar').addEventListener('click', () => {
    const no = rascunho.elementos[el('elemento').value];
    if (modo && no) aplicar(modo, no);
  });
  document.addEventListener('keydown', evento => {
    if (evento.key === 'Escape' && modo) {
      evento.preventDefault();
      definirModo('');
      avisar('Ferramenta desativada.');
    }
  });
  el('desfazer').addEventListener('click', () => {
    const acao = historico.pop();
    if (!acao) return;
    acao();
    definirModo('');
    atualizarControles();
    avisar('Última edição desfeita.');
  });
  el('pagina').addEventListener('click', () => {
    const anteriores = capturados;
    historico.push(() => definirCapturas(anteriores));
    definirCapturas([]);
    atualizarControles();
    avisar('O PDF inclui a página inteira.');
  });

  async function converterImagem(img) {
    try {
      await img.decode();
      const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const tela = document.createElement('canvas');
      tela.width = Math.max(1, Math.round(img.naturalWidth * escala));
      tela.height = Math.max(1, Math.round(img.naturalHeight * escala));
      const ctx = tela.getContext('2d', { alpha: false });
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, tela.width, tela.height);
      ctx.drawImage(img, 0, 0, tela.width, tela.height);
      const jpeg = await new Promise(resolve => tela.toBlob(resolve, 'image/jpeg', 0.88));
      if (jpeg) return { bytes: new Uint8Array(await jpeg.arrayBuffer()), largura: tela.width, altura: tela.height };
    } catch (_) {}
    return null;
  }

  async function materialParaPdf() {
    const inclusos = capturados.length ? capturados.slice().sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1) : [previa];
    const imagens = new Map();
    for (const no of inclusos) {
      const dentro = no.localName === 'img' ? [no] : no.querySelectorAll('img');
      for (const img of dentro) imagens.set(img, await converterImagem(img));
    }
    const material = [];
    const limites = new Set(blocos);
    const numeros = new Map();
    let atual = { trechos: [], destinos: [] };

    function iniciar(tipo) {
      if (!atual.tipo) atual.tipo = tipo;
    }

    function fechar(forcar) {
      if (atual.imagem || atual.trechos.some(trecho => trecho.texto.trim()) || (forcar && atual.destinos.length)) {
        material.push(atual);
        atual = { trechos: [], destinos: [] };
      } else {
        delete atual.tipo;
        atual.trechos = [];
      }
    }

    function prefixoDaLista(item) {
      const lista = item.parentElement;
      if (lista?.localName !== 'ol') return '•';
      if (!numeros.has(item)) {
        const filhos = Array.from(lista.children).filter(no => no.localName === 'li');
        const passo = lista.reversed ? -1 : 1;
        let numero = lista.hasAttribute('start') ? lista.start : lista.reversed ? filhos.length : 1;
        for (const filho of filhos) {
          if (filho.hasAttribute('value')) numero = filho.value;
          numeros.set(filho, numero);
          numero += passo;
        }
      }
      return numeros.get(item) + '.';
    }

    function percorrer(no, tipo, estilo) {
      if (no.nodeType === Node.TEXT_NODE) {
        const texto = tipo === 'pre' ? no.data : no.data.replace(/[\t\n\r\f ]+/g, ' ');
        if (texto) {
          iniciar(tipo);
          atual.trechos.push({ texto, ...estilo });
        }
        return;
      }
      if (no.nodeType !== Node.ELEMENT_NODE) return;
      const tag = no.localName;
      const quebra = limites.has(tag) || tag === 'img';
      if (quebra) fechar(false);
      if (/^(h[1-6]|p|li|pre|blockquote|td|th)$/.test(tag)) {
        if (!(tipo === 'li' || tipo === 'td' || tipo === 'th' || tipo === 'blockquote') || tag !== 'p') tipo = tag;
      }
      if (no.dataset.apDestino) atual.destinos.push(no.dataset.apDestino);
      if (no.hasAttribute('data-ap-seta')) atual.seta = true;
      if (tag === 'li') atual.prefixo = prefixoDaLista(no);
      if (tag === 'a') estilo = { ...estilo, link: no.dataset.apLink };
      if (tag === 'b' || tag === 'strong') estilo = { ...estilo, negrito: true };
      if (tag === 'em' || tag === 'i') estilo = { ...estilo, italico: true };
      if (tag === 'mark') estilo = { ...estilo, marcado: true };
      if (tag === 'br') {
        iniciar(tipo);
        atual.trechos.push({ texto: '\n', ...estilo });
      } else if (tag === 'img') {
        const imagem = imagens.get(no);
        if (imagem) {
          atual.tipo = 'img';
          atual.imagem = imagem;
          atual.link = estilo.link;
        } else if (no.alt) {
          iniciar(tipo);
          atual.trechos.push({ texto: no.alt });
        }
      } else {
        for (const filho of no.childNodes) percorrer(filho, tipo, estilo);
      }
      if (quebra) fechar(false);
    }

    for (const no of inclusos) {
      const link = no.parentElement?.closest('a[data-ap-link]')?.dataset.apLink;
      percorrer(no, 'p', { link });
    }
    fechar(true);
    const destinos = new Set(material.flatMap(bloco => bloco.destinos));
    const base = baseAtual();
    for (const bloco of material) {
      for (const trecho of [bloco, ...bloco.trechos]) {
        if (trecho.link?.startsWith('#') && !destinos.has(trecho.link.slice(1))) {
          trecho.link = base ? new URL('#' + encodeURIComponent(trecho.link.slice(1)), base).href : '';
        }
      }
    }
    if (!material.some(bloco => bloco.trechos.length || bloco.imagem)) throw new Error('A seleção não contém material para exportar.');
    return material;
  }

  el('exportar').addEventListener('click', async () => {
    if (lendo || gerando || !rascunho) return;
    if (origem.value.trim() && !baseAtual()) {
      avisar('Informe um endereço válido que comece com https:// ou http://.', true);
      origem.closest('details').open = true;
      origem.focus();
      return;
    }
    gerando = true;
    definirModo('');
    atualizarControles();
    avisar('Preparando o PDF…');
    try {
      const blocos = await materialParaPdf();
      const bytes = window.CT_APOSTILAS_PDF.gerar({ titulo, blocos });
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = nomePdf;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      avisar('PDF gerado. Abra o arquivo no Freenotes.');
    } catch (erro) {
      avisar(erro.message || 'Não foi possível gerar o PDF.', true);
    } finally {
      gerando = false;
      atualizarControles();
    }
  });
})();
