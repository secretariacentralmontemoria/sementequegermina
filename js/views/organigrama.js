/* ===== js/views/organigrama.js ===== */
/* ==========================================================================
   organigrama.js — Organigrama da instituição (árvore ajustável)
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const u = App.u;
  const { esc } = u;
  const ui = App.ui;
  const biz = App.biz;

  const nodes = () => App.db.organigrama;
  const findNode = (id) => nodes().find((n) => n.id === id) || null;
  const childrenOf = (id) => nodes().filter((n) => (n.parentId || null) === (id || null));
  const descendants = (id) => {
    const out = [];
    const walk = (pid) => childrenOf(pid).forEach((c) => { out.push(c.id); walk(c.id); });
    walk(id);
    return out;
  };
  const nomeDo = (n) => (n.funcId ? biz.funcById(n.funcId)?.nome : '') || n.nome || '';

  App.views.organigrama = {
    title: 'Organigrama',
    state: {},

    arvore(pid, print = false, depth = 0) {
      if (depth > 30) return ''; // protecção contra ciclos
      const filhos = childrenOf(pid);
      if (!filhos.length) return '';
      const pode2 = App.can('organigrama', 2) && !print;
      const pode3 = App.can('organigrama', 3) && !print;
      return `<ul ${depth === 0 ? 'class="org" aria-label="Organigrama"' : ''}>
        ${filhos.map((n) => `<li>
          <div class="org-node">
            <span class="org-node__cargo">${esc(n.cargo)}</span>
            <span class="org-node__nome">${esc(nomeDo(n) || 'Por designar')}</span>
            ${pode2 ? `<div class="btn-row">
              ${ui.btn(`Adicionar subordinado a ${n.cargo}`, 'novo', { sm: true, iconOnly: true, icon: 'plus', data: { parent: n.id } })}
              ${ui.btn(`Editar ${n.cargo}`, 'editar', { sm: true, iconOnly: true, icon: 'edit', data: { id: n.id } })}
              ${pode3 ? ui.btn(`Eliminar ${n.cargo}`, 'eliminar', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: n.id } }) : ''}
            </div>` : ''}
          </div>
          ${this.arvore(n.id, print, depth + 1)}
        </li>`).join('')}
      </ul>`;
    },

    render(el) {
      el.innerHTML = `
        ${ui.pageHead('Organigrama', `Estrutura do ${App.db.settings.nome}`, [
          App.can('organigrama', 2) ? ui.btn('Novo cargo de topo', 'novo', { kind: 'primary', icon: 'plus' }) : '',
          ui.btn('Imprimir', 'imprimir', { icon: 'print' }),
          App.can('organigrama', 3) ? ui.btn('Repor estrutura padrão', 'repor', { kind: 'ghost' }) : '',
        ].join(''))}
        <section class="card">
          <div class="org-wrap">${this.arvore(null) || '<p class="empty">Organigrama vazio. Adicione o primeiro cargo.</p>'}</div>
        </section>`;
    },

    form(n = {}) {
      const proibidos = n.id ? new Set([n.id, ...descendants(n.id)]) : new Set();
      const pais = nodes().filter((x) => !proibidos.has(x.id)).map((x) => ({ v: x.id, l: `${x.cargo}${nomeDo(x) ? ` — ${nomeDo(x)}` : ''}` }));
      const funcs = App.db.funcionarios.filter((f) => f.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome)).map((f) => ({ v: f.id, l: `${f.nome} (${f.cargo || f.categoria || ''})` }));
      return `<form data-form="salvar" data-id="${esc(n.id || '')}" novalidate>
        ${ui.fields([
          { name: 'cargo', label: 'Cargo / órgão', required: true, value: n.cargo, full: true, minlength: 2 },
          { name: 'funcId', label: 'Funcionário (opcional)', type: 'select', options: funcs, value: n.funcId, placeholder: '— Nenhum —' },
          { name: 'nome', label: 'Ou nome livre', value: n.nome, hint: 'Usado se não escolher um funcionário.' },
          { name: 'parentId', label: 'Subordinado a', type: 'select', options: pais, value: n.parentId || '', placeholder: '— Topo da estrutura —', full: true },
        ])}
        ${ui.formActions('Guardar')}
      </form>`;
    },

    forms: {
      salvar(form) {
        App.require('organigrama', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const id = form.dataset.id;
        if (d.parentId && !findNode(d.parentId)) { ui.fieldError(form, 'parentId', 'Cargo superior inválido.'); return; }
        if (id && (d.parentId === id || descendants(id).includes(d.parentId))) { ui.fieldError(form, 'parentId', 'Não pode subordinar um cargo a si próprio ou a um subordinado.'); return; }
        const dados = { cargo: d.cargo, funcId: d.funcId || '', nome: d.nome, parentId: d.parentId || null };
        if (id) {
          const n = findNode(id);
          if (!n) throw new Error('Cargo não encontrado.');
          Object.assign(n, dados);
        } else nodes().push({ id: u.uid(), ...dados });
        App.log(`${id ? 'Editou' : 'Criou'} cargo "${d.cargo}" no organigrama`);
        if (!App.save()) return;
        ui.closeModal(); ui.toast('Organigrama actualizado.', 'success'); App.refresh();
      },
    },

    actions: {
      novo(t) {
        App.require('organigrama', 2);
        ui.openModal({ title: 'Novo cargo', html: this.form({ parentId: t?.dataset?.parent || null }) });
      },
      editar(t) {
        App.require('organigrama', 2);
        const n = findNode(t.dataset.id);
        if (n) ui.openModal({ title: `Editar — ${n.cargo}`, html: this.form(n) });
      },
      async eliminar(t) {
        App.require('organigrama', 3);
        const n = findNode(t.dataset.id);
        if (!n) return;
        const filhos = childrenOf(n.id);
        const msg = filhos.length
          ? `Eliminar "${n.cargo}"? Os ${filhos.length} cargo(s) subordinado(s) passam a depender do cargo superior.`
          : `Eliminar "${n.cargo}"?`;
        if (!(await ui.confirm(msg, { danger: true, ok: 'Eliminar' }))) return;
        filhos.forEach((c) => { c.parentId = n.parentId || null; });
        App.db.organigrama = nodes().filter((x) => x !== n);
        App.log(`Eliminou cargo "${n.cargo}" do organigrama`);
        if (App.save()) ui.toast('Cargo eliminado.', 'success');
        App.refresh();
      },
      imprimir() { ui.printHTML('Organigrama', this.arvore(null, true)); },
      async repor() {
        App.require('organigrama', 3);
        if (!(await ui.confirm('Substituir o organigrama actual pela estrutura padrão?', { danger: true, ok: 'Repor' }))) return;
        App.db.organigrama = App.defaultDB().organigrama;
        App.log('Repôs o organigrama padrão');
        if (App.save()) ui.toast('Organigrama reposto.', 'success');
        App.refresh();
      },
    },
  };
})();

