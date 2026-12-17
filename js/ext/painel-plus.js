/* painel-plus.js — Análise avançada no Painel: filtros personalizáveis, KPIs escolhidos e filtros guardados */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const { esc } = u; const ui = App.ui; const biz = App.biz; const P = App.views.painel;
  const KPIS = { inscritos: 'Alunos inscritos', insc: 'Inscrições pagas', mat: 'Matrículas pagas', entrada: 'Valor de entrada (recebido)', pend: 'Por receber (pendente)', atraso: 'Em atraso', cobranca: 'Taxa de cobrança', multas: 'Multas cobradas' };
  const f = { ano: '', classe: '', turma: '', turno: '', estado: '', categoria: '', de: '', ate: '' };
  const pref = () => { const s = App.db.settings; s.painelPref = { kpis: Object.keys(KPIS), presets: [], ...(s.painelPref || {}) }; return s.painelPref; };

  const calcular = () => {
    const db = App.db; const alunos = db.alunos.filter((a) => (!f.ano || a.anoLetivo === f.ano) && (!f.classe || a.classe === f.classe) && (!f.turma || a.turma === f.turma) && (!f.turno || a.turno === f.turno) && (!f.estado || a.estado === f.estado));
    const ids = new Set(alunos.map((a) => a.id));
    const pags = db.pagamentos.filter((p) => !p.oculto && ids.has(p.alunoId) && (!f.categoria || p.categoria === f.categoria));
    const data = (p) => (p.estado === 'pago' ? p.dataPag : p.criadoEm) || '';
    const noPeriodo = pags.filter((p) => (!f.de || data(p) >= f.de) && (!f.ate || data(p) <= f.ate));
    const pagos = noPeriodo.filter((p) => p.estado === 'pago'); const abertos = noPeriodo.filter((p) => p.estado !== 'pago');
    const emAtraso = abertos.filter((p) => biz.estadoPagamento(p).k === 'atraso');
    const soma = (l) => u.sum(l, (p) => p.valor);
    const total = soma(noPeriodo); const pagoT = u.sum(noPeriodo, (p) => biz.valorPago(p));
    return { alunos, v: { inscritos: String(alunos.length), insc: String(pagos.filter((p) => p.categoria === 'inscricao').length), mat: String(pagos.filter((p) => p.categoria === 'matricula').length),
      entrada: u.fmtMoney(pagoT), pend: u.fmtMoney(u.sum(noPeriodo, (p) => biz.restante(p))), atraso: u.fmtMoney(u.sum(emAtraso, (p) => biz.restante(p))), cobranca: total ? `${Math.round(pagoT / total * 100)}%` : '—', multas: u.fmtMoney(u.sum(noPeriodo.filter((p) => p.categoria === 'multa'), (p) => biz.valorPago(p))) }, pagos, noPeriodo };
  };

  const secao = () => {
    const s = App.db.settings; const pr = pref(); const r = calcular();
    const porClasse = s.classes.map((c) => { const al = r.alunos.filter((a) => a.classe === c); const ids = new Set(al.map((a) => a.id)); return { c, n: al.length, rec: u.sum(r.noPeriodo.filter((p) => ids.has(p.alunoId)), (p) => biz.valorPago(p)), at: r.noPeriodo.filter((p) => ids.has(p.alunoId) && p.estado !== 'pago' && biz.estadoPagamento(p).k === 'atraso').length }; }).filter((x) => x.n);
    const opt = (v) => (Array.isArray(v) ? v : []);
    return `<section class="card painel-plus" aria-labelledby="h-adv"><div class="card__head"><h2 id="h-adv">Análise avançada</h2></div>
      <form data-form="pFiltros" class="filtros">${ui.fields([
        { name: 'ano', label: 'Ano lectivo', type: 'select', options: [...new Set([s.anoLetivo, ...App.db.alunos.map((a) => a.anoLetivo)].filter(Boolean))], value: f.ano, placeholder: 'Todos' },
        { name: 'classe', label: 'Classe', type: 'select', options: s.classes, value: f.classe, placeholder: 'Todas' }, { name: 'turma', label: 'Turma', type: 'select', options: opt(s.turmas), value: f.turma, placeholder: 'Todas' },
        { name: 'turno', label: 'Turno', type: 'select', options: opt(s.turnos), value: f.turno, placeholder: 'Todos' }, { name: 'estado', label: 'Estado do aluno', type: 'select', options: ['Activo', 'Suspenso', 'Transferido', 'Desistente', 'Concluído'], value: f.estado, placeholder: 'Todos' },
        { name: 'categoria', label: 'Tipo de pagamento', type: 'select', options: Object.entries(App.CATEGORIAS).map(([v, l]) => ({ v, l })), value: f.categoria, placeholder: 'Todos' },
        { name: 'de', label: 'De', type: 'date', value: f.de }, { name: 'ate', label: 'Até', type: 'date', value: f.ate }])}
        <div class="form-actions"><button class="btn btn--primary" type="submit">${ui.icon('search')}<span>Aplicar filtros</span></button>${ui.btn('Limpar', 'pLimpar')}${ui.btn('Guardar filtro', 'pGuardar', { icon: 'plus' })}</div></form>
      ${pr.presets.length ? `<div class="chips" role="group" aria-label="Filtros guardados">${pr.presets.map((x, i) => `<span class="chip"><button type="button" class="chip__main" data-action="pAplicar" data-i="${i}">${esc(x.nome)}</button><button type="button" class="chip__x" data-action="pApagar" data-i="${i}" aria-label="Apagar filtro ${esc(x.nome)}">×</button></span>`).join('')}</div>` : ''}
      <div class="kpis">${pr.kpis.filter((k) => KPIS[k]).map((k) => ui.kpi(KPIS[k], r.v[k], { icon: k === 'inscritos' ? 'users' : 'cash', kind: k === 'atraso' ? 'danger' : k === 'entrada' ? 'default' : 'info' })).join('')}</div>
      ${ui.table({ caption: 'Resumo por classe', empty: 'Sem dados para os filtros.', rows: porClasse, cols: [{ label: 'Classe', get: (x) => x.c }, { label: 'Alunos', get: (x) => x.n, cls: 'num' }, { label: 'Recebido', get: (x) => u.fmtMoney(x.rec), cls: 'num' }, { label: 'Em atraso', get: (x) => x.at, cls: 'num' }] })}
      <details class="pers"><summary>Personalizar indicadores</summary><form data-form="pKpis"><div class="checks">${Object.entries(KPIS).map(([k, l]) => `<label class="check"><input type="checkbox" name="k" value="${k}" ${pr.kpis.includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div><div class="form-actions"><button class="btn btn--secondary" type="submit">Guardar indicadores</button></div></form></details></section>`;
  };

  const orig = P.render;
  P.render = function render(el, params) {
    orig.call(this, el, params);
    if (App.can('alunos') || App.can('financeiro')) el.insertAdjacentHTML('beforeend', secao());
  };
  P.actions = {
    ...(P.actions || {}),
    pLimpar() { Object.keys(f).forEach((k) => { f[k] = ''; }); App.refresh(); },
    pAplicar(t) { Object.assign(f, { ...Object.fromEntries(Object.keys(f).map((k) => [k, ''])), ...pref().presets[Number(t.dataset.i)]?.f }); App.refresh(); },
    pApagar(t) { pref().presets.splice(Number(t.dataset.i), 1); App.save(); App.refresh(); },
    async pGuardar() {
      ui.openModal({ title: 'Guardar filtro', html: `<form data-form="pNome">${ui.fields([{ name: 'nome', label: 'Nome do filtro', required: true, maxlength: 30 }])}<div class="form-actions"><button class="btn btn--primary" type="submit">Guardar</button></div></form>` });
    },
  };
  P.forms = {
    ...(P.forms || {}),
    pFiltros(form) { const d = ui.readForm(form); Object.keys(f).forEach((k) => { f[k] = String(d[k] || ''); }); App.refresh(); },
    pNome(form) { const d = ui.readForm(form); const nome = String(d.nome || '').trim().slice(0, 30); if (!nome) return; pref().presets.push({ nome, f: { ...f } }); App.save(); ui.closeModal(); ui.toast('Filtro guardado.', 'success'); App.refresh(); },
    pKpis(form) { const k = new FormData(form).getAll('k').filter((x) => KPIS[x]); pref().kpis = k.length ? k : Object.keys(KPIS); App.save(); App.refresh(); },
  };
})();
