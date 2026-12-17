/* ===== js/core.js ===== */
/* ==========================================================================
   core.js — Núcleo do sistema "Colégio Semente Que Germina"
   Utilitários, base de dados local (localStorage), segurança
   (hash de senhas, sanitização), permissões e regras de negócio.
   ========================================================================== */
(() => {
  'use strict';

  const App = (window.App = window.App || {});
  App.views = App.views || {};

  const DB_KEY = 'csqg_db_v1';
  const SESSION_KEY = 'csqg_session_v1';
  const LOCK_KEY = 'csqg_login_lock';

  /* ------------------------------------------------------------------
     1. Sanitização
     ------------------------------------------------------------------ */
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

  /** Escapa texto para inserção segura em HTML (previne XSS). */
  const esc = (v) => String(v ?? '').replace(/[&<>"'`]/g, (c) => ESC_MAP[c]);

  /** Limpa input do utilizador: remove tags, caracteres de controlo e limita o tamanho. */
  const clean = (v, max = 500) => String(v ?? '')
    .replace(/<[^>]*>?/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);

  /** Aceita apenas data-URLs de imagem (impede "javascript:" e afins em src). */
  const safeImg = (v) => (typeof v === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(v) ? v : '');

  /** Valida cor hexadecimal #rrggbb. */
  const safeColor = (v, def) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : def);

  /* ------------------------------------------------------------------
     2. Identificadores e datas
     ------------------------------------------------------------------ */
  const randHex = (bytes = 6) => {
    if (window.crypto?.getRandomValues) {
      return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return Array.from({ length: bytes * 2 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  };
  const uid = () => `${Date.now().toString(36)}${randHex(4)}`;
  const recoveryCode = () => randHex(6).toUpperCase().match(/.{4}/g).join('-');

  const pad = (n, l = 2) => String(n).padStart(l, '0');
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => toISO(new Date());
  const currentMonth = () => today().slice(0, 7);
  const parseISO = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  };
  const isValidISO = (s) => { const d = parseISO(s); return !!d && toISO(d) === String(s).slice(0, 10); };
  const addDays = (iso, n) => { const d = parseISO(iso) || new Date(); d.setDate(d.getDate() + n); return toISO(d); };
  const daysBetween = (aISO, bISO) => {
    const a = parseISO(aISO); const b = parseISO(bISO);
    return a && b ? Math.round((b - a) / 86400000) : 0;
  };
  /** Soma meses e fixa o dia (sem ultrapassar o último dia do mês). */
  const addMonthsClamp = (y, m0, add, day) => {
    const t = new Date(y, m0 + add, 1);
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    return new Date(t.getFullYear(), t.getMonth(), Math.min(Math.max(1, day), last));
  };
  const ageFrom = (iso) => {
    const d = parseISO(iso); if (!d) return null;
    const n = new Date();
    let a = n.getFullYear() - d.getFullYear();
    if (n.getMonth() < d.getMonth() || (n.getMonth() === d.getMonth() && n.getDate() < d.getDate())) a -= 1;
    return a;
  };

  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

  const fmtDate = (s) => { const d = parseISO(s); return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '—'; };
  const fmtMonth = (ym) => { const m = /^(\d{4})-(\d{2})$/.exec(ym || ''); return m ? `${MESES[+m[2] - 1]} ${m[1]}` : (ym || '—'); };
  const fmtDateTime = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : `${fmtDate(toISO(d))} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

  /* ------------------------------------------------------------------
     3. Números e moeda
     ------------------------------------------------------------------ */
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const nf2 = new Intl.NumberFormat('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtMoney = (n) => `${nf2.format(Number(n) || 0)} ${App.db?.settings?.moeda || 'Kz'}`;
  const fmtNum = (n, d = 1) => new Intl.NumberFormat('pt-PT', { maximumFractionDigits: d }).format(Number(n) || 0);
  const sum = (arr, fn) => round2(arr.reduce((t, x) => t + (Number(fn(x)) || 0), 0));
  const normalize = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  /* ------------------------------------------------------------------
     4. SHA-256 (síncrono, funciona também fora de HTTPS)
     ------------------------------------------------------------------ */
  const sha256 = (input) => {
    const ascii = Array.from(new TextEncoder().encode(String(input)), (b) => String.fromCharCode(b)).join('');
    const rightRotate = (v, a) => (v >>> a) | (v << (32 - a));
    const maxWord = 2 ** 32;
    const words = [];
    const bitLen = ascii.length * 8;
    let hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (candidate ** 0.5 * maxWord) | 0;
        k[primeCounter++] = (candidate ** (1 / 3) * maxWord) | 0;
      }
    }
    let msg = `${ascii}\x80`;
    while (msg.length % 64 - 56) msg += '\x00';
    for (let i = 0; i < msg.length; i++) {
      words[i >> 2] |= msg.charCodeAt(i) << ((3 - i) % 4) * 8;
    }
    words[words.length] = (bitLen / maxWord) | 0;
    words[words.length] = bitLen;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash;
      hash = hash.slice(0, 8);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15]; const w2 = w[i - 2];
        const a = hash[0]; const e = hash[4];
        const temp1 = hash[7]
          + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
          + ((e & hash[5]) ^ (~e & hash[6]))
          + k[i]
          + (w[i] = i < 16 ? w[i] : (w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
        const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
          + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    let out = '';
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        out += (b < 16 ? '0' : '') + b.toString(16);
      }
    }
    return out;
  };

  const hashPassword = (pass, salt) => sha256(`${salt}|${pass}|csqg`);

  /** Política de senha: mínimo 8 caracteres, com letras e números. */
  const passwordProblem = (p) => {
    if (typeof p !== 'string' || p.length < 8) return 'A senha deve ter pelo menos 8 caracteres.';
    if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'A senha deve conter letras e números.';
    if (p.length > 100) return 'A senha é demasiado longa.';
    return '';
  };

  /* ------------------------------------------------------------------
     5. Módulos, níveis e perfis de permissão
     ------------------------------------------------------------------ */
  const MODULES = [
    { id: 'painel', label: 'Painel' },
    { id: 'alunos', label: 'Alunos' },
    { id: 'ficha', label: 'Ficha do Aluno' },
    { id: 'academico', label: 'Académico (notas e provas)' },
    { id: 'financeiro', label: 'Controlo Financeiro (alunos)' },
    { id: 'financas', label: 'Finanças · Caixa e Despesas' },
    { id: 'salarios', label: 'Finanças › Salários e Funcionários', parent: 'financas' },
    { id: 'calendario', label: 'Calendário' },
    { id: 'escalas', label: 'Calendário › Escalas', parent: 'calendario' },
    { id: 'organigrama', label: 'Organigrama' },
    { id: 'rel_financas', label: 'Relatórios › Finanças', parent: 'relatorios' },
    { id: 'rel_academico', label: 'Relatórios › Académico', parent: 'relatorios' },
    { id: 'rel_estatistico', label: 'Relatórios › Estatístico', parent: 'relatorios' },
    { id: 'utilizadores', label: 'Utilizadores e Privilégios' },
    { id: 'aparencia', label: 'Aparência e Configurações' },
  ];

  const LEVELS = [
    { v: 0, l: 'Sem acesso' },
    { v: 1, l: 'Ver' },
    { v: 2, l: 'Lançar / Editar' },
    { v: 3, l: 'Total (inclui eliminar)' },
  ];

  const ROLES = {
    admin: 'Administrador',
    secretaria: 'Secretaria',
    financas: 'Finanças',
    director: 'Director',
    professor: 'Professor',
    personalizado: 'Personalizado',
  };

  const permsFor = (role) => {
    const p = {};
    MODULES.forEach((m) => { p[m.id] = role === 'admin' ? 3 : 0; });
    const presets = {
      secretaria: { painel: 1, alunos: 3, ficha: 2, academico: 1, financeiro: 2, calendario: 2, escalas: 1, organigrama: 1, rel_academico: 1, rel_estatistico: 1 },
      financas: { painel: 1, alunos: 1, ficha: 1, financeiro: 3, financas: 3, salarios: 3, calendario: 1, rel_financas: 1, rel_estatistico: 1 },
      director: { painel: 1, alunos: 1, ficha: 2, academico: 2, financeiro: 1, financas: 1, salarios: 1, calendario: 3, escalas: 3, organigrama: 3, rel_financas: 1, rel_academico: 1, rel_estatistico: 1 },
      professor: { painel: 1, ficha: 1, academico: 2, calendario: 1, escalas: 1 },
      personalizado: { painel: 1 },
    };
    return Object.assign(p, presets[role] || {});
  };

  /* ------------------------------------------------------------------
     6. Dados por omissão
     ------------------------------------------------------------------ */
  const CLASSES = ['Iniciação', '1ª Classe', '2ª Classe', '3ª Classe', '4ª Classe', '5ª Classe', '6ª Classe', '7ª Classe', '8ª Classe', '9ª Classe'];
  const DISC = {
    ini: ['Linguagem e Comunicação', 'Iniciação à Matemática', 'Conhecimento do Mundo', 'Expressão Plástica', 'Expressão Musical', 'Expressão Motora'],
    p14: ['Língua Portuguesa', 'Matemática', 'Estudo do Meio', 'Educação Manual e Plástica', 'Educação Musical', 'Educação Física'],
    p56: ['Língua Portuguesa', 'Matemática', 'Ciências da Natureza', 'História', 'Geografia', 'Educação Moral e Cívica', 'Educação Manual e Plástica', 'Educação Musical', 'Educação Física'],
    c79: ['Língua Portuguesa', 'Língua Estrangeira (Inglês)', 'Matemática', 'Física', 'Química', 'Biologia', 'Geografia', 'História', 'Educação Moral e Cívica', 'Educação Visual e Plástica', 'Educação Laboral', 'Educação Física'],
  };
  const discForIndex = (i) => (i === 0 ? DISC.ini : i <= 4 ? DISC.p14 : i <= 6 ? DISC.p56 : DISC.c79);
  const precoForIndex = (i) => (i === 0
    ? { inscricao: 5000, matricula: 8000, propina: 12000 }
    : i <= 6 ? { inscricao: 5000, matricula: 10000, propina: 15000 } : { inscricao: 6000, matricula: 12000, propina: 18000 });

  const anoLetivoAtual = () => {
    const d = new Date(); const y = d.getFullYear();
    return d.getMonth() >= 7 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
  };

  const feriadosPadrao = () => [
    ['01-01', 'Dia do Ano Novo'],
    ['02-04', 'Dia do Início da Luta Armada'],
    ['03-08', 'Dia Internacional da Mulher'],
    ['03-23', 'Dia da Libertação da África Austral'],
    ['04-04', 'Dia da Paz e da Reconciliação'],
    ['05-01', 'Dia Internacional do Trabalhador'],
    ['09-17', 'Dia do Fundador da Nação e do Herói Nacional'],
    ['11-02', 'Dia dos Finados'],
    ['11-11', 'Dia da Independência Nacional'],
    ['12-25', 'Dia de Natal e da Família'],
  ].map(([md, titulo]) => ({ id: uid(), titulo, data: `2000-${md}`, tipo: 'feriado', anual: true, descricao: '' }));

  const organigramaPadrao = () => {
    const n = (cargo, parentId = null, nome = '') => ({ id: uid(), cargo, nome, funcId: '', parentId });
    const dg = n('Direcção Geral');
    const dp = n('Direcção Pedagógica', dg.id);
    const da = n('Direcção Administrativa e Financeira', dg.id);
    return [
      dg, dp, da,
      n('Coordenação da Iniciação', dp.id), n('Coordenação do Ensino Primário', dp.id), n('Coordenação do I Ciclo', dp.id),
      n('Corpo Docente', dp.id),
      n('Secretaria', da.id), n('Tesouraria', da.id), n('Serviços Gerais', da.id),
    ];
  };

  const defaultSettings = () => {
    const precos = {}; const disciplinas = {};
    CLASSES.forEach((c, i) => { precos[c] = precoForIndex(i); disciplinas[c] = [...discForIndex(i)]; });
    return {
      nome: 'Colégio Semente Que Germina',
      slogan: 'Educar para fazer germinar',
      logo: '',
      corPrimaria: '#2e7d32',
      corSecundaria: '#f9a825',
      tema: 'auto',
      fonte: 'system',
      escalaFonte: 1,
      raio: 12,
      moeda: 'Kz',
      anoLetivo: anoLetivoAtual(),
      diaLimite: 10,
      mesesApos: 1,
      notaMinima: 10,
      notaMax: 20,
      notaMaxBase: 10,
      notaMinimaBase: 5,
      classesEscalaBase: CLASSES.slice(0, 7),
      multaPerc: 10,
      multaTipo: 'perc',
      multaFixo: 0,
      inssPerc: 3,
      saldoInicial: 0,
      classes: [...CLASSES],
      turmas: ['A', 'B', 'C'],
      turnos: ['Manhã', 'Tarde'],
      periodos: ['1º Trimestre', '2º Trimestre', '3º Trimestre'],
      categoriasFunc: ['Direcção', 'Docente', 'Administrativo', 'Auxiliar de Acção Educativa', 'Segurança', 'Limpeza'],
      categoriasDespesa: ['Material didáctico', 'Água e electricidade', 'Manutenção', 'Alimentação', 'Transporte', 'Comunicações', 'Outros'],
      metodosPag: ['Numerário', 'TPA', 'Transferência bancária', 'Multicaixa Express'],
      precos,
      disciplinas,
      camposExtra: [
        { id: 'contactoEmergencia', label: 'Contacto de emergência', tipo: 'tel', opcoes: [] },
        { id: 'transporte', label: 'Usa transporte escolar', tipo: 'select', opcoes: ['Sim', 'Não'] },
      ],
      fichaOcultos: [],
    };
  };

  const defaultDB = () => {
    const mkUser = (username, nome, role, pass) => {
      const salt = randHex(8);
      return { id: uid(), username, nome, role, salt, hash: hashPassword(pass, salt), ativo: true, perms: permsFor(role), criadoEm: today(), ultimoAcesso: '' };
    };
    const code = recoveryCode();
    const codigoSalt = randHex(8);
    return {
      version: 1,
      settings: defaultSettings(),
      security: { codigoSalt, codigoHash: hashPassword(code, codigoSalt), codigoPendente: code, pergunta: '', respostaSalt: '', respostaHash: '' },
      users: [
        mkUser('admin', 'Administrador', 'admin', 'Beumafilha1'),
        mkUser('secretaria', 'Secretaria', 'secretaria', 'Secretaria_2026'),
        mkUser('financas', 'Finanças', 'financas', 'Financas_2026'),
        mkUser('director', 'Director', 'director', 'Dorector_2026'),
        mkUser('professor', 'Professor', 'professor', 'Professor_2026'),
      ],
      alunos: [],
      pagamentos: [],
      notas: [],
      provas: [],
      funcionarios: [],
      salarios: [],
      despesas: [],
      eventos: feriadosPadrao(),
      escalas: [],
      organigrama: organigramaPadrao(),
      logs: [],
      seq: { aluno: 0, recibo: 0 },
    };
  };

  /* ------------------------------------------------------------------
     7. Persistência
     ------------------------------------------------------------------ */
  const ARRAYS = ['users', 'alunos', 'pagamentos', 'notas', 'provas', 'funcionarios', 'salarios', 'despesas', 'eventos', 'escalas', 'organigrama', 'logs'];

  /** Completa uma base de dados (antiga ou importada) com os campos em falta. */
  const migrate = (db) => {
    const d = defaultDB();
    const out = { ...d, ...db };
    out.settings = { ...d.settings, ...(db.settings || {}) };
    out.settings.precos = { ...d.settings.precos, ...(db.settings?.precos || {}) };
    out.settings.disciplinas = { ...(db.settings?.disciplinas || d.settings.disciplinas) };
    out.settings.classes.forEach((c) => {
      if (!Array.isArray(out.settings.disciplinas[c])) out.settings.disciplinas[c] = [];
      if (!out.settings.precos[c]) out.settings.precos[c] = { inscricao: 0, matricula: 0, propina: 0 };
    });
    ARRAYS.forEach((k) => { if (!Array.isArray(out[k])) out[k] = Array.isArray(d[k]) ? d[k] : []; });
    out.security = { ...d.security, ...(db.security || {}) };
    if (db.security && !db.security.codigoPendente) out.security.codigoPendente = '';
    out.seq = { ...d.seq, ...(db.seq || {}) };
    out.users.forEach((u) => {
      const base = permsFor(u.role);
      u.perms = { ...base, ...(u.perms || {}) };
      if (u.role === 'admin') MODULES.forEach((m) => { u.perms[m.id] = 3; });
    });
    if (!out.users.some((u) => u.role === 'admin')) out.users.unshift(d.users[0]);
    return out;
  };

  /** Valida minimamente a estrutura de um backup antes de o importar. */
  const validateBackup = (obj) => {
    if (!obj || typeof obj !== 'object') throw new Error('Ficheiro inválido.');
    if (!Array.isArray(obj.users) || !obj.users.length) throw new Error('O backup não contém utilizadores.');
    if (!obj.users.some((u) => u && u.role === 'admin' && u.hash && u.salt)) throw new Error('O backup não contém um administrador válido.');
    ARRAYS.forEach((k) => { if (obj[k] != null && !Array.isArray(obj[k])) throw new Error(`Secção "${k}" inválida no backup.`); });
    return true;
  };

  const save = () => {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(App.db));
      return true;
    } catch (e) {
      console.error(e);
      const msg = e?.name === 'QuotaExceededError'
        ? 'Espaço de armazenamento esgotado. Reduza fotos ou exporte um backup.'
        : 'Não foi possível guardar os dados.';
      App.ui?.toast(msg, 'error');
      return false;
    }
  };

  const load = () => {
    let db = null;
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) db = JSON.parse(raw);
    } catch (e) {
      console.error('Falha ao ler a base de dados', e);
    }
    if (!db || typeof db !== 'object' || !Array.isArray(db.users)) db = defaultDB();
    App.db = migrate(db);
    save();
    return App.db;
  };

  const replaceDB = (obj) => {
    validateBackup(obj);
    App.db = migrate(obj);
    return save();
  };

  const storageSize = () => {
    try { return new Blob([localStorage.getItem(DB_KEY) || '']).size; } catch { return 0; }
  };

  const log = (acao) => {
    if (!App.db) return;
    App.db.logs.push({ t: new Date().toISOString(), u: App.user?.username || 'sistema', a: clean(acao, 200) });
    if (App.db.logs.length > 1000) App.db.logs.splice(0, App.db.logs.length - 1000);
  };

  /* ------------------------------------------------------------------
     8. Sessão e permissões
     ------------------------------------------------------------------ */
  const getLock = () => {
    try { return JSON.parse(sessionStorage.getItem(LOCK_KEY)) || { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; }
  };
  const setLock = (o) => { try { sessionStorage.setItem(LOCK_KEY, JSON.stringify(o)); } catch { /* sem sessionStorage */ } };
  const checkLock = () => {
    const lock = getLock();
    if (lock.until > Date.now()) throw new Error(`Demasiadas tentativas falhadas. Aguarde ${Math.ceil((lock.until - Date.now()) / 1000)} segundos.`);
    return lock;
  };
  const failAttempt = () => {
    const lock = getLock();
    lock.n += 1;
    if (lock.n >= 5) { lock.until = Date.now() + 60000; lock.n = 0; }
    setLock(lock);
  };

  const login = (username, pass) => {
    checkLock();
    const name = clean(username, 40).toLowerCase();
    const u = App.db.users.find((x) => x.username.toLowerCase() === name);
    if (!u || !u.ativo || u.hash !== hashPassword(pass, u.salt)) {
      failAttempt();
      throw new Error('Utilizador ou senha inválidos.');
    }
    setLock({ n: 0, until: 0 });
    App.user = u;
    try { sessionStorage.setItem(SESSION_KEY, u.id); } catch { /* ignora */ }
    u.ultimoAcesso = new Date().toISOString();
    log('Início de sessão');
    save();
    return u;
  };

  const restoreSession = () => {
    let id = null;
    try { id = sessionStorage.getItem(SESSION_KEY); } catch { /* ignora */ }
    App.user = (id && App.db.users.find((x) => x.id === id && x.ativo)) || null;
    return App.user;
  };

  const logout = () => {
    log('Fim de sessão');
    save();
    try { sessionStorage.removeItem(SESSION_KEY); } catch { /* ignora */ }
    App.user = null;
  };

  /** Verifica se o utilizador actual tem pelo menos o nível pedido no módulo. */
  const can = (mod, lvl = 1) => {
    const u = App.user;
    if (!u) return false;
    if (u.role === 'admin') return true;
    return (Number(u.perms?.[mod]) || 0) >= lvl;
  };

  /** Lança erro se não houver permissão (usado em acções). */
  const require = (mod, lvl, msg = 'Não tem permissão para esta operação.') => {
    if (!can(mod, lvl)) throw new Error(msg);
  };

  /* ------------------------------------------------------------------
     9. Regras de negócio
     ------------------------------------------------------------------ */
  const CATEGORIAS = {
    inscricao: 'Inscrição',
    matricula: 'Matrícula',
    propina: 'Propina',
    multa: 'Multa',
    uniforme: 'Uniforme',
    material: 'Material escolar',
    outro: 'Outro',
  };

  const alunoById = (id) => App.db.alunos.find((a) => a.id === id) || null;
  const funcById = (id) => App.db.funcionarios.find((f) => f.id === id) || null;

  const nextCodigo = () => {
    App.db.seq.aluno += 1;
    return `CSQG-${new Date().getFullYear()}-${pad(App.db.seq.aluno, 4)}`;
  };
  const nextRecibo = () => {
    App.db.seq.recibo += 1;
    return `R${new Date().getFullYear()}-${pad(App.db.seq.recibo, 5)}`;
  };

  /** Data limite de um lançamento (propinas seguem a regra configurável). */
  const prazoPagamento = (p) => {
    if (p.categoria === 'propina' && /^\d{4}-\d{2}$/.test(p.ref || '')) {
      const [y, m] = p.ref.split('-').map(Number);
      const s = App.db.settings;
      return toISO(addMonthsClamp(y, m - 1, Number(s.mesesApos) || 0, Number(s.diaLimite) || 10));
    }
    return p.dataVenc || '';
  };

  /** Valor já pago (soma das parcelas; lançamentos antigos pagos contam pelo valor total). */
  const valorPago = (p) => (p.parcelas?.length ? sum(p.parcelas, (x) => x.valor) : (p.estado === 'pago' ? Number(p.valor) || 0 : 0));
  /** Valor que ainda falta pagar. */
  const restante = (p) => Math.max(0, round2((Number(p.valor) || 0) - valorPago(p)));

  /** Regista um pagamento (total ou parcial): os valores acumulam até quitar o lançamento. */
  const registarPagamento = (p, { valor, data, metodo, obs = '' }) => {
    const v = round2(valor);
    if (!(v > 0)) throw new Error('Indique um valor maior que zero.');
    if (v > restante(p) + 0.004) throw new Error(`O valor excede o que falta pagar (${fmtMoney(restante(p))}).`);
    if (!p.parcelas) p.parcelas = (p.estado === 'pago' && p.valor) ? [{ id: uid(), data: p.dataPag, valor: Number(p.valor), metodo: p.metodo || '', recibo: p.recibo || '', recebidoPor: p.recebidoPor || '' }] : [];
    const recibo = nextRecibo();
    p.parcelas.push({ id: uid(), data, valor: v, metodo, recibo, recebidoPor: App.user?.nome || '', obs: clean(obs, 200) });
    Object.assign(p, { recibo, metodo, dataPag: data, recebidoPor: App.user?.nome || '' });
    if (obs) p.obs = clean(obs, 200);
    const quitado = restante(p) <= 0.004;
    p.estado = quitado ? 'pago' : 'pendente';
    return { recibo, quitado, restante: restante(p) };
  };

  /** Todas as entradas (parcelas ou pagamentos únicos) num período. */
  const entradasPag = (de = '', ate = '') => {
    const inR = (d) => !!d && (!de || d >= de) && (!ate || d <= ate);
    const out = [];
    App.db.pagamentos.forEach((p) => {
      if (p.parcelas?.length) p.parcelas.forEach((x) => { if (inR(x.data)) out.push({ ...p, valor: x.valor, dataPag: x.data, metodo: x.metodo, recibo: x.recibo, recebidoPor: x.recebidoPor, parcial: true }); });
      else if (p.estado === 'pago' && inR(p.dataPag)) out.push(p);
    });
    return out;
  };

  const estadoPagamento = (p) => {
    if (p.estado === 'pago') return { k: 'pago', l: 'Pago', dias: 0 };
    const parc = valorPago(p) > 0 ? `Parcial ${fmtMoney(valorPago(p))} · ` : '';
    const prazo = prazoPagamento(p);
    const hoje = today();
    if (prazo && hoje > prazo) {
      const dias = daysBetween(prazo, hoje);
      return { k: 'atraso', l: `${parc}Em atraso (${dias} dia${dias === 1 ? '' : 's'})`, dias };
    }
    return { k: 'pendente', l: `${parc}Pendente`.replace(' · Pendente', ' · Pendente'), dias: 0 };
  };

  const alertasAtraso = () => App.db.pagamentos
    .filter((p) => !p.oculto && p.estado !== 'pago')
    .map((p) => ({ p, e: estadoPagamento(p), a: alunoById(p.alunoId) }))
    .filter((x) => x.e.k === 'atraso' && x.a)
    .sort((x, y) => y.e.dias - x.e.dias);

  const descricaoRegra = () => {
    const s = App.db.settings;
    const ex = toISO(addMonthsClamp(2026, 9, Number(s.mesesApos) || 0, Number(s.diaLimite) || 10));
    return `A propina de cada mês deve ser paga até ao dia ${s.diaLimite} ${Number(s.mesesApos) === 0 ? 'do próprio mês' : Number(s.mesesApos) === 1 ? 'do mês seguinte' : `de ${s.mesesApos} meses depois`}. Exemplo: Outubro → até ${fmtDate(ex)}.`;
  };

  /** Cria um lançamento financeiro para um aluno com o valor tabelado. */
  const lancar = (aluno, categoria, extra = {}) => {
    const preco = Number(App.db.settings.precos?.[aluno.classe]?.[categoria]) || 0;
    const p = {
      id: uid(),
      alunoId: aluno.id,
      categoria,
      ref: categoria === 'propina' ? currentMonth() : App.db.settings.anoLetivo,
      valor: preco,
      dataVenc: addDays(today(), 7),
      estado: 'pendente',
      dataPag: '',
      metodo: '',
      recibo: '',
      oculto: false,
      obs: '',
      criadoEm: today(),
      ...extra,
    };
    App.db.pagamentos.push(p);
    return p;
  };

  const financeiroAluno = (alunoId) => {
    const ps = App.db.pagamentos.filter((p) => p.alunoId === alunoId && !p.oculto);
    const pagos = ps.filter((p) => p.estado === 'pago');
    const pend = ps.filter((p) => p.estado !== 'pago');
    const atr = pend.filter((p) => estadoPagamento(p).k === 'atraso');
    return {
      pago: sum(ps, (p) => valorPago(p)),
      pendente: sum(pend, (p) => restante(p)),
      atraso: sum(atr, (p) => restante(p)),
      nAtraso: atr.length,
    };
  };

  /* Académico */
  const notasDe = (alunoId, ano = App.db.settings.anoLetivo) => App.db.notas.filter((n) => n.alunoId === alunoId && n.anoLetivo === ano);

  const mediaDisc = (alunoId, disc, ano = App.db.settings.anoLetivo, periodo = '') => {
    const ns = notasDe(alunoId, ano).filter((n) => n.disciplina === disc && Number.isFinite(n.valor) && (!periodo || n.periodo === periodo));
    return ns.length ? round2(ns.reduce((t, n) => t + n.valor, 0) / ns.length) : null;
  };

  /** Escala de notas por classe: Iniciação à 6ª classe usam 0–10 (configurável em Regras). */
  const escalaDe = (classe) => {
    const s = App.db.settings;
    const base = (s.classesEscalaBase ?? CLASSES.slice(0, 7)).includes(classe);
    return base
      ? { max: Number(s.notaMaxBase) || 10, min: Number(s.notaMinimaBase) || 5, base: true }
      : { max: Number(s.notaMax) || 20, min: Number(s.notaMinima) || 10, base: false };
  };

  const situacao = (media, classe) => {
    if (media == null) return { k: 'na', l: 'Sem notas' };
    return media >= escalaDe(classe).min ? { k: 'apto', l: 'Apto' } : { k: 'nao', l: 'Não apto' };
  };

  const resumoAluno = (aluno, ano = App.db.settings.anoLetivo, periodo = '') => {
    const s = App.db.settings;
    const discs = s.disciplinas[aluno.classe] || [];
    const notas = notasDe(aluno.id, ano);
    const linhas = discs.map((d) => {
      const porPer = {};
      s.periodos.forEach((p) => { porPer[p] = notas.find((x) => x.disciplina === d && x.periodo === p) || null; });
      const media = mediaDisc(aluno.id, d, ano, periodo);
      return { disciplina: d, porPer, media, sit: situacao(media, aluno.classe) };
    });
    const com = linhas.filter((l) => l.media != null);
    const mediaGeral = com.length ? round2(com.reduce((t, l) => t + l.media, 0) / com.length) : null;
    const negativas = com.filter((l) => l.sit.k === 'nao').length;
    return { linhas, mediaGeral, negativas, sit: situacao(mediaGeral, aluno.classe) };
  };

  /* Finanças */
  const movimentos = (de = '', ate = '') => {
    const inR = (d) => !!d && (!de || d >= de) && (!ate || d <= ate);
    const entradas = entradasPag(de, ate);
    const salarios = App.db.salarios.filter((x) => x.estado === 'pago' && inR(x.dataPag));
    const despesas = App.db.despesas.filter((d) => inR(d.data));
    const tE = sum(entradas, (p) => p.valor);
    const tS = sum(salarios, (x) => x.liquido);
    const tD = sum(despesas, (d) => d.valor);
    return { entradas, salarios, despesas, tE, tS, tD, saidas: round2(tS + tD), resultado: round2(tE - tS - tD) };
  };

  const saldoCaixa = () => round2((Number(App.db.settings.saldoInicial) || 0) + movimentos().resultado);

  const calcSalario = (x) => {
    const base = Number(x.base) || 0;
    const subs = Number(x.subsidios) || 0;
    const inss = round2(base * (Number(App.db.settings.inssPerc) || 0) / 100);
    const desc = Number(x.descontos) || 0;
    return { inss, liquido: round2(base + subs - inss - desc) };
  };

  /* Calendário: todos os itens (eventos, provas, aniversários) num intervalo */
  const eventosEntre = (de, ate, f = {}) => {
    const out = [];
    const show = (k) => f[k] !== false;
    const dIni = parseISO(de); const dFim = parseISO(ate);
    if (!dIni || !dFim) return out;
    const years = [];
    for (let y = dIni.getFullYear(); y <= dFim.getFullYear(); y++) years.push(y);
    const inR = (iso) => iso >= de && iso <= ate;
    const anual = (iso) => years.map((y) => `${y}-${String(iso).slice(5, 10)}`).filter((d) => isValidISO(d) && inR(d));

    App.db.eventos.forEach((e) => {
      const tipo = e.tipo || 'outro';
      if (!show(tipo === 'feriado' ? 'feriados' : 'outros')) return;
      const datas = e.anual ? anual(e.data) : (inR(e.data) ? [e.data] : []);
      datas.forEach((d) => out.push({ data: d, titulo: e.titulo, tipo, id: e.id, src: 'evento', desc: e.descricao || '' }));
    });
    if (show('provas')) {
      App.db.provas.forEach((p) => {
        if (inR(p.data)) out.push({ data: p.data, titulo: `Prova: ${p.disciplina} (${p.classe})`, tipo: 'prova', id: p.id, src: 'prova', desc: p.descricao || '' });
      });
    }
    if (show('anivFunc')) {
      App.db.funcionarios.filter((x) => x.ativo !== false && x.dataNasc).forEach((fu) => {
        anual(fu.dataNasc).forEach((d) => out.push({ data: d, titulo: `Aniversário: ${fu.nome}`, tipo: 'aniversario', src: 'func', desc: fu.categoria || '' }));
      });
    }
    if (show('anivAlunos')) {
      App.db.alunos.filter((a) => a.estado === 'Activo' && a.dataNasc).forEach((a) => {
        anual(a.dataNasc).forEach((d) => out.push({ data: d, titulo: `Aniversário (aluno): ${a.nome}`, tipo: 'aniversario-aluno', src: 'aluno', desc: a.classe }));
      });
    }
    return out.sort((a, b) => a.data.localeCompare(b.data) || a.titulo.localeCompare(b.titulo));
  };

  /* ------------------------------------------------------------------
     10. Exposição pública
     ------------------------------------------------------------------ */
  App.u = {
    esc, clean, safeImg, safeColor, uid, randHex, recoveryCode, pad, toISO, today, currentMonth, parseISO, isValidISO,
    addDays, daysBetween, ageFrom, fmtDate, fmtMonth, fmtDateTime, fmtMoney, fmtNum, round2, sum, normalize,
    MESES, DIAS_SEMANA, sha256, hashPassword, passwordProblem,
  };
  App.MODULES = MODULES;
  App.LEVELS = LEVELS;
  App.ROLES = ROLES;
  App.CATEGORIAS = CATEGORIAS;
  App.permsFor = permsFor;
  App.defaultSettings = defaultSettings;
  App.defaultDB = defaultDB;
  App.load = load;
  App.save = save;
  App.replaceDB = replaceDB;
  App.storageSize = storageSize;
  App.log = log;
  App.login = login;
  App.logout = logout;
  App.restoreSession = restoreSession;
  App.checkLock = checkLock;
  App.failAttempt = failAttempt;
  App.resetLock = () => setLock({ n: 0, until: 0 });
  App.can = can;
  App.require = require;
  App.biz = {
    alunoById, funcById, nextCodigo, nextRecibo, prazoPagamento, estadoPagamento, alertasAtraso, descricaoRegra,
    lancar, financeiroAluno, notasDe, mediaDisc, situacao, escalaDe, valorPago, restante, registarPagamento, entradasPag, resumoAluno, movimentos, saldoCaixa, calcSalario, eventosEntre,
  };
})();

