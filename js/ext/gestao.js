/* gestao.js — Gestão avançada do aluno: matrículas, inscrições, propinas, notas e campo avançado */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const { esc } = u; const ui = App.ui; const biz = App.biz; const CAT = App.CATEGORIAS;
  const SUBS = [{ id: 'mi', label: 'Matrícula e Inscrição' }, { id: 'propinas', label: 'Propinas' }, { id: 'notas', label: 'Notas' }, { id: 'historico', label: 'Histórico' }, { id: 'avancado', label: 'Campo avançado' }];
  const BLOQ = ['id', 'foto', 'extra', 'criadoEm', 'codigo'];
  const st = { id: '', q: '', sub: 'mi', sel: [] };
  const aluno = () => biz.alunoById(st.id);
  const guardar = (msg) => { if (App.save()) { ui.toast(msg, 'success'); App.refresh(); } };
  const lanc = (a, cats) => App.db.pagamentos.filter((p) => p.alunoId === a.id && cats.includes(p.categoria) && !p.oculto).sort((x, y) => (y.ref || '').localeCompare(x.ref || ''));
  const tabelaPag = (a, lista, comSel) => ui.table({ caption: 'Lançamentos', empty: 'Sem lançamentos.', rows: lista, cols: [
    ...(comSel ? [{ label: '', html: (p) => p.estado === 'pago' ? '' : `<input type="checkbox" data-change="sel" data-id="${esc(p.id)}" aria-label="Seleccionar" ${st.sel.includes(p.id) ? 'checked' : ''}>` }] : []),
    { label: 'Tipo', get: (p) => CAT[p.categoria] || p.categoria }, { label: 'Ref.', get: (p) => p.ref }, { label: 'Valor', get: (p) => (biz.valorPago(p) > 0 && p.estado !== 'pago' ? `${u.fmtMoney(biz.valorPago(p))} de ${u.fmtMoney(p.valor)}` : u.fmtMoney(p.valor)), cls: 'num' },
    { label: 'Estado', html: (p) => { const e = biz.estadoPagamento(p); return ui.badge(e.l, e.k === 'pago' ? 'success' : e.k === 'atraso' ? 'danger' : 'warning'); } },
    { label: '', html: (p) => (App.can('financeiro', 2) ? [
      p.estado !== 'pago' ? ui.btn('Receber', 'receber', { sm: true, data: { id: p.id } }) : '',
      p.estado !== 'pago' && p.categoria !== 'multa' && !p.multaAplicada ? ui.btn('Multa', 'multa', { sm: true, data: { id: p.id } }) : '',
      App.can('financeiro', 3) ? ui.btn('Eliminar', 'eliminar', { sm: true, data: { id: p.id } }) : ''].join(' ') : '') }] });

  const painel = (a) => {
    const s = App.db.settings; const preco = (c) => s.precos?.[a.classe]?.[c] ?? 0;
    if (st.sub === 'mi') return `
      <section class="card"><h2>Matrículas e inscrições · ${esc(a.classe)}</h2>${tabelaPag(a, lanc(a, ['inscricao', 'matricula']), false)}</section>
      ${App.can('financeiro', 2) ? `<section class="card"><h2>Novo lançamento</h2><form data-form="novoMI">${ui.fields([
        { name: 'categoria', label: 'Tipo', type: 'select', options: [{ v: 'inscricao', l: 'Inscrição' }, { v: 'matricula', l: 'Matrícula' }], value: 'matricula', placeholder: false },
        { name: 'valor', label: `Valor (${s.moeda}) — editável`, type: 'number', min: 0, step: 0.01, required: true, value: preco('matricula') },
        { name: 'ref', label: 'Ano lectivo', value: s.anoLetivo, required: true }, { name: 'dataVenc', label: 'Vencimento', type: 'date', value: u.addDays(u.today(), 7) }])}
        <div class="form-actions"><button class="btn btn--primary" type="submit">${ui.icon('plus')}<span>Lançar</span></button></div></form></section>` : ''}`;
    if (st.sub === 'propinas') return `
      <section class="card"><div class="card__head"><h2>Propinas</h2>${App.can('financeiro', 2) ? ui.btn(`Receber seleccionadas (${st.sel.length})`, 'receberSel', { kind: 'primary', sm: true, disabled: !st.sel.length }) : ''}</div>
        ${tabelaPag(a, lanc(a, ['propina', 'multa']), true)}</section>
      ${App.can('financeiro', 2) ? `<section class="card"><h2>Lançar propinas por intervalo</h2><form data-form="novasPropinas">${ui.fields([
        { name: 'de', label: 'Do mês', type: 'month', required: true, value: u.currentMonth() }, { name: 'ate', label: 'Até ao mês', type: 'month', required: true, value: u.currentMonth() },
        { name: 'valor', label: `Valor mensal (${s.moeda})`, type: 'number', min: 0, step: 0.01, required: true, value: preco('propina') }])}
        <div class="form-actions"><button class="btn btn--primary" type="submit">${ui.icon('plus')}<span>Lançar</span></button></div></form></section>` : ''}`;
    if (st.sub === 'notas') {
      const notas = App.db.notas.filter((n) => n.alunoId === a.id).sort((x, y) => (y.lancadoEm || '').localeCompare(x.lancadoEm || ''));
      return `<section class="card"><h2>Notas · média geral ${esc(String(biz.resumoAluno(a).mediaGeral ?? '—'))}</h2>${ui.table({ caption: 'Notas', empty: 'Sem notas.', rows: notas, cols: [
        { label: 'Disciplina', get: (n) => n.disciplina }, { label: 'Período', get: (n) => n.periodo }, { label: 'Nota', get: (n) => n.valor, cls: 'num' },
        { label: '', html: (n) => (App.can('academico', 3) ? ui.btn('Eliminar', 'delNota', { sm: true, data: { id: n.id } }) : '') }] })}</section>
        ${App.can('academico', 2) ? `<section class="card"><h2>Lançar nota</h2><form data-form="novaNota">${ui.fields([
          { name: 'disciplina', label: 'Disciplina', type: 'select', options: s.disciplinas?.[a.classe] || [], required: true }, { name: 'periodo', label: 'Período', type: 'select', options: s.periodos, required: true },
          { name: 'valor', label: `Nota (0–${biz.escalaDe(a.classe).max})`, type: 'number', min: 0, max: biz.escalaDe(a.classe).max, step: 0.1, required: true }])}
          <div class="form-actions"><button class="btn btn--primary" type="submit">${ui.icon('plus')}<span>Lançar nota</span></button></div></form></section>` : ''}`;
    }
    if (st.sub === 'historico') {
      const h = [...(a.historico || [])]; const r = biz.resumoAluno(a);
      h.push({ ano: App.db.settings.anoLetivo, classe: a.classe, turma: a.turma, media: r.mediaGeral, resultado: `${r.sit.l} (em curso)` });
      return `<section class="card"><h2>Histórico académico</h2>${ui.table({ caption: 'Histórico académico', empty: 'Sem histórico.', rows: h, cols: [
        { label: 'Ano lectivo', get: (x) => x.ano }, { label: 'Classe', get: (x) => x.classe }, { label: 'Turma', get: (x) => x.turma || '—' },
        { label: 'Média', get: (x) => x.media ?? '—', cls: 'num' }, { label: 'Resultado', get: (x) => x.resultado }] })}</section>`;
    }
    // Campo avançado: edita qualquer campo do registo (só quem tem nível Total na Ficha)
    const pode = App.can('ficha', 3);
    const campos = Object.keys(a).filter((k) => !BLOQ.includes(k) && typeof a[k] !== 'object');
    return `<section class="card"><h2>Campo avançado</h2><p class="small muted">Edite directamente qualquer dado do registo ou crie campos novos. ${pode ? '' : 'Requer nível Total na Ficha.'}</p>
      <form data-form="avancado">${ui.fields(campos.map((k) => ({ name: `f_${k}`, label: k, value: a[k] ?? '', disabled: !pode })))}
      ${pode ? `${ui.fields([{ name: 'novoNome', label: 'Novo campo (nome)', pattern: '[A-Za-z][A-Za-z0-9_]{1,30}', title: 'Letras, números e _' }, { name: 'novoValor', label: 'Valor do novo campo' }])}
      <div class="form-actions"><button class="btn btn--primary" type="submit">${ui.icon('check')}<span>Guardar alterações</span></button></div>` : ''}</form></section>`;
  };

  App.views.gestao = {
    title: 'Gestão do Aluno', state: st,
    render(el, params) {
      if (params?.id) { st.id = params.id; st.q = ''; st.sel = []; history.replaceState(null, '', '#/gestao'); }
      const a = aluno(); const nq = u.normalize(st.q);
      const res = nq ? App.db.alunos.filter((x) => u.normalize(`${x.nome} ${x.bi} ${x.codigo}`).includes(nq)).slice(0, 12) : [];
      el.innerHTML = `${ui.pageHead('Gestão do Aluno', a ? `${a.nome} · ${a.codigo} · ${a.classe}` : 'Notas, matrículas, inscrições e propinas num só lugar', a ? ui.btn('Ver ficha', 'go', { icon: 'id', data: { to: 'ficha', id: a.id } }) : '')}
        <form class="card" role="search" data-form="buscar">${ui.fields([{ name: 'q', label: 'Procurar aluno', type: 'search', value: st.q, input: 'buscar', autocomplete: 'off' }])}
          ${res.map((r) => `<button type="button" class="result-btn" data-action="abrir" data-id="${esc(r.id)}"><span class="strong">${esc(r.nome)}</span> <span class="small muted">${esc(r.codigo)} · ${esc(r.classe)}</span></button>`).join('')}</form>
        ${a ? `${ui.tabs(SUBS, st.sub)}${ui.panel(st.sub, painel(a))}` : '<p class="empty">Seleccione um aluno.</p>'}`;
    },
    inputs: { buscar(t) { st.q = t.value; App.refresh(); } },
    changes: { sel(t) { st.sel = t.checked ? [...new Set([...st.sel, t.dataset.id])] : st.sel.filter((i) => i !== t.dataset.id); App.refresh(); } },
    actions: {
      abrir(t) { st.id = t.dataset.id; st.q = ''; st.sel = []; App.refresh(); },
      receber(t) { App.require('financeiro', 2); const p = App.db.pagamentos.find((x) => x.id === t.dataset.id); if (!p) return; const r = biz.registarPagamento(p, { valor: biz.restante(p), data: u.today(), metodo: App.db.settings.metodosPag[0] || '' }); App.log(`Recebeu ${CAT[p.categoria]} de ${aluno().nome}`); guardar(`Recebido. Recibo ${r.recibo}.`); },
      receberSel() { App.require('financeiro', 2); App.db.pagamentos.filter((p) => st.sel.includes(p.id)).forEach((p) => biz.registarPagamento(p, { valor: biz.restante(p), data: u.today(), metodo: App.db.settings.metodosPag[0] || '' })); App.log(`Recebeu ${st.sel.length} lançamentos de ${aluno().nome}`); st.sel = []; guardar('Pagamentos recebidos.'); },
      multa(t) { App.require('financeiro', 2); const p = App.db.pagamentos.find((x) => x.id === t.dataset.id); if (p && biz.aplicarMulta(p)) { App.log(`Aplicou multa a ${aluno().nome}`); guardar('Multa aplicada.'); } },
      async eliminar(t) { App.require('financeiro', 3); if (!(await ui.confirm('Eliminar este lançamento?'))) return; App.db.pagamentos = App.db.pagamentos.filter((p) => p.id !== t.dataset.id); App.log('Eliminou lançamento'); guardar('Lançamento eliminado.'); },
      async delNota(t) { App.require('academico', 3); if (!(await ui.confirm('Eliminar esta nota?'))) return; App.db.notas = App.db.notas.filter((n) => n.id !== t.dataset.id); guardar('Nota eliminada.'); },
    },
    forms: {
      buscar() {},
      novoMI(f) { App.require('financeiro', 2); if (!ui.validate(f)) return; const d = ui.readForm(f); biz.lancar(aluno(), d.categoria, { valor: u.round2(d.valor), ref: d.ref, dataVenc: d.dataVenc }); App.log(`Lançou ${CAT[d.categoria]} a ${aluno().nome}`); guardar('Lançamento criado.'); },
      novasPropinas(f) {
        App.require('financeiro', 2); if (!ui.validate(f)) return; const d = ui.readForm(f);
        if (d.de > d.ate) throw new Error('O mês inicial não pode ser posterior ao final.');
        let [y, m] = d.de.split('-').map(Number); let n = 0;
        while (`${y}-${String(m).padStart(2, '0')}` <= d.ate && n < 24) {
          const ref = `${y}-${String(m).padStart(2, '0')}`;
          if (!App.db.pagamentos.some((p) => p.alunoId === st.id && p.categoria === 'propina' && p.ref === ref && !p.oculto)) { biz.lancar(aluno(), 'propina', { ref, valor: u.round2(d.valor) }); n += 1; }
          m += 1; if (m > 12) { m = 1; y += 1; }
        }
        App.log(`Lançou ${n} propinas a ${aluno().nome}`); guardar(`${n} propina(s) lançada(s).`);
      },
      novaNota(f) { App.require('academico', 2); if (!ui.validate(f)) return; const d = ui.readForm(f); if (Number(d.valor) > biz.escalaDe(aluno().classe).max) throw new Error(`Nota acima do máximo (${biz.escalaDe(aluno().classe).max}) para esta classe.`); App.db.notas.push({ id: u.uid(), alunoId: st.id, disciplina: d.disciplina, periodo: d.periodo, anoLetivo: App.db.settings.anoLetivo, valor: Number(d.valor), dataProva: '', lancadoPor: App.user.username, lancadoEm: new Date().toISOString() }); guardar('Nota lançada.'); },
      avancado(f) {
        App.require('ficha', 3); const a = aluno(); const d = ui.readForm(f);
        Object.keys(d).filter((k) => k.startsWith('f_')).forEach((k) => { const c = k.slice(2); if (!BLOQ.includes(c) && c !== '__proto__') a[c] = String(d[k] ?? '').slice(0, 300); });
        const nn = String(d.novoNome || '').trim();
        if (nn) { if (!/^[A-Za-z][A-Za-z0-9_]{1,30}$/.test(nn) || BLOQ.includes(nn) || nn === '__proto__') throw new Error('Nome de campo inválido.'); a[nn] = String(d.novoValor || '').slice(0, 300); }
        a.atualizadoEm = u.today(); App.log(`Editou (avançado) ${a.nome}`); guardar('Registo actualizado.');
      },
    },
  };
})();
