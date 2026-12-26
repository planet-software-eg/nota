/* نوته — a small receipt maker. Everything stays on the device. */
(function () {
  'use strict';

  var FONT = '"Cairo","Tajawal","Noto Sans Arabic","Segoe UI",Tahoma,system-ui,-apple-system,sans-serif';
  var KEY_NOTES = 'nota.notes.v1';
  var KEY_DRAFT = 'nota.draft.v1';
  var MAX_NOTES = 30;

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    item: $('f-item'), price: $('f-price'), date: $('f-date'), client: $('f-client'),
    vItem: $('vItem'), vPrice: $('vPrice'), vDateHead: $('vDateHead'),
    vClient: $('vClient'), rowClient: $('rowClient'),
    btnSave: $('btn-save'), btnPrint: $('btn-print'), btnStore: $('btn-store'),
    toast: $('toast'), list: $('savedList'), empty: $('savedEmpty'), count: $('savedCount')
  };

  var currentId = null;
  var toastTimer = null;

  /* ---------- dates & numbers ---------- */

  function todayISO() {
    var d = new Date();
    return [d.getFullYear(), pad2(d.getMonth() + 1), pad2(d.getDate())].join('-');
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function parseISO(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    var p = iso.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  var dateFmt;
  try {
    dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
  } catch (e) { dateFmt = null; }

  var dateShortFmt;
  try {
    dateShortFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) { dateShortFmt = null; }

  function formatDateShort(iso) {
    var d = parseISO(iso);
    if (!d) return '—';
    if (dateShortFmt) { try { return dateShortFmt.format(d); } catch (e) {} }
    return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
  }

  function formatDate(iso) {
    var d = parseISO(iso);
    if (!d) return '—';
    if (dateFmt) {
      try { return dateFmt.format(d); } catch (e) { /* fall through */ }
    }
    return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
  }

  var numFmt;
  try {
    numFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
  } catch (e) { numFmt = null; }

  function formatPrice(v) {
    var n = Number(v);
    if (!isFinite(n)) n = 0;
    if (numFmt) { try { return numFmt.format(n); } catch (e) { /* fall through */ } }
    return String(n);
  }

  function readNote() {
    return {
      id: currentId,
      item: (el.item.value || '').trim(),
      price: el.price.value === '' ? '' : el.price.value,
      date: el.date.value || todayISO(),
      client: (el.client.value || '').trim()
    };
  }

  function isBlank(note) { return !note.item && (note.price === '' || Number(note.price) === 0); }

  /* ---------- preview ---------- */

  function renderPreview() {
    var note = readNote();
    el.vItem.textContent = note.item || '—';
    el.vPrice.textContent = formatPrice(note.price === '' ? 0 : note.price);
    el.vDateHead.textContent = formatDate(note.date);
    if (note.client) {
      el.vClient.textContent = note.client;
      el.rowClient.hidden = false;
    } else {
      el.rowClient.hidden = true;
    }
    saveDraft(note);
  }

  var draftTimer = null;
  function saveDraft(note) {
    clearTimeout(draftTimer);
    var copy = { item: note.item, price: note.price, date: note.date, client: note.client };
    draftTimer = setTimeout(function () {
      try { localStorage.setItem(KEY_DRAFT, JSON.stringify(copy)); } catch (e) {}
    }, 150);
  }

  function loadDraft() {
    var raw = null;
    try { raw = localStorage.getItem(KEY_DRAFT); } catch (e) {}
    if (!raw) return;
    var d;
    try { d = JSON.parse(raw); } catch (e) { return; }
    if (!d || typeof d !== 'object') return;
    if (d.item) el.item.value = d.item;
    if (d.price !== undefined && d.price !== null && d.price !== '') el.price.value = d.price;
    if (d.client) el.client.value = d.client;
    if (d.date) el.date.value = d.date;
  }

  /* ---------- notes storage ---------- */

  function readNotes() {
    var raw = null;
    try { raw = localStorage.getItem(KEY_NOTES); } catch (e) {}
    if (!raw) return [];
    var arr;
    try { arr = JSON.parse(raw); } catch (e) { return []; }
    return Array.isArray(arr) ? arr : [];
  }

  function writeNotes(arr) {
    try { localStorage.setItem(KEY_NOTES, JSON.stringify(arr)); return true; }
    catch (e) { toast('مش قادر أحفظ على الجهاز'); return false; }
  }

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function storeCurrent(silent) {
    var note = readNote();
    if (isBlank(note)) { toast('اكتب الصنف والسعر الأول'); return false; }
    var notes = readNotes();
    var rec = {
      id: currentId || newId(),
      item: note.item,
      price: note.price === '' ? '0' : String(note.price),
      date: note.date,
      client: note.client,
      savedAt: new Date().toISOString()
    };
    var idx = -1;
    for (var i = 0; i < notes.length; i++) { if (notes[i].id === rec.id) { idx = i; break; } }
    if (idx >= 0) notes[idx] = rec; else notes.unshift(rec);
    notes = notes.slice(0, MAX_NOTES);
    if (!writeNotes(notes)) return false;
    currentId = rec.id;
    saveDraft(readNote());
    renderList();
    if (!silent) toast('اتحفظت في النوتات');
    return true;
  }

  function renderList() {
    var notes = readNotes();
    el.list.innerHTML = '';
    el.count.textContent = String(notes.length);
    el.empty.hidden = notes.length > 0;
    notes.forEach(function (n) {
      var li = document.createElement('li');
      li.className = 'saved-item';

      var open = document.createElement('button');
      open.type = 'button';
      open.className = 'open';
      var t = document.createElement('span');
      t.className = 's-item';
      t.textContent = n.item || 'بدون صنف';
      var m = document.createElement('span');
      m.className = 's-meta';
      m.textContent = formatDateShort(n.date) + (n.client ? ' · ' + n.client : '');
      open.appendChild(t);
      open.appendChild(m);
      open.addEventListener('click', function () { openNote(n); });

      var pr = document.createElement('span');
      pr.className = 's-price';
      pr.textContent = formatPrice(n.price) + ' ج.م';

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'del';
      del.setAttribute('aria-label', 'مسح النوته');
      del.textContent = '✕';
      del.addEventListener('click', function () { removeNote(n.id); });

      li.appendChild(open);
      li.appendChild(pr);
      li.appendChild(del);
      el.list.appendChild(li);
    });
  }

  function openNote(n) {
    currentId = n.id;
    el.item.value = n.item || '';
    el.price.value = (n.price === undefined || n.price === null) ? '' : n.price;
    el.client.value = n.client || '';
    el.date.value = n.date || todayISO();
    renderPreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast('فتحت النوته');
  }

  function removeNote(id) {
    if (!window.confirm('تمسح النوته دي؟')) return;
    var notes = readNotes().filter(function (n) { return n.id !== id; });
    writeNotes(notes);
    if (currentId === id) currentId = null;
    renderList();
    toast('اتمسحت');
  }

  function toast(msg) {
    el.toast.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.textContent = ''; }, 2600);
  }

  /* ---------- canvas receipt ---------- */

  function wrapText(ctx, text, maxW, maxLines) {
    var words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return ['—'];
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var t = cur ? cur + ' ' + words[i] : words[i];
      if (!cur || ctx.measureText(t).width <= maxW) cur = t;
      else { lines.push(cur); cur = words[i]; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last.replace(/\s+$/, '') + '…';
    }
    return lines;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function dashedLine(ctx, x1, y, x2) {
    ctx.save();
    ctx.strokeStyle = '#2b2b34';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.restore();
  }

  function renderNoteCanvas(note) {
    var W = 1000, PAD = 68, BAR = 12, R = 28;
    var cv = document.createElement('canvas');
    var ctx = cv.getContext('2d');
    ctx.direction = 'rtl';

    var itemText = note.item || '—';
    var dateText = formatDate(note.date);
    var priceText = formatPrice(note.price === '' ? 0 : note.price);

    ctx.font = '700 44px ' + FONT;
    var itemLines = wrapText(ctx, itemText, W - PAD * 2, 3);

    var h = BAR + PAD + 56 + 44 + 44 + 30 + itemLines.length * 58 + 28;
    if (note.client) h += 62;
    h += 30 + 132 + 34 + 30 + PAD;

    var DPR = 2;
    cv.width = W * DPR;
    cv.height = Math.round(h) * DPR;
    ctx.scale(DPR, DPR);
    ctx.direction = 'rtl';
    ctx.textBaseline = 'alphabetic';

    /* background */
    ctx.fillStyle = '#16161b';
    ctx.fillRect(0, 0, W, h);
    ctx.fillStyle = '#d81f2b';
    ctx.fillRect(0, 0, W, BAR);

    var y = BAR + PAD;

    /* title + date */
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff4d57';
    ctx.font = '800 46px ' + FONT;
    ctx.fillText('نوته', W - PAD, y + 46);
    y += 56;
    ctx.fillStyle = '#a0a0ac';
    ctx.font = '500 26px ' + FONT;
    ctx.fillText(dateText, W - PAD, y + 26);
    y += 44;

    dashedLine(ctx, PAD, y + 12, W - PAD);
    y += 44;

    /* item */
    ctx.textAlign = 'right';
    ctx.fillStyle = '#a0a0ac';
    ctx.font = '700 26px ' + FONT;
    ctx.fillText('الصنف', W - PAD, y + 26);
    y += 34;
    ctx.fillStyle = '#f4f4f6';
    ctx.font = '700 44px ' + FONT;
    for (var i = 0; i < itemLines.length; i++) {
      ctx.fillText(itemLines[i], W - PAD, y + 44);
      y += 58;
    }
    y += 28;

    /* client row */
    if (note.client) {
      ctx.fillStyle = '#a0a0ac';
      ctx.font = '700 26px ' + FONT;
      ctx.textAlign = 'right';
      ctx.fillText('العميل', W - PAD, y + 40);
      ctx.fillStyle = '#f4f4f6';
      ctx.font = '700 34px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(note.client, PAD, y + 40);
      y += 62;
    }

    y += 30;

    /* total band */
    roundRect(ctx, PAD, y, W - PAD * 2, 132, 22);
    ctx.fillStyle = '#1f1012';
    ctx.fill();
    ctx.strokeStyle = '#3a1a1e';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#a0a0ac';
    ctx.font = '700 28px ' + FONT;
    ctx.fillText('الإجمالي', W - PAD - 28, y + 66 + 10);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ff4d57';
    ctx.font = '800 62px ' + FONT;
    var curFont = '600 28px ' + FONT;
    ctx.font = curFont;
    var curW = ctx.measureText('ج.م').width;
    var priceMaxW = W - PAD * 2 - 56 - curW - 40;
    var shown = priceText;
    ctx.font = '800 62px ' + FONT;
    while (shown.length > 1 && ctx.measureText(shown).width > priceMaxW) shown = shown.slice(0, -1);
    var px = PAD + 28;
    ctx.fillText(shown, px, y + 66 + 22);
    var pW = ctx.measureText(shown).width;
    ctx.font = curFont;
    ctx.fillStyle = '#a0a0ac';
    ctx.fillText('ج.م', px + pW + 12, y + 66 + 22);

    y += 132 + 34;

    /* thanks */
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8a8a96';
    ctx.font = '500 24px ' + FONT;
    ctx.fillText('شكراً لتعاملك معانا', W / 2, y + 24);

    /* rounded corners on the exported image */
    ctx.globalCompositeOperation = 'destination-in';
    roundRect(ctx, 0, 0, W, h, R);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    return cv;
  }

  function fileName(note) {
    var d = note.date || todayISO();
    return 'nota-' + d + '.png';
  }

  function saveImage() {
    var note = readNote();
    if (isBlank(note)) { toast('اكتب الصنف والسعر الأول'); return; }
    var cv = renderNoteCanvas(note);
    var name = fileName(note);
    var done = function (blob) {
      if (!blob) { toast('مش قادر أعمل الصورة'); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      storeCurrent(true);
      toast('نزلت الصورة: ' + name);
    };
    if (cv.toBlob) cv.toBlob(done, 'image/png');
    else {
      var data = cv.toDataURL('image/png');
      var a2 = document.createElement('a');
      a2.href = data; a2.download = name;
      document.body.appendChild(a2); a2.click(); document.body.removeChild(a2);
      storeCurrent(true);
      toast('نزلت الصورة: ' + name);
    }
  }

  /* ---------- wire up ---------- */

  [el.item, el.price, el.date, el.client].forEach(function (input) {
    input.addEventListener('input', function () { currentId = null; renderPreview(); });
    input.addEventListener('change', function () { currentId = null; renderPreview(); });
  });

  el.btnSave.addEventListener('click', saveImage);
  el.btnPrint.addEventListener('click', function () {
    var note = readNote();
    if (isBlank(note)) { toast('اكتب الصنف والسعر الأول'); return; }
    storeCurrent(true);
    window.print();
  });
  el.btnStore.addEventListener('click', function () { storeCurrent(false); });

  el.date.value = todayISO();
  loadDraft();
  if (!el.date.value) el.date.value = todayISO();
  renderPreview();
  renderList();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
