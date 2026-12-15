/* ===== js/views/calendario.js ===== */
/* ==========================================================================
   calendario.js — Calendário (provas, feriados, aniversários, eventos)
   e sub-aba Escalas de serviço
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const u = App.u;
  const { esc } = u;
  const ui = App.ui;
  const biz = App.biz;

  const TIPOS = [
    { v: 'feriado', l: 'Feriado' },
    { v: 'reuniao', l: 'Reunião' },
    { v: 'actividade', l: 'Actividade escolar' },
    { v: 'outro', l: 'Outro' },
  ];
  const TIPO_LABEL = { feriado: 'Feriado', reuniao: 'Reunião', actividade: 'Actividade', outro: 'Outro', prova: 'Prova', aniversario: 'Aniversário (funcionário)', 'aniversario-aluno': 'Aniversário (aluno)' };
  const FILTROS = [
    { k: 'feriados', l: 'Feriados' },
    { k: 'provas', l: 'Provas' },
    { k: 'anivFunc', l: 'Aniversários de funcionários' },
    { k: 'anivAlunos', l: 'Aniversários de alunos' },
    { k: 'outros', l: 'Outros eventos' },
  ];
  const TURNOS_ESCALA = ['Manhã', 'Tarde', 'Noite', 'Integral'];

  const subs = () => [
    App.can('calendario') && { id: 'calendario', label: 'Calendário', icon: 'calendar' },
    App.can('escalas') && { id: 'escalas', label: 'Escalas', icon: 'clock' },
  ].filter(Boolean);

  const monthBounds = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    return { y, m, de: `${ym}-01`, ate: u.toISO(new Date(y, m, 0)) };
  };
  const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${u.pad(d.getMonth() + 1)}`; };

  App.views.calendario = {
    title: 'Calendário',
    state: { sub: '', ym: '', filtros: { feriados: true, provas: true, anivFunc: true, anivAlunos: false, outros: true }, escMes: '', escFunc: '' },

    render(el) {
      const st = this.state;
      const list = subs();
      if (!list.some((s) => s.id === st.sub)) st.sub = list[0]?.id || '';
      if (!/^\d{4}-\d{2}$/.test(st.ym)) st.ym = u.currentMonth();
      if (!/^\d{4}-\d{2}$/.test(st.escMes)) st.escMes = u.currentMonth();
      const body = st.sub === 'escalas' ? this.renderEscalas() : this.renderCal();
      el.innerHTML = `
        ${ui.pageHead('Calendário', 'Provas, feriados, aniversários, eventos e escalas')}
        ${ui.tabs(list, st.sub)}
        ${ui.panel(st.sub, body)}`;
    },

    /* ---------- Grelha mensal ---------- */
    renderCal() {
      const st = this.state;
      const { y, m, de, ate } = monthBounds(st.ym);
      const primeiro = new Date(y, m - 1, 1);
      const offset = (primeiro.getDay() + 6) % 7; // segunda-feira = 0
      const inicio = u.addDays(de, -offset);
      const totalCells = Math.ceil((offset + Number(ate.slice(8))) / 7) * 7;
      const fim = u.addDays(inicio, totalCells - 1);
      const itens = biz.eventosEntre(inicio, fim, st.filtros);
      const porDia = {};
      itens.forEach((e) => { (porDia[e.data] = porDia[e.data] || []).push(e); });
      const hoje = u.today();

      const cells = [];
      for (let i = 0; i < totalCells; i++) {
        const iso = u.addDays(inicio, i);
        const lst = porDia[iso] || [];
        const d = Number(iso.slice(8));
        const fora = iso.slice(0, 7) !== st.ym;
        const label = `${d} de ${u.MESES[Number(iso.slice(5, 7)) - 1]}${lst.length ? `: ${lst.map((e) => e.titulo).join('; ')}` : ': sem eventos'}`;
        cells.push(`<li class="cal__day ${fora ? 'is-out' : ''} ${iso === hoje ? 'is-today' : ''}">
          <button type="button" class="cal__btn" data-action="dia" data-date="${iso}" aria-label="${esc(label)}">
            <span class="cal__num" aria-hidden="true">${d}</span>
            <span class="cal__items" aria-hidden="true">${lst.slice(0, 3).map((e) => `<span class="cal__item cal__item--${esc(e.tipo)}">${esc(e.titulo)}</span>`).join('')}${lst.length > 3 ? `<span class="small muted">+${lst.length - 3}</span>` : ''}</span>
          </button></li>`);
      }

      const doMes = itens.filter((e) => e.data >= de && e.data <= ate);
      return `
        <section class="card">
          <div class="card__head">
            <div class="cal-nav">
              ${ui.btn('Mês anterior', 'mes', { iconOnly: true, icon: 'chev-l', data: { n: '-1' } })}
              <h2 class="cal-nav__title" aria-live="polite">${esc(u.fmtMonth(st.ym))}</h2>
              ${ui.btn('Mês seguinte', 'mes', { iconOnly: true, icon: 'chev-r', data: { n: '1' } })}
              ${ui.btn('Hoje', 'mes', { sm: true, data: { n: '0' } })}
            </div>
            <div class="btn-row">
              ${App.can('calendario', 2) ? ui.btn('Novo evento', 'novoEvento', { kind: 'primary', icon: 'plus' }) : ''}
              ${ui.btn('Imprimir agenda', 'imprimirAgenda', { icon: 'print' })}
            </div>
          </div>
          <fieldset class="fieldset"><legend>Mostrar</legend><div class="check-grid">
            ${FILTROS.map((f) => ui.field({ name: `flt_${f.k}`, type: 'checkbox', label: f.l, value: st.filtros[f.k] !== false, change: 'filtro' })).join('')}
          </div></fieldset>
          <div class="legend" aria-hidden="true">
            ${['feriado', 'prova', 'aniversario', 'reuniao', 'actividade'].map((t) => `<span class="legend__item"><span class="cal__item is-dot cal__item--${t}"></span>${esc(TIPO_LABEL[t])}</span>`).join('')}
          </div>
          <ol class="cal" aria-label="Dias de ${esc(u.fmtMonth(st.ym))}">
            ${u.DIAS_SEMANA.map((d) => `<li class="cal__wd" aria-hidden="true">${d}</li>`).join('')}
            ${cells.join('')}
          </ol>
        </section>
        <section class="card">
          <h2>Agenda de ${esc(u.fmtMonth(st.ym))}</h2>
          ${this.agendaTabela(doMes)}
        </section>`;
    },

    agendaTabela(lista, print = false) {
      return ui.table({
        rows: lista, caption: 'Agenda do mês', empty: 'Sem eventos neste mês.', cards: !print,
        cols: [
          { label: 'Data', get: (e) => `${u.fmtDate(e.data)} (${u.DIAS_SEMANA[(u.parseISO(e.data).getDay() + 6) % 7]})` },
          { label: 'Tipo', html: (e) => `<span class="legend__item"><span class="cal__item is-dot cal__item--${esc(e.tipo)}" aria-hidden="true"></span>${esc(TIPO_LABEL[e.tipo] || e.tipo)}</span>` },
          { label: 'Evento', key: 'titulo' },
          { label: 'Detalhes', key: 'desc' },
        ],
      });
    },

    eventoForm(e = {}) {
      return `<form data-form="salvarEvento" data-id="${esc(e.id || '')}" novalidate>
        ${ui.fields([
          { name: 'titulo', label: 'Título', required: true, value: e.titulo, full: true, minlength: 2 },
          { name: 'data', label: 'Data', type: 'date', required: true, value: e.data && !e.data.startsWith('2000-') ? e.data : (e.data ? `${new Date().getFullYear()}${e.data.slice(4)}` : '') },
          { name: 'tipo', label: 'Tipo', type: 'select', options: TIPOS, required: true, value: e.tipo || 'actividade', placeholder: false },
          { name: 'anual', label: 'Repete todos os anos (ex.: feriados)', type: 'checkbox', value: !!e.anual, full: true },
          { name: 'descricao', label: 'Descrição', type: 'textarea', rows: 2, value: e.descricao, full: true },
        ])}
        ${ui.formActions(e.id ? 'Guardar' : 'Adicionar evento')}
      </form>`;
    },

    /* ---------- Escalas ---------- */
    renderEscalas() {
      const st = this.state;
      const pode2 = App.can('escalas', 2);
      const pode3 = App.can('escalas', 3);
      const lista = App.db.escalas
        .filter((e) => e.data.startsWith(st.escMes) && (!st.escFunc || e.funcId === st.escFunc))
        .map((e) => ({ e, f: biz.funcById(e.funcId) }))
        .sort((a, b) => a.e.data.localeCompare(b.e.data) || TURNOS_ESCALA.indexOf(a.e.turno) - TURNOS_ESCALA.indexOf(b.e.turno));
      const funcs = App.db.funcionarios.filter((f) => f.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome)).map((f) => ({ v: f.id, l: `${f.nome} (${f.categoria || ''})` }));
      return `
        <form class="card filters" data-form="noop">
          ${ui.field({ name: 'escMes', label: 'Mês', type: 'month', value: st.escMes, change: 'escFiltro' })}
          ${ui.field({ name: 'escFunc', label: 'Funcionário', type: 'select', options: funcs, value: st.escFunc, placeholder: 'Todos', change: 'escFiltro' })}
          <div class="btn-row">
            ${pode2 ? ui.btn('Nova escala', 'novaEscala', { kind: 'primary', icon: 'plus' }) : ''}
            ${lista.length ? ui.btn('Imprimir', 'imprimirEscala', { icon: 'print' }) : ''}
          </div>
        </form>
        ${!funcs.length ? '<p class="callout callout--warning">Registe funcionários em Finanças › Funcionários para criar escalas.</p>' : ''}
        <section class="card">
          <h2>Escalas de ${esc(u.fmtMonth(st.escMes))}</h2>
          ${this.escalaTabela(lista, pode2, pode3)}
        </section>`;
    },

    escalaTabela(lista, pode2 = false, pode3 = false) {
      return ui.table({
        rows: lista, caption: 'Escalas de serviço', empty: 'Sem escalas neste mês.', cards: pode2,
        cols: [
          { label: 'Data', get: ({ e }) => `${u.fmtDate(e.data)} (${u.DIAS_SEMANA[(u.parseISO(e.data).getDay() + 6) % 7]})` },
          { label: 'Turno', key: 'turno', get: ({ e }) => e.turno },
          { label: 'Funcionário', get: ({ f }) => f?.nome || '(removido)' },
          { label: 'Função / local', get: ({ e }) => e.funcao },
          { label: 'Observações', get: ({ e }) => e.obs || '' },
          ...(pode2 ? [{ label: 'Acções', cls: 'actions', html: ({ e }) => `<div class="btn-row">
            ${ui.btn('Editar', 'editarEscala', { sm: true, iconOnly: true, icon: 'edit', data: { id: e.id } })}
            ${pode3 ? ui.btn('Eliminar', 'eliminarEscala', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: e.id } }) : ''}</div>` }] : []),
        ],
      });
    },

    escalaForm(e = {}) {
      const funcs = App.db.funcionarios.filter((f) => f.ativo !== false || f.id === e.funcId).sort((a, b) => a.nome.localeCompare(b.nome)).map((f) => ({ v: f.id, l: f.nome }));
      return `<form data-form="salvarEscala" data-id="${esc(e.id || '')}" novalidate>
        ${ui.fields([
          { name: 'funcId', label: 'Funcionário', type: 'select', options: funcs, required: true, value: e.funcId, full: true },
          { name: 'data', label: 'Data', type: 'date', required: true, value: e.data || u.today() },
          { name: 'turno', label: 'Turno', type: 'select', options: TURNOS_ESCALA, required: true, value: e.turno },
          { name: 'funcao', label: 'Função / local', required: true, value: e.funcao, placeholder: 'Ex.: Portaria, Recreio, Vigilância de prova' },
          e.id ? null : { name: 'repetirAte', label: 'Repetir semanalmente até (opcional)', type: 'date' },
          { name: 'obs', label: 'Observações', value: e.obs, full: true },
        ])}
        ${ui.formActions(e.id ? 'Guardar' : 'Criar escala')}
      </form>`;
    },

    /* ---------- Eventos ---------- */
    changes: {
      filtro(el) { this.state.filtros[el.name.replace('flt_', '')] = el.checked; App.refresh(); },
      escFiltro(el) {
        if (el.name === 'escMes' && !/^\d{4}-\d{2}$/.test(el.value)) return;
        this.state[el.name] = el.value; App.refresh();
      },
    },
    forms: {
      noop() {},
      salvarEvento(form) {
        App.require('calendario', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        if (!TIPOS.some((t) => t.v === d.tipo)) { ui.fieldError(form, 'tipo', 'Tipo inválido.'); return; }
        const id = form.dataset.id;
        const dados = { titulo: d.titulo, data: d.data, tipo: d.tipo, anual: !!d.anual, descricao: d.descricao };
        if (id) {
          const e = App.db.eventos.find((x) => x.id === id);
          if (!e) throw new Error('Evento não encontrado.');
          Object.assign(e, dados);
        } else App.db.eventos.push({ id: u.uid(), ...dados });
        App.log(`${id ? 'Editou' : 'Criou'} evento "${d.titulo}" (${u.fmtDate(d.data)})`);
        if (!App.save()) return;
        ui.closeModal(); ui.toast('Evento guardado.', 'success'); App.refresh();
      },
      salvarEscala(form) {
        App.require('escalas', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const id = form.dataset.id;
        if (!biz.funcById(d.funcId)) { ui.fieldError(form, 'funcId', 'Funcionário inválido.'); return; }
        const datas = [d.data];
        if (!id && d.repetirAte) {
          if (d.repetirAte < d.data) { ui.fieldError(form, 'repetirAte', 'Deve ser posterior à data inicial.'); return; }
          let x = u.addDays(d.data, 7);
          while (x <= d.repetirAte && datas.length < 60) { datas.push(x); x = u.addDays(x, 7); }
        }
        const conflito = datas.find((dt) => App.db.escalas.some((e) => e.id !== id && e.funcId === d.funcId && e.data === dt && (e.turno === d.turno || e.turno === 'Integral' || d.turno === 'Integral')));
        if (conflito) { ui.fieldError(form, 'turno', `Conflito: o funcionário já está escalado em ${u.fmtDate(conflito)} neste turno.`); return; }
        if (id) {
          const e = App.db.escalas.find((x) => x.id === id);
          if (!e) throw new Error('Escala não encontrada.');
          Object.assign(e, { funcId: d.funcId, data: d.data, turno: d.turno, funcao: d.funcao, obs: d.obs });
        } else {
          datas.forEach((dt) => App.db.escalas.push({ id: u.uid(), funcId: d.funcId, data: dt, turno: d.turno, funcao: d.funcao, obs: d.obs }));
        }
        App.log(`${id ? 'Editou' : 'Criou'} escala de ${biz.funcById(d.funcId).nome} (${datas.length} dia(s))`);
        if (!App.save()) return;
        ui.closeModal(); ui.toast(`${datas.length} escala(s) guardada(s).`, 'success'); App.refresh();
      },
    },
    actions: {
      mes(t) {
        const n = Number(t.dataset.n);
        this.state.ym = n === 0 ? u.currentMonth() : shiftMonth(this.state.ym, n);
        App.refresh();
      },
      dia(t) {
        const iso = t.dataset.date;
        const lista = biz.eventosEntre(iso, iso, this.state.filtros);
        const pode2 = App.can('calendario', 2);
        const pode3 = App.can('calendario', 3);
        ui.openModal({
          title: `${u.fmtDate(iso)} · ${u.DIAS_SEMANA[(u.parseISO(iso).getDay() + 6) % 7]}`,
          html: `${lista.length ? `<ul class="list">${lista.map((e) => `
            <li class="list__item">
              <span class="cal__item is-dot cal__item--${esc(e.tipo)}" aria-hidden="true"></span>
              <div class="list__main"><p class="list__title">${esc(e.titulo)}</p><p class="list__meta">${esc(TIPO_LABEL[e.tipo] || e.tipo)}${e.desc ? ` · ${esc(e.desc)}` : ''}</p></div>
              ${e.src === 'evento' && pode2 ? `<div class="btn-row">
                ${ui.btn('Editar evento', 'editarEvento', { sm: true, iconOnly: true, icon: 'edit', data: { id: e.id } })}
                ${pode3 ? ui.btn('Eliminar evento', 'eliminarEvento', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: e.id } }) : ''}</div>` : ''}
            </li>`).join('')}</ul>` : '<p class="empty">Sem eventos neste dia.</p>'}
            <div class="form-actions">
              <button type="button" class="btn btn--ghost" data-close>Fechar</button>
              ${pode2 ? ui.btn('Adicionar evento neste dia', 'novoEvento', { kind: 'primary', icon: 'plus', data: { date: iso } }) : ''}
            </div>`,
        });
      },
      novoEvento(t) {
        App.require('calendario', 2);
        ui.openModal({ title: 'Novo evento', html: this.eventoForm({ data: t?.dataset?.date || u.today() }) });
      },
      editarEvento(t) {
        App.require('calendario', 2);
        const e = App.db.eventos.find((x) => x.id === t.dataset.id);
        if (e) ui.openModal({ title: 'Editar evento', html: this.eventoForm(e) });
      },
      async eliminarEvento(t) {
        App.require('calendario', 3);
        const e = App.db.eventos.find((x) => x.id === t.dataset.id);
        if (!e) return;
        ui.closeModal();
        if (!(await ui.confirm(`Eliminar o evento "${e.titulo}"?`, { danger: true, ok: 'Eliminar' }))) return;
        App.db.eventos = App.db.eventos.filter((x) => x !== e);
        App.log(`Eliminou evento "${e.titulo}"`);
        if (App.save()) ui.toast('Evento eliminado.', 'success');
        App.refresh();
      },
      imprimirAgenda() {
        const { de, ate } = monthBounds(this.state.ym);
        ui.printHTML(`Agenda — ${u.fmtMonth(this.state.ym)}`, this.agendaTabela(biz.eventosEntre(de, ate, this.state.filtros), true));
      },
      novaEscala() { App.require('escalas', 2); ui.openModal({ title: 'Nova escala', html: this.escalaForm() }); },
      editarEscala(t) {
        App.require('escalas', 2);
        const e = App.db.escalas.find((x) => x.id === t.dataset.id);
        if (e) ui.openModal({ title: 'Editar escala', html: this.escalaForm(e) });
      },
      async eliminarEscala(t) {
        App.require('escalas', 3);
        const e = App.db.escalas.find((x) => x.id === t.dataset.id);
        if (!e || !(await ui.confirm('Eliminar esta escala?', { danger: true, ok: 'Eliminar' }))) return;
        App.db.escalas = App.db.escalas.filter((x) => x !== e);
        App.log('Eliminou uma escala');
        if (App.save()) ui.toast('Escala eliminada.', 'success');
        App.refresh();
      },
      imprimirEscala() {
        const st = this.state;
        const lista = App.db.escalas.filter((e) => e.data.startsWith(st.escMes) && (!st.escFunc || e.funcId === st.escFunc))
          .map((e) => ({ e, f: biz.funcById(e.funcId) })).sort((a, b) => a.e.data.localeCompare(b.e.data));
        ui.printHTML(`Escalas de serviço — ${u.fmtMonth(st.escMes)}`, this.escalaTabela(lista));
      },
    },
  };
})();

