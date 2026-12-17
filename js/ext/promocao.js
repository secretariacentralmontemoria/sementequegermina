/* promocao.js — Promoção automática de alunos no fim do ano e histórico académico multi-anual */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const { esc } = u; const ui = App.ui; const biz = App.biz;
  const ACOES = { promover: 'Promover', repetir: 'Repetir', concluir: 'Concluir', ignorar: 'Ignorar' };
  const proximoAno = (a) => { const m = String(a).match(/^(\d{4})\/(\d{4})$/); return m ? `${+m[1] + 1}/${+m[2] + 1}` : a; };

  biz.proximaClasse = (c) => { const l = App.db.settings.classes; const i = l.indexOf(c); return i < 0 ? null : (l[i + 1] || null); };
  /** Decide pelo resultado do ano (média geral e escala da classe). */
  biz.decidirPromocao = (a, ano) => {
    const r = biz.resumoAluno(a, ano);
    if (r.mediaGeral == null) return { acao: 'ignorar', media: null };
    if (r.sit.k === 'apto') return biz.proximaClasse(a.classe) ? { acao: 'promover', media: r.mediaGeral } : { acao: 'concluir', media: r.mediaGeral };
    return { acao: 'repetir', media: r.mediaGeral };
  };
  /** Regista o histórico e actualiza a classe do aluno. */
  biz.aplicarPromocao = (a, ano, novoAno, acao, media, lancarMatricula) => {
    if (!ACOES[acao] || acao === 'ignorar') return false;
    a.historico = [...(a.historico || []), { ano, classe: a.classe, turma: a.turma, media, resultado: { promover: 'Aprovado', repetir: 'Reprovado', concluir: 'Concluído' }[acao], em: u.today() }];
    if (acao === 'promover') a.classe = biz.proximaClasse(a.classe);
    if (acao === 'concluir') a.estado = 'Concluído'; else { a.anoLetivo = novoAno; if (lancarMatricula) biz.lancar(a, 'matricula', { ref: novoAno }); }
    return true;
  };

  const st = { ano: '', novo: '', dec: {}, mat: 'Sim' };
  const linhas = () => App.db.alunos.filter((a) => a.estado === 'Activo' && a.anoLetivo === st.ano).map((a) => ({ a, d: biz.decidirPromocao(a, st.ano) }));
  App.views.promocao = {
    title: 'Promoção de Alunos', state: st,
    render(el) {
      const s = App.db.settings; if (!st.ano) { st.ano = s.anoLetivo; st.novo = proximoAno(s.anoLetivo); }
      const l = linhas(); const ac = (x) => st.dec[x.a.id] || x.d.acao;
      el.innerHTML = `${ui.pageHead('Promoção de Alunos', 'Proposta automática pela média do ano e pela escala de cada classe; pode ajustar antes de aplicar')}
        <form class="card filters" data-form="noop">${ui.fields([{ name: 'ano', label: 'Ano lectivo que termina', value: st.ano, change: 'f' }, { name: 'novo', label: 'Novo ano lectivo', value: st.novo, change: 'f' }, { name: 'mat', label: 'Lançar matrícula do novo ano', type: 'select', options: ['Sim', 'Não'], value: st.mat, placeholder: false, change: 'f' }])}</form>
        <section class="card"><div class="card__head"><h2>${l.length} aluno(s) · ${l.filter((x) => ac(x) === 'promover').length} a promover · ${l.filter((x) => ac(x) === 'repetir').length} a repetir</h2>${App.can('alunos', 3) ? ui.btn('Aplicar promoção', 'aplicar', { kind: 'primary', icon: 'check' }) : ''}</div>
        ${ui.table({ caption: 'Proposta de promoção', empty: 'Nenhum aluno activo neste ano lectivo.', rows: l, cols: [
          { label: 'Aluno', get: (x) => x.a.nome }, { label: 'Classe', get: (x) => x.a.classe }, { label: 'Média', get: (x) => (x.d.media ?? '—'), cls: 'num' },
          { label: 'Destino', get: (x) => (ac(x) === 'promover' ? biz.proximaClasse(x.a.classe) : ac(x) === 'repetir' ? x.a.classe : '—') },
          { label: 'Decisão', html: (x) => `<select data-change="dec" data-id="${esc(x.a.id)}" aria-label="Decisão para ${esc(x.a.nome)}">${Object.entries(ACOES).map(([v, t]) => `<option value="${v}" ${ac(x) === v ? 'selected' : ''}>${t}</option>`).join('')}</select>` }] })}</section>`;
    },
    changes: { f(t) { st[t.name] = t.value; st.dec = {}; App.refresh(); }, dec(t) { st.dec[t.dataset.id] = t.value; App.refresh(); } },
    forms: { noop() {} },
    actions: {
      async aplicar() {
        App.require('alunos', 3); if (!/^\d{4}\/\d{4}$/.test(st.novo)) throw new Error('Novo ano lectivo inválido (ex.: 2027/2028).');
        const l = linhas().filter((x) => (st.dec[x.a.id] || x.d.acao) !== 'ignorar');
        if (!l.length || !(await ui.confirm(`Aplicar a promoção a ${l.length} aluno(s)? Fica registada no histórico de cada um.`))) return;
        let n = 0; l.forEach((x) => { if (biz.aplicarPromocao(x.a, st.ano, st.novo, st.dec[x.a.id] || x.d.acao, x.d.media, st.mat === 'Sim')) n += 1; });
        App.log(`Promoção ${st.ano} → ${st.novo}: ${n} alunos`); if (App.save()) { ui.toast(`${n} aluno(s) actualizados. Falta mudar o ano lectivo em Regras.`, 'success'); st.dec = {}; App.refresh(); }
      },
    },
  };
  if (App.NAV) App.NAV.push({ id: 'promocao', label: 'Promoção de Alunos', icon: 'users', mods: ['alunos'] });
})();
