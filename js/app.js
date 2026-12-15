/* ===== js/app.js ===== */
/* ==========================================================================
   app.js — Arranque, autenticação, recuperação de acesso, navegação
   (router por hash), tema e despacho de eventos (delegação).
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const u = App.u;
  const { esc } = u;
  const ui = App.ui;
  const $ = (sel) => document.querySelector(sel);

  /* ------------------------------------------------------------------
     Navegação principal (cada entrada é visível se o utilizador tiver
     acesso a pelo menos um dos módulos indicados)
     ------------------------------------------------------------------ */
  const NAV = App.NAV = [
    { id: 'painel', label: 'Painel', icon: 'home', mods: ['painel'] },
    { id: 'alunos', label: 'Alunos', icon: 'users', mods: ['alunos'] },
    { id: 'ficha', label: 'Ficha do Aluno', icon: 'id', mods: ['ficha'] },
    { id: 'academico', label: 'Académico', icon: 'book', mods: ['academico'] },
    { id: 'financeiro', label: 'Controlo Financeiro', icon: 'receipt', mods: ['financeiro'] },
    { id: 'financas', label: 'Finanças', icon: 'wallet', mods: ['financas', 'salarios'] },
    { id: 'calendario', label: 'Calendário', icon: 'calendar', mods: ['calendario', 'escalas'] },
    { id: 'organigrama', label: 'Organigrama', icon: 'sitemap', mods: ['organigrama'] },
    { id: 'relatorios', label: 'Relatórios', icon: 'chart', mods: ['rel_financas', 'rel_academico', 'rel_estatistico'] },
    { id: 'utilizadores', label: 'Utilizadores', icon: 'shield', mods: ['utilizadores'] },
    { id: 'aparencia', label: 'Aparência', icon: 'palette', mods: ['aparencia'] },
  ];
  const visible = (n) => n.mods.some((m) => App.can(m, 1));

  let currentId = null;
  const current = () => (App.user ? App.views[currentId] : App.loginView);

  /* ------------------------------------------------------------------
     Tema e identidade visual
     ------------------------------------------------------------------ */
  const FONTES = {
    system: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    rounded: '"Nunito", "Varela Round", "Trebuchet MS", system-ui, sans-serif',
    serif: 'Georgia, Cambria, "Times New Roman", serif',
    mono: 'ui-monospace, "Cascadia Mono", "Courier New", monospace',
  };
  const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  const applyTheme = () => {
    const s = App.db.settings;
    const root = document.documentElement;
    const tema = s.tema === 'auto' ? (mq?.matches ? 'dark' : 'light') : s.tema;
    root.dataset.theme = tema === 'dark' ? 'dark' : 'light';
    const primary = u.safeColor(s.corPrimaria, '#2e7d32');
    root.style.setProperty('--primary', primary);
    root.style.setProperty('--accent', u.safeColor(s.corSecundaria, '#f9a825'));
    root.style.setProperty('--font-family', FONTES[s.fonte] || FONTES.system);
    root.style.setProperty('--font-scale', String(Math.min(1.3, Math.max(0.85, Number(s.escalaFonte) || 1))));
    root.style.setProperty('--radius', `${Math.min(24, Math.max(0, Number(s.raio) || 0))}px`);
    $('meta[name="theme-color"]')?.setAttribute('content', primary);
    document.title = `${s.nome} — Sistema de Gestão`;

    // Identidade (ecrã de entrada e barra superior) — sempre via textContent/src seguros
    const logo = u.safeImg(s.logo);
    [['#login-logo', '#login-mark'], ['#brand-logo', null]].forEach(([imgSel, markSel]) => {
      const img = $(imgSel);
      if (!img) return;
      if (logo) { img.src = logo; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
      if (markSel) {
        const mark = $(markSel);
        mark.hidden = !!logo;
        mark.textContent = ui.initials(s.nome);
      }
    });
    $('#login-title').textContent = s.nome;
    $('#login-slogan').textContent = s.slogan || 'Sistema de Gestão Escolar';
    $('#brand-name').textContent = s.nome;
  };
  mq?.addEventListener?.('change', () => { if (App.db?.settings.tema === 'auto') applyTheme(); });

  /* ------------------------------------------------------------------
     Estrutura (menu, utilizador, alertas)
     ------------------------------------------------------------------ */
  const updateAlerts = () => {
    const btn = $('#btn-alerts');
    const pode = App.can('financeiro');
    btn.hidden = !pode;
    const n = pode ? App.biz.alertasAtraso().length : 0;
    const badge = $('#alert-count');
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.hidden = !n;
    btn.setAttribute('aria-label', n ? `${n} pagamento(s) em atraso` : 'Sem pagamentos em atraso');
    const navCount = $('#nav-atraso');
    if (navCount) { navCount.textContent = String(n); navCount.hidden = !n; }
  };

  const renderNav = () => {
    $('#nav-list').innerHTML = NAV.filter(visible).map((n) => `
      <li><a href="#/${n.id}" class="nav__link" data-nav="${n.id}" ${n.id === currentId ? 'aria-current="page"' : ''}>
        ${ui.icon(n.icon)}<span>${esc(n.label)}</span>
        ${n.id === 'financeiro' ? '<span class="nav__count" id="nav-atraso" hidden></span>' : ''}
      </a></li>`).join('');
    $('#sidebar-foot').textContent = `${App.db.settings.nome} · ${App.db.settings.anoLetivo}`;
  };

  const renderShell = () => {
    $('#user-name').textContent = App.user.nome;
    $('#user-avatar').textContent = ui.initials(App.user.nome);
    $('#btn-user').setAttribute('aria-label', `Menu de ${App.user.nome} (${App.ROLES[App.user.role] || ''})`);
    renderNav();
    updateAlerts();
  };

  /* Menu lateral (telemóvel) */
  const openSidebar = () => {
    $('#sidebar').classList.add('is-open');
    $('#scrim').hidden = false;
    $('#btn-menu').setAttribute('aria-expanded', 'true');
    $('#btn-menu').setAttribute('aria-label', 'Fechar menu');
    $('#sidebar .nav__link')?.focus();
  };
  const closeSidebar = () => {
    if (!$('#sidebar').classList.contains('is-open')) return;
    $('#sidebar').classList.remove('is-open');
    $('#scrim').hidden = true;
    $('#btn-menu').setAttribute('aria-expanded', 'false');
    $('#btn-menu').setAttribute('aria-label', 'Abrir menu');
  };

  /* Menu do utilizador */
  const toggleUserMenu = (open) => {
    const dd = $('#user-dropdown');
    const want = open ?? dd.hidden;
    dd.hidden = !want;
    $('#btn-user').setAttribute('aria-expanded', String(want));
    if (want) dd.querySelector('button')?.focus();
  };

  /* ------------------------------------------------------------------
     Router
     ------------------------------------------------------------------ */
  const parseHash = () => {
    const hash = location.hash.replace(/^#\/?/, '');
    const [id, query = ''] = hash.split('?');
    let params = {};
    try { params = Object.fromEntries(new URLSearchParams(query)); } catch { params = {}; }
    return { id: u.clean(id, 40), params };
  };

  /** Re-renderiza a vista actual, preservando o foco e a posição do cursor. */
  const renderView = (focusTitle = false) => {
    const v = App.views[currentId];
    const el = $('#view');
    if (!v) return;
    const act = document.activeElement;
    const keep = act && el.contains(act) && act.name ? { name: act.name, start: act.selectionStart, end: act.selectionEnd } : null;
    const params = v.params || {};
    v.params = {}; // parâmetros do endereço são consumidos uma única vez
    try {
      v.render(el, params);
    } catch (e) {
      console.error(e);
      el.innerHTML = `<div class="callout callout--error" role="alert"><h2>Não foi possível carregar esta página</h2><p>${esc(e.message)}</p></div>`;
    }
    document.querySelectorAll('.nav__link').forEach((a) => {
      if (a.dataset.nav === currentId) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (keep) {
      const again = el.querySelector(`[name="${CSS.escape(keep.name)}"]`);
      if (again) {
        again.focus({ preventScroll: true });
        try { if (keep.start != null) again.setSelectionRange(keep.start, keep.end); } catch { /* tipo sem selecção */ }
      }
    } else if (focusTitle) {
      $('#page-title')?.focus({ preventScroll: false });
    }
    updateAlerts();
  };

  const route = () => {
    if (!App.user) return;
    const { id, params } = parseHash();
    const allowed = NAV.filter(visible);
    const exists = allowed.some((n) => n.id === id);
    const target = exists ? id : allowed[0]?.id;
    if (!target) {
      $('#view').innerHTML = '<div class="callout callout--warning" role="alert"><h2>Sem acesso</h2><p>A sua conta não tem privilégios atribuídos. Contacte o administrador.</p></div>';
      return;
    }
    if (id && !exists && NAV.some((n) => n.id === id)) ui.toast('Não tem permissão para aceder a essa área.', 'warning');
    if (!exists) { history.replaceState(null, '', `#/${target}`); }
    const changed = currentId !== target;
    currentId = target;
    const v = App.views[target];
    v.params = exists ? params : {};
    renderView(changed);
    if (changed) ui.announce(`${v.title} aberto`);
    closeSidebar();
  };

  App.refresh = () => renderView(false);
  App.renderShell = renderShell;
  App.applyTheme = applyTheme;
  App.go = (to, params = {}) => {
    const q = new URLSearchParams(params).toString();
    const hash = `#/${to}${q ? `?${q}` : ''}`;
    if (location.hash === hash) route(); else location.hash = hash;
  };

  /* ------------------------------------------------------------------
     Despacho de eventos (delegação) — nada de handlers inline no HTML
     ------------------------------------------------------------------ */
  const run = (fn, ctx, ...args) => {
    Promise.resolve()
      .then(() => fn.apply(ctx, args))
      .catch((err) => {
        console.warn(err);
        ui.toast(err?.message || 'Ocorreu um erro inesperado.', 'error', 5000);
      });
  };

  /** Acções disponíveis em qualquer vista. */
  const shellActions = {
    tab(t) {
      const v = current();
      if (!v?.state) return;
      v.state.sub = t.dataset.tab;
      App.refresh();
      document.getElementById(`tab-${t.dataset.tab}`)?.focus();
    },
    go(t) {
      const p = {};
      ['id', 'novo', 'sub'].forEach((k) => { if (t.dataset[k]) p[k] = t.dataset[k]; });
      ui.closeModal();
      App.go(t.dataset.to, p);
    },
    copiar(t) { ui.copyText(t.dataset.text || ''); },
    ackCode() {
      App.db.security.codigoPendente = '';
      App.save();
      ui.closeModal();
      ui.toast('Guarde o código num local seguro. Pode configurar também a pergunta de segurança em Aparência › Segurança.', 'info', 7000);
    },
  };

  const shellForms = {
    alterarSenha(form) {
      if (!ui.validate(form)) return;
      const d = ui.readForm(form);
      const me = App.user;
      if (me.hash !== u.hashPassword(d.atual, me.salt)) { ui.fieldError(form, 'atual', 'Senha actual incorrecta.'); return; }
      const prob = u.passwordProblem(d.nova);
      if (prob) { ui.fieldError(form, 'nova', prob); return; }
      if (d.nova === d.atual) { ui.fieldError(form, 'nova', 'A nova senha deve ser diferente da actual.'); return; }
      if (d.nova !== d.nova2) { ui.fieldError(form, 'nova2', 'As senhas não coincidem.'); return; }
      me.salt = u.randHex(8);
      me.hash = u.hashPassword(d.nova, me.salt);
      App.log('Alterou a própria senha');
      if (!App.save()) return;
      ui.closeModal();
      ui.toast('Senha alterada com sucesso.', 'success');
    },
  };

  const lookup = (kind, name) => {
    const v = current();
    return v?.[kind]?.[name] ? { fn: v[kind][name], ctx: v } : (kind === 'actions' && shellActions[name] ? { fn: shellActions[name], ctx: v } : (kind === 'forms' && shellForms[name] ? { fn: shellForms[name], ctx: v } : null));
  };

  const bindDispatch = (root) => {
    root.addEventListener('click', (e) => {
      const t = e.target.closest('[data-action]');
      if (!t || !root.contains(t) || t.disabled) return;
      const h = lookup('actions', t.dataset.action);
      if (!h) return;
      e.preventDefault();
      run(h.fn, h.ctx, t, e);
    });
    root.addEventListener('submit', (e) => {
      const f = e.target.closest('form[data-form]');
      if (!f) return;
      e.preventDefault();
      const h = lookup('forms', f.dataset.form);
      if (!h) return;
      // impede submissões duplicadas
      const btn = f.querySelector('button[type="submit"]');
      if (btn?.dataset.busy) return;
      if (btn) btn.dataset.busy = '1';
      run(async () => { try { await h.fn.call(h.ctx, f, e); } finally { if (btn) delete btn.dataset.busy; } });
    });
    root.addEventListener('change', (e) => {
      const t = e.target.closest('[data-change]');
      if (!t) return;
      const h = lookup('changes', t.dataset.change);
      if (h) run(h.fn, h.ctx, t, e);
    });
    const debounced = ui.debounce((t, e) => {
      const h = lookup('inputs', t.dataset.input);
      if (h) run(h.fn, h.ctx, t, e);
    }, 220);
    root.addEventListener('input', (e) => {
      const t = e.target.closest('[data-input]');
      if (!t) return;
      // a validação "ao vivo" de notas é imediata; pesquisas usam debounce
      if (t.dataset.input === 'notaLive' || t.dataset.input === 'calcSal') {
        const h = lookup('inputs', t.dataset.input);
        if (h) run(h.fn, h.ctx, t, e);
      } else debounced(t, e);
    });
    // Navegação por setas entre separadores (padrão WAI-ARIA tabs)
    root.addEventListener('keydown', (e) => {
      const tab = e.target.closest('[role="tab"]');
      if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const tabs = [...tab.parentElement.querySelectorAll('[role="tab"]')];
      let i = tabs.indexOf(tab);
      if (e.key === 'ArrowRight') i = (i + 1) % tabs.length;
      if (e.key === 'ArrowLeft') i = (i - 1 + tabs.length) % tabs.length;
      if (e.key === 'Home') i = 0;
      if (e.key === 'End') i = tabs.length - 1;
      e.preventDefault();
      tabs[i].click();
    });
  };

  /* ------------------------------------------------------------------
     Autenticação e recuperação
     ------------------------------------------------------------------ */
  const showRecoveryCode = (code, primeiraVez) => {
    ui.openModal({
      title: primeiraVez ? 'Código de recuperação do administrador' : 'Novo código de recuperação',
      html: `
        <p>Guarde este código num local seguro (fora deste dispositivo). Permite redefinir a senha do administrador caso a esqueça. <strong>Só é mostrado agora.</strong></p>
        <code class="code-box" aria-label="Código de recuperação">${esc(code)}</code>
        <div class="form-actions">
          ${ui.btn('Copiar código', 'copiar', { icon: 'copy', data: { text: code } })}
          ${ui.btn('Já guardei o código', 'ackCode', { kind: 'primary', icon: 'check' })}
        </div>`,
    });
  };
  App.showRecoveryCode = showRecoveryCode;

  const enterApp = () => {
    $('#login-screen').hidden = true;
    $('#app-shell').hidden = false;
    renderShell();
    route();
    if (App.user.role === 'admin' && App.db.security.codigoPendente) {
      showRecoveryCode(App.db.security.codigoPendente, true);
    }
  };

  const doLogout = () => {
    if (App.user) App.logout();
    currentId = null;
    ui.closeModal();
    toggleUserMenu(false);
    $('#app-shell').hidden = true;
    $('#login-screen').hidden = false;
    $('#view').innerHTML = '';
    $('#login-form').reset();
    history.replaceState(null, '', location.pathname + location.search);
    applyTheme();
    $('#login-user').focus();
  };
  App.doLogout = doLogout;

  const showLoginError = (msg) => {
    const p = $('#login-error');
    p.textContent = msg;
    p.hidden = !msg;
  };

  /** "Vista" usada antes do login (recuperação de acesso). */
  App.loginView = {
    state: {},
    changes: {
      metodo(el) {
        const form = el.form;
        form.querySelectorAll('[data-part]').forEach((p) => { p.hidden = p.dataset.part !== el.value; });
        form.querySelectorAll('[data-part] input').forEach((i) => { i.required = i.closest('[data-part]').dataset.part === el.value; });
      },
    },
    forms: {
      recuperar(form) {
        App.checkLock();
        if (!ui.validate(form)) return;
        const d = ui.readForm(form);
        const sec = App.db.security;
        const admin = App.db.users.find((x) => x.role === 'admin' && x.username.toLowerCase() === (d.username || '').toLowerCase());
        let ok = false;
        if (d.metodo === 'codigo') {
          const code = String(d.codigo || '').toUpperCase().replace(/\s+/g, '');
          ok = !!sec.codigoHash && u.hashPassword(code, sec.codigoSalt) === sec.codigoHash;
        } else if (d.metodo === 'pergunta') {
          if (!sec.pergunta || !sec.respostaHash) throw new Error('A pergunta de segurança não está configurada. Use o código de recuperação.');
          ok = u.hashPassword(u.normalize(d.resposta).replace(/\s+/g, ' '), sec.respostaSalt) === sec.respostaHash;
        }
        if (!ok || !admin) {
          App.failAttempt();
          throw new Error('Dados de recuperação inválidos.');
        }
        const prob = u.passwordProblem(d.nova);
        if (prob) { ui.fieldError(form, 'nova', prob); return; }
        if (d.nova !== d.nova2) { ui.fieldError(form, 'nova2', 'As senhas não coincidem.'); return; }
        App.resetLock();
        admin.salt = u.randHex(8);
        admin.hash = u.hashPassword(d.nova, admin.salt);
        admin.ativo = true;
        let novoCodigo = '';
        if (d.metodo === 'codigo') {
          // O código usado deixa de ser válido: é gerado um novo
          novoCodigo = u.recoveryCode();
          sec.codigoSalt = u.randHex(8);
          sec.codigoHash = u.hashPassword(novoCodigo, sec.codigoSalt);
          sec.codigoPendente = novoCodigo;
        }
        App.db.logs.push({ t: new Date().toISOString(), u: admin.username, a: `Senha do administrador redefinida por ${d.metodo === 'codigo' ? 'código de recuperação' : 'pergunta de segurança'}` });
        if (!App.save()) return;
        ui.closeModal();
        ui.toast('Senha redefinida. Já pode entrar com a nova senha.', 'success', 6000);
        $('#login-user').value = admin.username;
        $('#login-pass').focus();
      },
    },
    actions: {
      copiar: shellActions.copiar,
    },
  };

  const openRecovery = () => {
    const sec = App.db.security;
    ui.openModal({
      title: 'Recuperar acesso do administrador',
      html: `<form data-form="recuperar" novalidate>
        <p class="small muted">Escolha o método de verificação e defina uma nova senha.</p>
        ${ui.fields([
          { name: 'username', label: 'Utilizador administrador', required: true, value: 'admin', autocomplete: 'username' },
          { name: 'metodo', label: 'Método', type: 'select', options: [{ v: 'codigo', l: 'Código de recuperação' }, { v: 'pergunta', l: 'Pergunta de segurança' }], value: 'codigo', placeholder: false, change: 'metodo' },
        ])}
        <div data-part="codigo">${ui.fields([{ name: 'codigo', label: 'Código de recuperação', required: true, placeholder: 'XXXX-XXXX-XXXX', pattern: '[A-Fa-f0-9]{4}-?[A-Fa-f0-9]{4}-?[A-Fa-f0-9]{4}', title: 'Formato XXXX-XXXX-XXXX', autocomplete: 'off' }])}</div>
        <div data-part="pergunta" hidden>
          <p class="callout small">${sec.pergunta ? `Pergunta: <strong>${esc(sec.pergunta)}</strong>` : 'A pergunta de segurança ainda não foi configurada.'}</p>
          ${ui.fields([{ name: 'resposta', label: 'Resposta', type: 'password', autocomplete: 'off' }])}
        </div>
        ${ui.fields([
          { name: 'nova', label: 'Nova senha', type: 'password', required: true, autocomplete: 'new-password', hint: 'Mínimo 8 caracteres, com letras e números.' },
          { name: 'nova2', label: 'Confirmar nova senha', type: 'password', required: true, autocomplete: 'new-password' },
        ])}
        ${ui.formActions('Redefinir senha')}
      </form>`,
    });
  };

  const openChangePass = () => {
    toggleUserMenu(false);
    ui.openModal({
      title: 'Alterar a minha senha',
      html: `<form data-form="alterarSenha" novalidate>
        ${ui.fields([
          { name: 'atual', label: 'Senha actual', type: 'password', required: true, autocomplete: 'current-password', full: true },
          { name: 'nova', label: 'Nova senha', type: 'password', required: true, autocomplete: 'new-password', hint: 'Mínimo 8 caracteres, com letras e números.' },
          { name: 'nova2', label: 'Confirmar nova senha', type: 'password', required: true, autocomplete: 'new-password' },
        ])}
        ${ui.formActions('Alterar senha')}
      </form>`,
    });
  };

  /* ------------------------------------------------------------------
     Arranque
     ------------------------------------------------------------------ */
  const init = () => {
    try {
      App.load();
    } catch (e) {
      console.error(e);
      document.body.innerHTML = '<p class="callout callout--error" role="alert">Não foi possível iniciar o sistema neste navegador (armazenamento local indisponível).</p>';
      return;
    }
    applyTheme();
    ui.initModal();
    bindDispatch($('#view'));
    bindDispatch($('#modal'));

    /* Login */
    $('#login-form').addEventListener('submit', (e) => {
      e.preventDefault();
      showLoginError('');
      const form = e.currentTarget;
      if (!ui.validate(form)) return;
      try {
        App.login($('#login-user').value, $('#login-pass').value);
        $('#login-pass').value = '';
        enterApp();
      } catch (err) {
        showLoginError(err.message);
        $('#login-pass').select();
      }
    });
    $('#login-toggle').addEventListener('click', (e) => {
      const inp = $('#login-pass');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      const b = e.currentTarget;
      b.setAttribute('aria-pressed', String(show));
      b.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
      b.querySelector('use').setAttribute('href', show ? '#i-eye-off' : '#i-eye');
    });
    $('#btn-recover').addEventListener('click', openRecovery);

    /* Barra superior */
    $('#btn-menu').addEventListener('click', () => ($('#sidebar').classList.contains('is-open') ? closeSidebar() : openSidebar()));
    $('#scrim').addEventListener('click', closeSidebar);
    $('#btn-alerts').addEventListener('click', () => App.go('financeiro', { sub: 'alertas' }));
    $('#btn-theme').addEventListener('click', () => {
      const s = App.db.settings;
      const atual = document.documentElement.dataset.theme;
      s.tema = atual === 'dark' ? 'light' : 'dark';
      App.save();
      applyTheme();
      ui.announce(`Modo ${s.tema === 'dark' ? 'escuro' : 'claro'} activado`);
    });
    $('#btn-user').addEventListener('click', () => toggleUserMenu());
    $('#btn-change-pass').addEventListener('click', openChangePass);
    $('#btn-logout').addEventListener('click', async () => {
      toggleUserMenu(false);
      if (await ui.confirm('Terminar a sessão?', { ok: 'Terminar sessão' })) doLogout();
    });
    $('#nav-list').addEventListener('click', (e) => { if (e.target.closest('.nav__link')) closeSidebar(); });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.user-menu') && !$('#user-dropdown').hidden) toggleUserMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('#user-dropdown').hidden) { toggleUserMenu(false); $('#btn-user').focus(); }
      if ($('#sidebar').classList.contains('is-open')) { closeSidebar(); $('#btn-menu').focus(); }
    });

    window.addEventListener('hashchange', route);
    // Sincroniza alterações feitas noutro separador do navegador
    window.addEventListener('storage', (e) => {
      if (e.key !== 'csqg_db_v1' || !e.newValue) return;
      try {
        App.load();
        if (App.user) {
          App.restoreSession();
          if (!App.user) { doLogout(); return; }
          applyTheme(); renderShell(); App.refresh();
        }
      } catch { /* ignora */ }
    });

    if (App.restoreSession()) enterApp();
    else $('#login-user').focus();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

