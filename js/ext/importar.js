/* importar.js — Inserção de alunos em massa (CSV, Excel ou colar do Excel) */
(() => {
  'use strict';
  const App = window.App; const u = App.u; const { esc } = u; const ui = App.ui; const biz = App.biz;

  // Campos aceites e sinónimos de cabeçalhos (comparação sem acentos/maiúsculas)
  const CAMPOS = {
    nome: ['nome', 'nome completo', 'aluno', 'estudante'], bi: ['bi', 'cedula', 'bi/cedula', 'documento'],
    dataNasc: ['data nascimento', 'nascimento', 'data de nascimento', 'datanasc'], genero: ['genero', 'sexo'],
    classe: ['classe', 'ano', 'nivel'], turma: ['turma'], turno: ['turno', 'periodo'],
    naturalidade: ['naturalidade'], morada: ['morada', 'endereco'], encNome: ['encarregado', 'nome encarregado', 'encnome'],
    encParentesco: ['parentesco'], encTelefone: ['telefone', 'contacto', 'telemovel', 'telefone encarregado', 'enctelefone'],
    encEmail: ['email', 'e-mail'],
  };
  const OBRIG = ['nome', 'classe'];
  const norm = (s) => u.normalize(String(s ?? '')).trim();
  const st = { linhas: [], ficheiro: '', lancInscricao: 'Sim', lancMatricula: 'Sim' };

  // Leitor CSV simples (detecta ; , ou tab; aspas duplas)
  const parseCSV = (txt) => {
    const first = txt.split(/\r?\n/, 1)[0] || '';
    const sep = [';', '\t', ','].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = []; let cur = ''; let q = false;
    for (let i = 0; i < txt.length; i += 1) {
      const c = txt[i];
      if (q) { if (c === '"' && txt[i + 1] === '"') { cur += '"'; i += 1; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i += 1; row.push(cur); cur = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.some((x) => x.trim())) rows.push(row);
    return rows;
  };

  const toISO = (v) => {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    const s = String(v ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    if (/^\d{5}$/.test(s)) return new Date(Math.round((Number(s) - 25569) * 864e5)).toISOString().slice(0, 10); // série do Excel
    return '';
  };

  // Converte a matriz (1ª linha = cabeçalhos) em alunos validados
  const processar = (matriz) => {
    if (matriz.length < 2) throw new Error('O ficheiro precisa de cabeçalhos e pelo menos uma linha de dados.');
    const s = App.db.settings;
    const mapa = {};
    matriz[0].forEach((h, i) => { const k = Object.keys(CAMPOS).find((c) => CAMPOS[c].map(norm).includes(norm(h)) || norm(h) === norm(c)); if (k && mapa[k] == null) mapa[k] = i; });
    const falta = OBRIG.filter((k) => mapa[k] == null);
    if (falta.length) throw new Error(`Colunas obrigatórias em falta: ${falta.join(', ')}.`);
    const chaves = new Set(App.db.alunos.map((a) => `${norm(a.nome)}|${a.dataNasc}`));
    const bis = new Set(App.db.alunos.map((a) => norm(a.bi)).filter(Boolean));
    return matriz.slice(1).map((r, i) => {
      const g = (k) => String(r[mapa[k]] ?? '').trim().slice(0, 150);
      const a = { nome: g('nome').replace(/\s+/g, ' '), bi: g('bi').toUpperCase(), dataNasc: toISO(r[mapa.dataNasc]), naturalidade: g('naturalidade'), morada: g('morada'),
        encNome: g('encNome'), encParentesco: g('encParentesco'), encTelefone: g('encTelefone'), encEmail: g('encEmail'), turma: g('turma') || s.turmas[0], turno: g('turno') || s.turnos[0] };
      const gen = norm(g('genero')); a.genero = gen.startsWith('m') ? 'Masculino' : gen.startsWith('f') ? 'Feminino' : '';
      a.classe = s.classes.find((c) => norm(c) === norm(g('classe'))) || '';
      const erros = [];
      if (a.nome.length < 3) erros.push('nome inválido');
      if (!a.classe) erros.push(`classe "${g('classe')}" desconhecida`);
      const k = `${norm(a.nome)}|${a.dataNasc}`;
      if (chaves.has(k) || (a.bi && bis.has(norm(a.bi)))) erros.push('duplicado');
      if (!erros.length) { chaves.add(k); if (a.bi) bis.add(norm(a.bi)); }
      return { n: i + 2, a, erros };
    });
  };

  const lerFicheiro = (file) => new Promise((res, rej) => {
    const fr = new FileReader(); fr.onerror = () => rej(new Error('Não foi possível ler o ficheiro.'));
    if (/\.xlsx?$/i.test(file.name)) {
      if (!window.XLSX) { rej(new Error('Biblioteca Excel indisponível. Use CSV.')); return; }
      fr.onload = () => { const wb = XLSX.read(fr.result, { type: 'array', cellDates: true }); res(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' })); };
      fr.readAsArrayBuffer(file);
    } else { fr.onload = () => res(parseCSV(String(fr.result).replace(/^\uFEFF/, ''))); fr.readAsText(file, 'UTF-8'); }
  });

  App.views.importar = {
    title: 'Importar Alunos', state: st,
    render(el) {
      const ok = st.linhas.filter((l) => !l.erros.length); const ko = st.linhas.length - ok.length;
      el.innerHTML = `
        ${ui.pageHead('Importar Alunos em Massa', 'Carregue um ficheiro Excel/CSV ou cole as linhas copiadas do Excel', ui.btn('Descarregar modelo', 'modelo', { icon: 'download' }))}
        <section class="card">
          <h2>1. Origem dos dados</h2>
          <div class="btn-row">
            <label class="btn btn--secondary btn--file">${ui.icon('upload')}<span>Escolher ficheiro (.xlsx, .csv)</span><input type="file" class="sr-only" accept=".csv,.xlsx,.xls,text/csv" data-change="ficheiro"></label>
          </div>
          <form data-form="colar">
            ${ui.fields([{ name: 'texto', label: 'Ou cole aqui (primeira linha = cabeçalhos)', type: 'textarea', full: true, rows: 5 }])}
            <div class="form-actions"><button class="btn btn--secondary" type="submit">${ui.icon('check')}<span>Analisar texto colado</span></button></div>
          </form>
          <p class="small muted">Colunas aceites: nome*, classe*, data de nascimento, género, BI, turma, turno, encarregado, telefone, parentesco, email, naturalidade, morada. (*obrigatórias)</p>
        </section>
        ${st.linhas.length ? `<section class="card">
          <h2>2. Pré-visualização ${st.ficheiro ? `· ${esc(st.ficheiro)}` : ''}</h2>
          <p>${ui.badge(`${ok.length} válidos`, 'success')} ${ko ? ui.badge(`${ko} com erros (ignorados)`, 'danger') : ''}</p>
          ${ui.table({ caption: 'Pré-visualização', cols: [
            { label: 'Linha', get: (l) => l.n }, { label: 'Nome', get: (l) => l.a.nome }, { label: 'Classe', get: (l) => l.a.classe || '—' },
            { label: 'Nascimento', get: (l) => l.a.dataNasc ? u.fmtDate(l.a.dataNasc) : '—' }, { label: 'Encarregado', get: (l) => l.a.encNome || '—' },
            { label: 'Estado', html: (l) => l.erros.length ? ui.badge(l.erros.join('; '), 'danger') : ui.badge('OK', 'success') }], rows: st.linhas.slice(0, 200) })}
          ${st.linhas.length > 200 ? '<p class="small muted">A mostrar as primeiras 200 linhas.</p>' : ''}
          <form data-form="importar">
            ${ui.fields([
              { name: 'lancInscricao', label: 'Lançar inscrição a cada aluno', type: 'select', options: ['Sim', 'Não'], value: st.lancInscricao },
              { name: 'lancMatricula', label: 'Lançar matrícula a cada aluno', type: 'select', options: ['Sim', 'Não'], value: st.lancMatricula }])}
            <div class="form-actions"><button class="btn btn--primary" type="submit" ${ok.length ? '' : 'disabled'}>${ui.icon('check')}<span>Importar ${ok.length} aluno(s)</span></button></div>
          </form></section>` : ''}`;
    },
    actions: {
      modelo() {
        ui.download('modelo-alunos.csv', '\uFEFFnome;classe;data nascimento;genero;bi;turma;turno;encarregado;telefone;parentesco;email\nMaria João Silva;' + (App.db.settings.classes[0] || '') + ';2015-03-21;F;;A;Manhã;José Silva;923000000;Pai;', 'text/csv;charset=utf-8');
      },
    },
    changes: {
      async ficheiro(t) {
        const f = t.files?.[0]; if (!f) return;
        if (f.size > 5 * 1024 * 1024) throw new Error('Ficheiro demasiado grande (máx. 5 MB).');
        st.linhas = processar(await lerFicheiro(f)); st.ficheiro = f.name; t.value = ''; App.refresh();
      },
    },
    forms: {
      colar(form) { const t = ui.readForm(form).texto || ''; if (!t.trim()) throw new Error('Cole primeiro as linhas.'); st.linhas = processar(parseCSV(t)); st.ficheiro = 'texto colado'; App.refresh(); },
      async importar(form) {
        App.require('alunos', 2);
        const d = ui.readForm(form); const s = App.db.settings; const ok = st.linhas.filter((l) => !l.erros.length);
        if (!ok.length || !(await ui.confirm(`Importar ${ok.length} aluno(s)?`))) return;
        ok.forEach(({ a }) => {
          const aluno = { id: u.uid(), codigo: biz.nextCodigo(), criadoEm: u.today(), foto: '', nacionalidade: 'Angolana', anoLetivo: s.anoLetivo, dataInscricao: u.today(), estado: 'Activo', escolaAnterior: '', obs: 'Importado em massa', extra: {}, ...a };
          App.db.alunos.push(aluno);
          if (d.lancInscricao === 'Sim') biz.lancar(aluno, 'inscricao', { dataVenc: aluno.dataInscricao });
          if (d.lancMatricula === 'Sim') biz.lancar(aluno, 'matricula', { dataVenc: u.addDays(aluno.dataInscricao, 15) });
        });
        App.log(`Importou ${ok.length} alunos em massa`);
        if (!App.save()) return;
        st.linhas = []; ui.toast(`${ok.length} aluno(s) importado(s).`, 'success'); App.go('alunos');
      },
    },
  };
})();
