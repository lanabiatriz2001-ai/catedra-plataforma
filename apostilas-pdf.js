/* Apostilas em PDF A3, geradas no aparelho. O texto e as marcações saem
   como objetos PDF e as imagens incorporadas via JPEG. */
(function(){
  'use strict';

  const LARGURA = 297 * 72 / 25.4;
  const ALTURA = 420 * 72 / 25.4;
  const MARGEM = 58;
  const TOPO = ALTURA - MARGEM;
  const LARGURA_TEXTO = LARGURA - 2 * MARGEM;

  const ESTILOS = {
    h1: { tamanho: 28, entrelinhas: 35, antes: 15, depois: 12, titulo: true },
    h2: { tamanho: 21, entrelinhas: 28, antes: 14, depois: 8, titulo: true },
    h3: { tamanho: 17.5, entrelinhas: 23, antes: 12, depois: 6, titulo: true },
    h4: { tamanho: 15.5, entrelinhas: 20, antes: 9, depois: 5, titulo: true },
    h5: { tamanho: 14, entrelinhas: 19, antes: 8, depois: 5, titulo: true },
    h6: { tamanho: 13.5, entrelinhas: 18, antes: 7, depois: 5, titulo: true },
    p: { tamanho: 13.5, entrelinhas: 20, depois: 9 },
    li: { tamanho: 13.5, entrelinhas: 20, depois: 3, recuo: 18 },
    pre: { tamanho: 11.5, entrelinhas: 16, antes: 6, depois: 9, recuo: 12, mono: true },
    blockquote: { tamanho: 13.5, entrelinhas: 21, antes: 6, depois: 9, recuo: 18, italico: true },
    th: { tamanho: 12, entrelinhas: 17, antes: 5, depois: 4, recuo: 12, negrito: true },
    td: { tamanho: 12, entrelinhas: 17, depois: 4, recuo: 12 }
  };

  const FONTES = [
    'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
    'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'
  ];

  // Larguras das fontes padrão PDF, em milésimos de em, na ordem WinAnsi (32 a 255).
  // As variantes oblíquas mantêm as mesmas larguras; Courier é monoespaçada.
  const LARGURAS_NORMAL = [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 350,
    556, 350, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
    350, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 350, 500, 667,
    278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
    400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
    667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
    722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
    556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500
  ];

  const LARGURAS_NEGRITO = [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
    611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 350,
    556, 350, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 350, 611, 350,
    350, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 350, 500, 667,
    278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333,
    400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611,
    722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
    722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
    556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278,
    611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556
  ];

  const EXTRAS = '€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ';
  const LATIM = new Map(Array.from(EXTRAS, (letra, i) => [letra, 128 + i]).filter(([letra]) => letra !== '\u0000'));
  const EQUIVALENTES = { '−': '-', '→': '->', '←': '<-', '↔': '<->', '≤': '<=', '≥': '>=', '≠': '!=', '∕': '/' };
  const UTF8 = new TextEncoder();
  const HEX = '0123456789ABCDEF';

  function textoLatino(texto){
    let saida = '';
    for (const letra of texto.normalize('NFC')) {
      const codigo = letra.charCodeAt(0);
      if ((codigo >= 32 && codigo <= 126) || (codigo >= 160 && codigo <= 255)) saida += letra;
      else if (LATIM.has(letra)) saida += String.fromCharCode(LATIM.get(letra));
      else saida += EQUIVALENTES[letra] || '?';
    }
    return saida;
  }

  function hexa(codigo){
    return HEX[codigo >> 4] + HEX[codigo & 15];
  }

  function textoHex(texto){
    let saida = '';
    for (let i = 0; i < texto.length; i++) saida += hexa(texto.charCodeAt(i));
    return '<' + saida + '>';
  }

  function unicodeHex(texto){
    let saida = 'FEFF';
    for (let i = 0; i < texto.length; i++) {
      const codigo = texto.charCodeAt(i);
      saida += hexa(codigo >> 8) + hexa(codigo & 255);
    }
    return '<' + saida + '>';
  }

  function larguraTrecho(texto, fonte, tamanho){
    if (fonte >= 4) return texto.length * tamanho * 0.6;
    const tabela = fonte % 2 ? LARGURAS_NEGRITO : LARGURAS_NORMAL;
    let largura = 0;
    for (let i = 0; i < texto.length; i++) largura += tabela[texto.charCodeAt(i) - 32];
    return largura * tamanho / 1000;
  }

  function linkPermitido(link){
    if (typeof link !== 'string' || !link) return '';
    if (link.startsWith('#')) return link.length > 1 ? link : '';
    try {
      const url = new URL(link);
      return ['https:', 'http:', 'mailto:'].includes(url.protocol) ? url.href : '';
    } catch (_) {
      return '';
    }
  }

  function trechosDaLinha(bloco, estilo, limite){
    const trechos = bloco.prefixo ? [{ texto: bloco.prefixo + ' ' }, ...bloco.trechos] : bloco.trechos;
    const linhas = [];
    let linha = [];
    let largura = 0;
    let palavra = [];
    let espaco = null;

    function fecharLinha(){
      linhas.push(linha);
      linha = [];
      largura = 0;
    }

    function acrescentar(trecho){
      const anterior = linha[linha.length - 1];
      if (anterior && anterior.fonte === trecho.fonte && anterior.link === trecho.link && anterior.marcado === trecho.marcado) {
        anterior.texto += trecho.texto;
        anterior.largura += trecho.largura;
      } else {
        linha.push({ ...trecho });
      }
      largura += trecho.largura;
    }

    function fecharPalavra(){
      if (!palavra.length) return;
      const larguraPalavra = palavra.reduce((total, trecho) => total + trecho.largura, 0);
      const larguraEspaco = espaco && linha.length ? espaco.largura : 0;
      if (linha.length && largura + larguraEspaco + larguraPalavra > limite) fecharLinha();
      if (espaco && linha.length) acrescentar(espaco);
      espaco = null;
      if (larguraPalavra <= limite) {
        palavra.forEach(acrescentar);
      } else {
        // Uma URL ou sequência sem espaços ainda precisa caber no papel.
        for (const trecho of palavra) {
          for (const letra of trecho.texto) {
            const larguraLetra = larguraTrecho(letra, trecho.fonte, estilo.tamanho);
            if (largura + larguraLetra > limite && linha.length) fecharLinha();
            acrescentar({ ...trecho, texto: letra, largura: larguraLetra });
          }
        }
      }
      palavra = [];
    }

    for (const trecho of trechos) {
      const negrito = trecho.negrito || estilo.titulo || estilo.negrito;
      const italico = trecho.italico || estilo.italico;
      const fonte = (estilo.mono ? 4 : 0) + (negrito ? 1 : 0) + (italico ? 2 : 0);
      const normalizado = String(trecho.texto || '').replace(/\r\n?/g, '\n');
      const texto = estilo.mono ? normalizado.replace(/\t/g, '    ') : normalizado;
      const link = linkPermitido(trecho.link);
      for (const parte of texto.match(/\n|[ \t\f]+|[^\n \t\f]+/g) || []) {
        if (parte === '\n') {
          fecharPalavra();
          fecharLinha();
          espaco = null;
          continue;
        }
        const branco = /^[ \t\f]/.test(parte);
        const textoPdf = branco ? (estilo.mono ? ' '.repeat(parte.length) : ' ') : textoLatino(parte);
        const item = { texto: textoPdf, largura: larguraTrecho(textoPdf, fonte, estilo.tamanho), fonte, link, marcado: !!trecho.marcado };
        if (branco && !estilo.mono) {
          fecharPalavra();
          espaco = item;
        } else {
          palavra.push(item);
          if (branco) fecharPalavra();
        }
      }
    }
    fecharPalavra();
    if (linha.length) fecharLinha();
    return linhas;
  }

  function paginar(blocos){
    const paginas = [[]];
    const destinos = new Map();
    let pagina = paginas[0];
    let y = TOPO;

    function abrirPaginaSeNecessario(altura){
      if (y - altura < MARGEM && pagina.length) {
        pagina = [];
        paginas.push(pagina);
        y = TOPO;
      }
    }

    function guardarDestinos(bloco){
      const ids = (bloco.destinos || []).concat(bloco.id || []);
      for (const id of ids) {
        if (id && !destinos.has(id)) destinos.set(id, { pagina: paginas.length - 1, y: Math.min(ALTURA, y + 8) });
      }
    }

    for (const bloco of blocos) {
      if (bloco.tipo === 'img') {
        const imagem = bloco.imagem;
        if (!imagem || !Number.isInteger(imagem.largura) || !Number.isInteger(imagem.altura) ||
            imagem.largura < 1 || imagem.altura < 1 || !imagem.bytes ||
            imagem.bytes[0] !== 255 || imagem.bytes[1] !== 216) {
          guardarDestinos(bloco);
          continue;
        }
        const escala = Math.min(0.75, LARGURA_TEXTO / imagem.largura, (TOPO - MARGEM - 12) / imagem.altura);
        const largura = imagem.largura * escala;
        const altura = imagem.altura * escala;
        abrirPaginaSeNecessario(altura + 12);
        guardarDestinos(bloco);
        pagina.push({ imagem, largura, altura, x: MARGEM, y: y - altura, seta: bloco.seta, link: linkPermitido(bloco.link) });
        y -= altura + 12;
        continue;
      }

      const estilo = Object.prototype.hasOwnProperty.call(ESTILOS, bloco.tipo) ? ESTILOS[bloco.tipo] : ESTILOS.p;
      const recuo = estilo.recuo || 0;
      const linhas = trechosDaLinha(bloco, estilo, LARGURA_TEXTO - recuo);
      if (!linhas.length) {
        guardarDestinos(bloco);
        continue;
      }
      const respiro = pagina.length ? (estilo.antes || 0) : 0;
      const manterJunto = estilo.titulo || linhas.length > 1 ? estilo.entrelinhas : 0;
      abrirPaginaSeNecessario(respiro + estilo.entrelinhas + manterJunto);
      if (pagina.length) y -= respiro;
      guardarDestinos(bloco);
      linhas.forEach((linha, i) => {
        abrirPaginaSeNecessario(estilo.entrelinhas);
        pagina.push({
          linha, tamanho: estilo.tamanho, x: MARGEM + recuo, y: y - estilo.tamanho,
          seta: i === 0 && bloco.seta
        });
        y -= estilo.entrelinhas;
      });
      y -= estilo.depois;
    }
    return { paginas, destinos };
  }

  const ponto = (n) => String(Number(n.toFixed(4)));
  const pontos = (...ns) => ns.map(ponto).join(' ');

  function textoNaPagina(texto, fonte, tamanho, x, y, cor){
    return 'BT /F' + fonte + ' ' + ponto(tamanho) + ' Tf ' + cor + ' rg 1 0 0 1 ' + pontos(x, y) +
      ' Tm ' + textoHex(texto) + ' Tj ET\n';
  }

  function setaNaPagina(x, y){
    const ponta = x - 7;
    return '0.43 0.17 0.23 RG 1.65 w 1 J 1 j ' + pontos(ponta - 20, y) + ' m ' + pontos(ponta, y) + ' l ' +
      pontos(ponta - 5, y + 4) + ' m ' + pontos(ponta, y) + ' l ' + pontos(ponta - 5, y - 4) + ' l S\n';
  }

  function destinoDe(link, destinos){
    const chave = link.slice(1);
    if (destinos.has(chave)) return destinos.get(chave);
    try { return destinos.get(decodeURIComponent(chave)); }
    catch (_) { return null; }
  }

  function renderizarPagina(itens, destinos, imagemId, paginaN, total){
    const comandos = [];
    const anotacoes = [];
    const imagens = new Set();
    const ativa = (link) => link && (!link.startsWith('#') || destinoDe(link, destinos));

    for (const item of itens) {
      if (item.imagem) {
        const id = imagemId(item.imagem);
        imagens.add(id);
        if (item.seta) comandos.push(setaNaPagina(item.x, item.y + item.altura - 9));
        comandos.push('q ' + pontos(item.largura, 0, 0, item.altura, item.x, item.y) + ' cm /Im' + id + ' Do Q\n');
        if (ativa(item.link)) {
          anotacoes.push({ link: item.link, retangulo: pontos(item.x, item.y, item.x + item.largura, item.y + item.altura) });
        }
        continue;
      }

      let x = item.x;
      const y = item.y;
      const tamanho = item.tamanho;
      if (item.seta) comandos.push(setaNaPagina(x, y + tamanho * 0.29));
      let inicioLink = x;
      let linkEmCurso = '';
      const fimLink = () => {
        if (linkEmCurso) anotacoes.push({ link: linkEmCurso, retangulo: pontos(inicioLink, y - tamanho * 0.21, x, y + tamanho * 0.91) });
      };
      for (const trecho of item.linha) {
        const link = ativa(trecho.link) ? trecho.link : '';
        if (link !== linkEmCurso) {
          fimLink();
          inicioLink = x;
          linkEmCurso = link;
        }
        if (trecho.marcado) {
          comandos.push('1 0.91 0.55 rg ' + pontos(x, y - tamanho * 0.22, trecho.largura, tamanho * 1.11) + ' re f\n');
        }
        comandos.push(textoNaPagina(trecho.texto, trecho.fonte, tamanho, x, y, link ? '0.04 0.34 0.34' : '0.10 0.09 0.08'));
        if (link) {
          comandos.push('0.04 0.34 0.34 RG 0.6 w ' + pontos(x, y - 2.5) + ' m ' + pontos(x + trecho.largura, y - 2.5) + ' l S\n');
        }
        x += trecho.largura;
      }
      fimLink();
    }
    if (total > 1) {
      const rodape = paginaN + ' / ' + total;
      comandos.push(textoNaPagina(rodape, 0, 10, LARGURA - MARGEM - larguraTrecho(rodape, 0, 10), 27, '0.36 0.33 0.29'));
    }
    return { comandos: comandos.join(''), anotacoes, imagens };
  }

  function documentoPdf(){
    const partes = [];
    const offsets = [0];
    let bytes = 0;
    let objetos = 0;

    function escrever(parte){
      const dados = typeof parte === 'string' ? UTF8.encode(parte) : parte;
      partes.push(dados);
      bytes += dados.length;
    }

    function reservar(){
      objetos++;
      return objetos;
    }

    function objeto(id, dicionario, stream){
      offsets[id] = bytes;
      escrever(id + ' 0 obj\n');
      escrever(dicionario);
      if (stream) {
        escrever('\nstream\n');
        escrever(stream);
        escrever('\nendstream');
      }
      escrever('\nendobj\n');
    }

    escrever('%PDF-1.4\n');
    escrever(new Uint8Array([37, 226, 227, 207, 211, 10]));

    function finalizar(raiz, info){
      const inicio = bytes;
      let indice = 'xref\n0 ' + (objetos + 1) + '\n0000000000 65535 f \n';
      for (let n = 1; n <= objetos; n++) indice += String(offsets[n]).padStart(10, '0') + ' 00000 n \n';
      escrever(indice + 'trailer\n<< /Size ' + (objetos + 1) + ' /Root ' + raiz + ' 0 R /Info ' + info +
        ' 0 R >>\nstartxref\n' + inicio + '\n%%EOF\n');
      const arquivo = new Uint8Array(bytes);
      let posicao = 0;
      for (const parte of partes) {
        arquivo.set(parte, posicao);
        posicao += parte.length;
      }
      return arquivo;
    }

    return { reservar, objeto, finalizar };
  }

  function gerar({ titulo, blocos }){
    const { paginas, destinos } = paginar(blocos);
    const pdf = documentoPdf();
    const catalogo = pdf.reservar();
    const arvore = pdf.reservar();
    const info = pdf.reservar();
    const refs = (ids) => ids.map((id) => id + ' 0 R').join(' ');
    const paginasIds = paginas.map(() => pdf.reservar());
    const fontes = FONTES.map((nome, i) => {
      const id = pdf.reservar();
      pdf.objeto(id, '<< /Type /Font /Subtype /Type1 /BaseFont /' + nome + ' /Encoding /WinAnsiEncoding >>');
      return '/F' + i + ' ' + id + ' 0 R';
    }).join(' ');
    const imagensIds = new Map();

    function imagemId(imagem){
      if (imagensIds.has(imagem.bytes)) return imagensIds.get(imagem.bytes);
      const id = pdf.reservar();
      pdf.objeto(id, '<< /Type /XObject /Subtype /Image /Width ' + imagem.largura + ' /Height ' + imagem.altura +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + imagem.bytes.length + ' >>', imagem.bytes);
      imagensIds.set(imagem.bytes, id);
      return id;
    }

    pdf.objeto(catalogo, '<< /Type /Catalog /Lang (pt-BR) /Pages ' + arvore + ' 0 R >>');
    pdf.objeto(arvore, '<< /Type /Pages /Kids [' + refs(paginasIds) + '] /Count ' + paginas.length + ' >>');
    pdf.objeto(info, '<< /Title ' + unicodeHex(String(titulo || 'Apostila')) + ' /Creator ' + unicodeHex('Cátedra') + ' >>');

    paginas.forEach((itens, i) => {
      const { comandos, anotacoes, imagens } = renderizarPagina(itens, destinos, imagemId, i + 1, paginas.length);
      const conteudo = UTF8.encode(comandos);
      const conteudoId = pdf.reservar();
      pdf.objeto(conteudoId, '<< /Length ' + conteudo.length + ' >>', conteudo);
      const linksIds = anotacoes.map(({ link, retangulo }) => {
        const id = pdf.reservar();
        let acao;
        if (link.startsWith('#')) {
          const alvo = destinoDe(link, destinos);
          acao = '/Dest [' + paginasIds[alvo.pagina] + ' 0 R /XYZ null ' + ponto(alvo.y) + ' null]';
        } else {
          let uri = '';
          for (const codigo of UTF8.encode(link)) uri += hexa(codigo);
          acao = '/A << /S /URI /URI <' + uri + '> >>';
        }
        pdf.objeto(id, '<< /Type /Annot /Subtype /Link /Rect [' + retangulo + '] /Border [0 0 0] ' + acao + ' >>');
        return id;
      });
      const xobjects = Array.from(imagens, (id) => '/Im' + id + ' ' + id + ' 0 R').join(' ');
      pdf.objeto(paginasIds[i], '<< /Type /Page /Parent ' + arvore + ' 0 R /MediaBox [0 0 ' + pontos(LARGURA, ALTURA) +
        '] /Resources << /Font << ' + fontes + ' >> /XObject << ' + xobjects + ' >> >> /Contents ' + conteudoId +
        ' 0 R /Annots [' + refs(linksIds) + '] >>');
    });

    return pdf.finalizar(catalogo, info);
  }

  window.CT_APOSTILAS_PDF = { gerar };
})();
