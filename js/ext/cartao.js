/* cartao.js — Cartão de estudante personalizável (PVC CR80, 85,6 × 54 mm, 300 dpi) */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const { esc } = u; const ui = App.ui; const biz = App.biz;
  const W = 1011; const H = 638; // 85,6 × 54 mm a 300 dpi
  const FONTES = [['nome', 'Nome'], ['codigo', 'Nº de processo'], ['classe', 'Classe'], ['turma', 'Turma'], ['turno', 'Turno'], ['anoLetivo', 'Ano lectivo'], ['bi', 'BI'], ['dataNasc', 'Data de nascimento'], ['genero', 'Género'], ['encNome', 'Encarregado'], ['encTelefone', 'Telefone do encarregado'], ['validade', 'Validade'], ['fixo', 'Texto fixo']];
  const PADRAO = () => ({ titulo: 'CARTÃO DE ESTUDANTE', cor1: App.db.settings.corPrimaria || '#2e7d32', cor2: App.db.settings.corSecundaria || '#f9a825', validadeAnos: 1, tamNome: 40, tamCampo: 26,
    versoTexto: 'Cartão pessoal e intransmissível. Em caso de achado, devolver à secretaria do colégio.', assinatura: 'A Direcção',
    campos: [{ id: 'c1', label: 'Nº', source: 'codigo', lado: 'frente' }, { id: 'c2', label: 'Classe', source: 'classe', lado: 'frente' }, { id: 'c3', label: 'Turma', source: 'turma', lado: 'frente' }, { id: 'c4', label: 'Ano lectivo', source: 'anoLetivo', lado: 'frente' },
      { id: 'c5', label: 'Nascimento', source: 'dataNasc', lado: 'verso' }, { id: 'c6', label: 'Encarregado', source: 'encNome', lado: 'verso' }, { id: 'c7', label: 'Contacto', source: 'encTelefone', lado: 'verso' }] });
  const cfg = () => { const s = App.db.settings; s.cartao = { ...PADRAO(), ...(s.cartao || {}) }; return s.cartao; };
  const st = { id: '', q: '', over: {}, classe: '' };
  const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c) ? c : d);

  const valor = (a, f, c) => {
    if (st.over[f.id] != null && a.id === st.id) return st.over[f.id];
    if (f.source === 'fixo') return f.texto || '';
    if (f.source === 'validade') return `${App.db.settings.anoLetivo.split('/')[1] || ''}`.length ? String(Number((App.db.settings.anoLetivo.split('/')[1]) || new Date().getFullYear()) + (Number(c.validadeAnos) || 1) - 1) : '';
    const v = a[f.source] ?? a.extra?.[f.source] ?? ''; return f.source === 'dataNasc' && v ? u.fmtDate(v) : String(v);
  };
  const img = (src) => new Promise((r) => { if (!src) { r(null); return; } const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h); };
  const ajusta = (x, t, max) => { let s = String(t); while (s.length > 1 && x.measureText(s).width > max) s = s.slice(0, -1); return s; };

  const desenhar = async (a, lado) => {
    const c = cfg(); const s = App.db.settings; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const c1 = hex(c.cor1, '#2e7d32'); const c2 = hex(c.cor2, '#f9a825'); const F = 'system-ui,"Segoe UI",Arial,sans-serif';
    x.fillStyle = '#fff'; rr(x, 0, 0, W, H, 36); x.fill(); x.save(); rr(x, 0, 0, W, H, 36); x.clip();
    x.fillStyle = c1; x.fillRect(0, 0, W, lado === 'frente' ? 130 : 70); x.fillStyle = c2; x.fillRect(0, lado === 'frente' ? 130 : 70, W, 10);
    const campos = c.campos.filter((f) => f.lado === lado);
    if (lado === 'frente') {
      const [logo, foto] = await Promise.all([img(s.logo), img(a.foto)]);
      let tx = 40; if (logo) { x.drawImage(logo, 30, 20, 90, 90); tx = 140; }
      x.fillStyle = '#fff'; x.font = `bold 34px ${F}`; x.fillText(ajusta(x, s.nome.toUpperCase(), W - tx - 30), tx, 62); x.font = `600 24px ${F}`; x.fillText(c.titulo, tx, 100);
      x.fillStyle = '#e8ece8'; rr(x, 40, 175, 250, 320, 18); x.fill();
      if (foto) { x.save(); rr(x, 40, 175, 250, 320, 18); x.clip(); const r = Math.max(250 / foto.width, 320 / foto.height); x.drawImage(foto, 40 + (250 - foto.width * r) / 2, 175 + (320 - foto.height * r) / 2, foto.width * r, foto.height * r); x.restore(); }
      else { x.fillStyle = '#b9c2ba'; x.beginPath(); x.arc(165, 290, 55, 0, 7); x.fill(); x.fillRect(95, 360, 140, 135); }
      x.fillStyle = '#1b241c'; x.font = `bold ${c.tamNome}px ${F}`; x.fillText(ajusta(x, (st.over.nome && a.id === st.id ? st.over.nome : a.nome).toUpperCase(), W - 340), 330, 215);
      x.font = `${c.tamCampo}px ${F}`; campos.forEach((f, i) => { const y = 270 + i * (c.tamCampo + 22); x.fillStyle = '#56635a'; x.fillText(`${f.label}:`, 330, y); x.fillStyle = '#1b241c'; x.font = `bold ${c.tamCampo}px ${F}`; x.fillText(ajusta(x, valor(a, f, c), W - 560), 330 + 190, y); x.font = `${c.tamCampo}px ${F}`; });
      x.fillStyle = c1; x.fillRect(0, H - 22, W, 22);
    } else {
      x.fillStyle = '#fff'; x.font = `bold 26px ${F}`; x.fillText(s.nome.toUpperCase(), 40, 46);
      x.fillStyle = '#1b241c'; x.font = `${c.tamCampo}px ${F}`; campos.forEach((f, i) => { const y = 200 + i * (c.tamCampo + 20); x.fillStyle = '#56635a'; x.fillText(`${f.label}:`, 40, y); x.fillStyle = '#1b241c'; x.fillText(ajusta(x, valor(a, f, c), 380), 220, y); });
      if (window.qrcode) { const q = qrcode(0, 'M'); q.addData(String(a.codigo || a.id)); q.make(); const n = q.getModuleCount(); const m = Math.floor(230 / n); const o = W - 40 - m * n; x.fillStyle = '#000'; for (let r = 0; r < n; r += 1) for (let k = 0; k < n; k += 1) if (q.isDark(r, k)) x.fillRect(o + k * m, 180 + r * m, m, m); x.font = `20px ${F}`; x.fillText(String(a.codigo || ''), o, 180 + n * m + 28); }
      x.fillStyle = '#56635a'; x.font = `22px ${F}`; String(c.versoTexto).match(/.{1,52}(\s|$)/g)?.slice(0, 3).forEach((l, i) => x.fillText(l.trim(), 40, 470 + i * 30));
      x.fillStyle = '#1b241c'; x.fillRect(W - 340, 585, 300, 2); x.font = `20px ${F}`; x.fillText(c.assinatura, W - 340, 612);
      x.fillStyle = c2; x.fillRect(0, H - 14, W, 14);
    }
    x.restore(); x.strokeStyle = '#c9d1ca'; x.lineWidth = 2; rr(x, 1, 1, W - 2, H - 2, 36); x.stroke(); return cv;
  };
  const amostra = () => ({ id: 'ex', codigo: 'CSQG-0000-0000', nome: 'Nome Completo do Aluno', classe: App.db.settings.classes[0] || '', turma: 'A', turno: 'Manhã', anoLetivo: App.db.settings.anoLetivo, dataNasc: '2015-01-01', encNome: 'Encarregado', encTelefone: '923 000 000', foto: '' });
  const alvo = () => biz.alunoById(st.id) || amostra();
  const pintar = async () => { for (const l of ['frente', 'verso']) { const host = document.getElementById(`cv-${l}`); if (host) { const cv = await desenhar(alvo(), l); cv.className = 'cartao-cv'; host.replaceChildren(cv); } } };
  const folha = (imgs) => `<style>@page{size:A4;margin:8mm}body{margin:0}.g{display:grid;grid-template-columns:repeat(2,85.6mm);gap:4mm}img{width:85.6mm;height:54mm;display:block}</style><div class="g">${imgs.map((i) => `<img src="${i}" alt="">`).join('')}</div>`;

  App.views.cartao = {
    title: 'Cartões', state: st,
    render(el) {
      const c = cfg(); const a = biz.alunoById(st.id); const nq = u.normalize(st.q);
      const res = nq ? App.db.alunos.filter((x) => u.normalize(`${x.nome} ${x.codigo}`).includes(nq)).slice(0, 8) : [];
      const pode = App.can('cartao', 2);
      el.innerHTML = `${ui.pageHead('Cartão de Estudante', 'PVC CR80 · 85,6 × 54 mm · dados vindos da ficha e editáveis', [ui.btn('Imprimir lote', 'lote', { icon: 'print' })].join(''))}
        <div class="grid grid--2">
          <section class="card"><h2>Aluno</h2><form data-form="buscar">${ui.fields([{ name: 'q', label: 'Procurar aluno', type: 'search', value: st.q, input: 'buscar', autocomplete: 'off' }])}</form>
            ${res.map((r) => `<button type="button" class="result-btn" data-action="abrir" data-id="${esc(r.id)}"><span class="strong">${esc(r.nome)}</span> <span class="small muted">${esc(r.codigo)}</span></button>`).join('')}
            ${a ? `<form data-form="valores"><h3>Dados deste cartão (editáveis)</h3>${ui.fields([{ name: 'nome', label: 'Nome', value: st.over.nome ?? a.nome }, ...c.campos.map((f) => ({ name: `v_${f.id}`, label: f.label, value: valor(a, f, c) }))])}
              <div class="form-actions"><button class="btn btn--secondary" type="submit">Aplicar ao cartão</button>${ui.btn('Repor da ficha', 'repor')}</div></form>` : '<p class="small muted">Sem aluno seleccionado: a mostrar um cartão de exemplo.</p>'}</section>
          <section class="card"><h2>Pré-visualização</h2><div id="cv-frente" class="cartao-host"></div><div id="cv-verso" class="cartao-host"></div>
            <div class="btn-row">${ui.btn('Descarregar frente', 'png', { icon: 'download', data: { lado: 'frente' } })}${ui.btn('Descarregar verso', 'png', { icon: 'download', data: { lado: 'verso' } })}${ui.btn('Imprimir', 'imprimir', { icon: 'print', kind: 'primary' })}</div></section>
        </div>
        ${pode ? `<section class="card"><h2>Modelo do cartão</h2><form data-form="cfg">${ui.fields([
          { name: 'titulo', label: 'Título', value: c.titulo }, { name: 'cor1', label: 'Cor principal', type: 'color', value: hex(c.cor1, '#2e7d32') }, { name: 'cor2', label: 'Cor de destaque', type: 'color', value: hex(c.cor2, '#f9a825') },
          { name: 'tamNome', label: 'Tamanho do nome (px)', type: 'number', min: 24, max: 56, value: c.tamNome }, { name: 'tamCampo', label: 'Tamanho dos campos (px)', type: 'number', min: 18, max: 36, value: c.tamCampo },
          { name: 'validadeAnos', label: 'Validade (anos)', type: 'number', min: 1, max: 9, value: c.validadeAnos }, { name: 'assinatura', label: 'Assinatura', value: c.assinatura }, { name: 'versoTexto', label: 'Texto do verso', value: c.versoTexto, full: true }])}
          <h3>Campos</h3>${c.campos.map((f, i) => `<div class="grid grid--3 campo-row">${ui.fields([{ name: `l_${i}`, label: 'Rótulo', value: f.label }, { name: `s_${i}`, label: 'Origem', type: 'select', options: FONTES.map(([v, l]) => ({ v, l })), value: f.source, placeholder: false }, { name: `d_${i}`, label: 'Lado', type: 'select', options: ['frente', 'verso'], value: f.lado, placeholder: false }, { name: `t_${i}`, label: 'Texto fixo', value: f.texto || '' }])}${ui.btn('Remover', 'delCampo', { sm: true, data: { i } })}</div>`).join('')}
          <div class="form-actions">${ui.btn('Adicionar campo', 'addCampo', { icon: 'plus' })}<button class="btn btn--primary" type="submit">${ui.icon('check')}<span>Guardar modelo</span></button></div></form></section>` : ''}`;
      pintar();
    },
    inputs: { buscar(t) { st.q = t.value; App.refresh(); } },
    actions: {
      abrir(t) { st.id = t.dataset.id; st.q = ''; st.over = {}; App.refresh(); },
      repor() { st.over = {}; App.refresh(); },
      async png(t) { const cv = await desenhar(alvo(), t.dataset.lado); cv.toBlob((b) => { const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = `cartao-${alvo().codigo || 'modelo'}-${t.dataset.lado}.png`; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 1500); }); },
      async imprimir() { const a = alvo(); const imgs = [(await desenhar(a, 'frente')).toDataURL('image/png'), (await desenhar(a, 'verso')).toDataURL('image/png')]; ui.printHTML(`Cartão ${a.nome}`, folha(imgs)); },
      addCampo() { App.require('cartao', 2); const c = cfg(); c.campos.push({ id: `c${Date.now().toString(36)}`, label: 'Novo', source: 'fixo', lado: 'verso', texto: '' }); App.save(); App.refresh(); },
      delCampo(t) { App.require('cartao', 2); cfg().campos.splice(Number(t.dataset.i), 1); App.save(); App.refresh(); },
      lote() {
        const s = App.db.settings;
        ui.openModal({ title: 'Imprimir cartões em lote', html: `<form data-form="lote">${ui.fields([{ name: 'classe', label: 'Classe', type: 'select', options: s.classes, placeholder: 'Todas' }, { name: 'turma', label: 'Turma', type: 'select', options: s.turmas, placeholder: 'Todas' }])}<div class="form-actions"><button class="btn btn--primary" type="submit">${ui.icon('print')}<span>Gerar</span></button></div></form>` });
      },
    },
    forms: {
      buscar() {},
      valores(f) { const a = biz.alunoById(st.id); const d = ui.readForm(f); st.over = { nome: String(d.nome || '').slice(0, 80) }; cfg().campos.forEach((c) => { st.over[c.id] = String(d[`v_${c.id}`] ?? '').slice(0, 80); }); App.refresh(); },
      cfg(f) {
        App.require('cartao', 2); const d = ui.readForm(f); const c = cfg();
        Object.assign(c, { titulo: String(d.titulo).slice(0, 40), cor1: hex(d.cor1, c.cor1), cor2: hex(d.cor2, c.cor2), tamNome: Math.min(56, Math.max(24, Number(d.tamNome) || 40)), tamCampo: Math.min(36, Math.max(18, Number(d.tamCampo) || 26)), validadeAnos: Math.min(9, Math.max(1, Number(d.validadeAnos) || 1)), assinatura: String(d.assinatura || '').slice(0, 40), versoTexto: String(d.versoTexto || '').slice(0, 160) });
        c.campos = c.campos.map((x, i) => ({ ...x, label: String(d[`l_${i}`] || '').slice(0, 24), source: FONTES.some(([v]) => v === d[`s_${i}`]) ? d[`s_${i}`] : 'fixo', lado: d[`d_${i}`] === 'verso' ? 'verso' : 'frente', texto: String(d[`t_${i}`] || '').slice(0, 60) }));
        App.log('Alterou o modelo do cartão'); if (App.save()) { ui.toast('Modelo guardado.', 'success'); App.refresh(); }
      },
      async lote(f) {
        const d = ui.readForm(f); const lista = App.db.alunos.filter((a) => a.estado === 'Activo' && (!d.classe || a.classe === d.classe) && (!d.turma || a.turma === d.turma));
        if (!lista.length) throw new Error('Nenhum aluno activo neste filtro.'); if (lista.length > 120) throw new Error('Máximo de 120 cartões por lote.');
        const imgs = []; for (const a of lista) { imgs.push((await desenhar(a, 'frente')).toDataURL('image/png'), (await desenhar(a, 'verso')).toDataURL('image/png')); }
        ui.closeModal(); ui.printHTML(`Cartões (${lista.length})`, folha(imgs));
      },
    },
  };
})();
