/* ===== js/ui.js ===== */
/* ==========================================================================
   ui.js — Componentes de interface reutilizáveis
   Ícones, botões, campos de formulário, validação, tabelas, modais,
   notificações, imagens, exportação CSV e impressão.
   ========================================================================== */
(() => {
  'use strict';

  const App = window.App;
  const { esc, clean, safeImg } = App.u;

  /* ---------- Elementos simples ---------- */
  const icon = (n) => `<svg class="icon" aria-hidden="true" focusable="false"><use href="#i-${esc(n)}"></use></svg>`;

  const dataAttrs = (data = {}) => Object.entries(data)
    .filter(([k]) => /^[a-z][a-z0-9-]*$/.test(k))
    .map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');

  /**
   * Botão. o = { kind, icon, sm, iconOnly, data, disabled, submit }
   */
  const btn = (label, action, o = {}) => {
    const cls = ['btn', `btn--${o.kind || 'secondary'}`, o.sm ? 'btn--sm' : '', o.iconOnly ? 'btn--icon' : ''].join(' ').trim();
    const aria = o.iconOnly ? `aria-label="${esc(label)}" title="${esc(label)}"` : '';
    return `<button type="${o.submit ? 'submit' : 'button'}" class="${cls}" ${action ? `data-action="${esc(action)}"` : ''} ${dataAttrs(o.data)} ${o.disabled ? 'disabled' : ''} ${aria}>${o.icon ? icon(o.icon) : ''}${o.iconOnly ? '' : `<span>${esc(label)}</span>`}</button>`;
  };

  const pageHead = (title, sub = '', actions = '') => `
    <header class="page-head">
      <div>
        <h1 class="page-head__title" id="page-title" tabindex="-1">${esc(title)}</h1>
        ${sub ? `<p class="page-head__sub">${esc(sub)}</p>` : ''}
      </div>
      ${actions ? `<div class="page-head__actions">${actions}</div>` : ''}
    </header>`;

  const tabs = (items, active) => `
    <div class="tabs" role="tablist" aria-label="Secções">
      ${items.map((t) => `<button type="button" role="tab" class="tabs__tab" id="tab-${esc(t.id)}" aria-controls="tabpanel" aria-selected="${t.id === active}" tabindex="${t.id === active ? 0 : -1}" data-action="tab" data-tab="${esc(t.id)}">${t.icon ? icon(t.icon) : ''}<span>${esc(t.label)}</span></button>`).join('')}
    </div>`;

  const panel = (activeId, html) => `<section id="tabpanel" role="tabpanel" aria-labelledby="tab-${esc(activeId)}">${html}</section>`;

  const badge = (txt, kind = 'neutral') => `<span class="badge badge--${esc(kind)}">${esc(txt)}</span>`;

  const kpi = (label, value, o = {}) => `
    <article class="kpi kpi--${esc(o.kind || 'default')}">
      ${o.icon ? `<span class="kpi__icon">${icon(o.icon)}</span>` : ''}
      <div>
        <p class="kpi__label">${esc(label)}</p>
        <p class="kpi__value">${esc(value)}</p>
        ${o.sub ? `<p class="kpi__sub">${esc(o.sub)}</p>` : ''}
      </div>
    </article>`;

  /** Gráfico de barras horizontal acessível baseado em <progress>. */
  const bars = (items, fmt = (v) => String(v)) => {
    if (!items.length) return '<p class="empty">Sem dados.</p>';
    const max = Math.max(1, ...items.map((i) => Number(i.value) || 0));
    return `<ul class="bars">${items.map((i) => `
      <li class="bars__row">
        <span class="bars__label" title="${esc(i.label)}">${esc(i.label)}</span>
        <progress class="bars__bar" max="${max}" value="${Math.max(0, Number(i.value) || 0)}" aria-label="${esc(i.label)}: ${esc(fmt(i.value))}"></progress>
        <span class="bars__val">${esc(fmt(i.value))}</span>
      </li>`).join('')}</ul>`;
  };

  const dl = (pairs) => `<dl class="dl">${pairs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v === '' || v == null ? '—' : v)}</dd></div>`).join('')}</dl>`;

  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';

  const avatar = (foto, nome, cls = '') => (safeImg(foto)
    ? `<img class="avatar ${esc(cls)}" src="${esc(foto)}" alt="Fotografia de ${esc(nome)}">`
    : `<span class="avatar avatar--txt ${esc(cls)}" aria-hidden="true">${esc(initials(nome))}</span>`);

  /**
   * Tabela responsiva (transforma-se em cartões no telemóvel).
   * cols: [{ label, key | get(r) | html(r) (já escapado), cls }]
   */
  const table = ({ cols, rows, empty = 'Sem registos.', caption = '', cards = true }) => {
    if (!rows.length) return `<p class="empty">${esc(empty)}</p>`;
    return `
      <div class="table-wrap" role="region" aria-label="${esc(caption || 'Tabela')}" tabindex="0">
        <table class="table ${cards ? 'table--cards' : ''}">
          ${caption ? `<caption class="sr-only">${esc(caption)}</caption>` : ''}
          <thead><tr>${cols.map((c) => `<th scope="col" class="${esc(c.cls || '')}">${esc(c.label)}</th>`).join('')}</tr></thead>
          <tbody>${rows.map((r) => `<tr>${cols.map((c) => {
            const content = c.html ? c.html(r) : esc(c.get ? c.get(r) : r[c.key]);
            return `<td class="${esc(c.cls || '')}" data-label="${esc(c.label)}">${content === '' ? '—' : content}</td>`;
          }).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>`;
  };

  /* ---------- Formulários ---------- */
  let fieldSeq = 0;

  /**
   * Gera um campo acessível.
   * f = { name, label, type, value, required, options, min, max, step, pattern, title,
   *       hint, full, maxlength, placeholder, autocomplete, list, rows, disabled, readonly, change, input }
   */
  const field = (f) => {
    fieldSeq += 1;
    const id = `f${fieldSeq}-${String(f.name).replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const req = f.required ? 'required aria-required="true"' : '';
    const hooks = `${f.change ? `data-change="${esc(f.change)}"` : ''} ${f.input ? `data-input="${esc(f.input)}"` : ''}`;
    const state = `${f.disabled ? 'disabled' : ''} ${f.readonly ? 'readonly' : ''}`;
    const fullCls = f.full ? 'field--full' : '';

    if (f.type === 'checkbox') {
      return `<div class="field field--check ${fullCls}"><input type="checkbox" id="${id}" name="${esc(f.name)}" ${f.value ? 'checked' : ''} ${state} ${hooks}><label for="${id}">${esc(f.label)}</label></div>`;
    }

    const describedBy = `${id}-err${f.hint ? ` ${id}-hint` : ''}`;
    const common = `id="${id}" name="${esc(f.name)}" ${req} ${state} ${hooks} aria-describedby="${describedBy}"`;
    let input;
    switch (f.type) {
      case 'select': {
        const opts = (f.options || []).map((o) => {
          const v = typeof o === 'object' ? o.v : o;
          const l = typeof o === 'object' ? o.l : o;
          return `<option value="${esc(v)}" ${String(v) === String(f.value ?? '') ? 'selected' : ''}>${esc(l)}</option>`;
        }).join('');
        const ph = f.placeholder === false ? '' : `<option value="">${esc(f.placeholder || '— Seleccione —')}</option>`;
        input = `<select ${common}>${ph}${opts}</select>`;
        break;
      }
      case 'textarea':
        input = `<textarea ${common} rows="${Number(f.rows) || 3}" maxlength="${Number(f.maxlength) || 2000}" ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}>${esc(f.value ?? '')}</textarea>`;
        break;
      case 'file':
        input = `<input type="file" ${common} accept="${esc(f.accept || 'image/png,image/jpeg,image/webp')}">`;
        break;
      default: {
        const attrs = [
          f.min != null ? `min="${esc(f.min)}"` : '',
          f.max != null ? `max="${esc(f.max)}"` : '',
          f.step ? `step="${esc(f.step)}"` : '',
          f.type === 'number' || f.type === 'date' || f.type === 'month' || f.type === 'color' ? '' : `maxlength="${Number(f.maxlength) || 200}"`,
          f.minlength ? `minlength="${Number(f.minlength)}"` : '',
          f.pattern ? `pattern="${esc(f.pattern)}"` : '',
          f.title ? `title="${esc(f.title)}"` : '',
          f.placeholder ? `placeholder="${esc(f.placeholder)}"` : '',
          f.autocomplete ? `autocomplete="${esc(f.autocomplete)}"` : '',
          f.list ? `list="${esc(f.list)}"` : '',
          f.type === 'number' ? 'inputmode="decimal"' : '',
        ].join(' ');
        input = `<input type="${esc(f.type || 'text')}" ${common} value="${esc(f.value ?? '')}" ${attrs}>`;
      }
    }
    return `
      <div class="field ${fullCls}">
        <label for="${id}">${esc(f.label)}${f.required ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>
        ${input}
        ${f.hint ? `<small class="field__hint" id="${id}-hint">${esc(f.hint)}</small>` : ''}
        <small class="field__err" id="${id}-err" aria-live="polite"></small>
      </div>`;
  };

  const fields = (arr, cls = '') => `<div class="form-grid ${esc(cls)}">${arr.filter(Boolean).map(field).join('')}</div>`;

  const formActions = (label = 'Guardar', extra = '') => `
    <div class="form-actions">
      ${extra}
      <button type="button" class="btn btn--ghost" data-close>Cancelar</button>
      <button type="submit" class="btn btn--primary">${icon('check')}<span>${esc(label)}</span></button>
    </div>`;

  /** Mostra um erro num campo específico do formulário. */
  const fieldError = (form, name, msg) => {
    const el = form.querySelector(`[name="${CSS.escape(name)}"]`);
    if (!el) { toast(msg, 'error'); return; }
    el.setAttribute('aria-invalid', 'true');
    const err = form.querySelector(`#${CSS.escape(el.id)}-err`);
    if (err) err.textContent = msg;
    el.focus();
    toast(msg, 'error');
  };

  /** Validação rigorosa (obrigatório, email, números, padrões, datas, tamanho). */
  const validate = (form) => {
    let first = null;
    form.querySelectorAll('input, select, textarea').forEach((el) => {
      if (el.type === 'file' || el.type === 'checkbox' || el.type === 'hidden' || el.disabled || !el.id) return;
      const err = form.querySelector(`#${CSS.escape(el.id)}-err`);
      const v = String(el.value || '').trim();
      let msg = '';
      if (el.required && !v) msg = 'Campo obrigatório.';
      else if (v) {
        if (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) msg = 'Email inválido.';
        else if (el.type === 'number') {
          const n = Number(v);
          if (!Number.isFinite(n)) msg = 'Valor numérico inválido.';
          else if (el.min !== '' && n < Number(el.min)) msg = `Valor mínimo: ${el.min}.`;
          else if (el.max !== '' && n > Number(el.max)) msg = `Valor máximo: ${el.max}.`;
        } else if (el.type === 'date' && !App.u.isValidISO(v)) msg = 'Data inválida.';
        else if (el.type === 'month' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) msg = 'Mês inválido (AAAA-MM).';
        else if (el.pattern) {
          try { if (!new RegExp(`^(?:${el.pattern})$`).test(v)) msg = el.title || 'Formato inválido.'; } catch { /* padrão inválido ignorado */ }
        }
        if (!msg && el.minLength > 0 && v.length < el.minLength) msg = `Mínimo de ${el.minLength} caracteres.`;
      }
      el.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (err) err.textContent = msg;
      if (msg && !first) first = el;
    });
    if (first) { first.focus(); toast('Verifique os campos assinalados.', 'error'); }
    return !first;
  };

  /** Lê e sanitiza os valores de um formulário. */
  const readForm = (form) => {
    const o = {};
    form.querySelectorAll('input[name], select[name], textarea[name]').forEach((el) => {
      if (el.type === 'file') return;
      if (el.type === 'checkbox') { o[el.name] = el.checked; return; }
      if (el.type === 'number') { o[el.name] = el.value === '' ? null : Number(el.value); return; }
      if (el.type === 'password') { o[el.name] = String(el.value || '').slice(0, 100); return; }
      o[el.name] = clean(el.value, el.tagName === 'TEXTAREA' ? 4000 : 300);
    });
    return o;
  };

  /* ---------- Notificações ---------- */
  const toast = (msg, type = 'info', ms = 3800) => {
    const host = document.getElementById('toasts');
    if (!host) return;
    const el = document.createElement('div');
    el.className = `toast toast--${type}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = String(msg);
    host.append(el);
    // no máximo 3 notificações visíveis em simultâneo
    while (host.children.length > 3) host.firstElementChild.remove();
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 300);
    }, ms);
  };

  const announce = (msg) => {
    const el = document.getElementById('sr-announcer');
    if (!el) return;
    el.textContent = '';
    setTimeout(() => { el.textContent = msg; }, 50);
  };

  /* ---------- Modal ---------- */
  let lastFocus = null;
  const modalEl = () => document.getElementById('modal');

  const openModal = ({ title, html, wide = false }) => {
    const m = modalEl();
    if (!m.open) lastFocus = document.activeElement;
    m.querySelector('#modal-title').textContent = title;
    m.querySelector('#modal-body').innerHTML = html;
    m.classList.toggle('modal--wide', !!wide);
    if (!m.open) {
      if (typeof m.showModal === 'function') m.showModal(); else m.setAttribute('open', '');
    }
    const first = m.querySelector('#modal-body input:not([type="hidden"]):not([disabled]):not(.sr-only), #modal-body select:not([disabled]), #modal-body textarea');
    (first || m.querySelector('[data-close]'))?.focus();
  };

  const closeModal = () => {
    const m = modalEl();
    if (m.open) { if (typeof m.close === 'function') m.close(); else m.removeAttribute('open'); }
  };

  const initModal = () => {
    const m = modalEl();
    m.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) closeModal();
      else if (e.target === m) closeModal(); // clique fora da caixa
    });
    m.addEventListener('close', () => {
      m.querySelector('#modal-body').innerHTML = '';
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
    });
  };

  /** Confirmação assíncrona: await ui.confirm('…') → true/false */
  const confirm = (msg, { title = 'Confirmar', ok = 'Confirmar', danger = false } = {}) => new Promise((resolve) => {
    const d = document.getElementById('confirm');
    const okBtn = d.querySelector('#confirm-ok');
    const cancelBtn = d.querySelector('#confirm-cancel');
    d.querySelector('#confirm-title').textContent = title;
    d.querySelector('#confirm-msg').textContent = msg;
    okBtn.textContent = ok;
    okBtn.className = `btn ${danger ? 'btn--danger' : 'btn--primary'}`;
    let settled = false;
    const finish = (v) => {
      if (settled) return;
      settled = true;
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      d.removeEventListener('close', onClose);
      if (d.open) d.close();
      resolve(v);
    };
    const onOk = () => finish(true);
    const onCancel = () => finish(false);
    const onClose = () => finish(false);
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    d.addEventListener('close', onClose);
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    cancelBtn.focus();
  });

  /* ---------- Imagens ---------- */
  const imageToDataURL = (file, max = 320, mime = 'image/jpeg', quality = 0.82) => new Promise((resolve, reject) => {
    if (!file) { reject(new Error('Nenhum ficheiro seleccionado.')); return; }
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) { reject(new Error('Formato não suportado. Use PNG, JPG ou WEBP.')); return; }
    if (file.size > 8 * 1024 * 1024) { reject(new Error('Imagem demasiado grande (máximo 8 MB).')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const r = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * r));
        c.height = Math.max(1, Math.round(img.height * r));
        const ctx = c.getContext('2d');
        if (mime === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL(mime, quality));
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível ler a imagem.')); };
    img.src = url;
  });

  /* ---------- Exportação e impressão ---------- */
  const download = (name, content, type = 'text/plain;charset=utf-8') => {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  };

  /** Gera CSV (separador ;) protegido contra injecção de fórmulas. */
  const csv = (rows) => `﻿${rows.map((r) => r.map((c) => {
    let s = typeof c === 'number' ? String(c).replace('.', ',') : String(c ?? '');
    if (typeof c === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(';')).join('\r\n')}`;

  const exportCSV = (name, rows) => {
    download(`${name}-${App.u.today()}.csv`, csv(rows), 'text/csv;charset=utf-8');
    toast('Ficheiro CSV exportado.', 'success');
  };

  const printHTML = (title, html) => {
    const area = document.getElementById('print-area');
    const s = App.db.settings;
    const logo = safeImg(s.logo);
    area.innerHTML = `
      <header class="print-head">
        ${logo ? `<img src="${esc(logo)}" alt="" class="print-logo">` : ''}
        <div>
          <h1>${esc(s.nome)}</h1>
          <p>${esc(title)}</p>
          <p class="print-date">Emitido em ${esc(App.u.fmtDate(App.u.today()))} por ${esc(App.user?.nome || '')}</p>
        </div>
      </header>${html}`;
    document.body.classList.add('is-printing');
    const done = () => {
      document.body.classList.remove('is-printing');
      area.innerHTML = '';
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 50);
  };

  /* ---------- Utilidades diversas ---------- */
  const debounce = (fn, ms = 250) => {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  };

  const alunoOptions = (list = App.db.alunos) => [...list]
    .sort((a, b) => a.nome.localeCompare(b.nome))
    .map((a) => ({ v: a.id, l: `${a.nome} — ${a.classe}${a.turma ? ` ${a.turma}` : ''}` }));

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copiado para a área de transferência.', 'success');
    } catch {
      toast('Não foi possível copiar. Seleccione e copie manualmente.', 'warning');
    }
  };

  App.ui = {
    icon, btn, pageHead, tabs, panel, badge, kpi, bars, dl, avatar, initials, table,
    field, fields, formActions, fieldError, validate, readForm,
    toast, announce, openModal, closeModal, initModal, confirm,
    imageToDataURL, download, csv, exportCSV, printHTML, debounce, alunoOptions, copyText,
  };
})();

