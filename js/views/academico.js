/* ===== js/views/academico.js ===== */
/* ==========================================================================
   academico.js — Notas, disciplinas e datas de provas
   Professores (nível "Lançar / Editar") lançam e corrigem notas,
   mas só o nível "Total" pode eliminar notas.
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const u = App.u;
  const { esc } = u;
  const ui = App.ui;
  const biz = App.biz;

  const SUBS = [
    { id: 'lancar', label: 'Lançar notas', icon: 'edit' },
    { id: 'aluno', label: 'Notas do aluno', icon: 'id' },
    { id: 'provas', label: 'Datas de provas', icon: 'calendar' },
    { id: 'disciplinas', label: 'Disciplinas', icon: 'book' },
  ];

  const alunosDaTurma = (classe, turma) => App.db.alunos
    .filter((a) => a.estado === 'Activo' && a.classe === classe && (!turma || a.turma === turma))
    .sort((a, b) => a.nome.localeCompare(b.nome));

  const findNota = (alunoId, disciplina, periodo, ano) => App.db.notas.find((n) => n.alunoId === alunoId && n.disciplina === disciplina && n.periodo === periodo && n.anoLetivo === ano);

  /** Cria ou actualiza uma nota (com registo de quem lançou). */
  const upsertNota = (alunoId, disciplina, periodo, ano, valor, dataProva) => {
    const n = findNota(alunoId, disciplina, periodo, ano);
    if (n) {
      if (n.valor === valor && (n.dataProva || '') === (dataProva || '')) return 'igual';
      n.valor = valor;
      n.dataProva = dataProva || n.dataProva || '';
      n.atualizadoPor = App.user.username;
      n.atualizadoEm = new Date().toISOString();
      return 'editada';
    }
    App.db.notas.push({ id: u.uid(), alunoId, disciplina, periodo, anoLetivo: ano, valor, dataProva: dataProva || '', lancadoPor: App.user.username, lancadoEm: new Date().toISOString() });
    return 'nova';
  };

  const classeCtx = () => { const st = App.views.academico.state; return st.classe || App.biz.alunoById(st.alunoId)?.classe || ''; };
  const parseNota = (v) => {
    const s = String(v ?? '').trim().replace(',', '.');
    if (s === '') return { vazio: true };
    const n = Number(s);
    const max = App.biz.escalaDe(classeCtx()).max;
    if (!Number.isFinite(n) || n < 0 || n > max) return { erro: `Nota inválida (0 a ${max}).` };
    return { valor: Math.round(n * 10) / 10 };
  };

  App.views.academico = {
    title: 'Académico',
    state: { sub: 'lancar', classe: '', turma: '', disciplina: '', periodo: '', dataProva: '', alunoClasse: '', alunoId: '', ano: '', provaClasse: '', discClasse: '' },

    render(el) {
      const s = App.db.settings;
      if (!this.state.ano) this.state.ano = s.anoLetivo;
      if (!SUBS.some((x) => x.id === this.state.sub)) this.state.sub = 'lancar';
      const body = {
        lancar: () => this.renderLancar(),
        aluno: () => this.renderAluno(),
        provas: () => this.renderProvas(),
        disciplinas: () => this.renderDisciplinas(),
      }[this.state.sub]();

      el.innerHTML = `
        ${ui.pageHead('Académico', `Ano lectivo ${this.state.ano} · Apto com média ≥ ${s.notaMinima} valores (escala 0–${s.notaMax}; 0–${s.notaMaxBase ?? 10} até à 6ª classe)`)}
        ${ui.tabs(SUBS, this.state.sub)}
        ${ui.panel(this.state.sub, body)}`;
    },

    /* ---------- Lançar notas por turma ---------- */
    renderLancar() {
      const s = App.db.settings;
      const st = this.state;
      const discs = st.classe ? (s.disciplinas[st.classe] || []) : [];
      if (st.disciplina && !discs.includes(st.disciplina)) st.disciplina = '';
      const pronto = st.classe && st.disciplina && st.periodo;
      const podeLancar = App.can('academico', 2);
      const podeEliminar = App.can('academico', 3);
      const lista = pronto ? alunosDaTurma(st.classe, st.turma) : [];
      const max = biz.escalaDe(st.classe).max;

      const filtros = `
        <form class="card filters" data-form="noop" aria-label="Seleccionar turma e disciplina">
          ${ui.field({ name: 'classe', label: 'Classe', type: 'select', options: s.classes, value: st.classe, required: true, change: 'sel' })}
          ${ui.field({ name: 'turma', label: 'Turma', type: 'select', options: s.turmas, value: st.turma, placeholder: 'Todas', change: 'sel' })}
          ${ui.field({ name: 'disciplina', label: 'Disciplina', type: 'select', options: discs, value: st.disciplina, required: true, change: 'sel', disabled: !st.classe })}
          ${ui.field({ name: 'periodo', label: 'Período', type: 'select', options: s.periodos, value: st.periodo, required: true, change: 'sel' })}
          ${ui.field({ name: 'ano', label: 'Ano lectivo', value: st.ano, pattern: '\\d{4}/\\d{4}', title: 'AAAA/AAAA', change: 'sel' })}
        </form>`;

      if (!pronto) return `${filtros}<p class="empty">Seleccione a classe, a disciplina e o período para lançar notas.</p>`;
      if (!lista.length) return `${filtros}<p class="empty">Não há alunos activos nesta classe/turma.</p>`;

      const dataExistente = lista.map((a) => findNota(a.id, st.disciplina, st.periodo, st.ano)?.dataProva).find(Boolean) || '';
      return `${filtros}
        <form class="card" data-form="salvarNotas" novalidate aria-labelledby="h-lanc">
          <div class="card__head">
            <h2 id="h-lanc">${esc(st.disciplina)} · ${esc(st.classe)}${st.turma ? ` ${esc(st.turma)}` : ''} · ${esc(st.periodo)}</h2>
          </div>
          ${ui.fields([
            { name: 'dataProva', label: 'Data da prova', type: 'date', value: st.dataProva || dataExistente, disabled: !podeLancar },
            { name: 'addCalendario', type: 'checkbox', label: 'Registar a data no calendário de provas', value: false, disabled: !podeLancar },
          ])}
          ${!podeEliminar && podeLancar ? '<p class="callout small">Pode lançar e corrigir notas. Para eliminar uma nota é necessário o privilégio "Total".</p>' : ''}
          ${ui.table({
            caption: 'Notas dos alunos',
            rows: lista,
            cols: [
              { label: 'Aluno', html: (a) => `<span class="strong">${esc(a.nome)}</span><br><span class="small muted">${esc(a.codigo)}</span>` },
              {
                label: `Nota (0–${max})`,
                html: (a) => {
                  const n = findNota(a.id, st.disciplina, st.periodo, st.ano);
                  return `<input class="nota-input" type="number" name="nota_${esc(a.id)}" min="0" max="${max}" step="0.1" inputmode="decimal" value="${n ? esc(n.valor) : ''}" aria-label="Nota de ${esc(a.nome)}" data-input="notaLive" data-aluno="${esc(a.id)}" ${podeLancar ? '' : 'disabled'}>`;
                },
              },
              {
                label: 'Situação',
                html: (a) => {
                  const n = findNota(a.id, st.disciplina, st.periodo, st.ano);
                  const sit = biz.situacao(n ? n.valor : null, st.classe);
                  return `<span id="sit-${esc(a.id)}">${ui.badge(sit.l, sit.k)}</span>`;
                },
              },
              { label: 'Lançado por', get: (a) => { const n = findNota(a.id, st.disciplina, st.periodo, st.ano); return n ? `${n.atualizadoPor || n.lancadoPor}` : ''; } },
            ],
          })}
          ${podeLancar ? `<div class="form-actions"><button type="submit" class="btn btn--primary">${ui.icon('check')}<span>Guardar notas</span></button></div>` : ''}
        </form>`;
    },

    /* ---------- Notas de um aluno ---------- */
    renderAluno() {
      const s = App.db.settings;
      const st = this.state;
      const lista = App.db.alunos.filter((a) => !st.alunoClasse || a.classe === st.alunoClasse);
      const a = st.alunoId ? biz.alunoById(st.alunoId) : null;
      const filtros = `
        <form class="card filters" data-form="noop" aria-label="Seleccionar aluno">
          ${ui.field({ name: 'alunoClasse', label: 'Classe', type: 'select', options: s.classes, value: st.alunoClasse, placeholder: 'Todas', change: 'sel' })}
          ${ui.field({ name: 'alunoId', label: 'Aluno', type: 'select', options: ui.alunoOptions(lista), value: st.alunoId, change: 'sel' })}
          ${ui.field({ name: 'ano', label: 'Ano lectivo', value: st.ano, pattern: '\\d{4}/\\d{4}', title: 'AAAA/AAAA', change: 'sel' })}
        </form>`;
      if (!a) return `${filtros}<p class="empty">Seleccione um aluno.</p>`;

      const r = biz.resumoAluno(a, st.ano);
      return `${filtros}
        <section class="card" aria-labelledby="h-boletim">
          <div class="card__head">
            <h2 id="h-boletim">${esc(a.nome)} · ${esc(a.classe)}</h2>
            <div class="btn-row">
              ${r.mediaGeral != null ? `<span>Média geral <strong>${esc(u.fmtNum(r.mediaGeral, 2))}</strong></span>` : ''}
              ${ui.badge(r.sit.l, r.sit.k)}
              ${ui.btn('Imprimir boletim', 'boletim', { sm: true, icon: 'print' })}
            </div>
          </div>
          ${this.boletimTabela(a, r, false)}
        </section>`;
    },

    boletimTabela(a, r, print) {
      const s = App.db.settings;
      const podeEditar = App.can('academico', 2) && !print;
      const podeEliminar = App.can('academico', 3) && !print;
      return ui.table({
        caption: 'Boletim de notas', rows: r.linhas, cards: !print,
        empty: 'Sem disciplinas configuradas para esta classe.',
        cols: [
          { label: 'Disciplina', key: 'disciplina' },
          ...s.periodos.map((p) => ({ label: p, cls: 'num', html: (l) => (l.porPer[p] ? `${esc(u.fmtNum(l.porPer[p].valor, 1))}${l.porPer[p].dataProva ? `<br><span class="small muted">${esc(u.fmtDate(l.porPer[p].dataProva))}</span>` : ''}` : '') })),
          { label: 'Média', cls: 'num', get: (l) => (l.media != null ? u.fmtNum(l.media, 2) : '') },
          { label: 'Situação', html: (l) => ui.badge(l.sit.l, l.sit.k) },
          ...(podeEditar ? [{
            label: 'Acções', cls: 'actions', html: (l) => `<div class="btn-row">
              ${ui.btn('Editar notas', 'editarDisc', { sm: true, iconOnly: true, icon: 'edit', data: { disc: l.disciplina } })}
              ${podeEliminar && l.media != null ? ui.btn('Eliminar notas', 'eliminarDisc', { sm: true, iconOnly: true, kind: 'ghost', icon: 'trash', data: { disc: l.disciplina } }) : ''}
            </div>`,
          }] : []),
        ],
      });
    },

    /* ---------- Datas de provas ---------- */
    renderProvas() {
      const st = this.state;
      const s = App.db.settings;
      const lista = App.db.provas.filter((p) => !st.provaClasse || p.classe === st.provaClasse).sort((a, b) => a.data.localeCompare(b.data));
      const pode2 = App.can('academico', 2);
      const pode3 = App.can('academico', 3);
      return `
        <div class="card filters">
          ${ui.field({ name: 'provaClasse', label: 'Classe', type: 'select', options: s.classes, value: st.provaClasse, placeholder: 'Todas', change: 'sel' })}
          <div class="btn-row">${pode2 ? ui.btn('Nova data de prova', 'novaProva', { kind: 'primary', icon: 'plus' }) : ''}</div>
        </div>
        <section class="card">
          ${ui.table({
            caption: 'Calendário de provas', rows: lista, empty: 'Sem provas agendadas.',
            cols: [
              { label: 'Data', get: (p) => u.fmtDate(p.data) },
              { label: 'Classe', get: (p) => `${p.classe}${p.turma ? ` ${p.turma}` : ''}` },
              { label: 'Disciplina', key: 'disciplina' },
              { label: 'Período', key: 'periodo' },
              { label: 'Descrição', key: 'descricao' },
              { label: 'Estado', html: (p) => (p.data < u.today() ? ui.badge('Realizada', 'neutral') : ui.badge('Agendada', 'info')) },
              ...(pode2 ? [{
                label: 'Acções', cls: 'actions', html: (p) => `<div class="btn-row">
                  ${ui.btn('Editar', 'editarProva', { sm: true, iconOnly: true, icon: 'edit', data: { id: p.id } })}
                  ${pode3 ? ui.btn('Eliminar', 'eliminarProva', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: p.id } }) : ''}
                </div>`,
              }] : []),
            ],
          })}
        </section>`;
    },

    provaForm(p = {}) {
      const s = App.db.settings;
      const todas = [...new Set(Object.values(s.disciplinas).flat())].sort();
      return `<form data-form="salvarProva" data-id="${esc(p.id || '')}" novalidate>
        ${ui.fields([
          { name: 'data', label: 'Data da prova', type: 'date', required: true, value: p.data },
          { name: 'classe', label: 'Classe', type: 'select', options: s.classes, required: true, value: p.classe },
          { name: 'turma', label: 'Turma', type: 'select', options: s.turmas, value: p.turma, placeholder: 'Todas' },
          { name: 'disciplina', label: 'Disciplina', required: true, value: p.disciplina, list: 'dl-disc', hint: 'Escreva ou escolha da lista' },
          { name: 'periodo', label: 'Período', type: 'select', options: s.periodos, value: p.periodo },
          { name: 'descricao', label: 'Descrição', value: p.descricao, full: true },
        ])}
        <datalist id="dl-disc">${todas.map((d) => `<option value="${esc(d)}"></option>`).join('')}</datalist>
        ${ui.formActions(p.id ? 'Guardar' : 'Agendar prova')}
      </form>`;
    },

    /* ---------- Disciplinas por classe ---------- */
    renderDisciplinas() {
      const s = App.db.settings;
      const st = this.state;
      if (!st.discClasse) st.discClasse = s.classes[0] || '';
      const pode = App.can('academico', 3);
      const lista = s.disciplinas[st.discClasse] || [];
      return `
        <div class="card filters">
          ${ui.field({ name: 'discClasse', label: 'Classe', type: 'select', options: s.classes, value: st.discClasse, placeholder: false, change: 'sel' })}
        </div>
        <form class="card" data-form="salvarDisciplinas" novalidate>
          <h2>Disciplinas da ${esc(st.discClasse)}</h2>
          ${ui.fields([{
            name: 'lista', label: 'Uma disciplina por linha', type: 'textarea', rows: 12, full: true, value: lista.join('\n'),
            disabled: !pode, hint: 'As notas estão ligadas ao nome da disciplina: ao renomear, as notas antigas deixam de aparecer no boletim.',
          }])}
          ${pode ? `<div class="form-actions">
            ${ui.btn('Copiar para todas as classes do mesmo ciclo', 'copiarCiclo', { icon: 'copy' })}
            <button type="submit" class="btn btn--primary">${ui.icon('check')}<span>Guardar disciplinas</span></button></div>`
            : '<p class="callout small">Apenas utilizadores com privilégio "Total" no Académico podem alterar disciplinas.</p>'}
        </form>`;
    },

    /* ---------- Eventos ---------- */
    changes: {
      sel(el) {
        this.state[el.name] = el.value;
        if (el.name === 'classe') this.state.disciplina = '';
        if (el.name === 'alunoClasse') this.state.alunoId = '';
        App.refresh();
      },
    },
    inputs: {
      notaLive(el) {
        const r = parseNota(el.value);
        const cell = document.getElementById(`sit-${el.dataset.aluno}`);
        el.setAttribute('aria-invalid', r.erro ? 'true' : 'false');
        if (!cell) return;
        if (r.erro) { cell.innerHTML = ui.badge('Inválida', 'danger'); return; }
        const sit = biz.situacao(r.vazio ? null : r.valor, classeCtx());
        cell.innerHTML = ui.badge(sit.l, sit.k);
      },
    },
    forms: {
      noop() {},

      salvarNotas(form) {
        App.require('academico', 2, 'Sem permissão para lançar notas.');
        const st = this.state;
        if (!st.classe || !st.disciplina || !st.periodo) throw new Error('Seleccione classe, disciplina e período.');
        if (!/^\d{4}\/\d{4}$/.test(st.ano)) throw new Error('Ano lectivo inválido (AAAA/AAAA).');
        if (!ui.validate(form)) return;
        const dataProva = form.querySelector('[name="dataProva"]')?.value || '';
        const podeEliminar = App.can('academico', 3);
        const cont = { nova: 0, editada: 0, igual: 0, eliminada: 0, ignorada: 0 };
        const erros = [];

        form.querySelectorAll('input[name^="nota_"]').forEach((inp) => {
          const alunoId = inp.dataset.aluno;
          const r = parseNota(inp.value);
          if (r.erro) { erros.push(inp); inp.setAttribute('aria-invalid', 'true'); return; }
          const existente = findNota(alunoId, st.disciplina, st.periodo, st.ano);
          if (r.vazio) {
            if (existente) {
              if (podeEliminar) { App.db.notas = App.db.notas.filter((n) => n !== existente); cont.eliminada += 1; } else cont.ignorada += 1;
            }
            return;
          }
          cont[upsertNota(alunoId, st.disciplina, st.periodo, st.ano, r.valor, dataProva)] += 1;
        });

        if (erros.length) { erros[0].focus(); throw new Error(`Existem ${erros.length} nota(s) inválida(s). Corrija antes de guardar.`); }

        if (dataProva && form.querySelector('[name="addCalendario"]')?.checked) {
          const existe = App.db.provas.some((p) => p.classe === st.classe && p.disciplina === st.disciplina && p.data === dataProva);
          if (!existe) App.db.provas.push({ id: u.uid(), data: dataProva, classe: st.classe, turma: st.turma, disciplina: st.disciplina, periodo: st.periodo, descricao: '' });
        }
        st.dataProva = dataProva;
        App.log(`Lançou notas: ${st.disciplina} · ${st.classe} ${st.turma} · ${st.periodo} (${cont.nova} novas, ${cont.editada} editadas, ${cont.eliminada} eliminadas)`);
        if (!App.save()) return;
        let msg = `Notas guardadas: ${cont.nova} nova(s), ${cont.editada} corrigida(s)`;
        if (cont.eliminada) msg += `, ${cont.eliminada} eliminada(s)`;
        ui.toast(`${msg}.`, 'success');
        if (cont.ignorada) ui.toast(`${cont.ignorada} nota(s) em branco não foram eliminadas (requer privilégio "Total").`, 'warning', 6000);
        App.refresh();
      },

      salvarNotasAluno(form) {
        App.require('academico', 2, 'Sem permissão para editar notas.');
        if (!ui.validate(form)) return;
        const st = this.state;
        const a = biz.alunoById(form.dataset.aluno);
        const disc = form.dataset.disc;
        if (!a) throw new Error('Aluno não encontrado.');
        const podeEliminar = App.can('academico', 3);
        let ignoradas = 0;
        // 1.º valida tudo; só depois altera os dados (evita gravações parciais)
        const entradas = App.db.settings.periodos.map((p, i) => ({
          p,
          r: parseNota(form.querySelector(`[name="p_${i}"]`)?.value),
          data: form.querySelector(`[name="d_${i}"]`)?.value || '',
        }));
        const invalida = entradas.find((x) => x.r.erro);
        if (invalida) throw new Error(`${invalida.p}: ${invalida.r.erro}`);
        entradas.forEach(({ p, r, data }) => {
          const ex = findNota(a.id, disc, p, st.ano);
          if (r.vazio) {
            if (ex) { if (podeEliminar) App.db.notas = App.db.notas.filter((n) => n !== ex); else ignoradas += 1; }
            return;
          }
          upsertNota(a.id, disc, p, st.ano, r.valor, data);
        });
        App.log(`Editou notas de ${a.nome} em ${disc}`);
        if (!App.save()) return;
        ui.closeModal();
        ui.toast('Notas actualizadas.', 'success');
        if (ignoradas) ui.toast('Notas em branco não foram eliminadas (requer privilégio "Total").', 'warning', 6000);
        App.refresh();
      },

      salvarProva(form) {
        App.require('academico', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const id = form.dataset.id;
        if (id) {
          const p = App.db.provas.find((x) => x.id === id);
          if (!p) throw new Error('Prova não encontrada.');
          Object.assign(p, d);
        } else {
          App.db.provas.push({ id: u.uid(), ...d });
        }
        App.log(`${id ? 'Editou' : 'Agendou'} prova de ${d.disciplina} (${d.classe}) em ${u.fmtDate(d.data)}`);
        if (!App.save()) return;
        ui.closeModal();
        ui.toast('Data de prova guardada.', 'success');
        App.refresh();
      },

      salvarDisciplinas(form) {
        App.require('academico', 3, 'Apenas o privilégio "Total" permite alterar disciplinas.');
        const raw = form.querySelector('[name="lista"]').value;
        const lista = [...new Set(raw.split('\n').map((x) => u.clean(x, 80)).filter(Boolean))];
        if (!lista.length) throw new Error('Indique pelo menos uma disciplina.');
        App.db.settings.disciplinas[this.state.discClasse] = lista;
        App.log(`Alterou disciplinas da ${this.state.discClasse}`);
        if (!App.save()) return;
        ui.toast('Disciplinas guardadas.', 'success');
        App.refresh();
      },
    },
    actions: {
      boletim() {
        const a = biz.alunoById(this.state.alunoId);
        if (!a) return;
        const r = biz.resumoAluno(a, this.state.ano);
        ui.printHTML(`Boletim de notas — ${a.nome}`, `
          <p><strong>${esc(a.nome)}</strong> · ${esc(a.codigo)} · ${esc(a.classe)} ${esc(a.turma || '')} · Ano lectivo ${esc(this.state.ano)}</p>
          ${this.boletimTabela(a, r, true)}
          <p>Média geral: <strong>${r.mediaGeral != null ? esc(u.fmtNum(r.mediaGeral, 2)) : '—'}</strong> · Situação: <strong>${esc(r.sit.l)}</strong></p>`);
      },
      editarDisc(t) {
        App.require('academico', 2);
        const a = biz.alunoById(this.state.alunoId);
        const disc = t.dataset.disc;
        const s = App.db.settings;
        const linhas = s.periodos.map((p, i) => {
          const n = findNota(a.id, disc, p, this.state.ano);
          return ui.fields([
            { name: `p_${i}`, label: `${p} — nota (0–${biz.escalaDe(a.classe).max})`, type: 'number', min: 0, max: biz.escalaDe(a.classe).max, step: 0.1, value: n ? n.valor : '' },
            { name: `d_${i}`, label: `${p} — data da prova`, type: 'date', value: n?.dataProva || '' },
          ]);
        }).join('');
        ui.openModal({
          title: `${disc} — ${a.nome}`,
          html: `<form data-form="salvarNotasAluno" data-aluno="${esc(a.id)}" data-disc="${esc(disc)}" novalidate>
            ${linhas}
            ${App.can('academico', 3) ? '<p class="small muted">Deixar uma nota em branco elimina-a.</p>' : '<p class="small muted">Pode lançar e corrigir notas; não pode eliminá-las.</p>'}
            ${ui.formActions('Guardar notas')}
          </form>`,
        });
      },
      async eliminarDisc(t) {
        App.require('academico', 3, 'Apenas o privilégio "Total" permite eliminar notas.');
        const a = biz.alunoById(this.state.alunoId);
        const disc = t.dataset.disc;
        const ok = await ui.confirm(`Eliminar todas as notas de ${disc} do aluno ${a.nome} (${this.state.ano})?`, { title: 'Eliminar notas', ok: 'Eliminar', danger: true });
        if (!ok) return;
        App.db.notas = App.db.notas.filter((n) => !(n.alunoId === a.id && n.disciplina === disc && n.anoLetivo === this.state.ano));
        App.log(`Eliminou notas de ${a.nome} em ${disc}`);
        if (App.save()) ui.toast('Notas eliminadas.', 'success');
        App.refresh();
      },
      novaProva() { App.require('academico', 2); ui.openModal({ title: 'Agendar prova', html: this.provaForm({ classe: this.state.provaClasse }) }); },
      editarProva(t) {
        App.require('academico', 2);
        const p = App.db.provas.find((x) => x.id === t.dataset.id);
        if (p) ui.openModal({ title: 'Editar prova', html: this.provaForm(p) });
      },
      async eliminarProva(t) {
        App.require('academico', 3);
        const p = App.db.provas.find((x) => x.id === t.dataset.id);
        if (!p || !(await ui.confirm(`Eliminar a prova de ${p.disciplina} (${p.classe}) de ${u.fmtDate(p.data)}?`, { danger: true, ok: 'Eliminar' }))) return;
        App.db.provas = App.db.provas.filter((x) => x !== p);
        App.log(`Eliminou prova de ${p.disciplina} (${p.classe})`);
        if (App.save()) ui.toast('Prova eliminada.', 'success');
        App.refresh();
      },
      async copiarCiclo() {
        App.require('academico', 3);
        const s = App.db.settings;
        const idx = s.classes.indexOf(this.state.discClasse);
        const ciclo = (i) => (i <= 0 ? 0 : i <= 4 ? 1 : i <= 6 ? 2 : 3);
        const alvo = s.classes.filter((c, i) => i !== idx && ciclo(i) === ciclo(idx));
        if (!alvo.length) { ui.toast('Não há outras classes no mesmo ciclo.', 'info'); return; }
        const raw = document.querySelector('[name="lista"]')?.value || '';
        const lista = [...new Set(raw.split('\n').map((x) => u.clean(x, 80)).filter(Boolean))];
        if (!lista.length) throw new Error('A lista está vazia.');
        if (!(await ui.confirm(`Aplicar esta lista também a: ${alvo.join(', ')}?`))) return;
        s.disciplinas[this.state.discClasse] = lista;
        alvo.forEach((c) => { s.disciplinas[c] = [...lista]; });
        App.log(`Copiou disciplinas da ${this.state.discClasse} para ${alvo.join(', ')}`);
        if (App.save()) ui.toast('Disciplinas copiadas.', 'success');
        App.refresh();
      },
    },
  };
})();

