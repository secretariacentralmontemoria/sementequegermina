/* ux.js — Menu extra, pesquisa rápida (Ctrl+K) e animação de indicadores */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const { esc } = u; const ui = App.ui;

  // Novas áreas no menu e novo módulo de privilégios
  App.MODULES.push({ id: 'cartao', label: 'Cartões de estudante' });
  const i = App.NAV.findIndex((n) => n.id === 'ficha');
  App.NAV.splice(i + 1, 0,
    { id: 'gestao', label: 'Gestão do Aluno', icon: 'edit', mods: ['ficha'] },
    { id: 'importar', label: 'Importar Alunos', icon: 'upload', mods: ['alunos'] },
    { id: 'cartao', label: 'Cartões', icon: 'id', mods: ['cartao'] });

  // Botão "Gestão avançada" na ficha
  const F = App.views.ficha; const fr = F.render;
  F.render = function render(el, p) { fr.call(this, el, p); const a = this.state.id; if (a && App.can('ficha', 1)) el.querySelector('.page-head__actions')?.insertAdjacentHTML('afterbegin', ui.btn('Gestão avançada', 'go', { icon: 'edit', data: { to: 'gestao', id: a } })); };

  // Pesquisa rápida
  const abrir = () => {
    if (!App.user) return;
    const itens = App.NAV.filter((n) => n.mods.some((m) => App.can(m, 1)));
    ui.openModal({ title: 'Pesquisa rápida', html: '<input id="qk" class="qk" type="search" placeholder="Aluno, nº de processo ou secção…" autocomplete="off" aria-label="Pesquisa rápida"><div id="qk-res" role="listbox"></div>' });
    const inp = document.getElementById('qk'); const out = document.getElementById('qk-res');
    const desenhar = () => {
      const q = u.normalize(inp.value); if (!q) { out.innerHTML = itens.map((n) => `<button type="button" class="result-btn" data-action="go" data-to="${esc(n.id)}">${esc(n.label)}</button>`).join(''); return; }
      const al = App.db.alunos.filter((a) => u.normalize(`${a.nome} ${a.codigo} ${a.bi}`).includes(q)).slice(0, 8);
      const nv = itens.filter((n) => u.normalize(n.label).includes(q));
      out.innerHTML = nv.map((n) => `<button type="button" class="result-btn" data-action="go" data-to="${esc(n.id)}">${esc(n.label)}</button>`).join('') + al.map((a) => `<button type="button" class="result-btn" data-action="go" data-to="gestao" data-id="${esc(a.id)}"><span class="strong">${esc(a.nome)}</span> <span class="small muted">${esc(a.codigo)} · ${esc(a.classe)}</span></button>`).join('') || '<p class="empty">Sem resultados.</p>';
    };
    inp.addEventListener('input', desenhar); desenhar();
  };
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); abrir(); } });

  // Indicadores com contagem animada
  const reduzir = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anima = () => document.querySelectorAll('.kpi__value:not([data-an])').forEach((el) => {
    el.dataset.an = '1'; const m = el.textContent.trim().match(/^(\d+)$/); if (!m || reduzir) return;
    const fim = Number(m[1]); const t0 = performance.now(); const passo = (t) => { const k = Math.min(1, (t - t0) / 600); el.textContent = String(Math.round(fim * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(passo); }; requestAnimationFrame(passo);
  });
  new MutationObserver(anima).observe(document.body, { childList: true, subtree: true });
})();
