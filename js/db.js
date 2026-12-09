// Conexão com o banco (Supabase) e funções usadas pelo site e pelo admin
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const configurado = SUPABASE_URL.startsWith('https://');
export const db = configurado ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

// Busca uma tabela inteira; se o banco ainda não foi configurado, devolve lista vazia
export async function listar(tabela, ordem = 'id', asc = true) {
  if (!db) return [];
  const { data, error } = await db.from(tabela).select('*').order(ordem, { ascending: asc });
  if (error) { console.error(tabela, error.message); return []; }
  return data;
}

// Textos do site como objeto { chave: texto }
export async function textos() {
  const linhas = await listar('site_texts', 'key');
  return Object.fromEntries(linhas.map((l) => [l.key, l.value]));
}

// Protege contra HTML vindo do banco
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Ícones dos tipos de evento
export const ICONES = {
  coroa: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5L3 8z"/><path d="M5 19h14"/>',
  aliancas: '<circle cx="9" cy="14" r="5"/><circle cx="15" cy="14" r="5"/><path d="M10 4l2-2 2 2-2 2z"/>',
  bolo: '<path d="M4 21h16v-8H4z"/><path d="M4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 2.7 1 4 0"/><path d="M12 13V9"/><path d="M12 6c-1-1-1-2 0-3 1 1 1 2 0 3z"/>',
  tacas: '<path d="M7 3h5l-1 7a2 2 0 0 1-3 0z"/><path d="M9.5 11v7M7 21h5"/><path d="M14 5h5l-1 7a2 2 0 0 1-3 0z"/><path d="M16.5 13v5M14 21h5"/>',
  coracao: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  mais: '<path d="M12 5v14M5 12h14"/>'
};
export const NOMES_ICONES = { coroa: 'Coroa', aliancas: 'Alianças', bolo: 'Bolo', tacas: 'Taças', coracao: 'Coração' };

export function svgIcone(nome, tam = 32) {
  return `<svg aria-hidden="true" width="${tam}" height="${tam}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONES[nome] || ICONES.coracao}</svg>`;
}
