/* ===== js/views/painel.js ===== */
/* ==========================================================================
   painel.js — Painel principal (indicadores, alertas e agenda)
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const { esc, fmtMoney, fmtDate, today, currentMonth, addDays, fmtMonth } = App.u;
  const ui = App.ui;
  const biz = App.biz;

  App.views.painel = {
    title: 'Painel',
    state: {},

    render(el) {
      const db = App.db;
      const s = db.settings;
      const ativos = db.alunos.filter((a) => a.estado === 'Activo');
      const verFin = App.can('financeiro') || App.can('financas');
      const verAcad = App.can('academico') || App.can('rel_academico');

      /* Indicadores */
      const kpis = [
        ui.kpi('Alunos activos', String(ativos.length), { icon: 'users', sub: `${db.alunos.length} registados no total` }),
        ui.kpi('Funcionários', String(db.funcionarios.filter((f) => f.ativo !== false).length), { icon: 'briefcase', kind: 'info' }),
      ];
      let atrasos = [];
      if (verFin) {
        atrasos = biz.alertasAtraso();
        const mes = currentMonth();
        const recebidoMes = App.u.sum(db.pagamentos.filter((p) => p.estado === 'pago' && (p.dataPag || '').startsWith(mes)), (p) => p.valor);
        kpis.push(
          ui.kpi('Recebido este mês', fmtMoney(recebidoMes), { icon: 'cash', sub: fmtMonth(mes) }),
          ui.kpi('Pagamentos em atraso', String(atrasos.length), { icon: 'alert', kind: atrasos.length ? 'danger' : 'default', sub: fmtMoney(App.u.sum(atrasos, (x) => x.p.valor)) }),
        );
        if (App.can('financas')) kpis.push(ui.kpi('Saldo em caixa', fmtMoney(biz.saldoCaixa()), { icon: 'wallet', kind: 'warning' }));
      }
      if (verAcad) {
        let aval = 0; let aptos = 0;
        ativos.forEach((a) => {
          const r = biz.resumoAluno(a);
          if (r.mediaGeral != null) { aval += 1; if (r.sit.k === 'apto') aptos += 1; }
        });
        kpis.push(ui.kpi('Aproveitamento', aval ? `${Math.round((aptos / aval) * 100)}%` : '—', { icon: 'book', kind: 'info', sub: `${aptos} aptos de ${aval} avaliados · ano ${s.anoLetivo}` }));
      }

      /* Atalhos */
      const atalhos = [
        App.can('alunos', 2) ? ui.btn('Novo aluno', 'go', { kind: 'primary', icon: 'plus', data: { to: 'alunos', novo: '1' } }) : '',
        App.can('ficha') ? ui.btn('Procurar aluno', 'go', { icon: 'search', data: { to: 'ficha' } }) : '',
        App.can('academico', 2) ? ui.btn('Lançar notas', 'go', { icon: 'book', data: { to: 'academico' } }) : '',
        App.can('financeiro', 2) ? ui.btn('Registar pagamento', 'go', { icon: 'receipt', data: { to: 'financeiro', novo: '1' } }) : '',
      ].join('');

      /* Alertas */
      const alertasHTML = verFin ? `
        <section class="card" aria-labelledby="h-alertas">
          <div class="card__head">
            <h2 id="h-alertas">Alertas de pagamentos em atraso</h2>
            ${App.can('financeiro') ? ui.btn('Ver todos', 'go', { sm: true, data: { to: 'financeiro', sub: 'alertas' } }) : ''}
          </div>
          <p class="small muted">${esc(biz.descricaoRegra())}</p>
          ${atrasos.length ? `<ul class="list">${atrasos.slice(0, 6).map((x) => `
            <li class="list__item">
              ${ui.avatar(x.a.foto, x.a.nome, 'avatar--sm')}
              <div class="list__main">
                <p class="list__title">${esc(x.a.nome)}</p>
                <p class="list__meta">${esc(App.CATEGORIAS[x.p.categoria] || x.p.categoria)} ${esc(x.p.categoria === 'propina' ? fmtMonth(x.p.ref) : x.p.ref || '')} · ${esc(fmtMoney(x.p.valor))}</p>
              </div>
              ${ui.badge(`${x.e.dias} dias`, 'atraso')}
            </li>`).join('')}</ul>` : '<p class="empty">Sem pagamentos em atraso. 👍</p>'}
        </section>` : '';

      /* Agenda (14 dias) */
      const prox = biz.eventosEntre(today(), addDays(today(), 14), { anivAlunos: false });
      const agendaHTML = App.can('calendario') || App.can('painel') ? `
        <section class="card" aria-labelledby="h-agenda">
          <div class="card__head">
            <h2 id="h-agenda">Próximos 14 dias</h2>
            ${App.can('calendario') ? ui.btn('Calendário', 'go', { sm: true, data: { to: 'calendario' } }) : ''}
          </div>
          ${prox.length ? `<ul class="list">${prox.slice(0, 8).map((e) => `
            <li class="list__item">
              <span class="cal__item is-dot cal__item--${esc(e.tipo)}" aria-hidden="true"></span>
              <div class="list__main">
                <p class="list__title">${esc(e.titulo)}</p>
                <p class="list__meta">${esc(fmtDate(e.data))}</p>
              </div>
            </li>`).join('')}</ul>` : '<p class="empty">Nada agendado.</p>'}
        </section>` : '';

      /* Alunos por classe */
      const porClasse = s.classes.map((c) => ({ label: c, value: ativos.filter((a) => a.classe === c).length }));
      const classesHTML = `
        <section class="card" aria-labelledby="h-classes">
          <h2 id="h-classes">Alunos activos por classe</h2>
          ${ui.bars(porClasse)}
        </section>`;

      /* Aniversariantes do mês (funcionários) */
      const mm = today().slice(5, 7);
      const aniv = db.funcionarios.filter((f) => f.ativo !== false && (f.dataNasc || '').slice(5, 7) === mm)
        .sort((a, b) => a.dataNasc.slice(8).localeCompare(b.dataNasc.slice(8)));
      const anivHTML = `
        <section class="card" aria-labelledby="h-aniv">
          <h2 id="h-aniv">Aniversariantes do mês</h2>
          ${aniv.length ? `<ul class="list">${aniv.map((f) => `
            <li class="list__item">
              <span class="avatar avatar--txt avatar--sm" aria-hidden="true">${esc(ui.initials(f.nome))}</span>
              <div class="list__main"><p class="list__title">${esc(f.nome)}</p><p class="list__meta">${esc(f.categoria || '')} · dia ${esc(f.dataNasc.slice(8, 10))}</p></div>
            </li>`).join('')}</ul>` : '<p class="empty">Nenhum funcionário faz anos este mês.</p>'}
        </section>`;

      el.innerHTML = `
        ${ui.pageHead(`Olá, ${App.user.nome}`, `${s.nome} · Ano lectivo ${s.anoLetivo} · ${fmtDate(today())}`, atalhos)}
        <div class="kpis">${kpis.join('')}</div>
        <div class="grid grid--2">
          ${alertasHTML}
          ${agendaHTML}
          ${classesHTML}
          ${anivHTML}
        </div>`;
    },
  };
})();

