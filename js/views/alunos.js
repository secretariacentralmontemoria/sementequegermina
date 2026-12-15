/* ===== js/views/alunos.js ===== */
/* ==========================================================================
   alunos.js — Base de dados de alunos (Iniciação à 9ª Classe) e Ficha do Aluno
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const u = App.u;
  const { esc } = u;
  const ui = App.ui;
  const biz = App.biz;

  const ESTADOS = ['Activo', 'Suspenso', 'Transferido', 'Desistente', 'Concluído'];
  const GENEROS = ['Masculino', 'Feminino'];

  /** Campos da ficha (chave, rótulo, grupo, obtenção do valor). */
  const FICHA_CAMPOS = [
    { k: 'codigo', l: 'Nº de processo', g: 'Identificação' },
    { k: 'nome', l: 'Nome completo', g: 'Identificação' },
    { k: 'bi', l: 'BI / Cédula', g: 'Identificação' },
    { k: 'dataNasc', l: 'Data de nascimento', g: 'Identificação', f: (a) => (a.dataNasc ? `${u.fmtDate(a.dataNasc)} (${u.ageFrom(a.dataNasc)} anos)` : '') },
    { k: 'genero', l: 'Género', g: 'Identificação' },
    { k: 'nacionalidade', l: 'Nacionalidade', g: 'Identificação' },
    { k: 'naturalidade', l: 'Naturalidade', g: 'Identificação' },
    { k: 'morada', l: 'Morada', g: 'Identificação' },
    { k: 'encNome', l: 'Encarregado de educação', g: 'Encarregado' },
    { k: 'encParentesco', l: 'Parentesco', g: 'Encarregado' },
    { k: 'encTelefone', l: 'Telefone', g: 'Encarregado' },
    { k: 'encTelefone2', l: 'Telefone alternativo', g: 'Encarregado' },
    { k: 'encEmail', l: 'Email', g: 'Encarregado' },
    { k: 'encProfissao', l: 'Profissão', g: 'Encarregado' },
    { k: 'classe', l: 'Classe', g: 'Académico' },
    { k: 'turma', l: 'Turma', g: 'Académico' },
    { k: 'turno', l: 'Turno', g: 'Académico' },
    { k: 'anoLetivo', l: 'Ano lectivo', g: 'Académico' },
    { k: 'dataInscricao', l: 'Data de inscrição', g: 'Académico', f: (a) => u.fmtDate(a.dataInscricao) },
    { k: 'estado', l: 'Situação', g: 'Académico' },
    { k: 'escolaAnterior', l: 'Escola anterior', g: 'Académico' },
    { k: 'sec:notas', l: 'Secção: Notas e aproveitamento', g: 'Secções' },
    { k: 'sec:financeiro', l: 'Secção: Situação financeira', g: 'Secções' },
    { k: 'sec:extra', l: 'Secção: Outros dados', g: 'Secções' },
    { k: 'sec:obs', l: 'Secção: Observações', g: 'Secções' },
  ];

  /* ------------------------------------------------------------------
     Formulário do aluno (partilhado por Alunos e Ficha)
     ------------------------------------------------------------------ */
  const alunoForm = (a = {}) => {
    const s = App.db.settings;
    const novo = !a.id;
    const extra = (s.camposExtra || []).map((c) => ({
      name: `x_${c.id}`,
      label: c.label,
      type: c.tipo === 'select' ? 'select' : (['text', 'number', 'date', 'tel', 'email'].includes(c.tipo) ? c.tipo : 'text'),
      options: c.opcoes || [],
      value: a.extra?.[c.id] ?? '',
    }));
    return `
      <form data-form="saveAluno" data-id="${esc(a.id || '')}" novalidate>
        <div class="photo-field">
          <div id="foto-preview">${ui.avatar(a.foto, a.nome || 'Novo aluno', 'avatar--xl')}</div>
          <div class="photo-field__ctrl">
            <label class="btn btn--secondary btn--file">${ui.icon('upload')}<span>Carregar fotografia</span>
              <input type="file" class="sr-only" accept="image/png,image/jpeg,image/webp" data-change="fotoAluno" aria-label="Carregar fotografia do aluno">
            </label>
            <button type="button" class="btn btn--ghost btn--sm" data-action="removerFoto">Remover fotografia</button>
            <small class="field__hint">JPG, PNG ou WEBP até 8 MB (reduzida automaticamente).</small>
          </div>
        </div>

        <fieldset class="fieldset"><legend>Dados pessoais</legend>
          ${ui.fields([
            { name: 'nome', label: 'Nome completo', required: true, value: a.nome, full: true, minlength: 3, maxlength: 120, autocomplete: 'off' },
            { name: 'bi', label: 'BI / Cédula pessoal', value: a.bi, pattern: '[A-Za-z0-9]{6,20}', title: 'Apenas letras e números (6 a 20). Ex.: 004512345LA042', hint: 'Ex.: 004512345LA042' },
            { name: 'dataNasc', label: 'Data de nascimento', type: 'date', required: true, value: a.dataNasc, max: u.today() },
            { name: 'genero', label: 'Género', type: 'select', options: GENEROS, required: true, value: a.genero },
            { name: 'nacionalidade', label: 'Nacionalidade', value: a.nacionalidade ?? 'Angolana' },
            { name: 'naturalidade', label: 'Naturalidade', value: a.naturalidade },
            { name: 'morada', label: 'Morada', value: a.morada, full: true },
          ])}
        </fieldset>

        <fieldset class="fieldset"><legend>Encarregado de educação</legend>
          ${ui.fields([
            { name: 'encNome', label: 'Nome do encarregado', required: true, value: a.encNome, minlength: 3 },
            { name: 'encParentesco', label: 'Parentesco', type: 'select', options: ['Pai', 'Mãe', 'Avô/Avó', 'Tio/Tia', 'Irmão/Irmã', 'Tutor', 'Outro'], value: a.encParentesco },
            { name: 'encTelefone', label: 'Telefone', type: 'tel', required: true, value: a.encTelefone, pattern: '\\+?[0-9 ]{9,16}', title: 'Telefone com 9 a 16 dígitos. Ex.: 923 000 000', autocomplete: 'off' },
            { name: 'encTelefone2', label: 'Telefone alternativo', type: 'tel', value: a.encTelefone2, pattern: '\\+?[0-9 ]{9,16}', title: 'Telefone com 9 a 16 dígitos.' },
            { name: 'encEmail', label: 'Email', type: 'email', value: a.encEmail },
            { name: 'encProfissao', label: 'Profissão', value: a.encProfissao },
          ])}
        </fieldset>

        <fieldset class="fieldset"><legend>Dados académicos</legend>
          ${ui.fields([
            { name: 'classe', label: 'Classe', type: 'select', options: s.classes, required: true, value: a.classe },
            { name: 'turma', label: 'Turma', type: 'select', options: s.turmas, value: a.turma },
            { name: 'turno', label: 'Turno', type: 'select', options: s.turnos, value: a.turno },
            { name: 'anoLetivo', label: 'Ano lectivo', value: a.anoLetivo || s.anoLetivo, pattern: '\\d{4}/\\d{4}', title: 'Formato AAAA/AAAA', required: true },
            { name: 'dataInscricao', label: 'Data de inscrição', type: 'date', value: a.dataInscricao || u.today(), required: true },
            { name: 'estado', label: 'Situação', type: 'select', options: ESTADOS, value: a.estado || 'Activo', required: true, placeholder: false },
            { name: 'escolaAnterior', label: 'Escola anterior', value: a.escolaAnterior, full: true },
          ])}
        </fieldset>

        ${extra.length ? `<fieldset class="fieldset"><legend>Outros dados</legend>${ui.fields(extra)}</fieldset>` : ''}

        <fieldset class="fieldset"><legend>Observações</legend>
          ${ui.fields([{ name: 'obs', label: 'Observações', type: 'textarea', value: a.obs, full: true }])}
        </fieldset>

        ${novo ? `<fieldset class="fieldset"><legend>Lançamentos financeiros iniciais</legend>
          ${ui.fields([
            { name: 'lancInscricao', type: 'checkbox', label: 'Lançar taxa de inscrição (pendente)', value: true },
            { name: 'lancMatricula', type: 'checkbox', label: 'Lançar matrícula (pendente)', value: true },
          ])}
          <p class="small muted">Valores conforme a tabela de preços da classe (Aparência › Regras e valores).</p>
        </fieldset>` : ''}

        ${ui.formActions(novo ? 'Registar aluno' : 'Guardar alterações')}
      </form>`;
  };

  /** Acções partilhadas (formulário e fotografia), reutilizadas por Alunos e Ficha. */
  const sharedHandlers = {
    actions: {
      removerFoto() {
        this.state.tmpFoto = '';
        const prev = document.getElementById('foto-preview');
        if (prev) prev.innerHTML = ui.avatar('', 'Sem foto', 'avatar--xl');
      },
    },
    changes: {
      async fotoAluno(input) {
        try {
          const data = await ui.imageToDataURL(input.files?.[0], 320);
          this.state.tmpFoto = data;
          const prev = document.getElementById('foto-preview');
          if (prev) {
            prev.innerHTML = '';
            const img = document.createElement('img');
            img.className = 'avatar avatar--xl';
            img.alt = 'Pré-visualização da fotografia';
            img.src = data;
            prev.append(img);
          }
        } catch (e) {
          ui.toast(e.message, 'error');
        } finally {
          input.value = '';
        }
      },
    },
    forms: {
      saveAluno(form) {
        App.require('alunos', 2, 'Sem permissão para registar ou editar alunos.');
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const id = form.dataset.id;
        const db = App.db;

        if (d.dataNasc > u.today()) { ui.fieldError(form, 'dataNasc', 'A data de nascimento não pode estar no futuro.'); return; }
        const bi = (d.bi || '').toUpperCase();
        if (bi) {
          const dup = db.alunos.find((x) => x.bi && x.bi.toUpperCase() === bi && x.id !== id);
          if (dup) { ui.fieldError(form, 'bi', `Este BI já pertence a ${dup.nome}.`); return; }
        }
        const extra = {};
        (db.settings.camposExtra || []).forEach((c) => { extra[c.id] = d[`x_${c.id}`] ?? ''; });

        const dados = {
          nome: d.nome, bi, dataNasc: d.dataNasc, genero: d.genero, nacionalidade: d.nacionalidade, naturalidade: d.naturalidade,
          morada: d.morada, encNome: d.encNome, encParentesco: d.encParentesco, encTelefone: d.encTelefone, encTelefone2: d.encTelefone2,
          encEmail: d.encEmail, encProfissao: d.encProfissao, classe: d.classe, turma: d.turma, turno: d.turno, anoLetivo: d.anoLetivo,
          dataInscricao: d.dataInscricao, estado: d.estado, escolaAnterior: d.escolaAnterior, obs: d.obs, extra,
        };

        let aluno;
        if (id) {
          aluno = biz.alunoById(id);
          if (!aluno) throw new Error('Aluno não encontrado.');
          Object.assign(aluno, dados);
          if (this.state.tmpFoto !== undefined) aluno.foto = this.state.tmpFoto;
          aluno.atualizadoEm = u.today();
          App.log(`Editou o aluno ${aluno.nome}`);
        } else {
          aluno = { id: u.uid(), codigo: biz.nextCodigo(), criadoEm: u.today(), foto: this.state.tmpFoto || '', ...dados };
          db.alunos.push(aluno);
          if (d.lancInscricao) biz.lancar(aluno, 'inscricao', { dataVenc: d.dataInscricao });
          if (d.lancMatricula) biz.lancar(aluno, 'matricula', { dataVenc: u.addDays(d.dataInscricao, 15) });
          App.log(`Registou o aluno ${aluno.nome} (${aluno.codigo})`);
        }
        if (!App.save()) return;
        this.state.tmpFoto = undefined;
        ui.closeModal();
        ui.toast(id ? 'Dados do aluno actualizados.' : `Aluno registado com o nº ${aluno.codigo}.`, 'success');
        App.refresh();
      },
    },
  };

  const openAlunoForm = (view, aluno) => {
    App.require('alunos', 2, 'Sem permissão para registar ou editar alunos.');
    view.state.tmpFoto = undefined;
    ui.openModal({ title: aluno ? `Editar aluno — ${aluno.nome}` : 'Registar novo aluno', html: alunoForm(aluno || {}), wide: true });
  };

  const eliminarAluno = async (id) => {
    App.require('alunos', 3, 'Sem permissão para eliminar alunos.');
    const a = biz.alunoById(id);
    if (!a) throw new Error('Aluno não encontrado.');
    const ok = await ui.confirm(`Eliminar ${a.nome}? Serão também eliminados os lançamentos financeiros e as notas deste aluno. Esta acção não pode ser anulada.`, { title: 'Eliminar aluno', ok: 'Eliminar', danger: true });
    if (!ok) return false;
    const db = App.db;
    db.alunos = db.alunos.filter((x) => x.id !== id);
    db.pagamentos = db.pagamentos.filter((p) => p.alunoId !== id);
    db.notas = db.notas.filter((n) => n.alunoId !== id);
    App.log(`Eliminou o aluno ${a.nome}`);
    if (App.save()) ui.toast('Aluno eliminado.', 'success');
    return true;
  };

  /* ------------------------------------------------------------------
     VISTA: ALUNOS
     ------------------------------------------------------------------ */
  App.views.alunos = {
    title: 'Alunos',
    state: { q: '', classe: '', turma: '', estado: 'Activo', tmpFoto: undefined },

    filtrados() {
      const { q, classe, turma, estado } = this.state;
      const nq = u.normalize(q);
      return App.db.alunos
        .filter((a) => (!classe || a.classe === classe) && (!turma || a.turma === turma) && (!estado || a.estado === estado))
        .filter((a) => !nq || u.normalize(`${a.nome} ${a.bi} ${a.codigo} ${a.encNome}`).includes(nq))
        .sort((a, b) => App.db.settings.classes.indexOf(a.classe) - App.db.settings.classes.indexOf(b.classe) || a.nome.localeCompare(b.nome));
    },

    render(el, params) {
      const s = App.db.settings;
      const lista = this.filtrados();
      const podeEditar = App.can('alunos', 2);
      const podeEliminar = App.can('alunos', 3);
      const verFin = App.can('financeiro');

      el.innerHTML = `
        ${ui.pageHead('Alunos', `${lista.length} aluno(s) encontrado(s) · Iniciação à 9ª Classe`, [
          podeEditar ? ui.btn('Novo aluno', 'novo', { kind: 'primary', icon: 'plus' }) : '',
          ui.btn('Exportar CSV', 'exportar', { icon: 'download' }),
          ui.btn('Imprimir lista', 'imprimir', { icon: 'print' }),
        ].join(''))}

        <form class="card filters" role="search" aria-label="Filtrar alunos" data-form="noop">
          ${ui.field({ name: 'q', label: 'Pesquisar (nome, BI, nº, encarregado)', type: 'search', value: this.state.q, input: 'filtro', autocomplete: 'off' })}
          ${ui.field({ name: 'classe', label: 'Classe', type: 'select', options: s.classes, value: this.state.classe, placeholder: 'Todas', change: 'filtro' })}
          ${ui.field({ name: 'turma', label: 'Turma', type: 'select', options: s.turmas, value: this.state.turma, placeholder: 'Todas', change: 'filtro' })}
          ${ui.field({ name: 'estado', label: 'Situação', type: 'select', options: ESTADOS, value: this.state.estado, placeholder: 'Todas', change: 'filtro' })}
        </form>

        <section class="card" aria-label="Lista de alunos">
          ${ui.table({
            caption: 'Lista de alunos',
            rows: lista,
            empty: 'Nenhum aluno corresponde aos filtros.',
            cols: [
              { label: 'Foto', html: (a) => ui.avatar(a.foto, a.nome, 'avatar--sm') },
              { label: 'Nº', key: 'codigo' },
              { label: 'Nome', html: (a) => `<span class="strong">${esc(a.nome)}</span>` },
              { label: 'BI', key: 'bi' },
              { label: 'Classe', get: (a) => `${a.classe}${a.turma ? ` · ${a.turma}` : ''}` },
              { label: 'Encarregado', get: (a) => `${a.encNome || ''} ${a.encTelefone ? `(${a.encTelefone})` : ''}` },
              { label: 'Situação', html: (a) => ui.badge(a.estado, a.estado === 'Activo' ? 'success' : 'neutral') },
              ...(verFin ? [{ label: 'Finanças', html: (a) => { const f = biz.financeiroAluno(a.id); return f.nAtraso ? ui.badge(`${f.nAtraso} em atraso`, 'atraso') : ui.badge('Em dia', 'pago'); } }] : []),
              {
                label: 'Acções', cls: 'actions', html: (a) => `<div class="btn-row">
                  ${App.can('ficha') ? ui.btn('Ver ficha', 'go', { sm: true, iconOnly: true, icon: 'id', data: { to: 'ficha', id: a.id } }) : ''}
                  ${podeEditar ? ui.btn('Editar', 'editar', { sm: true, iconOnly: true, icon: 'edit', data: { id: a.id } }) : ''}
                  ${podeEliminar ? ui.btn('Eliminar', 'eliminar', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: a.id } }) : ''}
                </div>`,
              },
            ],
          })}
        </section>`;

      if (params?.novo === '1' && podeEditar) {
        history.replaceState(null, '', '#/alunos');
        openAlunoForm(this, null);
      }
    },

    inputs: { filtro(el) { this.state[el.name] = el.value; App.refresh(); } },
    changes: {
      filtro(el) { this.state[el.name] = el.value; App.refresh(); },
      ...sharedHandlers.changes,
    },
    forms: { ...sharedHandlers.forms, noop() {} },
    actions: {
      ...sharedHandlers.actions,
      novo() { openAlunoForm(this, null); },
      editar(t) { openAlunoForm(this, biz.alunoById(t.dataset.id)); },
      async eliminar(t) { if (await eliminarAluno(t.dataset.id)) App.refresh(); },
      exportar() {
        const extra = App.db.settings.camposExtra || [];
        const rows = [['Nº', 'Nome', 'BI', 'Nascimento', 'Género', 'Classe', 'Turma', 'Turno', 'Ano lectivo', 'Situação', 'Encarregado', 'Telefone', 'Email', 'Morada', ...extra.map((c) => c.label)]];
        this.filtrados().forEach((a) => rows.push([a.codigo, a.nome, a.bi, u.fmtDate(a.dataNasc), a.genero, a.classe, a.turma, a.turno, a.anoLetivo, a.estado, a.encNome, a.encTelefone, a.encEmail, a.morada, ...extra.map((c) => a.extra?.[c.id] ?? '')]));
        ui.exportCSV('alunos', rows);
      },
      imprimir() {
        const lista = this.filtrados();
        ui.printHTML(`Lista de alunos (${lista.length})`, ui.table({
          rows: lista, cards: false,
          cols: [{ label: 'Nº', key: 'codigo' }, { label: 'Nome', key: 'nome' }, { label: 'BI', key: 'bi' }, { label: 'Classe', get: (a) => `${a.classe} ${a.turma || ''}` }, { label: 'Encarregado', key: 'encNome' }, { label: 'Telefone', key: 'encTelefone' }, { label: 'Situação', key: 'estado' }],
        }));
      },
    },
  };

  /* ------------------------------------------------------------------
     VISTA: FICHA DO ALUNO
     ------------------------------------------------------------------ */
  const fichaHTML = (a, { print = false } = {}) => {
    const s = App.db.settings;
    const ocultos = new Set(s.fichaOcultos || []);
    const mostra = (k) => !ocultos.has(k);
    const grupo = (g) => FICHA_CAMPOS.filter((c) => c.g === g && mostra(c.k)).map((c) => [c.l, c.f ? c.f(a) : a[c.k]]);

    const resumo = biz.resumoAluno(a);
    const notasSec = mostra('sec:notas') && (App.can('academico') || App.can('ficha')) ? `
      <section class="card" aria-labelledby="fh-notas">
        <div class="card__head"><h3 id="fh-notas">Notas e aproveitamento · ${esc(s.anoLetivo)}</h3>
          <span>${resumo.mediaGeral != null ? `Média geral: <strong>${esc(u.fmtNum(resumo.mediaGeral, 2))}</strong> ` : ''}${ui.badge(resumo.sit.l, resumo.sit.k)}</span></div>
        ${resumo.negativas ? `<p class="callout callout--warning">${esc(resumo.negativas)} disciplina(s) com média abaixo de ${esc(s.notaMinima)} valores.</p>` : ''}
        ${ui.table({
          caption: 'Notas por disciplina', rows: resumo.linhas, cards: !print, empty: 'Sem disciplinas configuradas para esta classe.',
          cols: [
            { label: 'Disciplina', key: 'disciplina' },
            ...s.periodos.map((p) => ({ label: p, cls: 'num', get: (l) => (l.porPer[p] ? u.fmtNum(l.porPer[p].valor, 1) : '') })),
            { label: 'Média', cls: 'num', get: (l) => (l.media != null ? u.fmtNum(l.media, 2) : '') },
            { label: 'Situação', html: (l) => ui.badge(l.sit.l, l.sit.k) },
          ],
        })}
      </section>` : '';

    let finSec = '';
    if (mostra('sec:financeiro') && App.can('financeiro')) {
      const verOcultos = App.can('financeiro', 3);
      const ps = App.db.pagamentos.filter((p) => p.alunoId === a.id && (verOcultos || !p.oculto))
        .sort((x, y) => (y.ref || '').localeCompare(x.ref || '') || (y.criadoEm || '').localeCompare(x.criadoEm || ''));
      const f = biz.financeiroAluno(a.id);
      finSec = `
        <section class="card" aria-labelledby="fh-fin">
          <div class="card__head"><h3 id="fh-fin">Situação financeira</h3>
            ${f.nAtraso ? ui.badge(`${f.nAtraso} pagamento(s) em atraso`, 'atraso') : ui.badge('Em dia', 'pago')}</div>
          <div class="kpis">
            ${ui.kpi('Total pago', u.fmtMoney(f.pago))}
            ${ui.kpi('Pendente', u.fmtMoney(f.pendente), { kind: 'warning' })}
            ${ui.kpi('Em atraso', u.fmtMoney(f.atraso), { kind: f.atraso ? 'danger' : 'default' })}
          </div>
          ${ui.table({
            caption: 'Lançamentos financeiros', rows: ps, cards: !print, empty: 'Sem lançamentos financeiros.',
            cols: [
              { label: 'Categoria', get: (p) => App.CATEGORIAS[p.categoria] || p.categoria },
              { label: 'Referência', get: (p) => (p.categoria === 'propina' ? u.fmtMonth(p.ref) : p.ref) },
              { label: 'Valor', cls: 'num', get: (p) => u.fmtMoney(p.valor) },
              { label: 'Prazo', get: (p) => u.fmtDate(biz.prazoPagamento(p)) },
              { label: 'Pago em', get: (p) => (p.dataPag ? u.fmtDate(p.dataPag) : '') },
              { label: 'Estado', html: (p) => { const e = biz.estadoPagamento(p); return `${ui.badge(e.l, e.k)}${p.oculto ? ` ${ui.badge('oculto', 'neutral')}` : ''}`; } },
            ],
          })}
        </section>`;
    }

    const extras = (s.camposExtra || []).map((c) => [c.label, a.extra?.[c.id] ?? '']);
    const extraSec = mostra('sec:extra') && extras.length ? `<section class="card"><h3>Outros dados</h3>${ui.dl(extras)}</section>` : '';
    const obsSec = mostra('sec:obs') && a.obs ? `<section class="card"><h3>Observações</h3><p>${esc(a.obs)}</p></section>` : '';

    const idG = grupo('Identificação'); const encG = grupo('Encarregado'); const acG = grupo('Académico');
    return `
      <section class="card" aria-labelledby="fh-nome">
        <div class="profile">
          ${ui.avatar(a.foto, a.nome, 'avatar--xl')}
          <div class="profile__info">
            <h2 class="profile__name" id="fh-nome">${esc(a.nome)}</h2>
            <p class="muted">${esc(a.codigo)} · ${esc(a.classe)}${a.turma ? ` · Turma ${esc(a.turma)}` : ''}${a.turno ? ` · ${esc(a.turno)}` : ''}</p>
            <p>${ui.badge(a.estado, a.estado === 'Activo' ? 'success' : 'neutral')}</p>
          </div>
        </div>
      </section>
      ${idG.length ? `<section class="card"><h3>Identificação</h3>${ui.dl(idG)}</section>` : ''}
      ${encG.length ? `<section class="card"><h3>Encarregado de educação</h3>${ui.dl(encG)}</section>` : ''}
      ${acG.length ? `<section class="card"><h3>Dados académicos</h3>${ui.dl(acG)}</section>` : ''}
      ${notasSec}
      ${finSec}
      ${extraSec}
      ${obsSec}`;
  };

  App.views.ficha = {
    title: 'Ficha do Aluno',
    state: { q: '', id: '', tmpFoto: undefined },

    resultados() {
      const nq = u.normalize(this.state.q);
      if (!nq) return [];
      return App.db.alunos.filter((a) => u.normalize(`${a.nome} ${a.bi} ${a.codigo} ${a.id}`).includes(nq))
        .sort((a, b) => a.nome.localeCompare(b.nome)).slice(0, 20);
    },

    render(el, params) {
      if (params?.id) { this.state.id = params.id; this.state.q = ''; history.replaceState(null, '', '#/ficha'); }
      const a = this.state.id ? biz.alunoById(this.state.id) : null;
      const res = this.resultados();

      el.innerHTML = `
        ${ui.pageHead('Ficha do Aluno', 'Pesquise por nome, BI ou nº de processo', [
          App.can('ficha', 2) ? ui.btn('Personalizar campos', 'personalizar', { icon: 'eye' }) : '',
          a ? ui.btn('Imprimir ficha', 'imprimir', { icon: 'print' }) : '',
          a && App.can('alunos', 2) ? ui.btn('Editar aluno', 'editar', { icon: 'edit', kind: 'primary' }) : '',
        ].join(''))}

        <form class="card" role="search" aria-label="Procurar aluno" data-form="buscar">
          <div class="input-group">
            ${ui.field({ name: 'q', label: 'Nome, BI, nº de processo ou ID', type: 'search', value: this.state.q, input: 'buscar', autocomplete: 'off' })}
          </div>
          ${this.state.q ? `<div class="small muted" aria-live="polite">${res.length} resultado(s)</div>
            <div>${res.map((r) => `<button type="button" class="result-btn" data-action="abrir" data-id="${esc(r.id)}" ${r.id === this.state.id ? 'aria-current="true"' : ''}>
              ${ui.avatar(r.foto, r.nome, 'avatar--sm')}<span><span class="strong">${esc(r.nome)}</span><br><span class="small muted">${esc(r.codigo)} · ${esc(r.classe)} · BI ${esc(r.bi || '—')}</span></span></button>`).join('')}</div>` : ''}
        </form>

        ${a ? fichaHTML(a) : '<p class="empty">Seleccione um aluno para ver a ficha completa (dados pessoais, notas e finanças).</p>'}`;
    },

    inputs: { buscar(el) { this.state.q = el.value; App.refresh(); } },
    changes: { ...sharedHandlers.changes },
    forms: {
      ...sharedHandlers.forms,
      buscar() {
        const r = this.resultados();
        if (r.length === 1) { this.state.id = r[0].id; App.refresh(); }
      },
      salvarCampos(form) {
        App.require('ficha', 2);
        const ocultos = FICHA_CAMPOS.filter((c) => !form.querySelector(`[name="show_${CSS.escape(c.k)}"]`)?.checked).map((c) => c.k);
        App.db.settings.fichaOcultos = ocultos;
        App.log('Alterou os campos visíveis da ficha do aluno');
        if (!App.save()) return;
        ui.closeModal();
        ui.toast('Campos da ficha actualizados.', 'success');
        App.refresh();
      },
    },
    actions: {
      ...sharedHandlers.actions,
      abrir(t) { this.state.id = t.dataset.id; this.state.q = ''; App.refresh(); document.getElementById('fh-nome')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
      editar() { openAlunoForm(this, biz.alunoById(this.state.id)); },
      imprimir() {
        const a = biz.alunoById(this.state.id);
        if (a) ui.printHTML(`Ficha do aluno — ${a.nome}`, fichaHTML(a, { print: true }));
      },
      personalizar() {
        App.require('ficha', 2);
        const ocultos = new Set(App.db.settings.fichaOcultos || []);
        const grupos = [...new Set(FICHA_CAMPOS.map((c) => c.g))];
        ui.openModal({
          title: 'Campos visíveis na ficha',
          html: `<form data-form="salvarCampos" novalidate>
            ${grupos.map((g) => `<fieldset class="fieldset"><legend>${esc(g)}</legend><div class="check-grid">
              ${FICHA_CAMPOS.filter((c) => c.g === g).map((c) => ui.field({ name: `show_${c.k}`, type: 'checkbox', label: c.l, value: !ocultos.has(c.k) })).join('')}
            </div></fieldset>`).join('')}
            ${ui.formActions('Guardar')}
          </form>`,
          wide: true,
        });
      },
    },
  };

  App.alunoForm = { open: openAlunoForm, ESTADOS };
})();

