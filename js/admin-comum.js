// Funções da área admin: login obrigatório, envio de arquivos, avisos
import { db, configurado } from './db.js';

// Sem login → volta para a tela de senha
export async function exigirLogin() {
  if (!configurado) { location.replace('login.html'); throw new Error('sem config'); }
  const { data } = await db.auth.getSession();
  if (!data.session) { location.replace('login.html'); throw new Error('sem login'); }
  db.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') location.replace('login.html'); });
  return data.session.user;
}

export async function sair() {
  await db.auth.signOut();
  location.replace('login.html');
}

export function aviso(texto) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = texto; t.classList.add('ver');
  clearTimeout(t._fim); t._fim = setTimeout(() => t.classList.remove('ver'), 2600);
}

// Diminui fotos grandes antes de enviar (lado maior até 2000 px, JPG) — economiza espaço e deixa o site rápido
async function reduzirFoto(arquivo, max = 2000) {
  if (!arquivo.type.startsWith('image/') || arquivo.type === 'image/gif') return arquivo;
  const bmp = await createImageBitmap(arquivo);
  const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * escala); c.height = Math.round(bmp.height * escala);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  return new File([blob], arquivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}

// Envia um arquivo para a pasta "midia" e devolve { url, path, kind }
export async function enviarArquivo(arquivo, pasta = 'geral') {
  const video = arquivo.type.startsWith('video/');
  if (video && arquivo.size > 50 * 1024 * 1024) throw new Error(`O vídeo "${arquivo.name}" passa de 50 MB. Diminua o vídeo antes de enviar.`);
  const final = video ? arquivo : await reduzirFoto(arquivo);
  const ext = (final.name.split('.').pop() || 'bin').toLowerCase();
  const path = `${pasta}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await db.storage.from('midia').upload(path, final, { contentType: final.type, cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  const { data } = db.storage.from('midia').getPublicUrl(path);
  return { url: data.publicUrl, path, kind: video ? 'video' : 'foto' };
}

export async function apagarArquivo(path) {
  if (path) await db.storage.from('midia').remove([path]);
}
