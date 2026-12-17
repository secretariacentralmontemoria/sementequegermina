/* ===== js/views/admin.js ===== */
/* ==========================================================================
   admin.js — Utilizadores e privilégios · Aparência e configurações
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const u = App.u;
  const { esc } = u;
  const ui = App.ui;

  const admins = () => App.db.users.filter((x) => x.role === 'admin' && x.ativo);

  /* ==================================================================
     VISTA: UTILIZADORES
     ================================================================== */
  App.views.utilizadores = {
    title: 'Utilizadores',
    state: { sub: 'lista', qLog: '' },

    render(el) {
      const st = this.state;
      const body = st.sub === 'registo' ? this.renderLog() : this.renderLista();
      el.innerHTML = `
        ${ui.pageHead('Utilizadores e Privilégios', 'Conceda a cada utilizador o nível de acesso a cada aba e sub-aba',
          App.can('utilizadores', 2) ? ui.btn('Novo utilizador', 'novo', { kind: 'primary', icon: 'plus' }) : '')}
        ${ui.tabs([{ id: 'lista', label: 'Utilizadores', icon: 'users' }, { id: 'registo', label: 'Registo de actividade', icon: 'clock' }], st.sub)}
        ${ui.panel(st.sub, body)}`;
    },

    renderLista() {
      const pode2 = App.can('utilizadores', 2);
      const pode3 = App.can('utilizadores', 3);
      return `
        <div class="callout small">Níveis: <strong>Ver</strong> (só consulta) · <strong>Lançar / Editar</strong> (criar e alterar, sem eliminar — ideal para professores) · <strong>Total</strong> (inclui eliminar).</div><br>
        <section class="card">${ui.table({
          rows: App.db.users, caption: 'Utilizadores',
          cols: [
            { label: 'Nome', html: (x) => `<span class="strong">${esc(x.nome)}</span>${x.id === App.user.id ? ` ${ui.badge('você', 'info')}` : ''}` },
            { label: 'Utilizador', key: 'username' },
            { label: 'Perfil', get: (x) => App.ROLES[x.role] || x.role },
            { label: 'Último acesso', get: (x) => (x.ultimoAcesso ? u.fmtDateTime(x.ultimoAcesso) : 'Nunca') },
            { label: 'Estado', html: (x) => ui.badge(x.ativo ? 'Activo' : 'Bloqueado', x.ativo ? 'success' : 'danger') },
            ...(pode2 ? [{ label: 'Acções', cls: 'actions', html: (x) => `<div class="btn-row">
              ${ui.btn('Editar e privilégios', 'editar', { sm: true, iconOnly: true, icon: 'edit', data: { id: x.id } })}
              ${pode3 && x.id !== App.user.id ? ui.btn('Eliminar', 'eliminar', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: x.id } }) : ''}</div>` }] : []),
          ],
        })}</section>`;
    },

    renderLog() {
      const nq = u.normalize(this.state.qLog);
      const lista = [...App.db.logs].reverse().filter((l) => !nq || u.normalize(`${l.u} ${l.a}`).includes(nq)).slice(0, 300);
      return `
        <form class="card filters" data-form="noop" role="search">
          ${ui.field({ name: 'qLog', label: 'Pesquisar no registo', type: 'search', value: this.state.qLog, input: 'filtroLog' })}
          <div class="btn-row">
            ${ui.btn('Exportar CSV', 'exportarLog', { icon: 'download' })}
            ${App.can('utilizadores', 3) ? ui.btn('Limpar registo', 'limparLog', { kind: 'ghost', icon: 'trash' }) : ''}
          </div>
        </form>
        <section class="card">${ui.table({
          rows: lista, caption: 'Registo de actividade', empty: 'Sem actividade registada.',
          cols: [{ label: 'Data/hora', get: (l) => u.fmtDateTime(l.t) }, { label: 'Utilizador', key: 'u' }, { label: 'Acção', key: 'a' }],
        })}<p class="small muted">A mostrar as últimas ${lista.length} entradas (máximo guardado: 1000).</p></section>`;
    },

    userForm(x = {}) {
      const novo = !x.id;
      const role = x.role || 'personalizado';
      const perms = x.perms || App.permsFor(role);
      const isAdmin = role === 'admin';
      return `<form data-form="salvar" data-id="${esc(x.id || '')}" novalidate>
        <fieldset class="fieldset"><legend>Conta</legend>
          ${ui.fields([
            { name: 'nome', label: 'Nome a mostrar', required: true, value: x.nome, minlength: 2 },
            { name: 'username', label: 'Nome de utilizador', required: true, value: x.username, pattern: '[A-Za-z0-9._\\-]{3,30}', title: '3 a 30 caracteres: letras, números, ponto, hífen ou _', autocomplete: 'off' },
            { name: 'role', label: 'Perfil', type: 'select', options: Object.entries(App.ROLES).map(([v, l]) => ({ v, l })), value: role, placeholder: false, change: 'perfil', hint: 'Mudar o perfil aplica os privilégios típicos (pode ajustar depois).' },
            { name: 'ativo', label: 'Conta activa', type: 'checkbox', value: x.ativo !== false },
            { name: 'senha', label: novo ? 'Senha' : 'Nova senha (deixe vazio para manter)', type: 'password', required: novo, autocomplete: 'new-password', hint: 'Mínimo 8 caracteres, com letras e números.' },
            { name: 'senha2', label: 'Confirmar senha', type: 'password', required: novo, autocomplete: 'new-password' },
          ])}
        </fieldset>
        <fieldset class="fieldset"><legend>Privilégios por aba e sub-aba</legend>
          ${isAdmin ? '<p class="callout small">O Administrador tem sempre acesso total.</p>' : ''}
          <div class="form-grid" id="perm-grid">
            ${App.MODULES.map((m) => ui.field({ name: `perm_${m.id}`, label: m.label, type: 'select', options: App.LEVELS.map((l) => ({ v: String(l.v), l: l.l })), value: String(isAdmin ? 3 : (perms[m.id] ?? 0)), placeholder: false, disabled: isAdmin })).join('')}
          </div>
        </fieldset>
        ${ui.formActions(novo ? 'Criar utilizador' : 'Guardar')}
      </form>`;
    },

    changes: {
      perfil(el) {
        const role = el.value;
        const perms = App.permsFor(role);
        const form = el.form;
        App.MODULES.forEach((m) => {
          const s = form.querySelector(`[name="perm_${m.id}"]`);
          if (!s) return;
          s.value = String(perms[m.id] ?? 0);
          s.disabled = role === 'admin';
        });
        ui.announce(`Privilégios do perfil ${App.ROLES[role]} aplicados.`);
      },
    },
    inputs: { filtroLog(el) { this.state.qLog = el.value; App.refresh(); } },
    forms: {
      noop() {},
      salvar(form) {
        App.require('utilizadores', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const id = form.dataset.id;
        const db = App.db;
        const username = d.username.toLowerCase();
        if (db.users.some((x) => x.username.toLowerCase() === username && x.id !== id)) { ui.fieldError(form, 'username', 'Este nome de utilizador já existe.'); return; }
        if (!App.ROLES[d.role]) { ui.fieldError(form, 'role', 'Perfil inválido.'); return; }
        if (d.senha || !id) {
          const prob = u.passwordProblem(d.senha);
          if (prob) { ui.fieldError(form, 'senha', prob); return; }
          if (d.senha !== d.senha2) { ui.fieldError(form, 'senha2', 'As senhas não coincidem.'); return; }
        }
        const perms = {};
        App.MODULES.forEach((m) => { perms[m.id] = Math.min(3, Math.max(0, Number(form.querySelector(`[name="perm_${m.id}"]`)?.value) || 0)); });
        if (d.role === 'admin') App.MODULES.forEach((m) => { perms[m.id] = 3; });

        let x = id ? db.users.find((k) => k.id === id) : null;
        if (id && !x) throw new Error('Utilizador não encontrado.');
        // Só um administrador pode criar/promover administradores
        if (d.role === 'admin' && App.user.role !== 'admin') throw new Error('Apenas um administrador pode atribuir o perfil Administrador.');
        if (x && x.role === 'admin' && App.user.role !== 'admin') throw new Error('Apenas um administrador pode alterar outro administrador.');
        // Nunca deixar o sistema sem administradores activos
        if (x && x.role === 'admin' && (d.role !== 'admin' || !d.ativo) && admins().filter((a) => a.id !== x.id).length === 0) {
          throw new Error('Tem de existir pelo menos um administrador activo.');
        }
        if (x && x.id === App.user.id && !d.ativo) throw new Error('Não pode bloquear a sua própria conta.');

        if (!x) {
          x = { id: u.uid(), criadoEm: u.today(), ultimoAcesso: '', salt: u.randHex(8) };
          db.users.push(x);
        }
        Object.assign(x, { nome: d.nome, username, role: d.role, ativo: !!d.ativo, perms });
        if (d.senha) { x.salt = u.randHex(8); x.hash = u.hashPassword(d.senha, x.salt); }
        App.log(`${id ? 'Editou' : 'Criou'} o utilizador ${username} (${App.ROLES[d.role]})`);
        if (!App.save()) return;
        ui.closeModal();
        ui.toast('Utilizador guardado.', 'success');
        if (x.id === App.user.id) App.renderShell(); // privilégios do próprio utilizador mudaram
        App.refresh();
      },
    },
    actions: {
      novo() { App.require('utilizadores', 2); ui.openModal({ title: 'Novo utilizador', html: this.userForm(), wide: true }); },
      editar(t) {
        App.require('utilizadores', 2);
        const x = App.db.users.find((k) => k.id === t.dataset.id);
        if (x) ui.openModal({ title: `Editar — ${x.nome}`, html: this.userForm(x), wide: true });
      },
      async eliminar(t) {
        App.require('utilizadores', 3);
        const x = App.db.users.find((k) => k.id === t.dataset.id);
        if (!x) return;
        if (x.id === App.user.id) throw new Error('Não pode eliminar a sua própria conta.');
        if (x.role === 'admin' && App.user.role !== 'admin') throw new Error('Apenas um administrador pode eliminar outro administrador.');
        if (x.role === 'admin' && admins().length <= 1) throw new Error('Não pode eliminar o único administrador.');
        if (!(await ui.confirm(`Eliminar o utilizador ${x.username}?`, { danger: true, ok: 'Eliminar' }))) return;
        App.db.users = App.db.users.filter((k) => k !== x);
        App.log(`Eliminou o utilizador ${x.username}`);
        if (App.save()) ui.toast('Utilizador eliminado.', 'success');
        App.refresh();
      },
      exportarLog() {
        ui.exportCSV('registo-actividade', [['Data/hora', 'Utilizador', 'Acção'], ...[...App.db.logs].reverse().map((l) => [u.fmtDateTime(l.t), l.u, l.a])]);
      },
      async limparLog() {
        App.require('utilizadores', 3);
        if (!(await ui.confirm('Apagar todo o registo de actividade?', { danger: true, ok: 'Apagar' }))) return;
        App.db.logs = [];
        App.log('Limpou o registo de actividade');
        if (App.save()) ui.toast('Registo limpo.', 'success');
        App.refresh();
      },
    },
  };

  /* ==================================================================
     VISTA: APARÊNCIA E CONFIGURAÇÕES
     ================================================================== */
  const AP_SUBS = [
    { id: 'identidade', label: 'Identidade e tema', icon: 'palette' },
    { id: 'regras', label: 'Regras e valores', icon: 'wallet' },
    { id: 'estrutura', label: 'Estrutura e listas', icon: 'sitemap' },
    { id: 'seguranca', label: 'Segurança', icon: 'shield' },
    { id: 'dados', label: 'Dados e backup', icon: 'database' },
  ];
  const linhas = (txt, max = 80) => [...new Set(String(txt || '').split('\n').map((x) => u.clean(x, max)).filter(Boolean))];

  App.views.aparencia = {
    title: 'Aparência',
    state: { sub: 'identidade', tmpLogo: undefined },

    render(el) {
      const st = this.state;
      const body = {
        identidade: () => this.renderIdentidade(),
        regras: () => this.renderRegras(),
        estrutura: () => this.renderEstrutura(),
        seguranca: () => this.renderSeguranca(),
        dados: () => this.renderDados(),
      }[st.sub]?.() || '';
      el.innerHTML = `
        ${ui.pageHead('Aparência e Configurações', 'Personalize o sistema: identidade, cores, regras, listas, segurança e dados')}
        ${!App.can('aparencia', 2) ? '<p class="callout">Tem acesso apenas de leitura a estas configurações.</p>' : ''}
        ${ui.tabs(AP_SUBS, st.sub)}
        ${ui.panel(st.sub, body)}`;
    },

    renderIdentidade() {
      const s = App.db.settings;
      const ro = !App.can('aparencia', 2);
      const logo = this.state.tmpLogo !== undefined ? this.state.tmpLogo : s.logo;
      return `<form class="card" data-form="salvarIdentidade" novalidate>
        <div class="photo-field">
          <div id="logo-preview">${u.safeImg(logo) ? `<img class="avatar avatar--xl" src="${esc(logo)}" alt="Logótipo actual">` : '<span class="avatar avatar--txt avatar--xl" aria-hidden="true">Logo</span>'}</div>
          <div class="photo-field__ctrl">
            <label class="btn btn--secondary btn--file">${ui.icon('upload')}<span>Carregar logótipo</span>
              <input type="file" class="sr-only" accept="image/png,image/jpeg,image/webp" data-change="logo" aria-label="Carregar logótipo" ${ro ? 'disabled' : ''}>
            </label>
            ${ui.btn('Remover logótipo', 'removerLogo', { sm: true, kind: 'ghost', disabled: ro })}
          </div>
        </div>
        ${ui.fields([
          { name: 'nome', label: 'Nome da instituição', required: true, value: s.nome, full: true, disabled: ro },
          { name: 'slogan', label: 'Slogan / subtítulo', value: s.slogan, full: true, disabled: ro },
          { name: 'corPrimaria', label: 'Cor principal', type: 'color', value: s.corPrimaria, disabled: ro },
          { name: 'corSecundaria', label: 'Cor secundária (destaque)', type: 'color', value: s.corSecundaria, disabled: ro },
          { name: 'tema', label: 'Tema', type: 'select', options: [{ v: 'auto', l: 'Automático (do dispositivo)' }, { v: 'light', l: 'Claro' }, { v: 'dark', l: 'Escuro' }], value: s.tema, placeholder: false, disabled: ro },
          { name: 'fonte', label: 'Tipo de letra', type: 'select', options: [{ v: 'system', l: 'Sistema (moderno)' }, { v: 'rounded', l: 'Arredondado' }, { v: 'serif', l: 'Clássico (serifado)' }, { v: 'mono', l: 'Monoespaçado' }], value: s.fonte, placeholder: false, disabled: ro },
          { name: 'escalaFonte', label: 'Tamanho do texto', type: 'select', options: [{ v: '0.9', l: 'Pequeno' }, { v: '1', l: 'Normal' }, { v: '1.1', l: 'Grande' }, { v: '1.2', l: 'Muito grande' }], value: String(s.escalaFonte), placeholder: false, disabled: ro },
          { name: 'raio', label: 'Arredondamento dos cantos (px)', type: 'number', min: 0, max: 24, step: 1, value: s.raio, disabled: ro },
        ])}
        ${ro ? '' : `<div class="form-actions">${ui.btn('Repor aparência padrão', 'reporAparencia', { kind: 'ghost' })}<button type="submit" class="btn btn--primary">${ui.icon('check')}<span>Aplicar e guardar</span></button></div>`}
      </form>`;
    },

    renderRegras() {
      const s = App.db.settings;
      const ro = !App.can('aparencia', 2);
      return `<form data-form="salvarRegras" novalidate>
        <section class="card"><h2>Gerais e académico</h2>
          ${ui.fields([
            { name: 'moeda', label: 'Moeda', required: true, value: s.moeda, maxlength: 6, disabled: ro },
            { name: 'anoLetivo', label: 'Ano lectivo actual', required: true, value: s.anoLetivo, pattern: '\\d{4}/\\d{4}', title: 'Formato AAAA/AAAA', disabled: ro },
            { name: 'notaMinima', label: 'Nota mínima para "Apto"', type: 'number', min: 0, max: 100, step: 0.1, required: true, value: s.notaMinima, disabled: ro, hint: 'Média igual ou superior = Apto' },
            { name: 'notaMaxBase', label: 'Nota máxima — classes iniciais (0–10)', type: 'number', min: 1, max: 100, step: 1, required: true, value: s.notaMaxBase ?? 10, disabled: ro },
            { name: 'notaMinimaBase', label: 'Nota mínima «Apto» — classes iniciais', type: 'number', min: 0, max: 100, step: 0.1, required: true, value: s.notaMinimaBase ?? 5, disabled: ro },
            { name: 'classesEscalaBase', label: 'Classes com a escala reduzida (uma por linha)', type: 'textarea', rows: 5, value: (s.classesEscalaBase ?? s.classes.slice(0, 7)).join('\n'), disabled: ro, full: true },
            { name: 'notaMax', label: 'Nota máxima da escala', type: 'number', min: 1, max: 100, step: 1, required: true, value: s.notaMax, disabled: ro },
          ])}
        </section>
        <section class="card"><h2>Regra de atraso e multas</h2>
          <p class="callout small" id="regra-preview">${esc(App.biz.descricaoRegra())}</p>
          ${ui.fields([
            { name: 'diaLimite', label: 'Dia limite de pagamento', type: 'number', min: 1, max: 31, step: 1, required: true, value: s.diaLimite, disabled: ro },
            { name: 'mesesApos', label: 'Meses após o mês da propina', type: 'select', options: [{ v: '0', l: 'No próprio mês' }, { v: '1', l: 'No mês seguinte' }, { v: '2', l: 'Dois meses depois' }], value: String(s.mesesApos), placeholder: false, disabled: ro },
            { name: 'multaTipo', label: 'Tipo de multa', type: 'select', options: Object.entries(App.biz.TIPOS_MULTA).map(([v, l]) => ({ v, l })), value: s.multaTipo || 'perc', placeholder: false, disabled: ro },
            { name: 'multaPerc', label: 'Multa em percentagem (%)', type: 'number', min: 0, max: 100, step: 0.5, value: s.multaPerc, disabled: ro, hint: 'Usado quando o tipo é «Percentagem»' },
            { name: 'multaFixo', label: `Multa em valor fixo (${s.moeda})`, type: 'number', min: 0, step: 0.01, value: s.multaFixo ?? 0, disabled: ro, hint: 'Usado nos tipos «fixo» e «por dia»' },
            { name: 'inssPerc', label: 'INSS do trabalhador (%)', type: 'number', min: 0, max: 50, step: 0.1, value: s.inssPerc, disabled: ro },
            { name: 'saldoInicial', label: `Saldo inicial de caixa (${s.moeda})`, type: 'number', step: 0.01, value: s.saldoInicial, disabled: ro },
          ])}
        </section>
        <section class="card"><h2>Tabela de preços por classe (${esc(s.moeda)})</h2>
          ${ui.table({
            rows: s.classes, caption: 'Preços por classe', cards: true,
            cols: [
              { label: 'Classe', get: (c) => c },
              ...['inscricao', 'matricula', 'propina'].map((k) => ({
                label: App.CATEGORIAS[k],
                html: (c) => `<input type="number" name="pr_${s.classes.indexOf(c)}_${k}" min="0" step="0.01" value="${esc(s.precos[c]?.[k] ?? 0)}" aria-label="${esc(App.CATEGORIAS[k])} — ${esc(c)}" ${ro ? 'disabled' : ''}>`,
              })),
            ],
          })}
        </section>
        ${ro ? '' : `<div class="form-actions"><button type="submit" class="btn btn--primary">${ui.icon('check')}<span>Guardar regras e valores</span></button></div>`}
      </form>`;
    },

    renderEstrutura() {
      const s = App.db.settings;
      const ro = !App.can('aparencia', 2);
      const ta = (name, label, arr, hint = '') => ({ name, label, type: 'textarea', rows: 6, value: arr.join('\n'), hint: hint || 'Um item por linha.', disabled: ro });
      return `
        <form class="card" data-form="salvarEstrutura" novalidate>
          <h2>Listas do sistema</h2>
          ${ui.fields([
            ta('classes', 'Classes', s.classes, 'Uma por linha, pela ordem. Não pode remover classes com alunos.'),
            ta('turmas', 'Turmas', s.turmas),
            ta('turnos', 'Turnos', s.turnos),
            ta('periodos', 'Períodos de avaliação', s.periodos, 'Ex.: 1º Trimestre… As notas ficam ligadas ao nome do período.'),
            ta('categoriasFunc', 'Categorias de funcionários', s.categoriasFunc),
            ta('categoriasDespesa', 'Categorias de despesas', s.categoriasDespesa),
            ta('metodosPag', 'Métodos de pagamento', s.metodosPag),
          ])}
          ${ro ? '' : `<div class="form-actions"><button type="submit" class="btn btn--primary">${ui.icon('check')}<span>Guardar listas</span></button></div>`}
        </form>
        <section class="card">
          <div class="card__head"><h2>Campos adicionais do aluno</h2>${ro ? '' : ui.btn('Novo campo', 'novoCampo', { icon: 'plus', kind: 'primary', sm: true })}</div>
          <p class="small muted">Campos personalizados que aparecem no registo e na ficha do aluno.</p>
          ${ui.table({
            rows: s.camposExtra || [], caption: 'Campos adicionais', empty: 'Sem campos adicionais.',
            cols: [
              { label: 'Rótulo', key: 'label' },
              { label: 'Tipo', key: 'tipo' },
              { label: 'Opções', get: (c) => (c.opcoes || []).join(', ') },
              ...(ro ? [] : [{ label: 'Acções', cls: 'actions', html: (c) => ui.btn('Remover campo', 'removerCampo', { sm: true, iconOnly: true, icon: 'trash', kind: 'ghost', data: { id: c.id } }) }]),
            ],
          })}
        </section>`;
    },

    renderSeguranca() {
      const sec = App.db.security;
      const isAdmin = App.user.role === 'admin';
      if (!isAdmin) return '<p class="callout">As opções de segurança e recuperação estão disponíveis apenas para administradores.</p>';
      return `
        <section class="card">
          <h2>Recuperação da senha do administrador</h2>
          <p>Existem dois métodos de recuperação no ecrã de entrada: o <strong>código de recuperação</strong> e a <strong>pergunta de segurança</strong>. Configure ambos e guarde o código num local seguro (papel, cofre).</p>
          <p>Pergunta de segurança: ${sec.pergunta ? ui.badge('Configurada', 'success') : ui.badge('Não configurada', 'warning')}</p>
        </section>
        <form class="card" data-form="salvarPergunta" novalidate>
          <h2>Pergunta de segurança</h2>
          ${ui.fields([
            { name: 'pergunta', label: 'Pergunta', required: true, value: sec.pergunta, full: true, minlength: 8, placeholder: 'Ex.: Nome da primeira escola onde trabalhei?' },
            { name: 'resposta', label: 'Resposta', type: 'password', required: true, minlength: 3, autocomplete: 'off', hint: 'Não distingue maiúsculas nem acentos.' },
            { name: 'senhaAtual', label: 'A sua senha actual (confirmação)', type: 'password', required: true, autocomplete: 'current-password' },
          ])}
          <div class="form-actions"><button type="submit" class="btn btn--primary">${ui.icon('check')}<span>Guardar pergunta</span></button></div>
        </form>
        <form class="card" data-form="novoCodigo" novalidate>
          <h2>Código de recuperação</h2>
          <p class="small muted">Gerar um novo código invalida o anterior. O código só é mostrado uma vez.</p>
          ${ui.fields([{ name: 'senhaAtual', label: 'A sua senha actual (confirmação)', type: 'password', required: true, autocomplete: 'current-password' }])}
          <div class="form-actions"><button type="submit" class="btn btn--accent">${ui.icon('key')}<span>Gerar novo código</span></button></div>
        </form>`;
    },

    renderDados() {
      const isAdmin = App.user.role === 'admin';
      const tam = App.storageSize();
      const limite = 5 * 1024 * 1024;
      const db = App.db;
      return `
        <section class="card">
          <h2>Armazenamento</h2>
          <p>Os dados ficam guardados neste navegador/dispositivo. Ocupação aproximada: <strong>${esc(u.fmtNum(tam / 1024, 0))} KB</strong> de cerca de 5 MB.</p>
          ${ui.bars([{ label: 'Ocupado', value: Math.round((tam / limite) * 100) }], (v) => `${v}%`)}
          <p class="small muted">${db.alunos.length} alunos · ${db.pagamentos.length} lançamentos · ${db.notas.length} notas · ${db.funcionarios.length} funcionários</p>
        </section>
        <section class="card">
          <h2>Cópia de segurança</h2>
          <p>Exporte regularmente um ficheiro de backup (JSON) e guarde-o fora deste dispositivo.</p>
          <div class="btn-row">
            ${ui.btn('Exportar backup', 'exportarBackup', { kind: 'primary', icon: 'download' })}
            ${isAdmin ? `<label class="btn btn--secondary btn--file">${ui.icon('upload')}<span>Importar backup</span><input type="file" class="sr-only" accept="application/json,.json" data-change="importar" aria-label="Importar ficheiro de backup"></label>` : ''}
          </div>
          ${isAdmin ? '<p class="small muted">Importar substitui todos os dados actuais (incluindo utilizadores e senhas) pelos do ficheiro.</p>' : ''}
        </section>
        ${isAdmin ? `
        <section class="card">
          <h2>Dados de demonstração</h2>
          <p>Carrega alunos, funcionários, pagamentos e notas fictícios para experimentar o sistema. Só disponível sem alunos registados.</p>
          ${ui.btn('Carregar demonstração', 'demo', { icon: 'plus', disabled: db.alunos.length > 0 })}
        </section>
        <section class="card">
          <h2>Repor de fábrica</h2>
          <p class="callout callout--error">Apaga <strong>todos</strong> os dados e repõe os utilizadores e senhas iniciais. Exporte um backup antes.</p><br>
          ${ui.btn('Apagar tudo e repor', 'reset', { kind: 'danger', icon: 'trash' })}
        </section>` : ''}`;
    },

    /* ---------- Eventos ---------- */
    changes: {
      async logo(input) {
        try {
          App.require('aparencia', 2);
          const data = await ui.imageToDataURL(input.files?.[0], 256, 'image/png');
          this.state.tmpLogo = data;
          const prev = document.getElementById('logo-preview');
          if (prev) {
            prev.innerHTML = '';
            const img = document.createElement('img');
            img.className = 'avatar avatar--xl';
            img.alt = 'Pré-visualização do logótipo';
            img.src = data;
            prev.append(img);
          }
          ui.toast('Logótipo carregado. Clique em "Aplicar e guardar".', 'info');
        } catch (e) {
          ui.toast(e.message, 'error');
        } finally {
          input.value = '';
        }
      },
      async importar(input) {
        try {
          if (App.user.role !== 'admin') throw new Error('Apenas administradores podem importar backups.');
          const file = input.files?.[0];
          if (!file) return;
          if (file.size > 20 * 1024 * 1024) throw new Error('Ficheiro demasiado grande.');
          const obj = JSON.parse(await file.text());
          if (!(await ui.confirm(`Substituir TODOS os dados actuais pelo backup "${file.name}"? Terá de entrar novamente.`, { danger: true, ok: 'Importar' }))) return;
          App.replaceDB(obj);
          App.log('Importou um backup');
          App.save();
          ui.toast('Backup importado. Entre novamente.', 'success');
          App.doLogout();
        } catch (e) {
          ui.toast(e instanceof SyntaxError ? 'O ficheiro não é um JSON válido.' : e.message, 'error', 6000);
        } finally {
          input.value = '';
        }
      },
    },
    forms: {
      salvarIdentidade(form) {
        App.require('aparencia', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const s = App.db.settings;
        Object.assign(s, {
          nome: d.nome,
          slogan: d.slogan,
          corPrimaria: u.safeColor(d.corPrimaria, s.corPrimaria),
          corSecundaria: u.safeColor(d.corSecundaria, s.corSecundaria),
          tema: ['auto', 'light', 'dark'].includes(d.tema) ? d.tema : 'auto',
          fonte: ['system', 'rounded', 'serif', 'mono'].includes(d.fonte) ? d.fonte : 'system',
          escalaFonte: Math.min(1.3, Math.max(0.85, Number(d.escalaFonte) || 1)),
          raio: Math.min(24, Math.max(0, Number(d.raio) || 0)),
        });
        if (this.state.tmpLogo !== undefined) s.logo = u.safeImg(this.state.tmpLogo);
        this.state.tmpLogo = undefined;
        App.log('Alterou a aparência do sistema');
        if (!App.save()) return;
        App.applyTheme();
        ui.toast('Aparência aplicada.', 'success');
        App.refresh();
      },
      salvarRegras(form) {
        App.require('aparencia', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const s = App.db.settings;
        if (d.notaMinimaBase > d.notaMaxBase) { ui.fieldError(form, 'notaMinimaBase', 'A nota mínima não pode ser superior à máxima.'); return; }
        if (d.notaMinima > d.notaMax) { ui.fieldError(form, 'notaMinima', 'A nota mínima não pode ser superior à máxima.'); return; }
        const precos = {};
        for (const [i, c] of s.classes.entries()) {
          precos[c] = {};
          for (const k of ['inscricao', 'matricula', 'propina']) {
            const v = Number(form.querySelector(`[name="pr_${i}_${k}"]`)?.value);
            if (!Number.isFinite(v) || v < 0) throw new Error(`Valor inválido: ${App.CATEGORIAS[k]} da ${c}.`);
            precos[c][k] = u.round2(v);
          }
        }
        Object.assign(s, {
          moeda: d.moeda, anoLetivo: d.anoLetivo, notaMinima: d.notaMinima, notaMax: d.notaMax, notaMaxBase: d.notaMaxBase, notaMinimaBase: d.notaMinimaBase, classesEscalaBase: String(d.classesEscalaBase || '').split('\n').map((x) => x.trim()).filter((x) => s.classes.includes(x)),
          diaLimite: Math.round(d.diaLimite), mesesApos: Number(d.mesesApos) || 0,
          multaPerc: d.multaPerc ?? 0, multaTipo: ['perc', 'fixo', 'dia'].includes(d.multaTipo) ? d.multaTipo : 'perc', multaFixo: u.round2(d.multaFixo ?? 0), inssPerc: d.inssPerc ?? 0, saldoInicial: u.round2(d.saldoInicial ?? 0), precos,
        });
        App.log('Alterou regras e valores');
        if (!App.save()) return;
        ui.toast('Regras e valores guardados.', 'success');
        App.refresh();
      },
      salvarEstrutura(form) {
        App.require('aparencia', 2);
        const s = App.db.settings;
        const val = (n) => linhas(form.querySelector(`[name="${n}"]`)?.value);
        const novo = {
          classes: val('classes'), turmas: val('turmas'), turnos: val('turnos'), periodos: val('periodos'),
          categoriasFunc: val('categoriasFunc'), categoriasDespesa: val('categoriasDespesa'), metodosPag: val('metodosPag'),
        };
        const vazio = Object.entries(novo).find(([, v]) => !v.length);
        if (vazio) { ui.fieldError(form, vazio[0], 'A lista não pode ficar vazia.'); return; }
        const removidas = s.classes.filter((c) => !novo.classes.includes(c));
        const emUso = removidas.filter((c) => App.db.alunos.some((a) => a.classe === c));
        if (emUso.length) { ui.fieldError(form, 'classes', `Existem alunos nas classes: ${emUso.join(', ')}. Mude-os de classe primeiro.`); return; }
        novo.classes.forEach((c) => {
          if (!s.disciplinas[c]) s.disciplinas[c] = [];
          if (!s.precos[c]) s.precos[c] = { inscricao: 0, matricula: 0, propina: 0 };
        });
        Object.assign(s, novo);
        App.log('Alterou as listas do sistema');
        if (!App.save()) return;
        ui.toast('Listas guardadas.', 'success');
        App.refresh();
      },
      salvarCampo(form) {
        App.require('aparencia', 2);
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        if (!['text', 'number', 'date', 'tel', 'email', 'select'].includes(d.tipo)) { ui.fieldError(form, 'tipo', 'Tipo inválido.'); return; }
        const opcoes = d.tipo === 'select' ? [...new Set(d.opcoes.split(',').map((x) => u.clean(x, 60)).filter(Boolean))] : [];
        if (d.tipo === 'select' && opcoes.length < 2) { ui.fieldError(form, 'opcoes', 'Indique pelo menos duas opções separadas por vírgula.'); return; }
        App.db.settings.camposExtra.push({ id: `c${u.randHex(4)}`, label: d.label, tipo: d.tipo, opcoes });
        App.log(`Criou o campo de aluno "${d.label}"`);
        if (!App.save()) return;
        ui.closeModal(); ui.toast('Campo adicionado.', 'success'); App.refresh();
      },
      salvarPergunta(form) {
        if (App.user.role !== 'admin') throw new Error('Apenas administradores.');
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        if (App.user.hash !== u.hashPassword(d.senhaAtual, App.user.salt)) { ui.fieldError(form, 'senhaAtual', 'Senha incorrecta.'); return; }
        const sec = App.db.security;
        sec.pergunta = d.pergunta;
        sec.respostaSalt = u.randHex(8);
        sec.respostaHash = u.hashPassword(u.normalize(d.resposta).replace(/\s+/g, ' '), sec.respostaSalt);
        App.log('Configurou a pergunta de segurança');
        if (!App.save()) return;
        ui.toast('Pergunta de segurança guardada.', 'success');
        App.refresh();
      },
      novoCodigo(form) {
        if (App.user.role !== 'admin') throw new Error('Apenas administradores.');
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        if (App.user.hash !== u.hashPassword(d.senhaAtual, App.user.salt)) { ui.fieldError(form, 'senhaAtual', 'Senha incorrecta.'); return; }
        const code = u.recoveryCode();
        const sec = App.db.security;
        sec.codigoSalt = u.randHex(8);
        sec.codigoHash = u.hashPassword(code, sec.codigoSalt);
        sec.codigoPendente = '';
        App.log('Gerou um novo código de recuperação');
        if (!App.save()) return;
        form.reset();
        App.showRecoveryCode(code, false);
      },
    },
    actions: {
      removerLogo() {
        App.require('aparencia', 2);
        this.state.tmpLogo = '';
        const prev = document.getElementById('logo-preview');
        if (prev) prev.innerHTML = '<span class="avatar avatar--txt avatar--xl" aria-hidden="true">Logo</span>';
      },
      async reporAparencia() {
        App.require('aparencia', 2);
        if (!(await ui.confirm('Repor cores, tema, tipo de letra e tamanhos padrão?'))) return;
        const d = App.defaultSettings();
        ['corPrimaria', 'corSecundaria', 'tema', 'fonte', 'escalaFonte', 'raio'].forEach((k) => { App.db.settings[k] = d[k]; });
        App.log('Repôs a aparência padrão');
        if (App.save()) { App.applyTheme(); ui.toast('Aparência padrão reposta.', 'success'); }
        App.refresh();
      },
      novoCampo() {
        App.require('aparencia', 2);
        ui.openModal({
          title: 'Novo campo do aluno',
          html: `<form data-form="salvarCampo" novalidate>${ui.fields([
            { name: 'label', label: 'Rótulo', required: true, minlength: 2, full: true },
            { name: 'tipo', label: 'Tipo', type: 'select', required: true, options: [{ v: 'text', l: 'Texto' }, { v: 'number', l: 'Número' }, { v: 'date', l: 'Data' }, { v: 'tel', l: 'Telefone' }, { v: 'email', l: 'Email' }, { v: 'select', l: 'Lista de opções' }], value: 'text', placeholder: false },
            { name: 'opcoes', label: 'Opções (só para lista, separadas por vírgula)', placeholder: 'Ex.: Sim, Não' },
          ])}${ui.formActions('Adicionar campo')}</form>`,
        });
      },
      async removerCampo(t) {
        App.require('aparencia', 2);
        const s = App.db.settings;
        const c = s.camposExtra.find((x) => x.id === t.dataset.id);
        if (!c || !(await ui.confirm(`Remover o campo "${c.label}"? Os valores já guardados deixam de ser mostrados.`, { danger: true, ok: 'Remover' }))) return;
        s.camposExtra = s.camposExtra.filter((x) => x !== c);
        App.log(`Removeu o campo de aluno "${c.label}"`);
        if (App.save()) ui.toast('Campo removido.', 'success');
        App.refresh();
      },
      exportarBackup() {
        App.log('Exportou backup');
        App.save();
        ui.download(`backup-csqg-${u.today()}.json`, JSON.stringify(App.db, null, 1), 'application/json');
        ui.toast('Backup exportado.', 'success');
      },
      async demo() {
        if (App.user.role !== 'admin') throw new Error('Apenas administradores.');
        if (App.db.alunos.length) throw new Error('Já existem alunos registados.');
        if (!(await ui.confirm('Carregar dados fictícios de demonstração?'))) return;
        App.seedDemo();
        App.log('Carregou dados de demonstração');
        if (App.save()) ui.toast('Dados de demonstração carregados.', 'success');
        App.renderShell();
        App.refresh();
      },
      async reset() {
        if (App.user.role !== 'admin') throw new Error('Apenas administradores.');
        if (!(await ui.confirm('Tem a certeza absoluta? TODOS os dados serão apagados.', { danger: true, ok: 'Continuar' }))) return;
        if (!(await ui.confirm('Última confirmação: apagar tudo e repor o sistema de fábrica?', { danger: true, ok: 'Apagar tudo' }))) return;
        App.db = App.defaultDB();
        App.save();
        App.applyTheme();
        App.doLogout();
        ui.toast('Sistema reposto. Use as credenciais iniciais.', 'success', 6000);
      },
    },
  };

  /* ==================================================================
     Dados de demonstração (fictícios)
     ================================================================== */
  App.seedDemo = () => {
    const db = App.db;
    const s = db.settings;
    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const nomes = ['Ana', 'João', 'Maria', 'Pedro', 'Esperança', 'Domingos', 'Teresa', 'Manuel', 'Graça', 'António', 'Isabel', 'Francisco', 'Luzia', 'Mateus', 'Rosa', 'Paulo'];
    const apelidos = ['Silva', 'Fernandes', 'Domingos', 'Kiala', 'Neto', 'Cassoma', 'Mendes', 'Lukeba', 'Tchissola', 'Bento'];

    [['Joaquina Mateus', 'Direcção', 'Directora Geral', 350000], ['Carlos Kiala', 'Docente', 'Professor de Matemática', 180000],
      ['Helena Neto', 'Docente', 'Professora Primária', 150000], ['Rui Fernandes', 'Administrativo', 'Secretário', 120000],
      ['Bento Lukeba', 'Segurança', 'Guarda', 80000]].forEach(([nome, categoria, cargo, sal], i) => {
      db.funcionarios.push({ id: u.uid(), nome, categoria, cargo, salarioBase: sal, subsidiosFixos: 10000, ativo: true, telefone: `92${i}000${i}11`, dataNasc: `198${i}-${u.pad((i * 2) % 12 + 1)}-1${i}`, dataAdmissao: '2020-02-01' });
    });

    const mesAtual = u.currentMonth();
    const mesAnt = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 2); return `${d.getFullYear()}-${u.pad(d.getMonth() + 1)}`; })();
    s.classes.forEach((classe, ci) => {
      for (let k = 0; k < 2; k++) {
        const ano = new Date().getFullYear() - 5 - ci;
        const a = {
          id: u.uid(), codigo: App.biz.nextCodigo(), nome: `${pick(nomes)} ${pick(apelidos)} ${pick(apelidos)}`, bi: `00${Math.floor(rnd() * 9e6) + 1e6}LA0${ci}${k}`,
          dataNasc: `${ano}-${u.pad(Math.floor(rnd() * 12) + 1)}-${u.pad(Math.floor(rnd() * 27) + 1)}`, genero: k ? 'Feminino' : 'Masculino', nacionalidade: 'Angolana',
          naturalidade: 'Luanda', morada: 'Luanda', encNome: `${pick(nomes)} ${pick(apelidos)}`, encParentesco: pick(['Pai', 'Mãe']), encTelefone: `9${Math.floor(rnd() * 9e7) + 1e7}`,
          classe, turma: 'A', turno: k ? 'Tarde' : 'Manhã', anoLetivo: s.anoLetivo, dataInscricao: u.addDays(u.today(), -60), estado: 'Activo', extra: {}, foto: '', obs: '', criadoEm: u.today(),
        };
        db.alunos.push(a);
        App.biz.lancar(a, 'inscricao', { estado: 'pago', dataPag: a.dataInscricao, metodo: 'Numerário', recibo: App.biz.nextRecibo(), dataVenc: a.dataInscricao });
        App.biz.lancar(a, 'matricula', { estado: 'pago', dataPag: a.dataInscricao, metodo: 'TPA', recibo: App.biz.nextRecibo(), dataVenc: a.dataInscricao });
        const pagouAnt = rnd() > 0.35;
        App.biz.lancar(a, 'propina', { ref: mesAnt, ...(pagouAnt ? { estado: 'pago', dataPag: u.addDays(u.today(), -40), metodo: 'Multicaixa Express', recibo: App.biz.nextRecibo() } : {}) });
        App.biz.lancar(a, 'propina', { ref: mesAtual });
        (s.disciplinas[classe] || []).forEach((disc) => {
          s.periodos.slice(0, 1).forEach((periodo) => {
            db.notas.push({ id: u.uid(), alunoId: a.id, disciplina: disc, periodo, anoLetivo: s.anoLetivo, valor: Math.round((6 + rnd() * 13) * 10) / 10, dataProva: u.addDays(u.today(), -20), lancadoPor: 'demo', lancadoEm: new Date().toISOString() });
          });
        });
      }
    });
    db.provas.push({ id: u.uid(), data: u.addDays(u.today(), 5), classe: '7ª Classe', turma: 'A', disciplina: 'Matemática', periodo: s.periodos[1] || '', descricao: 'Prova trimestral' });
    db.despesas.push({ id: u.uid(), descricao: 'Compra de giz e marcadores', categoria: s.categoriasDespesa[0], valor: 25000, data: u.addDays(u.today(), -10), por: 'demo' });
    db.eventos.push({ id: u.uid(), titulo: 'Reunião de pais e encarregados', data: u.addDays(u.today(), 3), tipo: 'reuniao', anual: false, descricao: 'Sala polivalente' });
  };
})();

