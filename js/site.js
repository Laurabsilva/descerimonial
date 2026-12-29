// Site público: carrega textos, serviços, galeria, depoimentos e parceiros do banco
import { listar, textos, esc, svgIcone } from './db.js';
import * as CONFIG from './config.js';
const { WHATSAPP, INSTAGRAM } = CONFIG;
const LINK_AVALIACAO = CONFIG.LINK_AVALIACAO || ''; // opcional: link da página de avaliações

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const PREVIA = new URLSearchParams(location.search).has('previa') && window.parent !== window;

// ---------- Contato ----------
const fone = WHATSAPP.replace(/^55(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
$$('.js-zap').forEach((a) => {
  a.href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Olá! Vim pelo site e quero fazer um orçamento.')}`;
  a.target = '_blank'; a.rel = 'noopener';
});
$$('.js-fone').forEach((el) => { el.textContent = fone; });
$$('.js-insta').forEach((a) => { a.href = `https://instagram.com/${INSTAGRAM}`; a.textContent = '@' + INSTAGRAM; a.target = '_blank'; a.rel = 'noopener'; });
$('#ano').textContent = new Date().getFullYear();

// Menu do celular
const menuBotao = $('.menu-botao');
menuBotao.addEventListener('click', () => {
  const aberto = $('#menu').classList.toggle('aberto');
  menuBotao.setAttribute('aria-expanded', aberto);
});
$$('#menu a').forEach((a) => a.addEventListener('click', () => $('#menu').classList.remove('aberto')));

// ---------- Textos e imagens editáveis ----------
function aplicarTexto(chave, valor) {
  $$(`[data-text="${chave}"]`).forEach((el) => { el.textContent = valor; });
}
const TAMANHO_FOTO = { pequena: '240px', media: '340px', grande: '460px' };
function aplicarImagem(chave, url) {
  $$(`[data-img="${chave}"]`).forEach((el) => {
    if (!url) return;
    el.innerHTML = `<img src="${esc(url)}" alt="" style="width:100%;height:100%;object-fit:${el.dataset.fit || 'cover'}">`;
    aplicarAjuste(chave, el.dataset.ajuste);
  });
}
// Forma do quadro onde a imagem fica: proporção e cantos
const FORMAS = {
  redonda: ['1 / 1', '50%'], quadrada: ['1 / 1', '14px'], retrato: ['4 / 5', '20px'], paisagem: ['16 / 9', '20px'],
  '1 / 1': ['1 / 1', ''], '4 / 5': ['4 / 5', ''], '16 / 9': ['16 / 9', '']
};
function aplicarLargura(el, largura) {
  el.style.width = largura;
  el.style.flex = largura ? `0 1 ${largura}` : '';
  el.style.maxWidth = largura ? '100%' : '';
}
// Ajuste da foto: tamanho, formato, zoom e ponto de foco. Guardado como JSON em "<chave>.ajuste"
function aplicarAjuste(chave, json) {
  let a = {};
  try { a = typeof json === 'string' ? JSON.parse(json || '{}') : (json || {}); } catch { a = {}; }
  $$(`[data-img="${chave}"]`).forEach((el) => {
    el.dataset.ajuste = JSON.stringify(a);
    const largura = a.w ? a.w + 'px' : (TAMANHO_FOTO[a.tam] || '');
    aplicarLargura(el, largura);
    const forma = FORMAS[a.formato];
    el.style.aspectRatio = forma ? forma[0] : '';
    el.style.borderRadius = forma ? forma[1] : '';
    const img = el.querySelector('img');
    if (img) {
      img.style.objectPosition = `${a.x ?? 50}% ${a.y ?? 50}%`;
      img.style.transformOrigin = `${a.x ?? 50}% ${a.y ?? 50}%`; // o zoom acompanha o ponto escolhido
      img.style.transform = a.zoom && a.zoom !== 100 ? `scale(${a.zoom / 100})` : '';
    }
  });
}
const t = await textos();
Object.entries(t).forEach(([k, v]) => {
  if (k.endsWith('.ajuste')) return;
  if (k.endsWith('.photo')) aplicarImagem(k, v); else if (v) aplicarTexto(k, v);
});
function reaplicarAjustes() {
  Object.entries(t).forEach(([k, v]) => { if (k.endsWith('.ajuste')) aplicarAjuste(k.slice(0, -7), v); });
}
Object.entries(t).forEach(([k, v]) => {
  if (k.endsWith('.ajuste')) aplicarAjuste(k.slice(0, -7), v);
});

// ---------- Serviços ----------
const PADRAO_SERVICOS = [
  { icon: 'coroa', title: 'Festa de 15 anos', description: 'Entrada da debutante, homenagens, valsa e cronograma do começo ao fim.' },
  { icon: 'aliancas', title: 'Casamentos', description: 'Cerimônia, cortejo, recepção e apoio aos noivos e às famílias.' },
  { icon: 'bolo', title: 'Aniversários', description: 'Festas de todas as idades, com logística e coordenação das atrações.' },
  { icon: 'tacas', title: 'Confraternizações', description: 'Encontros de empresas, turmas e amigos, organizados sem estresse.' },
  { icon: 'coracao', title: 'Celebrações em família', description: 'Batizados, bodas, chás e outros momentos especiais da sua família.' }
];
let servicos = await listar('services', 'sort');
if (!servicos.length) servicos = PADRAO_SERVICOS;
$('#lista-servicos').innerHTML = servicos.map((s) => `
  <div class="servico"><span class="servico__icone">${svgIcone(s.icon)}</span>
  <div><h3>${esc(s.title)}</h3><p>${esc(s.description)}</p></div></div>`).join('') + `
  <a class="servico servico--mais js-zap" href="https://wa.me/${WHATSAPP}" target="_blank" rel="noopener"><span class="servico__icone">${svgIcone('mais')}</span>
  <div><h3>Seu evento não está aqui?</h3><p>Fala com a gente no WhatsApp que a gente monta junto.</p></div></a>`;

// ---------- Galeria de eventos ----------
const [eventos, midias, opinioes] = await Promise.all([
  listar('events', 'created_at', false), listar('media', 'sort'), listar('opinions', 'created_at', false)
]);
let filtroAtual = 'Todos';

function desenharFiltros() {
  const tipos = ['Todos', ...new Set(eventos.map((e) => e.type))];
  $('#filtros').innerHTML = tipos.length > 2 ? tipos.map((tp) =>
    `<button class="filtro" type="button" aria-pressed="${tp === filtroAtual}" data-tipo="${esc(tp)}">${esc(tp)}</button>`).join('') : '';
}
function desenharEventos() {
  const lista = eventos.filter((e) => filtroAtual === 'Todos' || e.type === filtroAtual);
  if (!lista.length) { $('#eventos').innerHTML = '<p class="vazio">Em breve, fotos dos nossos eventos por aqui.</p>'; return; }
  $('#eventos').innerHTML = lista.map((e) => {
    const capa = e.cover_url || midias.find((m) => m.event_id === e.id && m.kind === 'foto')?.url;
    const ajuste = midias.find((m) => m.url === capa);
    return `<button class="evento" type="button" data-evento="${e.id}" aria-label="Abrir álbum: ${esc(e.name)}">
      <span class="evento__capa" data-img="evento.${e.id}.capa" data-nome="Capa: ${esc(e.name)}">${capa ? `<img src="${esc(capa)}" alt="" loading="lazy"${ajuste ? ` style="${estiloMidia(ajuste)}"` : ''}>` : ''}<span class="evento__selo">Ver álbum</span></span>
      <span class="evento__tipo">${esc(e.type)}</span><span class="evento__nome">${esc(e.name)}</span></button>`;
  }).join('');
  reaplicarAjustes();
}
$('#filtros').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-tipo]'); if (!b) return;
  filtroAtual = b.dataset.tipo; desenharFiltros(); desenharEventos();
});
desenharFiltros(); desenharEventos();

// ---------- Álbum ----------
const janela = $('#janela-album');
let midiasAbertas = [];
const ROTULO_CONTRATANTE = { '15 anos': 'A debutante', 'Casamento': 'Os noivos' };

function estiloMidia(m) {
  return `object-position:${m.pos_x}% ${m.pos_y}%;transform:scale(${(m.zoom || 100) / 100})`;
}
function abrirAlbum(id) {
  const e = eventos.find((x) => x.id === id); if (!e) return;
  midiasAbertas = midias.filter((m) => m.event_id === id);
  $('#album-info').textContent = [e.type, e.date_label, e.place].filter(Boolean).join(' · ');
  $('#album-nome').textContent = e.name;
  $('#album-desc').textContent = e.description;
  $('#album-midias').innerHTML = midiasAbertas.length ? midiasAbertas.map((m, i) => `
    <button class="midia midia--${m.size}" type="button" data-midia="${i}" aria-label="${m.kind === 'video' ? 'Assistir vídeo' : 'Ver foto'} ${i + 1}">
      ${m.kind === 'video'
        ? `<video src="${esc(m.url)}#t=0.5" muted preload="metadata" style="${estiloMidia(m)}"></video><span class="midia__play"><svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span>`
        : `<img src="${esc(m.url)}" alt="" loading="lazy" style="${estiloMidia(m)}">`}
    </button>`).join('') : '<p class="vazio">As fotos deste evento chegam em breve.</p>';

  const ops = opinioes.filter((o) => o.event_id === id);
  const principais = ops.filter((o) => o.role === 'contratante');
  const convidados = ops.filter((o) => o.role === 'convidado');
  const rotulo = ROTULO_CONTRATANTE[e.type] || 'Quem contratou';
  $('#album-opinioes').innerHTML = ops.length ? `
    <p style="margin:0 0 12px;font-weight:700;color:var(--roxo-escuro)">O que disseram da festa</p>
    <div style="display:flex;flex-direction:column;gap:14px">
      ${principais.map((o) => `<div class="opiniao-principal"><span class="rotulo">${rotulo}</span><p>${esc(o.text)}</p><b style="font-size:13px;color:#E7D3EE">${esc(o.author)}</b></div>`).join('')}
      ${convidados.length ? `<div class="opinioes">${convidados.map((o) => `<div class="opiniao"><span class="rotulo">Convidado</span><p>${esc(o.text)}</p><b style="font-size:13px;color:var(--roxo)">${esc(o.author)}</b></div>`).join('')}</div>` : ''}
    </div>` : '';
  janela.classList.add('aberta');
  document.body.style.overflow = 'hidden';
  $('.fechar', janela).focus();
}
function fecharAlbum() { janela.classList.remove('aberta'); document.body.style.overflow = ''; }
$('#eventos').addEventListener('click', (ev) => { const b = ev.target.closest('[data-evento]'); if (b) abrirAlbum(Number(b.dataset.evento)); });
janela.addEventListener('click', (ev) => { if (ev.target === janela || ev.target.closest('[data-fechar]')) fecharAlbum(); });

// ---------- Tela cheia ----------
const tc = $('#tela-cheia');
let atual = 0;
function mostrar(i) {
  atual = (i + midiasAbertas.length) % midiasAbertas.length;
  const m = midiasAbertas[atual];
  $('#tc-conteudo').innerHTML = m.kind === 'video'
    ? `<video src="${esc(m.url)}" controls autoplay playsinline></video>`
    : `<img src="${esc(m.url)}" alt="Foto ${atual + 1} de ${midiasAbertas.length}">`;
  tc.classList.add('aberta');
}
function fecharTela() { tc.classList.remove('aberta'); $('#tc-conteudo').innerHTML = ''; }
$('#album-midias').addEventListener('click', (ev) => { const b = ev.target.closest('[data-midia]'); if (b) mostrar(Number(b.dataset.midia)); });
$('#tc-anterior').addEventListener('click', () => mostrar(atual - 1));
$('#tc-proxima').addEventListener('click', () => mostrar(atual + 1));
$('#tc-fechar').addEventListener('click', fecharTela);
tc.addEventListener('click', (ev) => { if (ev.target === tc) fecharTela(); });
document.addEventListener('keydown', (ev) => {
  if (tc.classList.contains('aberta')) {
    if (ev.key === 'Escape') fecharTela();
    if (ev.key === 'ArrowLeft') mostrar(atual - 1);
    if (ev.key === 'ArrowRight') mostrar(atual + 1);
  } else if (janela.classList.contains('aberta') && ev.key === 'Escape') fecharAlbum();
});
// Arrastar para o lado no celular
let toqueX = null;
tc.addEventListener('touchstart', (ev) => { toqueX = ev.touches[0].clientX; }, { passive: true });
tc.addEventListener('touchend', (ev) => {
  if (toqueX === null) return;
  const dx = ev.changedTouches[0].clientX - toqueX;
  if (Math.abs(dx) > 50) mostrar(atual + (dx < 0 ? 1 : -1));
  toqueX = null;
});

// ---------- Depoimentos em faixa ----------
const nomeEvento = (id) => eventos.find((e) => e.id === id)?.type || '';
const destaques = opinioes.filter((o) => o.stars >= 4);
if (destaques.length) {
  const cartoes = destaques.map((o) => `<div class="depo"><p class="estrelas" aria-label="${o.stars} estrelas">${'★'.repeat(o.stars)}</p>
    <p class="depo__texto">${esc(o.text)}</p><div class="depo__pessoa">${o.photo_url ? `<img src="${esc(o.photo_url)}" alt="" loading="lazy">` : `<span class="depo__inicial" aria-hidden="true">${esc(o.author.charAt(0))}</span>`}<p class="depo__autor">${esc(o.author)}${nomeEvento(o.event_id) ? ' · ' + esc(nomeEvento(o.event_id)) : ''}</p></div></div>`).join('');
  const trilho = cartoes.repeat(Math.max(1, Math.ceil(6 / destaques.length))); // faixa sempre cheia
  $('#faixa').innerHTML = trilho + trilho; // duplicado para girar sem emenda
} else {
  // Ainda sem depoimentos cadastrados: a seção continua aparecendo, com um convite
  $('.faixa').outerHTML = `<div class="container" style="display:flex;justify-content:center">
    <div class="depo" style="width:100%;max-width:560px;margin:0;align-items:center;text-align:center">
      <p class="estrelas" aria-hidden="true">★★★★★</p>
      <p class="depo__texto">Em breve, as palavras das famílias que confiaram na gente vão aparecer aqui.</p>
      ${LINK_AVALIACAO ? `<a class="btn" href="${esc(LINK_AVALIACAO)}" target="_blank" rel="noopener">Já fez festa com a gente? Avalie</a>` : ''}
    </div></div>`;
}
$('#depoimentos').hidden = false;

// ---------- Parceiros ----------
const parceiros = await listar('partners', 'sort');
if (parceiros.length) {
  $('#lista-parceiros').innerHTML = parceiros.map((p) => `<div class="parceiro">
    <span class="parceiro__logo" data-img="parceiro.${p.id}.photo" data-fit="contain" data-nome="Logo: ${esc(p.name)}">${p.logo_url ? `<img src="${esc(p.logo_url)}" alt="">` : esc(p.name.charAt(0))}</span>
    <div><h3>${esc(p.name)}</h3>${p.description ? `<p>${esc(p.description)}</p>` : ''}
    ${p.instagram ? `<p><a href="https://instagram.com/${esc(p.instagram.replace('@', ''))}" target="_blank" rel="noopener">@${esc(p.instagram.replace('@', ''))}</a></p>` : ''}</div></div>`).join('');
  reaplicarAjustes();
} else {
  $('#lista-parceiros').outerHTML = '<p class="vazio">Em breve, nossos parceiros por aqui.</p>';
}
$('#parceiros').hidden = false;

// ---------- Modo edição (quando o site abre dentro do editor do admin) ----------
if (PREVIA) {
  document.body.classList.add('modo-edicao');
  $('#depoimentos').hidden = false; $('#parceiros').hidden = false;

  // Moldura em volta da foto selecionada:
  //  - arrastar a foto com o mouse = mover a imagem dentro do quadro (aparece uma grade para ajudar)
  //  - puxar um cantinho = aumentar ou diminuir a imagem
  //  - rodinha do mouse = zoom
  const moldura = document.createElement('div');
  moldura.className = 'moldura'; moldura.hidden = true;
  moldura.innerHTML = '<span class="moldura__grade" aria-hidden="true"></span>'
    + ['nw', 'ne', 'sw', 'se'].map((c) => `<span class="alca alca--${c}" data-canto="${c}" title="Puxe para aumentar ou diminuir"></span>`).join('')
    + '<span class="moldura__tam"></span>';
  document.body.append(moldura);
  let alvo = null;
  const lerA = () => { try { return JSON.parse(alvo?.dataset.ajuste || '{}'); } catch { return {}; } };
  const limitar = (v, min, max) => Math.max(min, Math.min(max, v));
  function posicionar() {
    if (!alvo || !alvo.isConnected) { moldura.hidden = true; return; }
    const r = alvo.getBoundingClientRect(); // o quadro onde a foto aparece
    Object.assign(moldura.style, { left: r.left + scrollX + 'px', top: r.top + scrollY + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: getComputedStyle(alvo).borderRadius });
    const temImg = !!alvo.querySelector('img');
    moldura.classList.toggle('moldura--sem-img', !temImg);
    moldura.querySelector('.moldura__tam').textContent = temImg ? `Imagem ${lerA().zoom || 100}% · arraste para mover` : 'Sem imagem';
    moldura.querySelectorAll('.alca').forEach((x) => { x.hidden = !temImg; });
  }
  function mostrarMoldura(el) { alvo = el; moldura.hidden = !el; posicionar(); }
  addEventListener('scroll', posicionar, { passive: true });
  addEventListener('resize', posicionar);
  new ResizeObserver(posicionar).observe(document.body);
  const avisarEditor = (mudanca) => window.parent.postMessage({ tipo: 'ajustar', chave: alvo.dataset.img, valor: mudanca }, location.origin);

  moldura.addEventListener('pointerdown', (ev) => {
    if (!alvo || !alvo.querySelector('img')) return;
    ev.preventDefault(); ev.stopPropagation();
    const pega = ev.target.closest('[data-canto]') || moldura;
    pega.setPointerCapture(ev.pointerId);
    const a0 = lerA(), z0 = a0.zoom || 100, x0 = a0.x ?? 50, y0 = a0.y ?? 50;
    const r = alvo.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const d0 = Math.max(10, Math.hypot(ev.clientX - cx, ev.clientY - cy));
    const px = ev.clientX, py = ev.clientY;
    const canto = pega !== moldura;
    let mudanca = {};
    moldura.classList.add(canto ? 'moldura--zoom' : 'moldura--arrastando');
    pega.onpointermove = (e) => {
      if (canto) {
        // a distância até o centro diz o quanto aumentou ou diminuiu
        const z = Math.round(limitar(z0 * Math.hypot(e.clientX - cx, e.clientY - cy) / d0, 20, 300));
        mudanca = { zoom: z };
      } else {
        // arrastar para a direita mostra mais o lado esquerdo da foto, e vice-versa
        const fator = 100 / Math.max(0.35, z0 / 100);
        mudanca = {
          x: Math.round(limitar(x0 - ((e.clientX - px) / r.width) * fator, 0, 100)),
          y: Math.round(limitar(y0 - ((e.clientY - py) / r.height) * fator, 0, 100))
        };
      }
      aplicarAjuste(alvo.dataset.img, { ...a0, ...mudanca });
      posicionar();
    };
    pega.onpointerup = pega.onpointercancel = () => {
      pega.onpointermove = pega.onpointerup = pega.onpointercancel = null;
      moldura.classList.remove('moldura--zoom', 'moldura--arrastando');
      if (Object.keys(mudanca).length) avisarEditor(mudanca);
    };
  });

  // Rodinha do mouse em cima da foto = zoom
  let esperaRoda;
  moldura.addEventListener('wheel', (ev) => {
    if (!alvo || !alvo.querySelector('img')) return;
    ev.preventDefault();
    const a = lerA();
    const z = Math.round(limitar((a.zoom || 100) + (ev.deltaY < 0 ? 5 : -5), 20, 300));
    aplicarAjuste(alvo.dataset.img, { ...a, zoom: z });
    posicionar();
    clearTimeout(esperaRoda);
    esperaRoda = setTimeout(() => avisarEditor({ zoom: z }), 250);
  }, { passive: false });

  document.addEventListener('click', (ev) => {
    if (ev.target.closest('.moldura')) return;
    const el = ev.target.closest('[data-text], [data-img]');
    if (ev.target.closest('a')) ev.preventDefault();
    if (!el) return;
    ev.preventDefault();
    if (el.dataset.img) ev.stopPropagation(); // não abre o álbum ao clicar na capa
    $$('.selecionado').forEach((x) => x.classList.remove('selecionado'));
    el.classList.add('selecionado');
    mostrarMoldura(el.dataset.img ? el : null);
    window.parent.postMessage({ tipo: 'selecionar', chave: el.dataset.text || el.dataset.img, imagem: !!el.dataset.img }, location.origin);
  }, true);

  window.addEventListener('message', (ev) => {
    if (ev.origin !== location.origin) return;
    const { tipo, chave, valor } = ev.data || {};
    if (tipo === 'texto') aplicarTexto(chave, valor);
    if (tipo === 'imagem') aplicarImagem(chave, valor);
    if (tipo === 'ajuste') aplicarAjuste(chave, valor);
    if (tipo === 'rolar' || tipo === 'mostrar') {
      const el = $(`[data-text="${chave}"], [data-img="${chave}"]`);
      if (!(tipo === 'mostrar' && el === alvo)) el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (tipo === 'mostrar' && el?.dataset.img) {
        $$('.selecionado').forEach((x) => x.classList.remove('selecionado'));
        el.classList.add('selecionado'); mostrarMoldura(el);
      }
    }
    requestAnimationFrame(posicionar);
  });

  // Envia ao editor a lista de tudo que pode ser editado, com o texto atual
  const campos = $$('[data-text]').map((el) => ({ chave: el.dataset.text, valor: el.textContent, secao: el.closest('section')?.id || 'inicio' }));
  const fotos = $$('[data-img]').map((el) => ({
    chave: el.dataset.img, nome: el.dataset.nome || '',
    valor: t[el.dataset.img] || el.querySelector('img')?.getAttribute('src') || '',
    ajuste: t[el.dataset.img + '.ajuste'] || '{}',
    largura: Math.round(el.getBoundingClientRect().width),
    fit: el.dataset.fit || 'cover',
    secao: el.closest('section')?.id || 'inicio'
  }));
  window.parent.postMessage({ tipo: 'pronto', campos, fotos }, location.origin);
}
