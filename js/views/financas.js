/* ===== js/views/financas.js ===== */
/* ==========================================================================
   financas.js — Controlo financeiro dos alunos, Caixa, Despesas,
   Salários e Funcionários
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const u = App.u;
  const { esc } = u;
  const ui = App.ui;
  const biz = App.biz;
  const CAT = App.CATEGORIAS;

  const catOptions = () => Object.entries(CAT).map(([v, l]) => ({ v, l }));
  const refLabel = (p) => (p.categoria === 'propina' ? u.fmtMonth(p.ref) : (p.ref || ''));
  const findPag = (id) => App.db.pagamentos.find((p) => p.id === id);

  /** Recibo de pagamento (HTML para impressão). */
  const reciboHTML = (p) => {
    const a = biz.alunoById(p.alunoId) || {};
    return `
      <section class="card">
        <h2>Recibo nº ${esc(p.recibo || '—')}</h2>
        ${ui.dl([
          ['Aluno', a.nome], ['Nº de processo', a.codigo], ['Classe', `${a.classe || ''} ${a.turma || ''}`],
          ['Encarregado', a.encNome], ['Categoria', CAT[p.categoria] || p.categoria], ['Referência', refLabel(p)],
          ['Valor deste pagamento', u.fmtMoney(p.valor)], ['Total pago até agora', u.fmtMoney(biz.valorPago(p))], ['Valor em falta', u.fmtMoney(biz.restante(p))], ['Data de pagamento', u.fmtDate(p.dataPag)], ['Método', p.metodo],
        ])}
        ${p.obs ? `<p>Obs.: ${esc(p.obs)}</p>` : ''}
        <p class="small">Recebido por: ${esc(p.recebidoPor || App.user?.nome || '')}</p>
        <p>______________________________<br>Assinatura e carimbo</p>
      </section>`;
  };

  /* ==================================================================
     VISTA: CONTROLO FINANCEIRO (por aluno)
     ================================================================== */
  const FIN_SUBS = [
    { id: 'lancamentos', label: 'Lançamentos', icon: 'receipt' },
    { id: 'alertas', label: 'Alertas de atraso', icon: 'alert' },
    { id: 'gerar', label: 'Gerar propinas', icon: 'plus' },
  ];

  App.views.financeiro = {
    title: 'Controlo Financeiro',
    state: { sub: 'lancamentos', q: '', classe: '', categoria: '', estado: '', mes: '', verOcultos: false, gerarMes: '', gerarClasse: '' },

    filtrados() {
      const st = this.state;
      const nq = u.normalize(st.q);
      const verOcultos = st.verOcultos && App.can('financeiro', 3);
      return App.db.pagamentos
        .map((p) => ({ p, a: biz.alunoById(p.alunoId), e: biz.estadoPagamento(p) }))
        .filter((x) => x.a && (verOcultos || !x.p.oculto))
        .filter((x) => (!st.classe || x.a.classe === st.classe) && (!st.categoria || x.p.categoria === st.categoria)
          && (!st.estado || x.e.k === st.estado) && (!st.mes || x.p.ref === st.mes || (x.p.dataPag || '').startsWith(st.mes)))
        .filter((x) => !nq || u.normalize(`${x.a.nome} ${x.a.bi} ${x.a.codigo} ${x.p.recibo}`).includes(nq))
        .sort((x, y) => (y.p.ref || '').localeCompare(x.p.ref || '') || x.a.nome.localeCompare(y.a.nome));
    },

    render(el, params) {
      if (params?.sub && FIN_SUBS.some((s) => s.id === params.sub)) { this.state.sub = params.sub; history.replaceState(null, '', '#/financeiro'); }
      if (!this.state.gerarMes) this.state.gerarMes = u.currentMonth();
      const nAtr = biz.alertasAtraso().length;
      const subs = FIN_SUBS.map((s) => (s.id === 'alertas' ? { ...s, label: `Alertas de atraso (${nAtr})` } : s));
      const body = { lancamentos: () => this.renderLanc(), alertas: () => this.renderAlertas(), gerar: () => this.renderGerar() }[this.state.sub]();
      el.innerHTML = `
        ${ui.pageHead('Controlo Financeiro', 'Inscrições, matrículas, propinas, multas e outros pagamentos dos alunos', App.can('financeiro', 2) ? ui.btn('Novo lançamento', 'novo', { kind: 'primary', icon: 'plus' }) : '')}
        ${ui.tabs(subs, this.state.sub)}
        ${ui.panel(this.state.sub, body)}`;

      if (params?.novo === '1' && App.can('financeiro', 2)) {
        history.replaceState(null, '', '#/financeiro');
        this.actions.novo.call(this);
      }
    },

    renderLanc() {
      const st = this.state;
      const s = App.db.settings;
      const lista = this.filtrados();
      const pode2 = App.can('financeiro', 2);
      const pode3 = App.can('financeiro', 3);
      const total = u.sum(lista, (x) => x.p.valor);
      const pago = u.sum(lista, (x) => biz.valorPago(x.p));
      return `
        <form class="card filters" data-form="noop" role="search" aria-label="Filtrar lançamentos">
          ${ui.field({ name: 'q', label: 'Pesquisar aluno / recibo', type: 'search', value: st.q, input: 'filtro' })}
          ${ui.field({ name: 'classe', label: 'Classe', type: 'select', options: s.classes, value: st.classe, placeholder: 'Todas', change: 'filtro' })}
          ${ui.field({ name: 'categoria', label: 'Categoria', type: 'select', options: catOptions(), value: st.categoria, placeholder: 'Todas', change: 'filtro' })}
          ${ui.field({ name: 'estado', label: 'Estado', type: 'select', options: [{ v: 'pago', l: 'Pago' }, { v: 'pendente', l: 'Pendente' }, { v: 'atraso', l: 'Em atraso' }], value: st.estado, placeholder: 'Todos', change: 'filtro' })}
          ${ui.field({ name: 'mes', label: 'Mês (referência/pagamento)', type: 'month', value: st.mes, change: 'filtro' })}
          ${pode3 ? ui.field({ name: 'verOcultos', label: 'Mostrar lançamentos ocultos', type: 'checkbox', value: st.verOcultos, change: 'filtro' }) : ''}
        </form>
        <div class="kpis">
          ${ui.kpi('Lançamentos', String(lista.length))}
          ${ui.kpi('Valor total', u.fmtMoney(total), { kind: 'info' })}
          ${ui.kpi('Recebido', u.fmtMoney(pago))}
          ${ui.kpi('Por receber', u.fmtMoney(total - pago), { kind: 'warning' })}
        </div>
        <section class="card">
          <div class="card__head"><h2>Lançamentos</h2>${ui.btn('Exportar CSV', 'exportar', { sm: true, icon: 'download' })}</div>
          ${ui.table({
            caption: 'Lançamentos financeiros', rows: lista, empty: 'Sem lançamentos para os filtros escolhidos.',
            cols: [
              { label: 'Aluno', html: (x) => `<span class="strong">${esc(x.a.nome)}</span><br><span class="small muted">${esc(x.a.classe)} ${esc(x.a.turma || '')}</span>` },
              { label: 'Categoria', get: (x) => CAT[x.p.categoria] || x.p.categoria },
              { label: 'Referência', get: (x) => refLabel(x.p) },
              { label: 'Valor', cls: 'num', get: (x) => u.fmtMoney(x.p.valor) },
              { label: 'Prazo', get: (x) => u.fmtDate(biz.prazoPagamento(x.p)) },
              { label: 'Pago em', get: (x) => (x.p.dataPag ? `${u.fmtDate(x.p.dataPag)} · ${x.p.metodo || ''}` : '') },
              { label: 'Estado', html: (x) => `${ui.badge(x.e.l, x.e.k)}${x.p.oculto ? ` ${ui.badge('oculto', 'neutral')}` : ''}` },
              {
                label: 'Acções', cls: 'actions', html: (x) => `<div class="btn-row">
                  ${pode2 && x.e.k !== 'pago' ? ui.btn('Registar pagamento', 'pagar', { sm: true, iconOnly: true, icon: 'check', kind: 'primary', data: { id: x.p.id } }) : ''}
                  ${x.e.k === 'pago' ? ui.btn('Imprimir recibo', 'recibo', { sm: true, iconOnly: true, icon: 'print', data: { id: x.p.id } }) : ''}
                  ${pode2 ? ui.btn('Editar', 'editar', { sm: true, iconOnly: true, icon: 'edit', data: { id: x.p.id } }) : ''}
                  ${pode3 ? ui.btn(x.p.oculto ? 'Mostrar lançamento' : 'Ocultar lançamento', 'ocultar', { sm: true, iconOnly: true, icon: x.p.oculto ? 'eye' : 'eye-off', kind: 'ghost', data: { id: x.p.id } }) : ''}
                  ${pode3 ? ui.btn('Eliminar', 'eliminar', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: x.p.id } }) : ''}
                </div>`,
              },
            ],
          })}
        </section>`;
    },

    renderAlertas() {
      const s = App.db.settings;
      const alertas = biz.alertasAtraso();
      const porAluno = new Map();
      alertas.forEach((x) => {
        if (!porAluno.has(x.a.id)) porAluno.set(x.a.id, { a: x.a, itens: [] });
        porAluno.get(x.a.id).itens.push(x);
      });
      const pode2 = App.can('financeiro', 2);
      const semMulta = alertas.filter((x) => x.p.categoria !== 'multa' && !x.p.multaAplicada);
      return `
        <div class="callout">
          <strong>Regra actual:</strong> ${esc(biz.descricaoRegra())} Multa por atraso: ${esc(App.biz.descMulta())}.
          ${App.can('aparencia', 2) ? ' Pode alterar em Aparência › Regras e valores.' : ''}
        </div>
        <div class="kpis">
          ${ui.kpi('Alunos com atraso', String(porAluno.size), { kind: porAluno.size ? 'danger' : 'default', icon: 'users' })}
          ${ui.kpi('Pagamentos em atraso', String(alertas.length), { kind: 'warning', icon: 'alert' })}
          ${ui.kpi('Valor em atraso', u.fmtMoney(u.sum(alertas, (x) => biz.restante(x.p))), { kind: 'danger', icon: 'wallet' })}
        </div>
        ${pode2 && semMulta.length ? `<div class="btn-row">${ui.btn(`Aplicar multa a todos (${semMulta.length})`, 'multaTodos', { kind: 'accent', icon: 'alert' })}</div><br>` : ''}
        ${porAluno.size ? [...porAluno.values()].map(({ a, itens }) => `
          <section class="card">
            <div class="card__head">
              <div class="profile">${ui.avatar(a.foto, a.nome, 'avatar--sm')}
                <div><h2>${esc(a.nome)}</h2><p class="small muted">${esc(a.classe)} ${esc(a.turma || '')} · Enc.: ${esc(a.encNome || '—')} · ${esc(a.encTelefone || '')}</p></div>
              </div>
              <strong>${esc(u.fmtMoney(u.sum(itens, (x) => x.p.valor)))}</strong>
            </div>
            ${ui.table({
              rows: itens, caption: `Atrasos de ${a.nome}`,
              cols: [
                { label: 'Categoria', get: (x) => CAT[x.p.categoria] || x.p.categoria },
                { label: 'Referência', get: (x) => refLabel(x.p) },
                { label: 'Valor', cls: 'num', get: (x) => u.fmtMoney(x.p.valor) },
                { label: 'Prazo', get: (x) => u.fmtDate(biz.prazoPagamento(x.p)) },
                { label: 'Atraso', html: (x) => ui.badge(`${x.e.dias} dias`, 'atraso') },
                {
                  label: 'Acções', cls: 'actions', html: (x) => `<div class="btn-row">
                    ${pode2 ? ui.btn('Registar pagamento', 'pagar', { sm: true, icon: 'check', kind: 'primary', data: { id: x.p.id } }) : ''}
                    ${pode2 && x.p.categoria !== 'multa' && !x.p.multaAplicada ? ui.btn('Aplicar multa', 'multa', { sm: true, data: { id: x.p.id } }) : ''}
                    ${x.p.multaAplicada ? ui.badge('Multa aplicada', 'warning') : ''}
                  </div>`,
                },
              ],
            })}
          </section>`).join('') : '<p class="empty">Não existem pagamentos em atraso.</p>'}`;
    },

    renderGerar() {
      const s = App.db.settings;
      if (!App.can('financeiro', 2)) return '<p class="callout">Precisa do privilégio "Lançar / Editar" para gerar propinas.</p>';
      return `
        <form class="card" data-form="gerar" novalidate>
          <h2>Gerar propinas mensais</h2>
          <p class="muted">Cria uma propina pendente para cada aluno activo que ainda não a tenha no mês escolhido, com o valor da tabela da respectiva classe.</p>
          ${ui.fields([
            { name: 'mes', label: 'Mês de referência', type: 'month', required: true, value: this.state.gerarMes },
            { name: 'classe', label: 'Classe', type: 'select', options: s.classes, value: this.state.gerarClasse, placeholder: 'Todas as classes' },
          ])}
          <div class="form-actions"><button type="submit" class="btn btn--primary">${ui.icon('plus')}<span>Gerar propinas</span></button></div>
        </form>
        <section class="card">
          <h2>Tabela de propinas em vigor</h2>
          ${ui.table({ rows: s.classes, caption: 'Valores por classe', cols: [
            { label: 'Classe', get: (c) => c },
            { label: 'Inscrição', cls: 'num', get: (c) => u.fmtMoney(s.precos[c]?.inscricao) },
            { label: 'Matrícula', cls: 'num', get: (c) => u.fmtMoney(s.precos[c]?.matricula) },
            { label: 'Propina', cls: 'num', get: (c) => u.fmtMoney(s.precos[c]?.propina) },
          ] })}
        </section>`;
    },

    lancForm(p = {}) {
      const s = App.db.settings;
      const cat = p.categoria || 'propina';
      return `<form data-form="salvar" data-id="${esc(p.id || '')}" novalidate>
        ${ui.fields([
          { name: 'alunoId', label: 'Aluno', type: 'select', options: ui.alunoOptions(App.db.alunos.filter((a) => a.estado === 'Activo' || a.id === p.alunoId)), required: true, value: p.alunoId, full: true, change: 'autoValor' },
          { name: 'categoria', label: 'Categoria', type: 'select', options: catOptions(), required: true, value: cat, placeholder: false, change: 'autoValor' },
          { name: 'refMes', label: 'Mês da propina', type: 'month', value: cat === 'propina' ? p.ref || u.currentMonth() : u.currentMonth(), hint: 'O prazo é calculado pela regra de atraso.' },
          { name: 'ref', label: 'Referência / descrição', value: cat !== 'propina' ? p.ref || s.anoLetivo : '' },
          { name: 'valor', label: `Valor (${s.moeda})`, type: 'number', min: 0, step: 0.01, required: true, value: p.valor ?? '' },
          { name: 'dataVenc', label: 'Data de vencimento', type: 'date', value: p.dataVenc || u.addDays(u.today(), 7), hint: 'Usada para categorias que não são propina.' },
          { name: 'estado', label: 'Estado', type: 'select', options: [{ v: 'pendente', l: 'Pendente' }, { v: 'pago', l: 'Pago' }], value: p.estado || 'pendente', placeholder: false },
          { name: 'dataPag', label: 'Data de pagamento', type: 'date', value: p.dataPag || '', max: u.today() },
          { name: 'metodo', label: 'Método de pagamento', type: 'select', options: s.metodosPag, value: p.metodo },
          { name: 'obs', label: 'Observações', type: 'textarea', value: p.obs, full: true, rows: 2 },
        ])}
        ${ui.formActions(p.id ? 'Guardar' : 'Registar lançamento')}
      </form>`;
    },

    pagarForm(p) {
      const a = biz.alunoById(p.alunoId);
      const s = App.db.settings;
      return `<form data-form="confirmarPagamento" data-id="${esc(p.id)}" novalidate>
        <p><strong>${esc(a?.nome || '')}</strong> · ${esc(CAT[p.categoria] || p.categoria)} ${esc(refLabel(p))}</p>
        ${ui.fields([
          { name: 'valor', label: `Valor recebido (${s.moeda}) — falta ${u.fmtMoney(biz.restante(p))}`, type: 'number', min: 0.01, step: 0.01, required: true, value: biz.restante(p) },
          { name: 'dataPag', label: 'Data de pagamento', type: 'date', required: true, value: u.today(), max: u.today() },
          { name: 'metodo', label: 'Método', type: 'select', options: s.metodosPag, required: true, value: s.metodosPag[0] },
          { name: 'obs', label: 'Observações', value: p.obs, full: true },
          { name: 'imprimir', type: 'checkbox', label: 'Imprimir recibo após registar', value: false, full: true },
        ])}
        ${ui.formActions('Confirmar pagamento')}
      </form>`;
    },

    aplicarMulta(p) { return App.biz.aplicarMulta(p); },

    inputs: { filtro(el) { this.state[el.name] = el.value; App.refresh(); } },
    changes: {
      filtro(el) { this.state[el.name] = el.type === 'checkbox' ? el.checked : el.value; App.refresh(); },
      autoValor(el) {
        const form = el.form;
        const a = biz.alunoById(form.querySelector('[name="alunoId"]').value);
        const cat = form.querySelector('[name="categoria"]').value;
        const preco = a ? Number(App.db.settings.precos?.[a.classe]?.[cat]) : NaN;
        const campo = form.querySelector('[name="valor"]');
        const mes = form.querySelector('[name="refMes"]')?.closest('.field');
        if (mes) mes.hidden = cat !== 'propina';
        if (Number.isFinite(preco) && preco > 0) {
          campo.value = preco;
          campo.dataset.auto = '1';
        } else if (campo.dataset.auto === '1') {
          // limpa apenas valores preenchidos automaticamente (não o que o utilizador escreveu)
          campo.value = '';
          delete campo.dataset.auto;
        }
      },
    },
    forms: {
      noop() {},

      salvar(form) {
        App.require('financeiro', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const id = form.dataset.id;
        const a = biz.alunoById(d.alunoId);
        if (!a) { ui.fieldError(form, 'alunoId', 'Seleccione um aluno válido.'); return; }
        if (!CAT[d.categoria]) { ui.fieldError(form, 'categoria', 'Categoria inválida.'); return; }
        let ref = d.ref;
        if (d.categoria === 'propina') {
          if (!/^\d{4}-\d{2}$/.test(d.refMes || '')) { ui.fieldError(form, 'refMes', 'Indique o mês da propina.'); return; }
          ref = d.refMes;
          const dup = App.db.pagamentos.find((p) => p.alunoId === a.id && p.categoria === 'propina' && p.ref === ref && p.id !== id);
          if (dup) { ui.fieldError(form, 'refMes', `Já existe a propina de ${u.fmtMonth(ref)} para este aluno.`); return; }
        }
        if (d.estado === 'pago' && !d.dataPag) d.dataPag = u.today();
        if (d.dataPag && d.dataPag > u.today()) { ui.fieldError(form, 'dataPag', 'A data de pagamento não pode estar no futuro.'); return; }
        const dados = { alunoId: a.id, categoria: d.categoria, ref, valor: u.round2(d.valor), dataVenc: d.dataVenc, estado: d.estado, dataPag: d.estado === 'pago' ? d.dataPag : '', metodo: d.metodo, obs: d.obs };
        if (id) {
          const p = findPag(id);
          if (!p) throw new Error('Lançamento não encontrado.');
          if (dados.estado === 'pago' && !p.recibo) dados.recibo = biz.nextRecibo();
          Object.assign(p, dados);
        } else {
          biz.lancar(a, d.categoria, { ...dados, recibo: dados.estado === 'pago' ? biz.nextRecibo() : '', recebidoPor: dados.estado === 'pago' ? App.user.nome : '' });
        }
        App.log(`${id ? 'Editou' : 'Registou'} lançamento ${CAT[d.categoria]} de ${a.nome} (${u.fmtMoney(dados.valor)})`);
        if (!App.save()) return;
        ui.closeModal();
        ui.toast('Lançamento guardado.', 'success');
        App.refresh();
      },

      confirmarPagamento(form) {
        App.require('financeiro', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const p = findPag(form.dataset.id);
        if (!p) throw new Error('Lançamento não encontrado.');
        if (p.estado === 'pago') throw new Error('Este lançamento já está pago.');
        if (d.dataPag > u.today()) { ui.fieldError(form, 'dataPag', 'A data não pode estar no futuro.'); return; }
        const res = biz.registarPagamento(p, { valor: d.valor, data: d.dataPag, metodo: d.metodo, obs: d.obs });
        const a = biz.alunoById(p.alunoId);
        App.log(`Registou pagamento ${p.recibo} de ${a?.nome} (${u.fmtMoney(p.valor)})`);
        if (!App.save()) return;
        ui.closeModal();
        ui.toast(res.quitado ? `Pagamento registado e quitado · recibo ${p.recibo}.` : `Pagamento parcial registado · falta ${u.fmtMoney(res.restante)}.`, 'success');
        App.refresh();
        if (d.imprimir) ui.printHTML('Recibo de pagamento', reciboHTML(p));
      },

      gerar(form) {
        App.require('financeiro', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        this.state.gerarMes = d.mes;
        this.state.gerarClasse = d.classe;
        let criadas = 0; let existentes = 0; let semPreco = 0;
        App.db.alunos.filter((a) => a.estado === 'Activo' && (!d.classe || a.classe === d.classe)).forEach((a) => {
          if (App.db.pagamentos.some((p) => p.alunoId === a.id && p.categoria === 'propina' && p.ref === d.mes)) { existentes += 1; return; }
          const valor = Number(App.db.settings.precos?.[a.classe]?.propina) || 0;
          if (!valor) semPreco += 1;
          biz.lancar(a, 'propina', { ref: d.mes, valor });
          criadas += 1;
        });
        App.log(`Gerou ${criadas} propinas de ${u.fmtMonth(d.mes)}`);
        if (!App.save()) return;
        ui.toast(`${criadas} propina(s) criada(s); ${existentes} já existiam.`, criadas ? 'success' : 'info', 5000);
        if (semPreco) ui.toast(`${semPreco} aluno(s) sem preço de propina definido para a classe.`, 'warning', 6000);
        App.refresh();
      },
    },
    actions: {
      novo() { App.require('financeiro', 2); ui.openModal({ title: 'Novo lançamento financeiro', html: this.lancForm() }); },
      editar(t) {
        App.require('financeiro', 2);
        const p = findPag(t.dataset.id);
        if (p) ui.openModal({ title: 'Editar lançamento', html: this.lancForm(p) });
      },
      pagar(t) {
        App.require('financeiro', 2);
        const p = findPag(t.dataset.id);
        if (p) ui.openModal({ title: 'Registar pagamento', html: this.pagarForm(p) });
      },
      recibo(t) { const p = findPag(t.dataset.id); if (p) ui.printHTML('Recibo de pagamento', reciboHTML(p)); },
      ocultar(t) {
        App.require('financeiro', 3);
        const p = findPag(t.dataset.id);
        if (!p) return;
        p.oculto = !p.oculto;
        App.log(`${p.oculto ? 'Ocultou' : 'Mostrou'} lançamento ${p.id}`);
        if (App.save()) ui.toast(p.oculto ? 'Lançamento ocultado (não conta nos alertas nem na ficha).' : 'Lançamento visível.', 'success');
        App.refresh();
      },
      async eliminar(t) {
        App.require('financeiro', 3);
        const p = findPag(t.dataset.id);
        if (!p) return;
        const a = biz.alunoById(p.alunoId);
        if (!(await ui.confirm(`Eliminar o lançamento de ${CAT[p.categoria]} (${u.fmtMoney(p.valor)}) de ${a?.nome || 'aluno'}?`, { danger: true, ok: 'Eliminar' }))) return;
        App.db.pagamentos = App.db.pagamentos.filter((x) => x !== p);
        App.log(`Eliminou lançamento ${CAT[p.categoria]} de ${a?.nome}`);
        if (App.save()) ui.toast('Lançamento eliminado.', 'success');
        App.refresh();
      },
      multa(t) {
        App.require('financeiro', 2);
        const p = findPag(t.dataset.id);
        if (p && this.aplicarMulta(p)) {
          App.log(`Aplicou multa ao lançamento ${p.id}`);
          if (App.save()) ui.toast('Multa aplicada.', 'success');
        }
        App.refresh();
      },
      async multaTodos() {
        App.require('financeiro', 2);
        const lista = biz.alertasAtraso().filter((x) => x.p.categoria !== 'multa' && !x.p.multaAplicada);
        if (!(await ui.confirm(`Aplicar multa (${App.biz.descMulta()}) a ${lista.length} pagamento(s) em atraso?`))) return;
        let n = 0;
        lista.forEach((x) => { if (this.aplicarMulta(x.p)) n += 1; });
        App.log(`Aplicou ${n} multas por atraso`);
        if (App.save()) ui.toast(`${n} multa(s) aplicada(s).`, 'success');
        App.refresh();
      },
      exportar() {
        const rows = [['Recibo', 'Aluno', 'Nº', 'Classe', 'Categoria', 'Referência', 'Valor', 'Prazo', 'Data pagamento', 'Método', 'Estado']];
        this.filtrados().forEach((x) => rows.push([x.p.recibo, x.a.nome, x.a.codigo, x.a.classe, CAT[x.p.categoria], refLabel(x.p), Number(x.p.valor) || 0, u.fmtDate(biz.prazoPagamento(x.p)), x.p.dataPag ? u.fmtDate(x.p.dataPag) : '', x.p.metodo, x.e.l]));
        ui.exportCSV('lancamentos-financeiros', rows);
      },
    },
  };

  /* ==================================================================
     VISTA: FINANÇAS (Caixa, Despesas, Salários, Funcionários)
     ================================================================== */
  const subsFinancas = () => [
    App.can('financas') && { id: 'caixa', label: 'Caixa', icon: 'wallet' },
    App.can('financas') && { id: 'despesas', label: 'Despesas', icon: 'receipt' },
    App.can('salarios') && { id: 'salarios', label: 'Salários', icon: 'cash' },
    App.can('salarios') && { id: 'funcionarios', label: 'Funcionários', icon: 'briefcase' },
  ].filter(Boolean);

  const modOf = (sub) => (sub === 'salarios' || sub === 'funcionarios' ? 'salarios' : 'financas');

  App.views.financas = {
    title: 'Finanças',
    state: { sub: '', de: '', ate: '', mesSal: '', qFunc: '' },

    render(el) {
      const st = this.state;
      const subs = subsFinancas();
      if (!subs.some((s) => s.id === st.sub)) st.sub = subs[0]?.id || '';
      if (!st.de) st.de = `${new Date().getFullYear()}-01-01`;
      if (!st.ate) st.ate = u.today();
      if (!st.mesSal) st.mesSal = u.currentMonth();
      const body = {
        caixa: () => this.renderCaixa(),
        despesas: () => this.renderDespesas(),
        salarios: () => this.renderSalarios(),
        funcionarios: () => this.renderFuncionarios(),
      }[st.sub]?.() || '<p class="empty">Sem acesso.</p>';
      el.innerHTML = `
        ${ui.pageHead('Finanças', 'Caixa, entradas por classe e categoria, despesas e salários')}
        ${ui.tabs(subs, st.sub)}
        ${ui.panel(st.sub, body)}`;
    },

    /* ---------- Caixa ---------- */
    renderCaixa() {
      const st = this.state;
      const s = App.db.settings;
      const m = biz.movimentos(st.de, st.ate);
      const pend = App.db.pagamentos.filter((p) => p.estado !== 'pago' && !p.oculto);
      const atr = biz.alertasAtraso();
      const cats = Object.keys(CAT);

      const porCat = cats.map((c) => {
        const l = m.entradas.filter((p) => p.categoria === c);
        return { c, n: l.length, total: u.sum(l, (p) => p.valor) };
      }).filter((x) => x.n);

      const classeDe = (p) => biz.alunoById(p.alunoId)?.classe || '—';
      const matriz = s.classes.map((cl) => {
        const l = m.entradas.filter((p) => classeDe(p) === cl);
        const row = { classe: cl, total: u.sum(l, (p) => p.valor) };
        cats.forEach((c) => { row[c] = u.sum(l.filter((p) => p.categoria === c), (p) => p.valor); });
        return row;
      });

      const recentes = [
        ...m.entradas.map((p) => ({ data: p.dataPag, desc: `${CAT[p.categoria]} · ${biz.alunoById(p.alunoId)?.nome || ''}`, valor: Number(p.valor) || 0 })),
        ...m.salarios.map((x) => ({ data: x.dataPag, desc: `Salário ${u.fmtMonth(x.mes)} · ${biz.funcById(x.funcId)?.nome || ''}`, valor: -(Number(x.liquido) || 0) })),
        ...m.despesas.map((d) => ({ data: d.data, desc: `Despesa · ${d.descricao}`, valor: -(Number(d.valor) || 0) })),
      ].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 15);

      return `
        <form class="card filters" data-form="noop" aria-label="Período">
          ${ui.field({ name: 'de', label: 'De', type: 'date', value: st.de, change: 'periodo' })}
          ${ui.field({ name: 'ate', label: 'Até', type: 'date', value: st.ate, change: 'periodo' })}
        </form>
        <div class="kpis">
          ${ui.kpi('Saldo em caixa (acumulado)', u.fmtMoney(biz.saldoCaixa()), { icon: 'wallet', sub: `Inclui saldo inicial de ${u.fmtMoney(s.saldoInicial)}` })}
          ${ui.kpi('Entradas no período', u.fmtMoney(m.tE), { icon: 'cash', kind: 'info' })}
          ${ui.kpi('Saídas no período', u.fmtMoney(m.saidas), { icon: 'receipt', kind: 'warning', sub: `Salários ${u.fmtMoney(m.tS)} · Despesas ${u.fmtMoney(m.tD)}` })}
          ${ui.kpi('Resultado do período', u.fmtMoney(m.resultado), { kind: m.resultado < 0 ? 'danger' : 'default' })}
          ${ui.kpi('Por receber', u.fmtMoney(u.sum(pend, (p) => biz.restante(p))), { kind: 'warning', sub: `${pend.length} lançamento(s)` })}
          ${ui.kpi('Em atraso', u.fmtMoney(u.sum(atr, (x) => biz.restante(x.p))), { kind: 'danger', sub: `${atr.length} lançamento(s)` })}
        </div>
        <div class="grid grid--2">
          <section class="card">
            <h2>Entradas por categoria</h2>
            ${ui.table({
              rows: porCat, caption: 'Entradas por categoria', empty: 'Sem entradas no período.',
              cols: [
                { label: 'Categoria', get: (x) => CAT[x.c] },
                { label: 'Nº', cls: 'num', get: (x) => x.n },
                { label: 'Total', cls: 'num', get: (x) => u.fmtMoney(x.total) },
                { label: '%', cls: 'num', get: (x) => (m.tE ? `${u.fmtNum((x.total / m.tE) * 100, 1)}%` : '') },
              ],
            })}
          </section>
          <section class="card">
            <h2>Entradas por classe</h2>
            ${ui.bars(matriz.map((r) => ({ label: r.classe, value: r.total })), u.fmtMoney)}
          </section>
        </div>
        <section class="card">
          <div class="card__head"><h2>Entradas por classe e categoria</h2>${ui.btn('Exportar CSV', 'exportarCaixa', { sm: true, icon: 'download' })}</div>
          ${ui.table({
            rows: matriz, caption: 'Matriz classe por categoria', cards: false,
            cols: [{ label: 'Classe', key: 'classe' }, ...cats.map((c) => ({ label: CAT[c], cls: 'num', get: (r) => (r[c] ? u.fmtMoney(r[c]) : '') })), { label: 'Total', cls: 'num strong', get: (r) => u.fmtMoney(r.total) }],
          })}
        </section>
        <section class="card">
          <h2>Movimentos recentes do período</h2>
          ${ui.table({
            rows: recentes, caption: 'Movimentos recentes', empty: 'Sem movimentos.',
            cols: [
              { label: 'Data', get: (x) => u.fmtDate(x.data) },
              { label: 'Descrição', key: 'desc' },
              { label: 'Valor', cls: 'num', html: (x) => ui.badge(u.fmtMoney(x.valor), x.valor >= 0 ? 'success' : 'danger') },
            ],
          })}
        </section>`;
    },

    /* ---------- Despesas ---------- */
    renderDespesas() {
      const st = this.state;
      const lista = App.db.despesas.filter((d) => d.data >= st.de && d.data <= st.ate).sort((a, b) => b.data.localeCompare(a.data));
      const pode2 = App.can('financas', 2);
      const pode3 = App.can('financas', 3);
      return `
        <form class="card filters" data-form="noop">
          ${ui.field({ name: 'de', label: 'De', type: 'date', value: st.de, change: 'periodo' })}
          ${ui.field({ name: 'ate', label: 'Até', type: 'date', value: st.ate, change: 'periodo' })}
          <div class="btn-row">${pode2 ? ui.btn('Nova despesa', 'novaDespesa', { kind: 'primary', icon: 'plus' }) : ''}</div>
        </form>
        <div class="kpis">${ui.kpi('Total de despesas', u.fmtMoney(u.sum(lista, (d) => d.valor)), { kind: 'warning', icon: 'receipt', sub: `${lista.length} registo(s)` })}</div>
        <section class="card">
          ${ui.table({
            rows: lista, caption: 'Despesas', empty: 'Sem despesas no período.',
            cols: [
              { label: 'Data', get: (d) => u.fmtDate(d.data) },
              { label: 'Descrição', key: 'descricao' },
              { label: 'Categoria', key: 'categoria' },
              { label: 'Valor', cls: 'num', get: (d) => u.fmtMoney(d.valor) },
              { label: 'Registado por', key: 'por' },
              ...(pode2 ? [{ label: 'Acções', cls: 'actions', html: (d) => `<div class="btn-row">
                ${ui.btn('Editar', 'editarDespesa', { sm: true, iconOnly: true, icon: 'edit', data: { id: d.id } })}
                ${pode3 ? ui.btn('Eliminar', 'eliminarDespesa', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: d.id } }) : ''}</div>` }] : []),
            ],
          })}
        </section>`;
    },

    despesaForm(d = {}) {
      const s = App.db.settings;
      return `<form data-form="salvarDespesa" data-id="${esc(d.id || '')}" novalidate>
        ${ui.fields([
          { name: 'descricao', label: 'Descrição', required: true, value: d.descricao, full: true, minlength: 3 },
          { name: 'categoria', label: 'Categoria', type: 'select', options: s.categoriasDespesa, required: true, value: d.categoria },
          { name: 'valor', label: `Valor (${s.moeda})`, type: 'number', min: 0.01, step: 0.01, required: true, value: d.valor ?? '' },
          { name: 'data', label: 'Data', type: 'date', required: true, value: d.data || u.today(), max: u.today() },
          { name: 'obs', label: 'Observações', type: 'textarea', rows: 2, value: d.obs, full: true },
        ])}
        ${ui.formActions('Guardar despesa')}
      </form>`;
    },

    /* ---------- Salários ---------- */
    renderSalarios() {
      const st = this.state;
      const lista = App.db.salarios.filter((x) => x.mes === st.mesSal)
        .map((x) => ({ x, f: biz.funcById(x.funcId) }))
        .sort((a, b) => (a.f?.nome || '').localeCompare(b.f?.nome || ''));
      const pode2 = App.can('salarios', 2);
      const pode3 = App.can('salarios', 3);
      const tot = (k) => u.sum(lista, (r) => r.x[k]);
      const porCat = {};
      lista.forEach(({ x, f }) => { const c = f?.categoria || '—'; porCat[c] = (porCat[c] || 0) + (Number(x.liquido) || 0); });
      const pendentes = lista.filter((r) => r.x.estado !== 'pago');
      return `
        <form class="card filters" data-form="noop">
          ${ui.field({ name: 'mesSal', label: 'Mês', type: 'month', value: st.mesSal, change: 'periodo' })}
          <div class="btn-row">
            ${pode2 ? ui.btn('Processar salários do mês', 'processar', { kind: 'primary', icon: 'plus' }) : ''}
            ${pode2 && pendentes.length ? ui.btn(`Pagar todos (${pendentes.length})`, 'pagarTodos', { icon: 'check' }) : ''}
            ${lista.length ? ui.btn('Imprimir folha', 'imprimirFolha', { icon: 'print' }) : ''}
          </div>
        </form>
        <p class="small muted">Líquido = salário base + subsídios − INSS (${esc(App.db.settings.inssPerc)}% do base) − outros descontos.</p>
        <div class="kpis">
          ${ui.kpi('Total bruto', u.fmtMoney(tot('base') + tot('subsidios')), { icon: 'cash' })}
          ${ui.kpi('INSS + descontos', u.fmtMoney(tot('inss') + tot('descontos')), { kind: 'warning' })}
          ${ui.kpi('Total líquido', u.fmtMoney(tot('liquido')), { kind: 'info' })}
          ${ui.kpi('Pago', u.fmtMoney(u.sum(lista.filter((r) => r.x.estado === 'pago'), (r) => r.x.liquido)), { sub: `${pendentes.length} por pagar` })}
        </div>
        <section class="card">
          <h2>Folha de salários — ${esc(u.fmtMonth(st.mesSal))}</h2>
          ${this.folhaTabela(lista, pode2, pode3)}
        </section>
        <section class="card"><h2>Líquido por categoria</h2>${ui.bars(Object.entries(porCat).map(([label, value]) => ({ label, value })), u.fmtMoney)}</section>`;
    },

    folhaTabela(lista, pode2 = false, pode3 = false) {
      return ui.table({
        rows: lista, caption: 'Folha de salários', cards: pode2 || pode3, empty: 'Sem salários processados neste mês. Use "Processar salários do mês".',
        cols: [
          { label: 'Funcionário', html: ({ f }) => `<span class="strong">${esc(f?.nome || '(removido)')}</span><br><span class="small muted">${esc(f?.cargo || '')}</span>` },
          { label: 'Categoria', get: ({ f }) => f?.categoria || '' },
          { label: 'Base', cls: 'num', get: ({ x }) => u.fmtMoney(x.base) },
          { label: 'Subsídios', cls: 'num', get: ({ x }) => u.fmtMoney(x.subsidios) },
          { label: 'INSS', cls: 'num', get: ({ x }) => u.fmtMoney(x.inss) },
          { label: 'Descontos', cls: 'num', get: ({ x }) => u.fmtMoney(x.descontos) },
          { label: 'Líquido', cls: 'num strong', get: ({ x }) => u.fmtMoney(x.liquido) },
          { label: 'Estado', html: ({ x }) => (x.estado === 'pago' ? ui.badge(`Pago ${u.fmtDate(x.dataPag)}`, 'pago') : ui.badge('Por pagar', 'pendente')) },
          ...(pode2 ? [{ label: 'Acções', cls: 'actions', html: ({ x }) => `<div class="btn-row">
            ${x.estado !== 'pago' ? ui.btn('Pagar', 'pagarSalario', { sm: true, iconOnly: true, icon: 'check', kind: 'primary', data: { id: x.id } }) : ''}
            ${ui.btn('Editar', 'editarSalario', { sm: true, iconOnly: true, icon: 'edit', data: { id: x.id } })}
            ${pode3 ? ui.btn('Eliminar', 'eliminarSalario', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: x.id } }) : ''}</div>` }] : []),
        ],
      });
    },

    salarioForm(x) {
      const f = biz.funcById(x.funcId);
      const s = App.db.settings;
      return `<form data-form="salvarSalario" data-id="${esc(x.id)}" novalidate>
        <p><strong>${esc(f?.nome || '')}</strong> · ${esc(u.fmtMonth(x.mes))}</p>
        ${ui.fields([
          { name: 'base', label: `Salário base (${s.moeda})`, type: 'number', min: 0, step: 0.01, required: true, value: x.base, input: 'calcSal' },
          { name: 'subsidios', label: 'Subsídios', type: 'number', min: 0, step: 0.01, value: x.subsidios, input: 'calcSal' },
          { name: 'descontos', label: 'Outros descontos (faltas, adiantamentos…)', type: 'number', min: 0, step: 0.01, value: x.descontos, input: 'calcSal' },
          { name: 'estado', label: 'Estado', type: 'select', options: [{ v: 'pendente', l: 'Por pagar' }, { v: 'pago', l: 'Pago' }], value: x.estado, placeholder: false },
          { name: 'dataPag', label: 'Data de pagamento', type: 'date', value: x.dataPag || '', max: u.today() },
          { name: 'obs', label: 'Observações', value: x.obs, full: true },
        ])}
        <p class="callout" id="sal-preview" aria-live="polite">Líquido: <strong>${esc(u.fmtMoney(x.liquido))}</strong></p>
        ${ui.formActions('Guardar')}
      </form>`;
    },

    /* ---------- Funcionários ---------- */
    renderFuncionarios() {
      const st = this.state;
      const nq = u.normalize(st.qFunc);
      const lista = App.db.funcionarios.filter((f) => !nq || u.normalize(`${f.nome} ${f.cargo} ${f.categoria}`).includes(nq)).sort((a, b) => a.nome.localeCompare(b.nome));
      const pode2 = App.can('salarios', 2);
      const pode3 = App.can('salarios', 3);
      return `
        <form class="card filters" data-form="noop" role="search">
          ${ui.field({ name: 'qFunc', label: 'Pesquisar funcionário', type: 'search', value: st.qFunc, input: 'filtroFunc' })}
          <div class="btn-row">${pode2 ? ui.btn('Novo funcionário', 'novoFunc', { kind: 'primary', icon: 'plus' }) : ''}</div>
        </form>
        <section class="card">
          ${ui.table({
            rows: lista, caption: 'Funcionários', empty: 'Sem funcionários registados.',
            cols: [
              { label: 'Nome', html: (f) => `<span class="strong">${esc(f.nome)}</span><br><span class="small muted">${esc(f.cargo || '')}</span>` },
              { label: 'Categoria', key: 'categoria' },
              { label: 'Telefone', key: 'telefone' },
              { label: 'Admissão', get: (f) => u.fmtDate(f.dataAdmissao) },
              { label: 'Salário base', cls: 'num', get: (f) => u.fmtMoney(f.salarioBase) },
              { label: 'Situação', html: (f) => ui.badge(f.ativo !== false ? 'Activo' : 'Inactivo', f.ativo !== false ? 'success' : 'neutral') },
              ...(pode2 ? [{ label: 'Acções', cls: 'actions', html: (f) => `<div class="btn-row">
                ${ui.btn('Editar', 'editarFunc', { sm: true, iconOnly: true, icon: 'edit', data: { id: f.id } })}
                ${pode3 ? ui.btn('Eliminar', 'eliminarFunc', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: f.id } }) : ''}</div>` }] : []),
            ],
          })}
        </section>`;
    },

    funcForm(f = {}) {
      const s = App.db.settings;
      return `<form data-form="salvarFunc" data-id="${esc(f.id || '')}" novalidate>
        ${ui.fields([
          { name: 'nome', label: 'Nome completo', required: true, value: f.nome, full: true, minlength: 3 },
          { name: 'bi', label: 'BI', value: f.bi, pattern: '[A-Za-z0-9]{6,20}', title: 'Apenas letras e números (6 a 20).' },
          { name: 'genero', label: 'Género', type: 'select', options: ['Masculino', 'Feminino'], value: f.genero },
          { name: 'dataNasc', label: 'Data de nascimento', type: 'date', value: f.dataNasc, max: u.today(), hint: 'Usada nos aniversários do calendário.' },
          { name: 'telefone', label: 'Telefone', type: 'tel', value: f.telefone, pattern: '\\+?[0-9 ]{9,16}', title: 'Telefone com 9 a 16 dígitos.' },
          { name: 'email', label: 'Email', type: 'email', value: f.email },
          { name: 'categoria', label: 'Categoria', type: 'select', options: s.categoriasFunc, required: true, value: f.categoria },
          { name: 'cargo', label: 'Cargo / função', value: f.cargo },
          { name: 'dataAdmissao', label: 'Data de admissão', type: 'date', value: f.dataAdmissao || u.today() },
          { name: 'salarioBase', label: `Salário base (${s.moeda})`, type: 'number', min: 0, step: 0.01, required: true, value: f.salarioBase ?? '' },
          { name: 'subsidiosFixos', label: 'Subsídios fixos mensais', type: 'number', min: 0, step: 0.01, value: f.subsidiosFixos ?? 0 },
          { name: 'ativo', label: 'Funcionário activo', type: 'checkbox', value: f.ativo !== false },
        ])}
        ${ui.formActions(f.id ? 'Guardar' : 'Registar funcionário')}
      </form>`;
    },

    /* ---------- Eventos ---------- */
    inputs: {
      filtroFunc(el) { this.state.qFunc = el.value; App.refresh(); },
      calcSal(el) {
        const form = el.form;
        const val = (n) => Number(form.querySelector(`[name="${n}"]`).value) || 0;
        const r = biz.calcSalario({ base: val('base'), subsidios: val('subsidios'), descontos: val('descontos') });
        const out = document.getElementById('sal-preview');
        if (out) out.innerHTML = `INSS: ${esc(u.fmtMoney(r.inss))} · Líquido: <strong>${esc(u.fmtMoney(r.liquido))}</strong>`;
      },
    },
    changes: {
      periodo(el) {
        if (el.name !== 'mesSal' && el.value && !u.isValidISO(el.value)) return;
        this.state[el.name] = el.value;
        if (this.state.de > this.state.ate) ui.toast('A data inicial é posterior à final.', 'warning');
        App.refresh();
      },
    },
    forms: {
      noop() {},
      salvarDespesa(form) {
        App.require('financas', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const id = form.dataset.id;
        const dados = { descricao: d.descricao, categoria: d.categoria, valor: u.round2(d.valor), data: d.data, obs: d.obs };
        if (id) {
          const x = App.db.despesas.find((e) => e.id === id);
          if (!x) throw new Error('Despesa não encontrada.');
          Object.assign(x, dados);
        } else App.db.despesas.push({ id: u.uid(), ...dados, por: App.user.nome });
        App.log(`${id ? 'Editou' : 'Registou'} despesa "${d.descricao}" (${u.fmtMoney(dados.valor)})`);
        if (!App.save()) return;
        ui.closeModal(); ui.toast('Despesa guardada.', 'success'); App.refresh();
      },
      salvarSalario(form) {
        App.require('salarios', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const x = App.db.salarios.find((s) => s.id === form.dataset.id);
        if (!x) throw new Error('Registo não encontrado.');
        Object.assign(x, { base: u.round2(d.base), subsidios: u.round2(d.subsidios), descontos: u.round2(d.descontos), estado: d.estado, obs: d.obs });
        x.dataPag = x.estado === 'pago' ? (d.dataPag || u.today()) : '';
        Object.assign(x, biz.calcSalario(x));
        App.log(`Editou salário ${u.fmtMonth(x.mes)} de ${biz.funcById(x.funcId)?.nome}`);
        if (!App.save()) return;
        ui.closeModal(); ui.toast('Salário actualizado.', 'success'); App.refresh();
      },
      salvarFunc(form) {
        App.require('salarios', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const id = form.dataset.id;
        const dados = { ...d, bi: (d.bi || '').toUpperCase(), salarioBase: u.round2(d.salarioBase), subsidiosFixos: u.round2(d.subsidiosFixos) };
        if (dados.bi && App.db.funcionarios.some((f) => f.bi === dados.bi && f.id !== id)) { ui.fieldError(form, 'bi', 'Já existe um funcionário com este BI.'); return; }
        if (id) {
          const f = biz.funcById(id);
          if (!f) throw new Error('Funcionário não encontrado.');
          Object.assign(f, dados);
        } else App.db.funcionarios.push({ id: u.uid(), ...dados });
        App.log(`${id ? 'Editou' : 'Registou'} funcionário ${d.nome}`);
        if (!App.save()) return;
        ui.closeModal(); ui.toast('Funcionário guardado.', 'success'); App.refresh();
      },
    },
    actions: {
      exportarCaixa() {
        const st = this.state;
        const m = biz.movimentos(st.de, st.ate);
        const rows = [['Data', 'Tipo', 'Categoria', 'Descrição', 'Classe', 'Valor']];
        m.entradas.forEach((p) => { const a = biz.alunoById(p.alunoId); rows.push([u.fmtDate(p.dataPag), 'Entrada', CAT[p.categoria], a?.nome || '', a?.classe || '', Number(p.valor) || 0]); });
        m.salarios.forEach((x) => rows.push([u.fmtDate(x.dataPag), 'Saída', 'Salário', biz.funcById(x.funcId)?.nome || '', '', -(Number(x.liquido) || 0)]));
        m.despesas.forEach((d) => rows.push([u.fmtDate(d.data), 'Saída', d.categoria, d.descricao, '', -(Number(d.valor) || 0)]));
        ui.exportCSV('caixa', rows);
      },
      novaDespesa() { App.require('financas', 2); ui.openModal({ title: 'Nova despesa', html: this.despesaForm() }); },
      editarDespesa(t) { App.require('financas', 2); const d = App.db.despesas.find((x) => x.id === t.dataset.id); if (d) ui.openModal({ title: 'Editar despesa', html: this.despesaForm(d) }); },
      async eliminarDespesa(t) {
        App.require('financas', 3);
        const d = App.db.despesas.find((x) => x.id === t.dataset.id);
        if (!d || !(await ui.confirm(`Eliminar a despesa "${d.descricao}"?`, { danger: true, ok: 'Eliminar' }))) return;
        App.db.despesas = App.db.despesas.filter((x) => x !== d);
        App.log(`Eliminou despesa "${d.descricao}"`);
        if (App.save()) ui.toast('Despesa eliminada.', 'success');
        App.refresh();
      },
      processar() {
        App.require('salarios', 2);
        const mes = this.state.mesSal;
        if (!/^\d{4}-\d{2}$/.test(mes)) throw new Error('Escolha um mês válido.');
        let n = 0;
        App.db.funcionarios.filter((f) => f.ativo !== false).forEach((f) => {
          if (App.db.salarios.some((x) => x.funcId === f.id && x.mes === mes)) return;
          const x = { id: u.uid(), funcId: f.id, mes, base: Number(f.salarioBase) || 0, subsidios: Number(f.subsidiosFixos) || 0, descontos: 0, estado: 'pendente', dataPag: '', obs: '' };
          Object.assign(x, biz.calcSalario(x));
          App.db.salarios.push(x);
          n += 1;
        });
        if (!n) { ui.toast('Todos os funcionários activos já têm salário processado neste mês.', 'info'); return; }
        App.log(`Processou ${n} salários de ${u.fmtMonth(mes)}`);
        if (App.save()) ui.toast(`${n} salário(s) processado(s).`, 'success');
        App.refresh();
      },
      pagarSalario(t) {
        App.require('salarios', 2);
        const x = App.db.salarios.find((s) => s.id === t.dataset.id);
        if (!x) return;
        x.estado = 'pago'; x.dataPag = u.today();
        App.log(`Pagou salário ${u.fmtMonth(x.mes)} de ${biz.funcById(x.funcId)?.nome}`);
        if (App.save()) ui.toast('Salário marcado como pago.', 'success');
        App.refresh();
      },
      async pagarTodos() {
        App.require('salarios', 2);
        const lista = App.db.salarios.filter((x) => x.mes === this.state.mesSal && x.estado !== 'pago');
        if (!(await ui.confirm(`Marcar ${lista.length} salário(s) como pagos hoje (${u.fmtMoney(u.sum(lista, (x) => x.liquido))})?`))) return;
        lista.forEach((x) => { x.estado = 'pago'; x.dataPag = u.today(); });
        App.log(`Pagou ${lista.length} salários de ${u.fmtMonth(this.state.mesSal)}`);
        if (App.save()) ui.toast('Salários pagos.', 'success');
        App.refresh();
      },
      editarSalario(t) { App.require('salarios', 2); const x = App.db.salarios.find((s) => s.id === t.dataset.id); if (x) ui.openModal({ title: 'Editar salário', html: this.salarioForm(x) }); },
      async eliminarSalario(t) {
        App.require('salarios', 3);
        const x = App.db.salarios.find((s) => s.id === t.dataset.id);
        if (!x || !(await ui.confirm('Eliminar este registo de salário?', { danger: true, ok: 'Eliminar' }))) return;
        App.db.salarios = App.db.salarios.filter((s) => s !== x);
        App.log(`Eliminou salário ${u.fmtMonth(x.mes)} de ${biz.funcById(x.funcId)?.nome}`);
        if (App.save()) ui.toast('Registo eliminado.', 'success');
        App.refresh();
      },
      imprimirFolha() {
        const lista = App.db.salarios.filter((x) => x.mes === this.state.mesSal).map((x) => ({ x, f: biz.funcById(x.funcId) }));
        ui.printHTML(`Folha de salários — ${u.fmtMonth(this.state.mesSal)}`, `${this.folhaTabela(lista)}<p><strong>Total líquido: ${esc(u.fmtMoney(u.sum(lista, (r) => r.x.liquido)))}</strong></p>`);
      },
      novoFunc() { App.require('salarios', 2); ui.openModal({ title: 'Novo funcionário', html: this.funcForm(), wide: true }); },
      editarFunc(t) { App.require('salarios', 2); const f = biz.funcById(t.dataset.id); if (f) ui.openModal({ title: `Editar — ${f.nome}`, html: this.funcForm(f), wide: true }); },
      async eliminarFunc(t) {
        App.require('salarios', 3);
        const f = biz.funcById(t.dataset.id);
        if (!f) return;
        if (App.db.salarios.some((x) => x.funcId === f.id)) {
          ui.toast('Este funcionário tem salários registados. Marque-o como inactivo em vez de o eliminar.', 'warning', 6000);
          return;
        }
        if (!(await ui.confirm(`Eliminar ${f.nome}? As escalas deste funcionário também serão removidas.`, { danger: true, ok: 'Eliminar' }))) return;
        App.db.funcionarios = App.db.funcionarios.filter((x) => x !== f);
        App.db.escalas = App.db.escalas.filter((e) => e.funcId !== f.id);
        App.db.organigrama.forEach((n) => { if (n.funcId === f.id) n.funcId = ''; });
        App.log(`Eliminou funcionário ${f.nome}`);
        if (App.save()) ui.toast('Funcionário eliminado.', 'success');
        App.refresh();
      },
    },
  };

  // Acções de separador exigem o nível certo (usado pelo router)
  App.views.financas.modOf = modOf;
  App.financas = { reciboHTML };
})();

