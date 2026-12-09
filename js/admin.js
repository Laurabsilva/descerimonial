// Painel admin: álbuns (fotos e vídeos), opiniões, serviços e parceiros
import { db, listar, esc, svgIcone, NOMES_ICONES } from './db.js';
import { exigirLogin, sair, aviso, enviarArquivo, apagarArquivo } from './admin-comum.js';

const $ = (s, el = document) => el.querySelector(s);
const usuaria = await exigirLogin();
$('#quem').textContent = usuaria.email;
$('#sair').addEventListener('click', sair);

// ---------- Abas ----------
function mostrarAba() {
  const aba = (location.hash || '#albuns').slice(1);
  document.querySelectorAll('[data-aba]').forEach((s) => { s.hidden = s.dataset.aba !== aba; });
  document.querySelectorAll('.adm__menu a[href^="#"]').forEach((a) => {
    if (a.getAttribute('href') === '#' + aba) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange', mostrarAba);
mostrarAba();

// Mostra o erro do banco de um jeito simples
function ok(resposta, msg) {
  if (resposta.error) { aviso('Erro: ' + resposta.error.message); console.error(resposta.error); return false; }
  if (msg) aviso(msg);
  return true;
}
const dadosForm = (form) => Object.fromEntries(new FormData(form));

// ---------- Dados ----------
let eventos = [], servicos = [], midias = [], eventoAberto = null;

async function carregarEventos() {
  [eventos, servicos] = await Promise.all([listar('events', 'created_at', false), listar('services', 'sort')]);
  const tipos = [...new Set([...servicos.map((s) => tipoDoServico(s.title)), 'Outro'])];
  $('#tipos-evento').innerHTML = tipos.map((t) => `<option>${esc(t)}</option>`).join('');
  $('#eventos-opiniao').innerHTML = eventos.map((e) => `<option value="${e.id}">${esc(e.name)}</option>`).join('') || '<option value="">Crie um álbum primeiro</option>';
  $('#lista-eventos').innerHTML = eventos.length ? eventos.map((e) => `
    <div class="item">
      <div class="item__info"><b>${esc(e.name)}</b><span>${esc([e.type, e.date_label].filter(Boolean).join(' · '))}${e.visible ? '' : ' · escondido do site'}</span></div>
      <button class="btn btn--pequeno" type="button" data-abrir="${e.id}">Abrir álbum</button>
    </div>`).join('') : '<p class="dica">Nenhum álbum ainda. Crie o primeiro acima.</p>';
}
// "Festa de 15 anos" → "15 anos", "Casamentos" → "Casamento"
function tipoDoServico(titulo) {
  const t = titulo.replace(/^Festa de /i, '');
  if (/^\d/.test(t)) return t;
  return t.replace(/^(\S+?)ões(?=\s|$)/, '$1ão').replace(/^(\S+?)s(?=\s|$)/, '$1');
}

$('#form-evento').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const r = await db.from('events').insert(dadosForm(ev.target)).select().single();
  if (!ok(r, 'Álbum criado! Agora envie as fotos.')) return;
  ev.target.reset();
  await carregarEventos();
  abrirAlbum(r.data.id);
});
$('#lista-eventos').addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-abrir]'); if (b) abrirAlbum(Number(b.dataset.abrir));
});

// ---------- Álbum aberto ----------
async function abrirAlbum(id) {
  eventoAberto = eventos.find((e) => e.id === id);
  if (!eventoAberto) return;
  const r = await db.from('media').select('*').eq('event_id', id).order('sort');
  midias = r.data || [];
  desenharAlbum();
  $('#album-aberto').scrollIntoView({ behavior: 'smooth' });
}

function desenharAlbum() {
  const e = eventoAberto, box = $('#album-aberto');
  box.hidden = false;
  const fotos = midias.filter((m) => m.kind === 'foto').length;
  box.innerHTML = `
    <div class="acoes" style="justify-content:space-between">
      <h2>Álbum: ${esc(e.name)} · ${fotos} foto(s), ${midias.length - fotos} vídeo(s)</h2>
      <button class="btn btn--pequeno btn--claro" type="button" id="fechar-album">Fechar</button>
    </div>
    <form id="form-editar-evento" class="lista" style="gap:14px">
      <div class="linha">
        <label class="campo">Nome<input name="name" value="${esc(e.name)}" required></label>
        <label class="campo">Tipo<input name="type" value="${esc(e.type)}" required></label>
      </div>
      <div class="linha">
        <label class="campo">Data<input name="date_label" value="${esc(e.date_label)}"></label>
        <label class="campo">Local<input name="place" value="${esc(e.place)}"></label>
      </div>
      <label class="campo">Frase sobre a festa<textarea name="description">${esc(e.description)}</textarea></label>
      <label style="display:flex;gap:10px;align-items:center;font-size:14px"><input type="checkbox" name="visible" ${e.visible ? 'checked' : ''} style="width:20px;height:20px">Mostrar na galeria do site</label>
      <div class="acoes"><button class="btn btn--pequeno" type="submit">Salvar dados</button>
      <button class="btn btn--pequeno btn--perigo" type="button" id="apagar-evento">Apagar álbum</button></div>
    </form>
    <label class="soltar" id="soltar">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#5B2D63" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>
      <b style="color:var(--roxo-escuro)">Arraste fotos e vídeos aqui</b>
      <span class="dica">ou toque para escolher do celular · fotos são reduzidas automaticamente · vídeos até 50 MB</span>
      <input type="file" id="arquivos" accept="image/*,video/mp4,video/quicktime,video/webm" multiple class="sr">
    </label>
    <p class="dica" id="progresso" aria-live="polite"></p>
    <div class="grade">${midias.map((m, i) => `
      <div class="item-midia">
        <div class="item-midia__img">${m.kind === 'video' ? `<video src="${esc(m.url)}#t=0.5" muted preload="metadata"></video>` : `<img src="${esc(m.url)}" alt="" loading="lazy">`}
          <span class="item-midia__tag">${m.kind === 'video' ? 'Vídeo' : 'Foto'}${e.cover_url === m.url ? ' · Capa' : ''}</span></div>
        <div class="acoes" style="justify-content:space-between">
          <button class="pilula" type="button" data-editar="${i}" style="min-height:36px;padding:6px 12px">Editar</button>
          <span style="display:flex;gap:4px">
            <button class="pilula" type="button" data-mover="${i}" data-dir="-1" aria-label="Mover para trás" style="min-height:36px;padding:6px 10px">‹</button>
            <button class="pilula" type="button" data-mover="${i}" data-dir="1" aria-label="Mover para frente" style="min-height:36px;padding:6px 10px">›</button>
          </span>
        </div>
      </div>`).join('')}</div>`;

  $('#fechar-album').onclick = () => { box.hidden = true; eventoAberto = null; };
  $('#form-editar-evento').onsubmit = async (ev) => {
    ev.preventDefault();
    const d = dadosForm(ev.target); d.visible = !!d.visible;
    const r = await db.from('events').update(d).eq('id', e.id);
    if (ok(r, 'Dados salvos!')) { Object.assign(e, d); await carregarEventos(); }
  };
  $('#apagar-evento').onclick = async () => {
    if (!confirm(`Apagar o álbum "${e.name}" com todas as fotos, vídeos e opiniões? Não dá para desfazer.`)) return;
    for (const m of midias) await apagarArquivo(m.path);
    if (ok(await db.from('events').delete().eq('id', e.id), 'Álbum apagado.')) { box.hidden = true; await carregarEventos(); }
  };
  const zona = $('#soltar');
  zona.ondragover = (ev) => { ev.preventDefault(); zona.classList.add('sobre'); };
  zona.ondragleave = () => zona.classList.remove('sobre');
  zona.ondrop = (ev) => { ev.preventDefault(); zona.classList.remove('sobre'); enviarVarios(ev.dataTransfer.files); };
  $('#arquivos').onchange = (ev) => enviarVarios(ev.target.files);
  box.querySelectorAll('[data-editar]').forEach((b) => { b.onclick = () => editarMidia(Number(b.dataset.editar)); });
  box.querySelectorAll('[data-mover]').forEach((b) => { b.onclick = () => mover(Number(b.dataset.mover), Number(b.dataset.dir)); });
}

async function enviarVarios(lista) {
  const arquivos = [...lista].filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
  const e = eventoAberto;
  let feitos = 0;
  for (const arq of arquivos) {
    $('#progresso').textContent = `Enviando ${feitos + 1} de ${arquivos.length}…`;
    try {
      const up = await enviarArquivo(arq, `eventos/${e.id}`);
      const r = await db.from('media').insert({ event_id: e.id, kind: up.kind, url: up.url, path: up.path, sort: midias.length + feitos }).select().single();
      if (ok(r)) midias.push(r.data);
      if (!e.cover_url && up.kind === 'foto') {
        await db.from('events').update({ cover_url: up.url }).eq('id', e.id);
        e.cover_url = up.url;
      }
    } catch (erro) { aviso(erro.message); }
    feitos++;
  }
  aviso(`${feitos} arquivo(s) enviado(s)!`);
  desenharAlbum();
}

async function mover(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= midias.length) return;
  [midias[i], midias[j]] = [midias[j], midias[i]];
  await Promise.all(midias.map((m, k) => db.from('media').update({ sort: k }).eq('id', m.id)));
  desenharAlbum();
}

// ---------- Editar uma foto ----------
const dlg = $('#dlg-foto');
const TAMANHOS = { pequena: 'Pequena', media: 'Média', grande: 'Grande', destaque: 'Destaque' };
let mEd = null, rascunho = null;

function desenharEditor() {
  const zoom = rascunho.zoom / 100;
  const el = mEd.kind === 'video' ? `<video src="${esc(mEd.url)}" muted autoplay loop playsinline></video>` : `<img src="${esc(mEd.url)}" alt="">`;
  const recorte = $('#recorte');
  recorte.querySelector('img, video')?.remove();
  recorte.insertAdjacentHTML('afterbegin', el);
  const midia = recorte.querySelector('img, video');
  midia.style.objectPosition = `${rascunho.pos_x}% ${rascunho.pos_y}%`;
  midia.style.transform = `scale(${zoom})`;
  $('#ponto').style.left = rascunho.pos_x + '%';
  $('#ponto').style.top = rascunho.pos_y + '%';
  $('#zoom').value = rascunho.zoom;
  $('#tamanhos').innerHTML = Object.entries(TAMANHOS).map(([k, v]) => `<button class="pilula" type="button" data-tam="${k}" aria-pressed="${rascunho.size === k}">${v}</button>`).join('');
  $('#usar-capa').hidden = mEd.kind === 'video';
}
function editarMidia(i) {
  mEd = midias[i];
  rascunho = { size: mEd.size, zoom: mEd.zoom, pos_x: mEd.pos_x, pos_y: mEd.pos_y };
  $('#dlg-titulo').textContent = mEd.kind === 'video' ? 'Editar vídeo' : 'Editar foto';
  desenharEditor();
  dlg.showModal();
}
$('#recorte').addEventListener('click', (ev) => {
  const r = ev.currentTarget.getBoundingClientRect();
  rascunho.pos_x = Math.round(((ev.clientX - r.left) / r.width) * 100);
  rascunho.pos_y = Math.round(((ev.clientY - r.top) / r.height) * 100);
  desenharEditor();
});
$('#zoom').addEventListener('input', (ev) => { rascunho.zoom = Number(ev.target.value); desenharEditor(); });
$('#tamanhos').addEventListener('click', (ev) => { const b = ev.target.closest('[data-tam]'); if (b) { rascunho.size = b.dataset.tam; desenharEditor(); } });
$('#usar-capa').addEventListener('click', async () => {
  if (ok(await db.from('events').update({ cover_url: mEd.url }).eq('id', eventoAberto.id), 'Capa trocada!')) {
    eventoAberto.cover_url = mEd.url; dlg.close(); desenharAlbum();
  }
});
$('#remover-midia').addEventListener('click', async () => {
  if (!confirm('Remover este arquivo do álbum?')) return;
  await apagarArquivo(mEd.path);
  if (ok(await db.from('media').delete().eq('id', mEd.id), 'Removido.')) {
    if (eventoAberto.cover_url === mEd.url) { await db.from('events').update({ cover_url: null }).eq('id', eventoAberto.id); eventoAberto.cover_url = null; }
    midias = midias.filter((m) => m !== mEd); dlg.close(); desenharAlbum();
  }
});
dlg.addEventListener('close', async () => {
  if (dlg.returnValue !== 'salvar' || !mEd) return;
  if (ok(await db.from('media').update(rascunho).eq('id', mEd.id), 'Foto atualizada!')) { Object.assign(mEd, rascunho); desenharAlbum(); }
});

// ---------- Opiniões ----------
async function carregarOpinioes() {
  const ops = await listar('opinions', 'created_at', false);
  const nome = (id) => eventos.find((e) => e.id === id)?.name || 'sem evento';
  $('#lista-opinioes').innerHTML = ops.length ? ops.map((o) => `
    <div class="item"><div class="item__info"><b>${esc(o.author)} · ${o.role === 'contratante' ? 'Contratante' : 'Convidado'} · ${'★'.repeat(o.stars)}</b>
    <span>${esc(nome(o.event_id))} — “${esc(o.text.slice(0, 140))}${o.text.length > 140 ? '…' : ''}”</span></div>
    <button class="btn btn--pequeno btn--perigo" type="button" data-apagar-op="${o.id}">Remover</button></div>`).join('') : '<p class="dica">Nenhuma opinião ainda.</p>';
}
$('#form-opiniao').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const d = dadosForm(ev.target); d.event_id = Number(d.event_id) || null; d.stars = Number(d.stars);
  if (ok(await db.from('opinions').insert(d), 'Opinião salva!')) { ev.target.reset(); carregarOpinioes(); }
});
$('#lista-opinioes').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-apagar-op]'); if (!b || !confirm('Remover esta opinião?')) return;
  if (ok(await db.from('opinions').delete().eq('id', b.dataset.apagarOp), 'Removida.')) carregarOpinioes();
});

// ---------- Serviços ----------
async function carregarServicos() {
  servicos = await listar('services', 'sort');
  $('#lista-servicos').innerHTML = servicos.map((s) => `
    <form class="item" data-servico="${s.id}">
      <span class="servico__icone" style="width:52px;height:52px">${svgIcone(s.icon, 26)}</span>
      <div class="item__info lista" style="gap:8px">
        <div class="linha">
          <label class="campo">Nome<input name="title" value="${esc(s.title)}" required></label>
          <label class="campo" style="flex:0 1 160px">Símbolo<select name="icon">${Object.entries(NOMES_ICONES).map(([k, v]) => `<option value="${k}" ${k === s.icon ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="campo" style="flex:0 1 90px">Ordem<input name="sort" type="number" value="${s.sort}"></label>
        </div>
        <label class="campo">Descrição<input name="description" value="${esc(s.description)}"></label>
      </div>
      <div class="acoes"><button class="btn btn--pequeno" type="submit">Salvar</button><button class="btn btn--pequeno btn--perigo" type="button" data-apagar-serv="${s.id}">Remover</button></div>
    </form>`).join('') || '<p class="dica">Nenhum evento na lista.</p>';
}
$('#lista-servicos').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const d = dadosForm(ev.target); d.sort = Number(d.sort) || 0;
  if (ok(await db.from('services').update(d).eq('id', ev.target.dataset.servico), 'Salvo!')) carregarServicos();
});
$('#lista-servicos').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-apagar-serv]'); if (!b || !confirm('Remover este evento da lista?')) return;
  if (ok(await db.from('services').delete().eq('id', b.dataset.apagarServ), 'Removido.')) carregarServicos();
});
$('#novo-servico').addEventListener('click', async () => {
  if (ok(await db.from('services').insert({ title: 'Novo evento', icon: 'coracao', description: '', sort: servicos.length + 1 }), 'Criado! Edite o nome e a descrição.')) carregarServicos();
});

// ---------- Parceiros ----------
let parceiros = [];
async function carregarParceiros() {
  parceiros = await listar('partners', 'sort');
  $('#lista-parceiros').innerHTML = parceiros.map((p) => `
    <form class="item" data-parceiro="${p.id}">
      <label class="parceiro__logo" style="cursor:pointer" title="Trocar logo">${p.logo_url ? `<img src="${esc(p.logo_url)}" alt="">` : esc(p.name.charAt(0))}
        <input type="file" accept="image/*" class="sr" data-logo="${p.id}" aria-label="Trocar logo de ${esc(p.name)}"></label>
      <div class="item__info lista" style="gap:8px">
        <div class="linha">
          <label class="campo">Nome<input name="name" value="${esc(p.name)}" required></label>
          <label class="campo">Instagram<input name="instagram" value="${esc(p.instagram)}" placeholder="sem @"></label>
          <label class="campo" style="flex:0 1 90px">Ordem<input name="sort" type="number" value="${p.sort}"></label>
        </div>
        <label class="campo">O que faz<input name="description" value="${esc(p.description)}"></label>
      </div>
      <div class="acoes"><button class="btn btn--pequeno" type="submit">Salvar</button><button class="btn btn--pequeno btn--perigo" type="button" data-apagar-parc="${p.id}">Remover</button></div>
    </form>`).join('') || '<p class="dica">Nenhum parceiro ainda.</p>';
}
$('#lista-parceiros').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const d = dadosForm(ev.target); d.sort = Number(d.sort) || 0; d.instagram = d.instagram.replace('@', '');
  if (ok(await db.from('partners').update(d).eq('id', ev.target.dataset.parceiro), 'Salvo!')) carregarParceiros();
});
$('#lista-parceiros').addEventListener('change', async (ev) => {
  const inp = ev.target.closest('[data-logo]'); if (!inp?.files[0]) return;
  try {
    const up = await enviarArquivo(inp.files[0], 'parceiros');
    if (ok(await db.from('partners').update({ logo_url: up.url }).eq('id', inp.dataset.logo), 'Logo trocada!')) carregarParceiros();
  } catch (erro) { aviso(erro.message); }
});
$('#lista-parceiros').addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-apagar-parc]'); if (!b || !confirm('Remover este parceiro?')) return;
  if (ok(await db.from('partners').delete().eq('id', b.dataset.apagarParc), 'Removido.')) carregarParceiros();
});
$('#novo-parceiro').addEventListener('click', async () => {
  if (ok(await db.from('partners').insert({ name: 'Novo parceiro', sort: parceiros.length + 1 }), 'Criado! Preencha os dados.')) carregarParceiros();
});

// ---------- Início ----------
await carregarEventos();
await Promise.all([carregarOpinioes(), carregarServicos(), carregarParceiros()]);
