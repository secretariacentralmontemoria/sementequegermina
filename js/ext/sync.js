/* sync.js — Instalação (PWA) e cópias de segurança numa pasta partilhada sincronizável (OneDrive, Google Drive, Dropbox, rede) */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const { esc } = u; const ui = App.ui;
  const IDB = 'csqg-sync'; const KEY = 'pasta'; const AT = 'csqg_sync_at'; const MANTER = 30;
  const suporta = typeof window.showDirectoryPicker === 'function';
  const S = { handle: null, nome: '', estado: suporta ? 'sem pasta' : 'não suportado', ultima: localStorage.getItem(AT) || '', novaNaPasta: false, timer: 0 };
  let pedido = null;

  /* ---------- guarda o handle da pasta no IndexedDB ---------- */
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open(IDB, 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idbOp = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('k', mode); const rq = fn(t.objectStore('k')); t.oncomplete = () => res(rq?.result); t.onerror = () => rej(t.error); }); };
  const permissao = async (pedir) => { if (!S.handle) return false; const o = { mode: 'readwrite' }; if ((await S.handle.queryPermission(o)) === 'granted') return true; return pedir && (await S.handle.requestPermission(o)) === 'granted'; };

  const escrever = async (nome, texto) => { const fh = await S.handle.getFileHandle(nome, { create: true }); const w = await fh.createWritable(); await w.write(texto); await w.close(); };
  const limpar = async () => { const nomes = []; for await (const [n] of S.handle.entries()) if (/^csqg-\d{4}-\d{2}-\d{2}\.json$/.test(n)) nomes.push(n); nomes.sort().slice(0, -MANTER).forEach((n) => S.handle.removeEntry(n).catch(() => {})); };

  /** Grava a cópia na pasta (ficheiro "mais recente" + um por dia). */
  const backup = async (pedir = false) => {
    if (!S.handle) throw new Error('Escolha primeiro a pasta de cópias.');
    if (!(await permissao(pedir))) { S.estado = 'precisa de autorização'; return false; }
    const txt = JSON.stringify({ ...App.db, _sync: { em: new Date().toISOString(), por: App.user?.username || '', escola: App.db.settings.nome } });
    await escrever('csqg-latest.json', txt); await escrever(`csqg-${u.today()}.json`, txt); limpar();
    S.ultima = new Date().toISOString(); localStorage.setItem(AT, S.ultima); S.estado = 'sincronizado'; S.novaNaPasta = false; return true;
  };

  /** A pasta tem uma cópia mais recente (guardada por outro dispositivo)? */
  const verificar = async () => {
    try {
      if (!S.handle || !(await permissao(false))) return;
      const f = await (await S.handle.getFileHandle('csqg-latest.json')).getFile();
      const novo = f.lastModified > (Date.parse(S.ultima) || 0) + 5000;
      if (novo && !S.novaNaPasta) { S.novaNaPasta = true; if (App.user) ui.toast('A pasta partilhada tem uma cópia mais recente. Veja em Aparência › Dados e backup.', 'info', 7000); }
    } catch { /* sem ficheiro ainda */ }
  };

  const agendar = () => { clearTimeout(S.timer); S.timer = setTimeout(() => { backup(false).catch(() => { S.estado = 'erro'; }); }, 4000); };
  const saveOrig = App.save;
  App.save = function save(...a) { const ok = saveOrig.apply(this, a); if (ok && S.handle) agendar(); return ok; };

  (async () => { if (!suporta) return; try { S.handle = await idbOp('readonly', (s) => s.get(KEY)); if (S.handle) { S.nome = S.handle.name; S.estado = (await permissao(false)) ? 'pronta' : 'precisa de autorização'; verificar(); } } catch { /* ignora */ } })();
  window.addEventListener('focus', verificar); setInterval(verificar, 60000);

  /* ---------- PWA ---------- */
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedido = e; if (App.user) App.refresh(); });
  window.addEventListener('appinstalled', () => { pedido = null; ui.toast('Aplicação instalada.', 'success'); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  const instalada = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  const cartao = () => `<section class="card" id="sync-card"><h2>Instalação e pasta partilhada</h2>
    <p><strong>Instalar como aplicação:</strong> ${instalada() ? ui.badge('Já instalada', 'success') : pedido ? ui.btn('Instalar no dispositivo', 'sInstalar', { kind: 'primary', icon: 'download' }) : '<span class="small muted">Abra o endereço https do sistema no Chrome/Edge e use «Instalar» na barra de endereço (no iPhone: Partilhar › Adicionar ao ecrã principal).</span>'}</p>
    <hr><p><strong>Pasta de cópias:</strong> ${S.nome ? `${esc(S.nome)} ${ui.badge(S.estado, S.estado === 'sincronizado' || S.estado === 'pronta' ? 'success' : 'warning')}` : suporta ? 'nenhuma' : 'o seu navegador não suporta pastas — use Chrome ou Edge no computador.'}</p>
    <p class="small muted">Escolha uma pasta que o OneDrive, Google Drive, Dropbox ou a rede da escola já sincroniza: cada alteração grava ali uma cópia (últimas ${MANTER} diárias + a mais recente). Os ficheiros contêm senhas cifradas: partilhe a pasta só com pessoas de confiança.</p>
    ${S.ultima ? `<p class="small">Última cópia: ${esc(new Date(S.ultima).toLocaleString('pt-PT'))}</p>` : ''}
    ${S.novaNaPasta ? `<div class="callout callout--warning" role="alert">Existe uma cópia mais recente na pasta (outro dispositivo). ${ui.btn('Restaurar da pasta', 'sRestaurar', { kind: 'accent', sm: true })}</div>` : ''}
    <div class="btn-row">${suporta ? ui.btn(S.nome ? 'Mudar pasta' : 'Escolher pasta', 'sEscolher', { icon: 'database', kind: 'primary' }) : ''}${S.nome ? ui.btn('Guardar agora', 'sAgora', { icon: 'upload' }) + ui.btn('Restaurar da pasta', 'sRestaurar', { icon: 'download' }) + ui.btn('Desligar', 'sDesligar') : ''}</div></section>`;

  const A = App.views.aparencia; const orig = A.render;
  A.render = function render(el, p) { orig.call(this, el, p); if (this.state.sub === 'dados' && App.can('aparencia', 1)) el.insertAdjacentHTML('beforeend', cartao()); };
  A.actions = {
    ...(A.actions || {}),
    async sInstalar() { if (!pedido) return; pedido.prompt(); await pedido.userChoice; pedido = null; App.refresh(); },
    async sEscolher() { App.require('aparencia', 2); S.handle = await showDirectoryPicker({ mode: 'readwrite', id: 'csqg' }); S.nome = S.handle.name; await idbOp('readwrite', (s) => s.put(S.handle, KEY)); await backup(true); ui.toast('Pasta ligada. Cópia guardada.', 'success'); App.refresh(); },
    async sAgora() { if (await backup(true)) ui.toast('Cópia guardada na pasta.', 'success'); App.refresh(); },
    async sRestaurar() {
      App.require('aparencia', 3); if (!(await permissao(true))) throw new Error('Autorização da pasta recusada.');
      const f = await (await S.handle.getFileHandle('csqg-latest.json')).getFile(); const obj = JSON.parse(await f.text()); delete obj._sync;
      if (!(await ui.confirm('Substituir TODOS os dados deste dispositivo pela cópia da pasta?', { ok: 'Restaurar' }))) return;
      if (App.replaceDB(obj)) { S.ultima = new Date().toISOString(); localStorage.setItem(AT, S.ultima); S.novaNaPasta = false; ui.toast('Dados restaurados. Inicie sessão novamente se necessário.', 'success'); location.reload(); }
    },
    async sDesligar() { S.handle = null; S.nome = ''; S.estado = 'sem pasta'; await idbOp('readwrite', (s) => s.delete(KEY)); App.refresh(); },
  };
})();
