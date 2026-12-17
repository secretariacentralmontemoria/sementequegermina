/* analise.js — Análise financeira com gráficos interativos (Chart.js): acumulado por categoria, filtros, clique para detalhar */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const { esc } = u; const ui = App.ui; const biz = App.biz; const CAT = App.CATEGORIAS;
  const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const COR = { inscricao: '#1976d2', matricula: '#7b1fa2', propina: '#2e7d32', multa: '#d32f2f', uniforme: '#f9a825', material: '#00897b', outro: '#757575' };
  const st = { ano: '', tipo: 'bar', acum: 'Não', classe: '' };
  let charts = [];

  /** Entradas (cada parcela paga conta na sua data) do ano e da classe escolhida. */
  const dados = () => {
    const ano = st.ano || String(new Date().getFullYear());
    const ent = biz.entradasPag(`${ano}-01-01`, `${ano}-12-31`).filter((p) => !st.classe || biz.alunoById(p.alunoId)?.classe === st.classe);
    const m = {}; Object.keys(CAT).forEach((c) => { m[c] = Array(12).fill(0); });
    ent.forEach((p) => { const i = Number(String(p.dataPag).slice(5, 7)) - 1; if (i >= 0 && i < 12) m[CAT[p.categoria] ? p.categoria : 'outro'][i] += Number(p.valor) || 0; });
    return { ano, ent, m };
  };
  const acumula = (arr) => { let t = 0; return arr.map((v) => { t = u.round2(t + v); return t; }); };
  const tema = () => getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#222';

  const detalhe = (ano, mes, cat) => {
    const l = biz.entradasPag(`${ano}-${String(mes + 1).padStart(2, '0')}-01`, `${ano}-${String(mes + 1).padStart(2, '0')}-31`).filter((p) => !cat || p.categoria === cat);
    ui.openModal({ title: `${CAT[cat] || 'Todas as categorias'} · ${MESES[mes]} ${ano}`, wide: true, html: `<p><strong>${u.fmtMoney(u.sum(l, (p) => p.valor))}</strong> em ${l.length} pagamento(s)</p>${ui.table({ caption: 'Pagamentos', empty: 'Sem pagamentos.', rows: l, cols: [
      { label: 'Data', get: (p) => u.fmtDate(p.dataPag) }, { label: 'Aluno', get: (p) => biz.alunoById(p.alunoId)?.nome || '—' }, { label: 'Recibo', get: (p) => p.recibo || '—' }, { label: 'Valor', get: (p) => u.fmtMoney(p.valor), cls: 'num' }] })}` });
  };

  const desenhar = () => {
    charts.forEach((c) => c.destroy()); charts = [];
    if (!window.Chart) return;
    const { ano, m } = dados(); const txt = tema(); const cats = Object.keys(CAT);
    Chart.defaults.color = txt; Chart.defaults.font.family = 'system-ui, sans-serif';
    const ds = cats.map((c) => ({ label: CAT[c], data: st.acum === 'Sim' ? acumula(m[c]) : m[c], backgroundColor: COR[c] || '#888', borderColor: COR[c] || '#888', fill: false, tension: 0.3, _cat: c }));
    const a = document.getElementById('gf-main');
    if (a) charts.push(new Chart(a, { type: st.tipo, data: { labels: MESES, datasets: ds },
      options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { x: { stacked: st.tipo === 'bar' }, y: { stacked: st.tipo === 'bar', beginAtZero: true, ticks: { callback: (v) => u.fmtMoney(v) } } },
        plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${u.fmtMoney(c.parsed.y)}` } } },
        onClick: (e, els, ch) => { const hit = ch.getElementsAtEventForMode(e, 'nearest', { intersect: true }, true)[0]; if (hit) detalhe(ano, hit.index, ds[hit.datasetIndex]._cat); } } }));
    const tot = cats.map((c) => u.round2(m[c].reduce((t, v) => t + v, 0)));
    const b = document.getElementById('gf-pie');
    if (b) charts.push(new Chart(b, { type: 'doughnut', data: { labels: cats.map((c) => CAT[c]), datasets: [{ data: tot, backgroundColor: cats.map((c) => COR[c] || '#888') }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.label}: ${u.fmtMoney(c.parsed)}` } } } } }));
    const geral = acumula(MESES.map((_, i) => cats.reduce((t, c) => t + m[c][i], 0)));
    const d = document.getElementById('gf-acum');
    if (d) charts.push(new Chart(d, { type: 'line', data: { labels: MESES, datasets: [{ label: 'Acumulado do ano', data: geral, borderColor: '#2e7d32', backgroundColor: 'rgba(46,125,50,.15)', fill: true, tension: 0.3 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => u.fmtMoney(c.parsed.y) } } }, scales: { y: { beginAtZero: true, ticks: { callback: (v) => u.fmtMoney(v) } } } } }));
  };

  App.views.analise = {
    title: 'Análise Financeira', state: st,
    render(el) {
      const s = App.db.settings; const { ano, ent, m } = dados(); const cats = Object.keys(CAT);
      const anos = [...new Set([...App.db.pagamentos.flatMap((p) => [...(p.parcelas || []).map((x) => x.data), p.dataPag]).filter(Boolean).map((d) => d.slice(0, 4)), String(new Date().getFullYear())])].sort().reverse();
      const pend = App.db.pagamentos.filter((p) => !p.oculto && p.estado !== 'pago');
      const linhas = cats.map((c) => ({ c, ano: u.round2(m[c].reduce((t, v) => t + v, 0)), total: u.sum(biz.entradasPag().filter((p) => p.categoria === c), (p) => p.valor), falta: u.sum(pend.filter((p) => p.categoria === c), (p) => biz.restante(p)) })).filter((x) => x.total || x.falta);
      const totAno = u.sum(ent, (p) => p.valor); const falta = u.sum(pend, (p) => biz.restante(p));
      el.innerHTML = `${ui.pageHead('Análise Financeira', 'Valores pagos acumulados por categoria · clique numa barra para ver os pagamentos', ui.btn('Descarregar gráfico (PNG)', 'png', { icon: 'download' }))}
        <form class="card filters" data-form="noop" role="search" aria-label="Filtros da análise">${ui.fields([
          { name: 'ano', label: 'Ano', type: 'select', options: anos, value: ano, placeholder: false, change: 'filtro' },
          { name: 'classe', label: 'Classe', type: 'select', options: s.classes, value: st.classe, placeholder: 'Todas', change: 'filtro' },
          { name: 'tipo', label: 'Tipo de gráfico', type: 'select', options: [{ v: 'bar', l: 'Barras empilhadas' }, { v: 'line', l: 'Linhas' }], value: st.tipo, placeholder: false, change: 'filtro' },
          { name: 'acum', label: 'Mostrar valores acumulados', type: 'select', options: ['Não', 'Sim'], value: st.acum, placeholder: false, change: 'filtro' }])}</form>
        <div class="kpis">${ui.kpi(`Recebido em ${ano}`, u.fmtMoney(totAno), { icon: 'cash' })}${ui.kpi('Por receber (em aberto)', u.fmtMoney(falta), { kind: 'warning' })}${ui.kpi('Taxa de cobrança', totAno + falta ? `${Math.round(totAno / (totAno + falta) * 100)}%` : '—', { kind: 'info' })}${ui.kpi('Pagamentos no ano', String(ent.length))}</div>
        <section class="card"><h2>Recebimentos por mês</h2><div class="grafico"><canvas id="gf-main" role="img" aria-label="Recebimentos por mês e categoria"></canvas></div></section>
        <div class="grid grid--2"><section class="card"><h2>Peso de cada categoria</h2><div class="grafico grafico--sm"><canvas id="gf-pie" role="img" aria-label="Distribuição por categoria"></canvas></div></section>
          <section class="card"><h2>Acumulado do ano</h2><div class="grafico grafico--sm"><canvas id="gf-acum" role="img" aria-label="Acumulado do ano"></canvas></div></section></div>
        <section class="card"><h2>Acumulado por categoria</h2>${ui.table({ caption: 'Acumulado por categoria', empty: 'Sem movimentos.', rows: linhas, cols: [
          { label: 'Categoria', get: (x) => CAT[x.c] }, { label: `Recebido em ${ano}`, get: (x) => u.fmtMoney(x.ano), cls: 'num' }, { label: 'Acumulado total', get: (x) => u.fmtMoney(x.total), cls: 'num' }, { label: 'Em falta', get: (x) => u.fmtMoney(x.falta), cls: 'num' }] })}</section>`;
      setTimeout(desenhar, 0);
    },
    changes: { filtro(t) { st[t.name] = t.value; App.refresh(); } },
    forms: { noop() {} },
    actions: { png() { const c = document.getElementById('gf-main'); if (!c) return; const l = document.createElement('a'); l.href = c.toDataURL('image/png'); l.download = `recebimentos-${st.ano || new Date().getFullYear()}.png`; l.click(); } },
  };
  const i = App.NAV.findIndex((n) => n.mods?.includes('financeiro'));
  App.NAV.splice(i < 0 ? App.NAV.length : i + 1, 0, { id: 'analise', label: 'Análise Financeira', icon: 'cash', mods: ['financeiro'] });
})();
