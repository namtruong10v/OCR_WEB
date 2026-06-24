'use strict';

// ---- DOM ----
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const thumbs = document.getElementById('thumbs');
const thumbsHead = document.getElementById('thumbsHead');
const thumbsCount = document.getElementById('thumbsCount');
const clearBtn = document.getElementById('clearBtn');
const runBtn = document.getElementById('runBtn');
const addBtn = document.getElementById('addBtn');
const copyAllBtn = document.getElementById('copyAllBtn');
const langSelect = document.getElementById('langSelect');
const progressWrap = document.getElementById('progressWrap');
const progressFill = document.getElementById('progressFill');
const progressLabel = document.getElementById('progressLabel');
const resultsBox = document.getElementById('results');

// Mỗi item: { id, file, url, name, text, fields }
let items = [];
let nextId = 1;
let busy = false;

// ---- Chọn / kéo thả file ----
dropzone.addEventListener('click', () => fileInput.click());
addBtn.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
});
fileInput.addEventListener('change', () => {
  addFiles(fileInput.files);
  fileInput.value = ''; // cho phép chọn lại cùng file
});

['dragenter', 'dragover'].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('dragover'); })
);
['dragleave', 'drop'].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('dragover'); })
);
dropzone.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));

function addFiles(fileList) {
  const imgs = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
  if (!imgs.length) {
    if (fileList.length) alert('Vui lòng chọn file ảnh (JPG, PNG...).');
    return;
  }
  for (const file of imgs) {
    items.push({ id: nextId++, file, url: URL.createObjectURL(file), name: file.name, text: null, fields: null });
  }
  renderThumbs();
  syncButtons();
}

function removeItem(id) {
  const idx = items.findIndex((it) => it.id === id);
  if (idx === -1) return;
  URL.revokeObjectURL(items[idx].url);
  items.splice(idx, 1);
  renderThumbs();
  renderResults();
  syncButtons();
}

clearBtn.addEventListener('click', () => {
  if (busy) return;
  items.forEach((it) => URL.revokeObjectURL(it.url));
  items = [];
  renderThumbs();
  resultsBox.innerHTML = '<p class="muted">Chưa có dữ liệu. Hãy tải ảnh và bấm "Đọc text".</p>';
  progressWrap.classList.add('hidden');
  syncButtons();
});

function syncButtons() {
  const has = items.length > 0;
  runBtn.disabled = !has || busy;
  addBtn.disabled = busy;
  clearBtn.disabled = busy;
  copyAllBtn.disabled = !items.some((it) => it.text);
  thumbsHead.classList.toggle('hidden', !has);
  thumbsCount.textContent = items.length + ' ảnh';
}

// ---- Render thumbnail ----
function renderThumbs() {
  thumbs.innerHTML = items
    .map(
      (it) => `
      <div class="thumb" title="${escapeHtml(it.name)}">
        <img src="${it.url}" alt="${escapeHtml(it.name)}" />
        <button class="thumb-x" data-id="${it.id}" ${busy ? 'disabled' : ''}>✕</button>
      </div>`
    )
    .join('');
  thumbs.querySelectorAll('.thumb-x').forEach((btn) =>
    btn.addEventListener('click', () => removeItem(Number(btn.dataset.id)))
  );
}

// ---- Chạy OCR cho tất cả ảnh ----
runBtn.addEventListener('click', async () => {
  if (!items.length || busy) return;
  busy = true;
  syncButtons();
  renderThumbs();
  progressWrap.classList.remove('hidden');

  const lang = langSelect.value;
  const worker = await Tesseract.createWorker(lang, 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        setProgress(m.progress, `Đang nhận dạng ảnh ${current}/${items.length}… ${Math.round(m.progress * 100)}%`);
      }
    },
  });

  let current = 0;
  try {
    for (const it of items) {
      current++;
      setProgress(0, `Đang nhận dạng ảnh ${current}/${items.length}…`);
      const { data } = await worker.recognize(it.file);
      it.text = (data.text || '').trim();
      it.fields = parseCccd(it.text);
      renderResults();
    }
    setProgress(1, `✓ Hoàn tất ${items.length} ảnh`);
  } catch (err) {
    console.error(err);
    setProgress(0, '✗ Lỗi: ' + err.message);
  } finally {
    await worker.terminate();
    busy = false;
    syncButtons();
    renderThumbs();
  }
});

function setProgress(p, label) {
  progressFill.style.width = Math.round((p || 0) * 100) + '%';
  progressLabel.textContent = label;
}

// ---- Render kết quả ----
function renderResults() {
  const done = items.filter((it) => it.text !== null);
  if (!done.length) {
    resultsBox.innerHTML = '<p class="muted">Chưa có dữ liệu. Hãy tải ảnh và bấm "Đọc text".</p>';
    return;
  }
  resultsBox.innerHTML = items
    .map((it, i) => {
      if (it.text === null) return '';
      return `
      <div class="result-item">
        <div class="result-item-head">
          <img class="result-thumb" src="${it.url}" alt="" />
          <span class="result-name">Ảnh ${i + 1} — ${escapeHtml(it.name)}</span>
        </div>
        ${renderFields(it.fields)}
        <div class="result-head sub">
          <h3>Toàn bộ text</h3>
          <button class="btn ghost small copy-one" data-id="${it.id}">📋 Chép</button>
        </div>
        <textarea class="output" readonly>${escapeHtml(it.text || '(Không nhận dạng được text)')}</textarea>
      </div>`;
    })
    .join('');

  resultsBox.querySelectorAll('.copy-one').forEach((btn) =>
    btn.addEventListener('click', () => {
      const it = items.find((x) => x.id === Number(btn.dataset.id));
      copyText(it?.text || '', btn);
    })
  );
}

copyAllBtn.addEventListener('click', () => {
  const all = items
    .filter((it) => it.text)
    .map((it, i) => `===== Ảnh ${i + 1} — ${it.name} =====\n${it.text}`)
    .join('\n\n');
  copyText(all, copyAllBtn);
});

async function copyText(text, btn) {
  const original = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  btn.textContent = '✓ Đã chép';
  setTimeout(() => (btn.textContent = original), 1500);
}

// ---- Bóc tách các trường trên CCCD ----
// Bỏ dấu tiếng Việt để so khớp nhãn cho "miễn nhiễm" với lỗi OCR dấu.
// Lưu ý: mỗi ký tự precomposed -> 1 ký tự nên độ dài giữ nguyên, cắt theo index vẫn đúng.
function deAccent(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

function firstDate(s) {
  const m = String(s).match(/\b\d{1,2}\s*[\/\-.]\s*\d{1,2}\s*[\/\-.]\s*\d{4}\b/);
  return m ? normalizeDate(m[0]) : '';
}

function parseCccd(text) {
  const result = {};
  const rawLines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const flat = text.replace(/\s+/g, ' ');

  // Tìm giá trị đứng sau một nhãn (so khớp không dấu). Nhãn CCCD là song ngữ
  // ("Họ và tên / Full name:") nên lấy theo nhãn XUẤT HIỆN CUỐI CÙNG trên dòng,
  // tránh nhặt nhầm phần tiếng Anh làm giá trị. Cùng dòng trống thì lấy dòng kế tiếp.
  function afterLabel(labels) {
    for (let i = 0; i < rawLines.length; i++) {
      const noAcc = deAccent(rawLines[i]).toLowerCase();
      let lastEnd = -1;
      for (const lbl of labels) {
        const idx = noAcc.lastIndexOf(lbl);
        if (idx !== -1) lastEnd = Math.max(lastEnd, idx + lbl.length);
      }
      if (lastEnd === -1) continue;
      const after = rawLines[i].slice(lastEnd).replace(/^[\s:.|\/\-–]+/, '').trim();
      if (after) return after;
      if (rawLines[i + 1]) return rawLines[i + 1].trim();
    }
    return '';
  }

  // Mọi nhãn (không dấu) — dùng làm ranh giới khi gom giá trị nhiều dòng.
  const ALL_LABELS = [
    'so/no', 'so / no', 'ho va ten', 'full name', 'ngay sinh', 'date of birth',
    'gioi tinh', 'sex', 'quoc tich', 'nationality', 'que quan', 'place of origin',
    'noi thuong tru', 'place of residence', 'noi cu tru', 'co gia tri den',
    'gia tri den', 'date of expiry', 'expiry',
  ];
  const isLabelLine = (line) => {
    const n = deAccent(line).toLowerCase();
    return ALL_LABELS.some((l) => n.includes(l));
  };

  // Giống afterLabel nhưng gom thêm các dòng tiếp theo (cho địa chỉ) đến khi gặp nhãn khác.
  function afterLabelMulti(labels, maxExtra = 3) {
    for (let i = 0; i < rawLines.length; i++) {
      const noAcc = deAccent(rawLines[i]).toLowerCase();
      let lastEnd = -1;
      for (const lbl of labels) {
        const idx = noAcc.lastIndexOf(lbl);
        if (idx !== -1) lastEnd = Math.max(lastEnd, idx + lbl.length);
      }
      if (lastEnd === -1) continue;
      const parts = [];
      const head = rawLines[i].slice(lastEnd).replace(/^[\s:.|\/\-–]+/, '').trim();
      if (head) parts.push(head);
      for (let j = i + 1, n = 0; j < rawLines.length && n < maxExtra; j++, n++) {
        if (isLabelLine(rawLines[j])) break;
        parts.push(rawLines[j].trim());
      }
      return parts.join(', ').replace(/\s*,\s*,+/g, ',').replace(/^,|,$/g, '').trim();
    }
    return '';
  }

  // Số CCCD: 12 chữ số (ưu tiên gần nhãn "so / no", nếu không lấy chuỗi 12 số đầu tiên)
  const idNear = afterLabel(['so/no', 'so / no', 'so:', 'no.', 'no:']);
  const idDigits = (idNear.match(/\d{12}/) || flat.match(/\b\d{12}\b/) || [])[0];
  if (idDigits) result['Số CCCD'] = idDigits;

  // Họ và tên
  let name = afterLabel(['ho va ten', 'full name', 'ho ten']);
  if (!name) {
    // dự phòng: dòng IN HOA nhiều chữ nhất (so sánh không dấu để chịu được lỗi OCR dấu)
    let best = '';
    for (const line of rawLines) {
      const clean = line.replace(/[^A-Za-zÀ-ỹĐđ\s]/g, '').trim();
      if (clean.length < 5) continue;
      if (/SOCIALIST|REPUBLIC|VIET ?NAM|CONG ?HOA|CMND|CCCD|IDENTITY|CARD|CAN ?CUOC|CONG ?DAN/i.test(deAccent(clean))) continue;
      const da = deAccent(clean);
      const isUpper = da === da.toUpperCase() && /[A-Z]/.test(da);
      if (isUpper && clean.split(/\s+/).length >= 2 && clean.length > best.length) best = clean;
    }
    name = best;
  }
  if (name) result['Họ và tên'] = name.replace(/\s+/g, ' ');

  // Ngày sinh
  result['Ngày sinh'] = firstDate(afterLabel(['ngay sinh', 'date of birth'])) ||
    firstDate(flat) || undefined;
  if (!result['Ngày sinh']) delete result['Ngày sinh'];

  // Giới tính
  const sexSrc = afterLabel(['gioi tinh', 'sex']) || flat;
  const sexM = deAccent(sexSrc).match(/\b(nam|nu)\b/i);
  if (sexM) result['Giới tính'] = /nu/i.test(sexM[1]) ? 'Nữ' : 'Nam';

  // Quốc tịch
  let nat = afterLabel(['quoc tich', 'nationality']);
  if (nat) nat = nat.split(/\s{2,}|\|/)[0].trim();
  if (!nat && /viet ?nam/i.test(deAccent(flat))) nat = 'Việt Nam';
  if (nat) result['Quốc tịch'] = /viet ?nam/i.test(deAccent(nat)) ? 'Việt Nam' : nat;

  // Quê quán (giá trị có thể nằm ở dòng dưới)
  const origin = afterLabelMulti(['que quan', 'place of origin'], 1);
  if (origin) result['Quê quán'] = origin;

  // Nơi thường trú (địa chỉ thường trải 2 dòng)
  const residence = afterLabelMulti(['noi thuong tru', 'place of residence', 'noi cu tru'], 2);
  if (residence) result['Nơi thường trú'] = residence;

  // Có giá trị đến
  const expSrc = afterLabel(['co gia tri den', 'gia tri den', 'date of expiry', 'expiry']);
  const exp = firstDate(expSrc);
  if (exp) result['Có giá trị đến'] = exp;
  else if (/khong thoi han|khong xac dinh thoi han/i.test(deAccent(flat))) result['Có giá trị đến'] = 'Không thời hạn';

  return result;
}

function normalizeDate(s) { return s.replace(/\s/g, '').replace(/[\-.]/g, '/'); }

const FIELD_ORDER = ['Số CCCD', 'Họ và tên', 'Ngày sinh', 'Giới tính', 'Quốc tịch', 'Quê quán', 'Nơi thường trú', 'Có giá trị đến'];

function renderFields(data) {
  data = data || {};
  const keys = FIELD_ORDER.filter((k) => k in data);
  if (!keys.length) {
    return '<p class="muted small-note">Không tự bóc tách được trường nào — xem text đầy đủ bên dưới.</p>';
  }
  return (
    '<div class="fields">' +
    FIELD_ORDER.map((k) => {
      const v = data[k];
      return `<div class="field-row"><span class="k">${k}</span><span class="v ${v ? '' : 'empty'}">${escapeHtml(v) || '—'}</span></div>`;
    }).join('') +
    '</div>'
  );
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}
