/* regras.js — Multas editáveis: percentagem, valor fixo ou valor fixo por dia de atraso */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const biz = App.biz; const CAT = App.CATEGORIAS;
  const TIPOS = { perc: 'Percentagem do valor em atraso', fixo: 'Valor fixo por pagamento em atraso', dia: 'Valor fixo por cada dia de atraso' };
  const num = (v) => Math.max(0, Number(v) || 0);

  biz.TIPOS_MULTA = TIPOS;
  /** Valor da multa para um lançamento, conforme a regra configurada. */
  biz.valorMulta = (p) => {
    const s = App.db.settings; const t = s.multaTipo || 'perc';
    if (t === 'fixo') return u.round2(num(s.multaFixo));
    if (t === 'dia') return u.round2(num(s.multaFixo) * Math.max(1, biz.estadoPagamento(p).dias));
    return u.round2(num(p.valor) * num(s.multaPerc) / 100);
  };
  biz.descMulta = () => {
    const s = App.db.settings; const t = s.multaTipo || 'perc';
    return t === 'perc' ? `${num(s.multaPerc)}% do valor` : t === 'fixo' ? `${u.fmtMoney(num(s.multaFixo))} por pagamento` : `${u.fmtMoney(num(s.multaFixo))} por dia de atraso`;
  };
  biz.aplicarMulta = (p) => {
    if (p.categoria === 'multa' || p.multaAplicada) return false;
    const v = biz.valorMulta(p);
    if (v <= 0) throw new Error('A multa está a 0. Configure-a em Aparência › Regras e valores.');
    biz.lancar(biz.alunoById(p.alunoId), 'multa', { valor: v, ref: `Multa (${biz.descMulta()}) · ${CAT[p.categoria] || p.categoria} ${p.ref || ''}`.trim(), dataVenc: u.addDays(u.today(), 7), origemId: p.id });
    p.multaAplicada = true; return true;
  };
})();
