// Editor do site com prévia ao vivo (o site real aberto num iframe em "modo edição")
import { db, esc } from './db.js';
import { exigirLogin, aviso, enviarArquivo } from './admin-comum.js';

const $ = (s, el = document) => el.querySelector(s);
await exigirLogin();

const frame = $('#site');
const enviar = (msg) => frame.contentWindow.postMessage(msg, location.origin);

const SECOES = {
  inicio: 'Topo', 'quem-somos': 'Quem somos', servicos: 'Serviços', 'como-funciona': 'Como funciona',
  pacotes: 'Pacotes', galeria: 'Galeria', depoimentos: 'Depoimentos', parceiros: 'Parceiros', contato: 'Contato'
};
const NOMES = {
  'hero.kicker': 'Frase pequena acima do título', 'hero.title': 'Título principal', 'hero.text': 'Texto', 'hero.button': 'Texto do botão',
  'about.title': 'Título', 'about.text': 'Nossa história', 'about.photo': 'Foto de Leila e Elaine',
  'topo.logo': 'Logo do menu (lá em cima)', 'hero.photo': 'Imagem redonda do topo',
  'diff.title': 'Diferencial: título', 'diff.text': 'Diferencial: texto',
  'contact.title': 'Título', 'contact.text': 'Texto'
};
const NOMES_FOTOS = {}, LARGURAS = {}, FOTOS = new Set();
const nomeCampo = (k) => NOMES_FOTOS[k] || NOMES[k] || (/\.title$/.test(k) ? 'Título' : /\.t$/.test(k) ? `Passo ${k.match(/\d/)?.[0]}: título` : /\.d$/.test(k) ? `Passo ${k.match(/\d/)?.[0]}: texto` : /\.text$/.test(k) ? 'Texto' : k);

let original = {};   // como está publicado
let atual = {};      // como está no editor

function atualizarStatus() {
  const mudou = Object.keys(atual).filter((k) => atual[k] !== original[k]);
  $('#status').textContent = mudou.length ? `${mudou.length} alteração(ões) não publicada(s)` : 'Tudo publicado';
  $('#publicar').disabled = !mudou.length;
  $('#desfazer').disabled = !mudou.length;
  return mudou;
}

window.addEventListener('message', async (ev) => {
  if (ev.origin !== location.origin || ev.source !== frame.contentWindow) return;
  const { tipo } = ev.data || {};

  if (tipo === 'pronto') {
    // Monta o painel com todos os campos do site, agrupados por parte
    const { campos, fotos } = ev.data;
    const todos = [...fotos.map((f) => ({ ...f, foto: true })), ...campos];
    todos.forEach((c) => { if (!(c.chave in original)) original[c.chave] = c.valor; if (!(c.chave in atual)) atual[c.chave] = c.valor; });
    fotos.forEach((f) => { FOTOS.add(f.chave); if (f.nome) NOMES_FOTOS[f.chave] = f.nome; LARGURAS[f.chave] = f.largura; });
    fotos.forEach((f) => { const k = f.chave + '.ajuste'; if (!(k in original)) original[k] = f.ajuste; if (!(k in atual)) atual[k] = f.ajuste; });
    const grupos = {};
    todos.forEach((c) => { (grupos[c.secao] ||= []).push(c); });
    $('#campos').innerHTML = Object.entries(grupos).map(([secao, lista]) => `
      <fieldset style="border:1px solid var(--lilas-2);border-radius:16px;padding:16px;margin:0;display:flex;flex-direction:column;gap:12px">
        <legend style="padding:0 6px;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--roxo-medio)">${esc(SECOES[secao] || secao)}</legend>
        ${lista.map((c) => c.foto ? painelFoto(c.chave) : `
          <label class="campo" data-campo="${esc(c.chave)}">${esc(nomeCampo(c.chave))}
            <textarea data-chave="${esc(c.chave)}" rows="${c.valor.length > 90 ? 4 : 2}">${esc(atual[c.chave])}</textarea>
          </label>`).join('')}
      </fieldset>`).join('');
    // reaplica alterações ainda não publicadas (quando a prévia recarrega)
    Object.keys(atual).forEach((k) => { if (atual[k] !== original[k]) enviar({ tipo: FOTOS.has(k) ? 'imagem' : k.endsWith('.ajuste') ? 'ajuste' : 'texto', chave: k.replace(/\.ajuste$/, ''), valor: atual[k] }); });
    atualizarStatus();
  }

  if (tipo === 'largura') {
    mudarAjuste(ev.data.chave, { w: ev.data.valor, tam: '' });
    redesenharFoto(ev.data.chave);
    return;
  }

  if (tipo === 'selecionar') {
    const campo = document.querySelector(`[data-campo="${CSS.escape(ev.data.chave)}"]`);
    if (!campo) return;
    campo.scrollIntoView({ behavior: 'smooth', block: 'center' });
    (campo.querySelector('textarea') || campo.querySelector('button, label.btn'))?.focus({ preventScroll: true });
    campo.animate([{ background: '#F4ECF7' }, { background: 'transparent' }], { duration: 1200 });
  }
});

// Digitando → prévia muda na hora
$('#campos').addEventListener('input', (ev) => {
  const t = ev.target.closest('[data-chave]'); if (!t) return;
  atual[t.dataset.chave] = t.value;
  enviar({ tipo: 'texto', chave: t.dataset.chave, valor: t.value });
  atualizarStatus();
});
// Clicou num campo do painel → a prévia rola até ele
$('#campos').addEventListener('focusin', (ev) => {
  const t = ev.target.closest('[data-chave]'); if (t) { enviar({ tipo: 'rolar', chave: t.dataset.chave }); return; }
  const f = ev.target.closest('[data-largura], [data-zoom]');
  if (f) enviar({ tipo: 'mostrar', chave: f.dataset.largura || f.dataset.zoom });
});
// Trocar foto
$('#campos').addEventListener('change', async (ev) => {
  const inp = ev.target.closest('[data-foto]'); if (!inp?.files[0]) return;
  aviso('Enviando foto…');
  try {
    const up = await enviarArquivo(inp.files[0], inp.dataset.foto.split('.')[0] === 'parceiro' ? 'parceiros' : 'site');
    atual[inp.dataset.foto] = up.url;
    enviar({ tipo: 'imagem', chave: inp.dataset.foto, valor: up.url });
    enviar({ tipo: 'ajuste', chave: inp.dataset.foto, valor: atual[inp.dataset.foto + '.ajuste'] });
    enviar({ tipo: 'rolar', chave: inp.dataset.foto });
    redesenharFoto(inp.dataset.foto);
    atualizarStatus(); aviso('Foto pronta na prévia. Publique para valer no site.');
  } catch (erro) { aviso(erro.message); }
});

// ---------- Ajustar fotos do site: tamanho, formato, zoom e ponto de foco ----------
const FORMATOS = { '': 'Original', '4 / 5': 'Retrato', '1 / 1': 'Quadrada', '16 / 9': 'Paisagem' };
const lerAjuste = (chave) => { try { return JSON.parse(atual[chave + '.ajuste'] || '{}'); } catch { return {}; } };
function painelFoto(chave) {
  const a = lerAjuste(chave), url = atual[chave];
  const caminho = url && !/^https?:/.test(url) ? '../' + url : url;
  return `<div class="campo" data-campo="${esc(chave)}" style="gap:10px">${esc(nomeCampo(chave))}
    <div class="recorte" data-recorte="${esc(chave)}" style="aspect-ratio:${a.formato || '4 / 3'};max-width:260px" title="Clique na parte mais importante da foto">
      ${caminho ? `<img src="${esc(caminho)}" alt="" style="object-position:${a.x ?? 50}% ${a.y ?? 50}%;transform:scale(${(a.zoom || 100) / 100})">` : '<span class="dica" style="display:flex;height:100%;align-items:center;justify-content:center">Sem foto</span>'}
      <span class="recorte__ponto" style="left:${a.x ?? 50}%;top:${a.y ?? 50}%"></span>
    </div>
    <span class="dica" style="font-weight:400">Clique na foto acima no ponto que deve ficar sempre à vista (um rosto, por exemplo).</span>
    <label style="display:flex;flex-direction:column;gap:6px;font-size:12px">Tamanho: <b data-largura-txt="${esc(chave)}">${a.w || LARGURAS[chave] || ''} px</b>
      <input type="range" min="32" max="900" step="2" value="${a.w || LARGURAS[chave] || 300}" data-largura="${esc(chave)}" style="accent-color:var(--roxo)"></label>
    <span class="dica" style="font-weight:400">Ou puxe os cantinhos da imagem lá na prévia 👈</span>
    <span style="font-size:12px">Formato</span>
    <div class="pilulas">${Object.entries(FORMATOS).map(([k, v]) => `<button type="button" class="pilula" data-ajuste="${esc(chave)}" data-campo-ajuste="formato" data-valor="${k}" aria-pressed="${(a.formato || '') === k}">${v}</button>`).join('')}</div>
    <label style="display:flex;flex-direction:column;gap:6px;font-size:12px">Zoom
      <input type="range" min="100" max="250" step="5" value="${a.zoom || 100}" data-zoom="${esc(chave)}" style="accent-color:var(--roxo)"></label>
    <div class="acoes">
      <label class="btn btn--pequeno btn--claro">Trocar foto<input type="file" accept="image/*" class="sr" data-foto="${esc(chave)}"></label>
      <button type="button" class="btn btn--pequeno btn--claro" data-resetar="${esc(chave)}">Voltar ao normal</button>
    </div>
  </div>`;
}
function redesenharFoto(chave) {
  const velho = document.querySelector(`[data-campo="${CSS.escape(chave)}"]`);
  if (velho) velho.outerHTML = painelFoto(chave);
}
function mudarAjuste(chave, mudanca) {
  const a = { ...lerAjuste(chave), ...mudanca };
  Object.keys(a).forEach((k) => { if (a[k] === '' || a[k] === undefined) delete a[k]; });
  atual[chave + '.ajuste'] = JSON.stringify(a);
  enviar({ tipo: 'ajuste', chave, valor: atual[chave + '.ajuste'] });
  atualizarStatus();
}
$('#campos').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-ajuste]');
  if (b) { mudarAjuste(b.dataset.ajuste, { [b.dataset.campoAjuste]: b.dataset.valor }); redesenharFoto(b.dataset.ajuste); enviar({ tipo: 'mostrar', chave: b.dataset.ajuste }); return; }
  const r = ev.target.closest('[data-recorte]');
  if (r) {
    const box = r.getBoundingClientRect();
    mudarAjuste(r.dataset.recorte, { x: Math.round(((ev.clientX - box.left) / box.width) * 100), y: Math.round(((ev.clientY - box.top) / box.height) * 100) });
    redesenharFoto(r.dataset.recorte); enviar({ tipo: 'mostrar', chave: r.dataset.recorte }); return;
  }
  const z = ev.target.closest('[data-resetar]');
  if (z) { atual[z.dataset.resetar + '.ajuste'] = '{}'; enviar({ tipo: 'ajuste', chave: z.dataset.resetar, valor: '{}' }); atualizarStatus(); redesenharFoto(z.dataset.resetar); }
});
$('#campos').addEventListener('input', (ev) => {
  const l = ev.target.closest('[data-largura]');
  if (l) {
    mudarAjuste(l.dataset.largura, { w: Number(l.value), tam: '' });
    document.querySelector(`[data-largura-txt="${CSS.escape(l.dataset.largura)}"]`).textContent = l.value + ' px';
    return;
  }
  const z = ev.target.closest('[data-zoom]'); if (!z) return;
  mudarAjuste(z.dataset.zoom, { zoom: Number(z.value) });
  const img = z.closest('.campo').querySelector('.recorte img');
  if (img) img.style.transform = `scale(${z.value / 100})`;
});

// Publicar
$('#publicar').addEventListener('click', async () => {
  const mudou = atualizarStatus();
  // Logos de parceiros e capas de álbuns ficam nas tabelas deles; o resto em site_texts
  const especiais = mudou.filter((k) => /^(parceiro|evento)\.\d+\.(photo|capa)$/.test(k));
  for (const k of especiais) {
    const [tipo, id] = k.split('.');
    const r = tipo === 'parceiro'
      ? await db.from('partners').update({ logo_url: atual[k] }).eq('id', id)
      : await db.from('events').update({ cover_url: atual[k] }).eq('id', id);
    if (r.error) { aviso('Erro ao publicar: ' + r.error.message); return; }
  }
  const linhas = mudou.filter((k) => !especiais.includes(k)).map((k) => ({ key: k, value: atual[k], updated_at: new Date().toISOString() }));
  const { error } = linhas.length ? await db.from('site_texts').upsert(linhas) : {};
  if (error) { aviso('Erro ao publicar: ' + error.message); return; }
  mudou.forEach((k) => { original[k] = atual[k]; });
  atualizarStatus(); aviso('Publicado! O site já está atualizado.');
});
// Desfazer tudo que não foi publicado
$('#desfazer').addEventListener('click', () => {
  if (!confirm('Desfazer todas as alterações não publicadas?')) return;
  atual = { ...original };
  document.querySelectorAll('[data-chave]').forEach((t) => { t.value = atual[t.dataset.chave]; });
  frame.contentWindow.location.reload();
  atualizarStatus();
});
// Computador / celular
document.querySelector('.ed-alternar').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-tela]'); if (!b) return;
  document.querySelectorAll('[data-tela]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  $('#previa').classList.toggle('celular', b.dataset.tela === 'celular');
});
// Avisa se tentar sair sem publicar
window.addEventListener('beforeunload', (ev) => { if (atualizarStatus().length) ev.preventDefault(); });

// Só carrega o site depois que o editor está pronto para "ouvir" a prévia
frame.src = '../index.html?previa=1';
