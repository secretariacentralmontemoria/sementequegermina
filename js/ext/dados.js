/* dados.js — Editor de dados do administrador (todas as listas) e exportações: CSV, XLSX, JSON, XML, PDF */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const { esc } = u; const ui = App.ui;
  const st = { col: 'alunos', q: '', pag: 0 }; const POR = 25;
  const isAdmin = () => App.user?.role === 'admin';
  const colecoes = () => Object.keys(App.db).filter((k) => Array.isArray(App.db[k]) && !['users', 'logs'].includes(k));
  const lista = () => App.db[st.col] || [];
  const simples = (r) => Object.keys(r).filter((k) => r[k] == null || typeof r[k] !== 'object');
  const txt = (r) => u.normalize(JSON.stringify(r));
  const filtrada = () => { const q = u.normalize(st.q); return lista().map((r, i) => ({ r, i })).filter((x) => !q || txt(x.r).includes(q)); };
  const seguro = (o) => { JSON.stringify(o, (k, v) => { if (['__proto__', 'constructor', 'prototype'].includes(k)) throw new Error(`Chave não permitida: ${k}`); return v; }); return o; };
  const cel = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));
  const linhasPlanas = () => lista().map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, cel(v).slice(0, 32000)])));
  const chaves = (l) => [...new Set(l.flatMap((r) => Object.keys(r)))];
  const tag = (k) => { const t = String(k).replace(/[^A-Za-z0-9_]/g, '_'); return /^[A-Za-z_]/.test(t) ? t : `_${t}`; };

  const exportar = {
    csv() { const l = linhasPlanas(); const k = chaves(l); const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`; ui.download(`${st.col}-${u.today()}.csv`, `\uFEFF${[k.map(q).join(';'), ...l.map((r) => k.map((c) => q(r[c])).join(';'))].join('\r\n')}`, 'text/csv;charset=utf-8'); },
    json() { ui.download(`${st.col}-${u.today()}.json`, JSON.stringify(lista(), null, 2), 'application/json'); },
    xml() { const x = lista().map((r) => `  <registo>\n${Object.entries(r).map(([k, v]) => `    <${tag(k)}>${u.esc(cel(v))}</${tag(k)}>`).join('\n')}\n  </registo>`).join('\n'); ui.download(`${st.col}-${u.today()}.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<${tag(st.col)}>\n${x}\n</${tag(st.col)}>`, 'application/xml'); },
    xlsx() { if (!window.XLSX) throw new Error('Biblioteca Excel indisponível.'); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhasPlanas()), st.col.slice(0, 31)); XLSX.writeFile(wb, `${st.col}-${u.today()}.xlsx`); },
    pdf() { const l = linhasPlanas().slice(0, 500); const k = chaves(l).slice(0, 8); ui.printHTML(`${st.col} (${lista().length})`, `<table><thead><tr>${k.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${l.map((r) => `<tr>${k.map((c) => `<td>${esc(String(r[c] ?? '').slice(0, 60))}</td>`).join('')}</tr>`).join('')}</tbody></table>`); },
  };

  const editor = (titulo, json, attrs) => ui.openModal({ title: titulo, wide: true, html: `<form data-form="gravar" ${attrs} novalidate>${ui.fields([{ name: 'json', label: 'Conteúdo (JSON)', type: 'textarea', rows: 18, full: true, value: json }])}<div class="form-actions"><button class="btn btn--primary" type="submit">${ui.icon('check')}<span>Guardar</span></button></div></form>` });

  App.views.dados = {
    title: 'Editor de Dados', state: st,
    render(el) {
      if (!isAdmin()) { el.innerHTML = ui.pageHead('Editor de Dados', 'Acesso reservado ao administrador.'); return; }
      const todos = filtrada(); const pag = Math.min(st.pag, Math.max(0, Math.ceil(todos.length / POR) - 1)); const vis = todos.slice(pag * POR, pag * POR + POR);
      const k = [...new Set(vis.flatMap((x) => simples(x.r)))].filter((c) => c !== 'id').slice(0, 6);
      el.innerHTML = `${ui.pageHead('Editor de Dados', 'Edite, acrescente ou elimine qualquer registo e exporte os dados', ui.btn('Definições (JSON)', 'defs', { icon: 'edit' }))}
        <section class="card"><form data-form="noop">${ui.fields([{ name: 'col', label: 'Lista', type: 'select', options: colecoes().map((c) => ({ v: c, l: `${c} (${App.db[c].length})` })), value: st.col, placeholder: false, change: 'col' }, { name: 'q', label: 'Pesquisar', type: 'search', value: st.q, input: 'q' }])}</form>
          <div class="btn-row">${ui.btn('Novo registo', 'novo', { icon: 'plus', kind: 'primary' })}${['csv', 'xlsx', 'json', 'xml', 'pdf'].map((f) => ui.btn(f.toUpperCase(), 'exp', { icon: 'download', sm: true, data: { f } })).join('')}</div></section>
        <section class="card">${ui.table({ caption: `Registos de ${st.col}`, empty: 'Sem registos.', rows: vis, cols: [...k.map((c) => ({ label: c, get: (x) => cel(x.r[c]).slice(0, 40) })), { label: '', html: (x) => `${ui.btn('Editar', 'edit', { sm: true, data: { i: x.i } })} ${ui.btn('Eliminar', 'del', { sm: true, data: { i: x.i } })}` }] })}
          <p class="small muted">${todos.length} registo(s) · página ${pag + 1} ${ui.btn('‹', 'pag', { sm: true, data: { d: -1 } })}${ui.btn('›', 'pag', { sm: true, data: { d: 1 } })}</p></section>`;
    },
    changes: { col(t) { st.col = t.value; st.pag = 0; App.refresh(); } }, inputs: { q(t) { st.q = t.value; st.pag = 0; App.refresh(); } },
    actions: {
      pag(t) { st.pag = Math.max(0, st.pag + Number(t.dataset.d)); App.refresh(); },
      exp(t) { exportar[t.dataset.f](); App.log(`Exportou ${st.col} (${t.dataset.f})`); },
      edit(t) { const i = Number(t.dataset.i); editor('Editar registo', JSON.stringify(lista()[i], null, 2), `data-i="${i}"`); },
      novo() { const m = lista()[0] || {}; const v = Object.fromEntries(Object.entries(m).map(([k, x]) => [k, Array.isArray(x) ? [] : typeof x === 'object' && x ? {} : typeof x === 'number' ? 0 : ''])); v.id = u.uid(); editor('Novo registo', JSON.stringify(v, null, 2), 'data-novo="1"'); },
      defs() { editor('Definições e regras do sistema', JSON.stringify(App.db.settings, null, 2), 'data-defs="1"'); },
      async del(t) { if (!isAdmin() || !(await ui.confirm('Eliminar este registo definitivamente?'))) return; lista().splice(Number(t.dataset.i), 1); App.log(`Eliminou registo de ${st.col}`); if (App.save()) { ui.toast('Registo eliminado.', 'success'); App.refresh(); } },
    },
    forms: {
      noop() {},
      gravar(f) {
        if (!isAdmin()) throw new Error('Reservado ao administrador.');
        let o; try { o = seguro(JSON.parse(ui.readForm(f).json)); } catch (e) { ui.fieldError(f, 'json', `JSON inválido: ${e.message}`); return; }
        if (typeof o !== 'object' || o === null || Array.isArray(o)) { ui.fieldError(f, 'json', 'Tem de ser um objecto JSON.'); return; }
        if (f.dataset.defs) {
          if (!['classes', 'turmas', 'turnos', 'periodos', 'metodosPag'].every((k) => Array.isArray(o[k]) && o[k].length) || typeof o.precos !== 'object' || typeof o.disciplinas !== 'object') { ui.fieldError(f, 'json', 'Faltam listas obrigatórias (classes, turmas, turnos, periodos, metodosPag, precos, disciplinas).'); return; }
          App.db.settings = o; App.log('Editou definições (JSON)');
        } else if (f.dataset.novo) { if (!o.id) o.id = u.uid(); lista().push(o); App.log(`Criou registo em ${st.col}`); }
        else { const i = Number(f.dataset.i); if (!lista()[i]) throw new Error('Registo não encontrado.'); lista()[i] = o; App.log(`Editou registo de ${st.col}`); }
        if (!App.save()) return; ui.closeModal(); ui.toast('Guardado.', 'success'); App.refresh();
      },
    },
  };
  if (App.NAV) App.NAV.push({ id: 'dados', label: 'Editor de Dados', icon: 'edit', mods: ['aparencia'] });
})();
