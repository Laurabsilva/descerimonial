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
  'diff.title': 'Diferencial: título', 'diff.text': 'Diferencial: texto',
  'contact.title': 'Título', 'contact.text': 'Texto'
};
const nomeCampo = (k) => NOMES[k] || (/\.title$/.test(k) ? 'Título' : /\.t$/.test(k) ? `Passo ${k.match(/\d/)?.[0]}: título` : /\.d$/.test(k) ? `Passo ${k.match(/\d/)?.[0]}: texto` : /\.text$/.test(k) ? 'Texto' : k);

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
    const grupos = {};
    todos.forEach((c) => { (grupos[c.secao] ||= []).push(c); });
    $('#campos').innerHTML = Object.entries(grupos).map(([secao, lista]) => `
      <fieldset style="border:1px solid var(--lilas-2);border-radius:16px;padding:16px;margin:0;display:flex;flex-direction:column;gap:12px">
        <legend style="padding:0 6px;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--roxo-medio)">${esc(SECOES[secao] || secao)}</legend>
        ${lista.map((c) => c.foto ? `
          <div class="campo" data-campo="${esc(c.chave)}">${esc(nomeCampo(c.chave))}
            <label class="btn btn--pequeno btn--claro" style="align-self:flex-start">Trocar foto<input type="file" accept="image/*" class="sr" data-foto="${esc(c.chave)}"></label>
          </div>` : `
          <label class="campo" data-campo="${esc(c.chave)}">${esc(nomeCampo(c.chave))}
            <textarea data-chave="${esc(c.chave)}" rows="${c.valor.length > 90 ? 4 : 2}">${esc(atual[c.chave])}</textarea>
          </label>`).join('')}
      </fieldset>`).join('');
    // reaplica alterações ainda não publicadas (quando a prévia recarrega)
    Object.keys(atual).forEach((k) => { if (atual[k] !== original[k]) enviar({ tipo: k.endsWith('.photo') ? 'imagem' : 'texto', chave: k, valor: atual[k] }); });
    atualizarStatus();
  }

  if (tipo === 'selecionar') {
    const campo = document.querySelector(`[data-campo="${CSS.escape(ev.data.chave)}"]`);
    if (!campo) return;
    campo.scrollIntoView({ behavior: 'smooth', block: 'center' });
    (campo.querySelector('textarea') || campo.querySelector('label.btn'))?.focus({ preventScroll: true });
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
  const t = ev.target.closest('[data-chave]'); if (t) enviar({ tipo: 'rolar', chave: t.dataset.chave });
});
// Trocar foto
$('#campos').addEventListener('change', async (ev) => {
  const inp = ev.target.closest('[data-foto]'); if (!inp?.files[0]) return;
  aviso('Enviando foto…');
  try {
    const up = await enviarArquivo(inp.files[0], 'site');
    atual[inp.dataset.foto] = up.url;
    enviar({ tipo: 'imagem', chave: inp.dataset.foto, valor: up.url });
    enviar({ tipo: 'rolar', chave: inp.dataset.foto });
    atualizarStatus(); aviso('Foto pronta na prévia. Publique para valer no site.');
  } catch (erro) { aviso(erro.message); }
});

// Publicar
$('#publicar').addEventListener('click', async () => {
  const mudou = atualizarStatus();
  const linhas = mudou.map((k) => ({ key: k, value: atual[k], updated_at: new Date().toISOString() }));
  const { error } = await db.from('site_texts').upsert(linhas);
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
