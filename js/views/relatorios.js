/* ===== js/views/relatorios.js ===== */
/* ==========================================================================
   relatorios.js — Relatórios: Finanças, Académico e Estatístico
   (cada sub-aba tem o seu próprio privilégio)
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const u = App.u;
  const { esc } = u;
  const ui = App.ui;
  const biz = App.biz;
  const CAT = App.CATEGORIAS;

  const subs = () => [
    App.can('rel_financas') && { id: 'rel_financas', label: 'Finanças', icon: 'wallet' },
    App.can('rel_academico') && { id: 'rel_academico', label: 'Académico', icon: 'book' },
    App.can('rel_estatistico') && { id: 'rel_estatistico', label: 'Estatístico', icon: 'chart' },
  ].filter(Boolean);

  const contar = (arr, fn) => {
    const m = new Map();
    arr.forEach((x) => { const k = fn(x) || 'Não indicado'; m.set(k, (m.get(k) || 0) + 1); });
    return [...m.entries()].map(([label, value]) => ({ label, value }));
  };

  App.views.relatorios = {
    title: 'Relatórios',
    state: { sub: '', de: '', ate: '', classe: '', periodo: '' },

    render(el) {
      const st = this.state;
      const list = subs();
      if (!list.some((s) => s.id === st.sub)) st.sub = list[0]?.id || '';
      if (!st.de) st.de = `${new Date().getFullYear()}-01-01`;
      if (!st.ate) st.ate = u.today();
      const r = this.build();
      el.innerHTML = `
        ${ui.pageHead('Relatórios', 'Finanças, aproveitamento académico e estatísticas', `
          ${ui.btn('Imprimir', 'imprimir', { icon: 'print' })}
          ${ui.btn('Exportar CSV', 'exportar', { icon: 'download' })}`)}
        ${ui.tabs(list, st.sub)}
        ${ui.panel(st.sub, r.html)}`;
    },

    /** Constrói o relatório activo: devolve { html, printHtml, title, csv }. */
    build() {
      const fn = { rel_financas: () => this.financas(), rel_academico: () => this.academico(), rel_estatistico: () => this.estatistico() }[this.state.sub];
      return fn ? fn() : { html: '<p class="empty">Sem acesso a relatórios.</p>', printHtml: '', title: '', csv: [] };
    },

    /* ---------- Finanças ---------- */
    financas() {
      const st = this.state;
      const s = App.db.settings;
      const m = biz.movimentos(st.de, st.ate);
      const classeDe = (p) => biz.alunoById(p.alunoId)?.classe || '—';

      const porCat = Object.keys(CAT).map((c) => ({ label: CAT[c], value: u.sum(m.entradas.filter((p) => p.categoria === c), (p) => p.valor) })).filter((x) => x.value);
      const porClasse = s.classes.map((c) => ({ label: c, value: u.sum(m.entradas.filter((p) => classeDe(p) === c), (p) => p.valor) }));
      const meses = {};
      m.entradas.forEach((p) => { const k = p.dataPag.slice(0, 7); meses[k] = (meses[k] || 0) + (Number(p.valor) || 0); });
      const porMes = Object.keys(meses).sort().map((k) => ({ label: u.fmtMonth(k), value: u.round2(meses[k]) }));
      const salCat = {};
      m.salarios.forEach((x) => { const c = biz.funcById(x.funcId)?.categoria || '—'; salCat[c] = (salCat[c] || 0) + (Number(x.liquido) || 0); });
      const despCat = {};
      m.despesas.forEach((d) => { despCat[d.categoria] = (despCat[d.categoria] || 0) + (Number(d.valor) || 0); });
      const devedores = new Map();
      biz.alertasAtraso().forEach((x) => {
        const cur = devedores.get(x.a.id) || { a: x.a, n: 0, total: 0, maxDias: 0 };
        cur.n += 1; cur.total += Number(x.p.valor) || 0; cur.maxDias = Math.max(cur.maxDias, x.e.dias);
        devedores.set(x.a.id, cur);
      });
      const dev = [...devedores.values()].sort((a, b) => b.total - a.total);

      const resumo = `
        <div class="kpis">
          ${ui.kpi('Entradas', u.fmtMoney(m.tE), { icon: 'cash' })}
          ${ui.kpi('Salários pagos', u.fmtMoney(m.tS), { kind: 'warning' })}
          ${ui.kpi('Despesas', u.fmtMoney(m.tD), { kind: 'warning' })}
          ${ui.kpi('Resultado', u.fmtMoney(m.resultado), { kind: m.resultado < 0 ? 'danger' : 'info' })}
          ${ui.kpi('Saldo em caixa', u.fmtMoney(biz.saldoCaixa()), { icon: 'wallet' })}
        </div>`;
      const corpo = `
        <div class="grid grid--2">
          <section class="card"><h2>Entradas por categoria</h2>${ui.bars(porCat, u.fmtMoney)}</section>
          <section class="card"><h2>Entradas por classe</h2>${ui.bars(porClasse, u.fmtMoney)}</section>
          <section class="card"><h2>Entradas por mês</h2>${ui.bars(porMes, u.fmtMoney)}</section>
          <section class="card"><h2>Saídas</h2>
            <h3>Salários por categoria</h3>${ui.bars(Object.entries(salCat).map(([label, value]) => ({ label, value: u.round2(value) })), u.fmtMoney)}
            <h3>Despesas por categoria</h3>${ui.bars(Object.entries(despCat).map(([label, value]) => ({ label, value: u.round2(value) })), u.fmtMoney)}
          </section>
        </div>
        <section class="card"><h2>Alunos com pagamentos em atraso (${dev.length})</h2>
          ${ui.table({
            rows: dev, caption: 'Devedores', empty: 'Sem atrasos.',
            cols: [
              { label: 'Aluno', get: (d) => d.a.nome }, { label: 'Classe', get: (d) => d.a.classe },
              { label: 'Encarregado', get: (d) => `${d.a.encNome || ''} ${d.a.encTelefone || ''}` },
              { label: 'Nº', cls: 'num', get: (d) => d.n }, { label: 'Maior atraso', cls: 'num', get: (d) => `${d.maxDias} dias` },
              { label: 'Total', cls: 'num', get: (d) => u.fmtMoney(d.total) },
            ],
          })}
        </section>`;
      const filtros = `
        <form class="card filters" data-form="noop" aria-label="Período">
          ${ui.field({ name: 'de', label: 'De', type: 'date', value: st.de, change: 'filtro' })}
          ${ui.field({ name: 'ate', label: 'Até', type: 'date', value: st.ate, change: 'filtro' })}
        </form>`;
      const csv = [['Secção', 'Item', 'Valor']];
      porCat.forEach((x) => csv.push(['Entradas por categoria', x.label, x.value]));
      porClasse.forEach((x) => csv.push(['Entradas por classe', x.label, x.value]));
      porMes.forEach((x) => csv.push(['Entradas por mês', x.label, x.value]));
      Object.entries(salCat).forEach(([k, v]) => csv.push(['Salários', k, u.round2(v)]));
      Object.entries(despCat).forEach(([k, v]) => csv.push(['Despesas', k, u.round2(v)]));
      csv.push(['Resumo', 'Entradas', m.tE], ['Resumo', 'Saídas', m.saidas], ['Resumo', 'Resultado', m.resultado]);
      dev.forEach((d) => csv.push(['Atrasos', d.a.nome, u.round2(d.total)]));
      return { html: filtros + resumo + corpo, printHtml: `<p>Período: ${esc(u.fmtDate(st.de))} a ${esc(u.fmtDate(st.ate))}</p>${resumo}${corpo}`, title: 'Relatório financeiro', csv };
    },

    /* ---------- Académico ---------- */
    academico() {
      const st = this.state;
      const s = App.db.settings;
      const ativos = App.db.alunos.filter((a) => a.estado === 'Activo');
      const classes = st.classe ? [st.classe] : s.classes;

      const porClasse = classes.map((c) => {
        const al = ativos.filter((a) => a.classe === c);
        let aval = 0; let aptos = 0; let somaMedias = 0;
        al.forEach((a) => {
          const r = biz.resumoAluno(a, s.anoLetivo, st.periodo);
          if (r.mediaGeral != null) { aval += 1; somaMedias += r.mediaGeral; if (r.sit.k === 'apto') aptos += 1; }
        });
        return { classe: c, total: al.length, aval, aptos, nao: aval - aptos, media: aval ? u.round2(somaMedias / aval) : null, pct: aval ? Math.round((aptos / aval) * 100) : null };
      });

      let discHTML = '';
      let naoAptos = [];
      if (st.classe) {
        const al = ativos.filter((a) => a.classe === st.classe);
        const discs = (s.disciplinas[st.classe] || []).map((d) => {
          const medias = al.map((a) => biz.mediaDisc(a.id, d, s.anoLetivo, st.periodo)).filter((x) => x != null);
          return { label: d, value: medias.length ? u.round2(medias.reduce((t, x) => t + x, 0) / medias.length) : 0, n: medias.length, neg: medias.filter((x) => x < Number(s.notaMinima)).length };
        });
        discHTML = `<section class="card"><h2>Média por disciplina · ${esc(st.classe)}</h2>${ui.bars(discs, (v) => u.fmtNum(v, 2))}
          ${ui.table({ rows: discs, caption: 'Disciplinas', cols: [{ label: 'Disciplina', key: 'label' }, { label: 'Avaliados', cls: 'num', key: 'n' }, { label: 'Média', cls: 'num', get: (x) => (x.n ? u.fmtNum(x.value, 2) : '—') }, { label: 'Negativas', cls: 'num', key: 'neg' }] })}</section>`;
        naoAptos = al.map((a) => ({ a, r: biz.resumoAluno(a, s.anoLetivo, st.periodo) })).filter((x) => x.r.sit.k === 'nao');
      } else {
        naoAptos = ativos.map((a) => ({ a, r: biz.resumoAluno(a, s.anoLetivo, st.periodo) })).filter((x) => x.r.sit.k === 'nao');
      }

      const tabela = ui.table({
        rows: porClasse, caption: 'Aproveitamento por classe',
        cols: [
          { label: 'Classe', key: 'classe' }, { label: 'Alunos', cls: 'num', key: 'total' }, { label: 'Avaliados', cls: 'num', key: 'aval' },
          { label: 'Aptos', cls: 'num', key: 'aptos' }, { label: 'Não aptos', cls: 'num', key: 'nao' },
          { label: 'Média', cls: 'num', get: (x) => (x.media != null ? u.fmtNum(x.media, 2) : '—') },
          { label: 'Aproveitamento', cls: 'num', get: (x) => (x.pct != null ? `${x.pct}%` : '—') },
        ],
      });
      const naoHTML = `<section class="card"><h2>Alunos não aptos (${naoAptos.length})</h2>${ui.table({
        rows: naoAptos, caption: 'Alunos não aptos', empty: 'Nenhum aluno não apto.',
        cols: [
          { label: 'Aluno', get: (x) => x.a.nome }, { label: 'Classe', get: (x) => `${x.a.classe} ${x.a.turma || ''}` },
          { label: 'Média', cls: 'num', get: (x) => u.fmtNum(x.r.mediaGeral, 2) }, { label: 'Negativas', cls: 'num', get: (x) => x.r.negativas },
        ],
      })}</section>`;
      const corpo = `
        <section class="card"><h2>Aproveitamento por classe · ${esc(s.anoLetivo)}${st.periodo ? ` · ${esc(st.periodo)}` : ''}</h2>
          ${ui.bars(porClasse.filter((x) => x.pct != null).map((x) => ({ label: x.classe, value: x.pct })), (v) => `${v}%`)}
          ${tabela}
        </section>${discHTML}${naoHTML}`;
      const filtros = `
        <form class="card filters" data-form="noop">
          ${ui.field({ name: 'classe', label: 'Classe', type: 'select', options: s.classes, value: st.classe, placeholder: 'Todas', change: 'filtro' })}
          ${ui.field({ name: 'periodo', label: 'Período', type: 'select', options: s.periodos, value: st.periodo, placeholder: 'Ano completo (média)', change: 'filtro' })}
        </form>`;
      const csv = [['Classe', 'Alunos', 'Avaliados', 'Aptos', 'Não aptos', 'Média', 'Aproveitamento %']];
      porClasse.forEach((x) => csv.push([x.classe, x.total, x.aval, x.aptos, x.nao, x.media ?? '', x.pct ?? '']));
      csv.push([]); csv.push(['Não aptos', 'Classe', 'Média', 'Negativas']);
      naoAptos.forEach((x) => csv.push([x.a.nome, x.a.classe, x.r.mediaGeral, x.r.negativas]));
      return { html: filtros + corpo, printHtml: corpo, title: 'Relatório académico', csv };
    },

    /* ---------- Estatístico ---------- */
    estatistico() {
      const s = App.db.settings;
      const al = App.db.alunos;
      const ativos = al.filter((a) => a.estado === 'Activo');
      const faixa = (a) => {
        const i = u.ageFrom(a.dataNasc);
        if (i == null) return 'Não indicado';
        if (i < 6) return 'Menos de 6 anos';
        if (i <= 9) return '6 a 9 anos';
        if (i <= 12) return '10 a 12 anos';
        if (i <= 15) return '13 a 15 anos';
        return '16 anos ou mais';
      };
      const blocos = [
        ['Alunos activos por classe', s.classes.map((c) => ({ label: c, value: ativos.filter((a) => a.classe === c).length }))],
        ['Alunos por género (activos)', contar(ativos, (a) => a.genero)],
        ['Alunos por situação', contar(al, (a) => a.estado)],
        ['Alunos por turno (activos)', contar(ativos, (a) => a.turno)],
        ['Faixa etária (activos)', contar(ativos, faixa)],
        ['Funcionários por categoria', contar(App.db.funcionarios.filter((f) => f.ativo !== false), (f) => f.categoria)],
      ];
      const kpis = `<div class="kpis">
        ${ui.kpi('Alunos registados', String(al.length), { icon: 'users' })}
        ${ui.kpi('Alunos activos', String(ativos.length), { kind: 'info' })}
        ${ui.kpi('Funcionários activos', String(App.db.funcionarios.filter((f) => f.ativo !== false).length), { icon: 'briefcase' })}
        ${ui.kpi('Rácio aluno/docente', (() => { const d = App.db.funcionarios.filter((f) => f.ativo !== false && f.categoria === 'Docente').length; return d ? u.fmtNum(ativos.length / d, 1) : '—'; })(), { kind: 'warning' })}
      </div>`;
      const corpo = `${kpis}<div class="grid grid--2">${blocos.map(([t, items]) => `<section class="card"><h2>${esc(t)}</h2>${ui.bars(items)}</section>`).join('')}</div>`;
      const csv = [['Indicador', 'Item', 'Quantidade']];
      blocos.forEach(([t, items]) => items.forEach((i) => csv.push([t, i.label, i.value])));
      return { html: corpo, printHtml: corpo, title: 'Relatório estatístico', csv };
    },

    changes: {
      filtro(el) {
        if (el.type === 'date' && el.value && !u.isValidISO(el.value)) return;
        this.state[el.name] = el.value;
        App.refresh();
      },
    },
    forms: { noop() {} },
    actions: {
      imprimir() { const r = this.build(); if (r.title) ui.printHTML(r.title, r.printHtml); },
      exportar() { const r = this.build(); if (r.csv.length) ui.exportCSV(r.title.toLowerCase().replace(/\s+/g, '-'), r.csv); },
    },
  };
})();

