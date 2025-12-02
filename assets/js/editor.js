const STORAGE_KEY = 'campaign-panels';
const COOKIE_KEY = 'campaign-panels';

const state = {
  panels: [],
  selectedId: null,
  exportMode: 'inline',
  previewEnabled: true,
  analytics: { provider: 'none', id: '' },
  baseAssets: { styles: '', player: '' }
};

const textEncoder = new TextEncoder();

document.addEventListener('DOMContentLoaded', async () => {
  await preloadBaseAssets();
  hydrateFromStorage();
  bindSidebarActions();
  bindExportActions();
  bindPreviewActions();
  renderPanelList();
  renderPanelEditor();
  renderPreview();
});

async function preloadBaseAssets() {
  const [styles, player] = await Promise.all([
    fetch('assets/css/styles.css').then((res) => res.text()),
    fetch('assets/js/app.js').then((res) => res.text())
  ]);
  state.baseAssets.styles = styles;
  state.baseAssets.player = player;
}

function bindSidebarActions() {
  document.querySelectorAll('[data-add]').forEach((button) => {
    button.addEventListener('click', () => {
      const type = button.dataset.add;
      const panel = createPanelTemplate(type);
      state.panels.push(panel);
      state.selectedId = panel.id;
      renderPanelList();
      renderPanelEditor();
      persistState();
      renderPreview();
    });
  });
}

function createPanelTemplate(type) {
  const suffix = Date.now().toString(36).slice(-4);
  if (type === 'question') {
    return {
      id: `question-${suffix}`,
      type: 'question',
      background: { color: '#f4f4f4' },
      blocks: [{ type: 'text', size: 'medium', text: 'Ask something intriguing.' }],
      question: {
        prompt: 'Pick a path',
        options: [
          { label: 'Option A', next: '' },
          { label: 'Option B', next: '' }
        ]
      },
      autoplay: false
    };
  }
  if (type === 'final') {
    return {
      id: `final-${suffix}`,
      type: 'final',
      autoplay: false,
      background: { color: '#ffffff' },
      blocks: [
        { type: 'text', size: 'big', text: 'Final reveal headline.' },
        { type: 'text', size: 'small', text: 'Invite people to stay in touch.' }
      ],
      logo: '',
      buttonLabel: 'Hungry for more?',
      formNote: 'Subscribe to the drip.'
    };
  }
  return {
    id: `panel-${suffix}`,
    type: 'story',
    background: { color: '#ffffff' },
    blocks: [{ type: 'text', size: 'big', text: 'New panel headline.' }]
  };
}

function renderPanelList() {
  const list = document.getElementById('panel-list');
  list.innerHTML = '';
  state.panels.forEach((panel, index) => {
    const card = document.createElement('div');
    card.className = `panel-card${panel.id === state.selectedId ? ' active' : ''}`;
    card.innerHTML = `<strong>${panel.id}</strong><br/><small>${panel.type || 'story'} - #${index + 1}</small>`;
    card.addEventListener('click', () => {
      state.selectedId = panel.id;
      renderPanelList();
      renderPanelEditor();
      renderPreview();
    });
    list.appendChild(card);
  });
}

function getSelectedPanel() {
  return state.panels.find((panel) => panel.id === state.selectedId);
}

function renderPanelEditor() {
  const container = document.getElementById('panel-editor');
  const panel = getSelectedPanel();
  container.innerHTML = '';
  if (!panel) {
    container.innerHTML = '<p class="muted">Start by adding a panel on the left.</p>';
    return;
  }

  const heading = document.createElement('div');
  heading.className = 'editor-header';
  heading.innerHTML = `<div><p class="eyebrow">Panel</p><h2>${panel.id}</h2></div>`;
  container.appendChild(heading);

  const form = document.createElement('form');
  form.addEventListener('submit', (event) => event.preventDefault());

  const idRow = document.createElement('div');
  idRow.className = 'field-row';
  idRow.appendChild(createTextField('Panel ID', panel.id, (value) => {
    panel.id = value.trim() || panel.id;
    state.selectedId = panel.id;
    renderPanelList();
    persistState();
    renderPreview();
  }));
  idRow.appendChild(createSelectField('Panel type', panel.type || 'story', ['story', 'question', 'final'], (value) => {
    panel.type = value;
    if (value === 'question') {
      panel.autoplay = false;
      panel.question = panel.question || { prompt: 'Ask your audience.', options: [ { label: 'Path A', next: '' }, { label: 'Path B', next: '' } ] };
    }
    if (value === 'final') {
      panel.autoplay = false;
    }
    persistState();
    renderPanelEditor();
    renderPreview();
  }));
  form.appendChild(idRow);

  form.appendChild(createNextSelect('Next panel', panel.next || '', (value) => {
    panel.next = value;
    persistState();
  }, { placeholder: 'Follow list order' }));

  const metaRow = document.createElement('div');
  metaRow.className = 'field-row';
  metaRow.appendChild(createColorField('Text color', panel.textColor || '', (value) => {
    panel.textColor = value;
    persistState();
    renderPreview();
  }));
  metaRow.appendChild(createTimerField(panel));
  form.appendChild(metaRow);

  form.appendChild(createCheckboxField('Autoplay panel', panel.autoplay !== false, (checked) => {
    panel.autoplay = checked;
    persistState();
  }));

  const bgRow = document.createElement('div');
  bgRow.className = 'field-row';
  bgRow.appendChild(createColorField('Background color', panel.background?.color || '', (value) => {
    panel.background = panel.background || {};
    panel.background.color = value;
    persistState();
    renderPreview();
  }));
  bgRow.appendChild(createFileField('Background image', panel.background?.image, (dataUrl, fileName) => {
    panel.background = panel.background || {};
    panel.background.image = dataUrl;
    panel.background.imageName = fileName;
    persistState();
    renderPreview();
  }));
  form.appendChild(bgRow);

  form.appendChild(createTextField('Background credit', panel.credit || '', (value) => {
    panel.credit = value;
    persistState();
  }));

  form.appendChild(renderBlocksSection(panel));

  if (panel.type === 'question') {
    form.appendChild(renderQuestionSection(panel));
  }

  if (panel.type === 'final') {
    form.appendChild(renderFinalSection(panel));
  }

  form.appendChild(renderAnalyticsSection());

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.textContent = 'Delete this panel';
  removeButton.className = 'pill';
  removeButton.addEventListener('click', () => {
    if (!confirm('Remove this panel?')) return;
    state.panels = state.panels.filter((p) => p.id !== panel.id);
    state.selectedId = state.panels[0]?.id || null;
    renderPanelList();
    renderPanelEditor();
    persistState();
    renderPreview();
  });
  form.appendChild(removeButton);

  container.appendChild(form);
}

function createTextField(label, value, onChange, options = {}) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field-group';
  const labelEl = document.createElement('label');
  labelEl.textContent = label;
  const input = document.createElement(options.multiline ? 'textarea' : 'input');
  input.value = value || '';
  Object.entries(options).forEach(([key, val]) => {
    if (key === 'multiline') return;
    input.setAttribute(key, val);
  });
  input.addEventListener('input', (event) => onChange(event.target.value));
  wrapper.appendChild(labelEl);
  wrapper.appendChild(input);
  return wrapper;
}

function createSelectField(label, value, options, onChange) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field-group';
  const labelEl = document.createElement('label');
  labelEl.textContent = label;
  const select = document.createElement('select');
  options.forEach((option) => {
    const opt = document.createElement('option');
    opt.value = option;
    opt.textContent = option;
    if (option === value) opt.selected = true;
    select.appendChild(opt);
  });
  select.addEventListener('change', (event) => onChange(event.target.value));
  wrapper.appendChild(labelEl);
  wrapper.appendChild(select);
  return wrapper;
}

function createNextSelect(label, value, onChange, options = {}) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field-group';
  const labelEl = document.createElement('label');
  labelEl.textContent = label;
  const select = document.createElement('select');
  const addOption = (val, text) => {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = text;
    if (val === value) opt.selected = true;
    select.appendChild(opt);
  };
  addOption('', options.placeholder || 'Follow list order');
  state.panels.forEach((panel) => addOption(panel.id, panel.id));
  select.addEventListener('change', (event) => onChange(event.target.value));
  wrapper.appendChild(labelEl);
  wrapper.appendChild(select);
  return wrapper;
}

function createCheckboxField(label, checked, onChange) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field-group checkbox';
  const labelEl = document.createElement('label');
  labelEl.textContent = label;
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', (event) => onChange(event.target.checked));
  wrapper.appendChild(labelEl);
  wrapper.appendChild(input);
  return wrapper;
}

function createColorField(label, value, onChange) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field-group compact';
  const labelEl = document.createElement('label');
  labelEl.textContent = label;
  const row = document.createElement('div');
  row.className = 'inline-inputs';
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.value = value || '#ffffff';
  picker.addEventListener('input', (event) => onChange(event.target.value));
  const text = document.createElement('input');
  text.type = 'text';
  text.value = value || '';
  text.placeholder = '#050505 or CSS color';
  text.addEventListener('input', (event) => onChange(event.target.value));
  row.appendChild(picker);
  row.appendChild(text);
  wrapper.appendChild(labelEl);
  wrapper.appendChild(row);
  return wrapper;
}

function createTimerField(panel) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field-group compact';
  const label = document.createElement('label');
  label.textContent = 'Timer override (seconds)';
  const row = document.createElement('div');
  row.className = 'inline-inputs';
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '60';
  slider.step = '1';
  slider.value = panel.timerSeconds || 0;
  const number = document.createElement('input');
  number.type = 'number';
  number.min = '0';
  number.step = '1';
  number.value = panel.timerSeconds || '';
  const sync = (val) => {
    const parsed = Number(val);
    panel.timerSeconds = Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
    slider.value = panel.timerSeconds || 0;
    number.value = panel.timerSeconds || '';
    persistState();
  };
  slider.addEventListener('input', (event) => sync(event.target.value));
  number.addEventListener('input', (event) => sync(event.target.value));
  row.appendChild(slider);
  row.appendChild(number);
  wrapper.appendChild(label);
  wrapper.appendChild(row);
  return wrapper;
}

function createFileField(label, currentValue, onUpload) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field-group';
  const labelEl = document.createElement('label');
  labelEl.textContent = label;
  const hint = document.createElement('small');
  hint.textContent = currentValue ? 'Custom asset attached.' : 'Upload to replace image.';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataURL(file);
    onUpload(dataUrl, file.name);
    renderPanelEditor();
  });
  wrapper.appendChild(labelEl);
  wrapper.appendChild(hint);
  wrapper.appendChild(input);
  return wrapper;
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

function renderBlocksSection(panel) {
  panel.blocks = panel.blocks || [];
  const section = document.createElement('div');
  section.className = 'field-group';
  const label = document.createElement('label');
  label.textContent = 'Content blocks';
  section.appendChild(label);

  panel.blocks.forEach((block, index) => {
    section.appendChild(renderBlockEditor(panel, block, index));
  });

  const buttonRow = document.createElement('div');
  buttonRow.className = 'button-row';
  ['text', 'media', 'chart'].forEach((type) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill';
    btn.textContent = `+ ${type}`;
    btn.addEventListener('click', () => {
      panel.blocks.push(createBlockTemplate(type));
      renderPanelEditor();
      persistState();
      renderPreview();
    });
    buttonRow.appendChild(btn);
  });
  section.appendChild(buttonRow);
  return section;
}

function createBlockTemplate(type) {
  if (type === 'text') {
    return { type: 'text', size: 'medium', text: 'Write copy.', color: '' };
  }
  if (type === 'media') {
    return { type: 'media', src: '', alt: '', credit: '' };
  }
  return { type: 'chart', src: '', alt: 'chart', credit: '' };
}

function renderBlockEditor(panel, block, index) {
  const wrapper = document.createElement('details');
  wrapper.open = true;
  wrapper.className = 'block-editor';
  const summary = document.createElement('summary');
  summary.textContent = `Block ${index + 1} - ${block.type}`;
  wrapper.appendChild(summary);

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Remove block';
  remove.className = 'pill';
  remove.addEventListener('click', () => {
    panel.blocks.splice(index, 1);
    renderPanelEditor();
    persistState();
    renderPreview();
  });

  if (block.type === 'text') {
    wrapper.appendChild(createButtonChoices('Size', block.size || 'medium', ['big', 'medium', 'small'], (value) => {
      block.size = value;
      persistState();
      renderPreview();
    }));
    wrapper.appendChild(createButtonChoices('Font', block.font || 'sans', ['sans', 'serif', 'mono'], (value) => {
      block.font = value === 'sans' ? undefined : value;
      persistState();
      renderPreview();
    }));
    wrapper.appendChild(createButtonChoices('Align', block.align || 'left', ['left', 'center', 'right'], (value) => {
      block.align = value;
      persistState();
      renderPreview();
    }));
    wrapper.appendChild(createColorField('Color', block.color || '', (value) => {
      block.color = value;
      persistState();
      renderPreview();
    }));
    wrapper.appendChild(createTextField('Content', block.text || '', (value) => {
      block.text = value;
      persistState();
      renderPreview();
    }, { multiline: true }));
  } else {
    wrapper.appendChild(createTextField('Image/chart URL', block.src || '', (value) => {
      block.src = value;
      persistState();
      renderPreview();
    }));
    wrapper.appendChild(createFileField('Upload asset', block.src, async (dataUrl, fileName) => {
      block.src = dataUrl;
      block.assetName = fileName;
      persistState();
      renderPreview();
    }));
    wrapper.appendChild(createTextField('Alt text', block.alt || '', (value) => {
      block.alt = value;
      persistState();
    }));
    wrapper.appendChild(createTextField('Credit line', block.credit || '', (value) => {
      block.credit = value;
      persistState();
    }));
  }
  wrapper.appendChild(remove);
  return wrapper;
}

function renderQuestionSection(panel) {
  panel.question = panel.question || { prompt: '', options: [] };
  panel.question.options = panel.question.options?.length ? panel.question.options : [ { label: '', next: '' }, { label: '', next: '' } ];
  const section = document.createElement('div');
  section.className = 'field-group';
  const label = document.createElement('label');
  label.textContent = 'Question settings';
  section.appendChild(label);

  section.appendChild(createTextField('Prompt', panel.question.prompt || '', (value) => {
    panel.question.prompt = value;
    persistState();
    renderPreview();
  }, { multiline: true }));

  panel.question.options.forEach((option, index) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'field-group';
    const title = document.createElement('strong');
    title.textContent = `Option ${index + 1}`;
    wrapper.appendChild(title);
    wrapper.appendChild(createTextField('Label', option.label || '', (value) => {
      option.label = value;
      persistState();
      renderPreview();
    }));
    wrapper.appendChild(createNextSelect('Next panel ID', option.next || '', (value) => {
      option.next = value;
      persistState();
    }));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'pill';
    remove.textContent = 'Remove option';
    remove.addEventListener('click', () => {
      if (panel.question.options.length <= 2) return;
      panel.question.options.splice(index, 1);
      renderPanelEditor();
      persistState();
      renderPreview();
    });
    wrapper.appendChild(remove);
    section.appendChild(wrapper);
  });

  const addOption = document.createElement('button');
  addOption.type = 'button';
  addOption.className = 'pill';
  addOption.textContent = '+ Option';
  addOption.addEventListener('click', () => {
    if (panel.question.options.length >= 4) return;
    panel.question.options.push({ label: 'New option', next: '' });
    renderPanelEditor();
    persistState();
  });
  section.appendChild(addOption);
  return section;
}

function renderFinalSection(panel) {
  const section = document.createElement('div');
  section.className = 'field-group';
  const label = document.createElement('label');
  label.textContent = 'Final panel extras';
  section.appendChild(label);

  section.appendChild(createTextField('Button label', panel.buttonLabel || '', (value) => {
    panel.buttonLabel = value;
    persistState();
    renderPreview();
  }));
  section.appendChild(createTextField('Form note', panel.formNote || '', (value) => {
    panel.formNote = value;
    persistState();
  }, { multiline: true }));
  section.appendChild(createTextField('Thanks message', panel.formMessage || '', (value) => {
    panel.formMessage = value;
    persistState();
  }, { multiline: true }));

  section.appendChild(createTextField('Logo URL', panel.logo || '', (value) => {
    panel.logo = value;
    persistState();
    renderPreview();
  }));
  section.appendChild(createFileField('Upload logo', panel.logo, (dataUrl, fileName) => {
    panel.logo = dataUrl;
    panel.logoName = fileName;
    persistState();
    renderPreview();
  }));
  return section;
}

function renderAnalyticsSection() {
  const section = document.createElement('div');
  section.className = 'field-group';
  const label = document.createElement('label');
  label.textContent = 'Analytics';
  section.appendChild(label);
  const row = document.createElement('div');
  row.className = 'field-row';
  row.appendChild(createSelectField('Provider', state.analytics.provider || 'none', ['none', 'google-analytics', 'piano'], (value) => {
    state.analytics.provider = value;
    persistState();
  }));
  row.appendChild(createTextField('Tracking ID', state.analytics.id || '', (value) => {
    state.analytics.id = value;
    persistState();
  }, { placeholder: 'GA Measurement ID or Piano site ID' }));
  section.appendChild(row);
  return section;
}

function bindExportActions() {
  const toggle = document.getElementById('export-toggle');
  toggle.addEventListener('click', (event) => {
    if (!(event.target instanceof HTMLButtonElement)) return;
    state.exportMode = event.target.dataset.mode;
    toggle.querySelectorAll('button').forEach((btn) => btn.classList.toggle('active', btn === event.target));
  });

  document.getElementById('export-btn').addEventListener('click', async () => {
    try {
      logExport('Preparing export...');
      if (!state.panels.length) {
        logExport('No panels to export.');
        return;
      }
      if (state.exportMode === 'inline') {
        const prepared = await sanitizePanels(state.panels, 'inline');
        const html = buildHtmlFromPanels(prepared.panels, 'inline');
        downloadBlob(new Blob([html], { type: 'text/html' }), 'campaign-panels.html');
        logExport('Downloaded single HTML file.');
      } else {
        const zipBlob = await buildZipArchive(state.panels);
        downloadBlob(zipBlob, 'campaign-panels.zip');
        logExport('ZIP bundle ready.');
      }
    } catch (error) {
      console.error(error);
      logExport('Export failed: ' + error.message);
    }
  });

  document.getElementById('save-state-btn').addEventListener('click', () => {
    const payload = JSON.stringify(buildPersistPayload(), null, 2);
    const zip = new SimpleZip();
    zip.addTextFile('panels.json', payload);
    downloadBlob(zip.generate(), 'campaign-panels-state.zip');
    logExport('Saved editor state to ZIP.');
  });

  const loadInput = document.getElementById('load-state-input');
  document.getElementById('load-state-btn').addEventListener('click', () => loadInput.click());
  loadInput.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    if (file.name.endsWith('.zip')) {
      const loaded = await readZipState(buffer);
      applyLoadedState(loaded);
    } else {
      const text = new TextDecoder().decode(buffer);
      applyLoadedState(JSON.parse(text));
    }
    event.target.value = '';
    logExport('Loaded state from file.');
  });
}

function logExport(message) {
  const log = document.getElementById('export-log');
  log.value = `[${new Date().toLocaleTimeString()}] ${message}\n` + log.value;
}

function buildHtmlFromPanels(sanitizedPanels, mode) {
  const panelsJSON = JSON.stringify(sanitizedPanels, null, 2);
  const analyticsJSON = JSON.stringify(state.analytics || { provider: 'none', id: '' });
  const analyticsScript = `
  <script>
    (function(c){
      const cfg = c || { provider: 'none', id: '' };
      window.__campaignAnalytics = {
        send: function(type, payload){
          if (cfg.provider === 'google-analytics' && cfg.id) {
            window.dataLayer = window.dataLayer || [];
            window.dataLayer.push({ event: type, ...payload });
            if (window.gtag) gtag('event', type, payload);
          }
          if (cfg.provider === 'piano' && window.tp) {
            tp.push(['track', { event: type, data: payload }]);
          }
        },
        config: cfg
      };
    })(window.campaignAnalytics || {});
  </script>`;
  const gaLoader = `
  ${state.analytics.provider === 'google-analytics' && state.analytics.id ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${state.analytics.id}"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', '${state.analytics.id}');
  </script>` : ''}`;
  const pianoLoader = `${state.analytics.provider === 'piano' && state.analytics.id ? `<script>
    (function(){window.tp=window.tp||[];var s=document.createElement('script');s.src='https://cdn.tinypass.com/api/tinypass.min.js';s.async=true;var e=document.getElementsByTagName('script')[0];e.parentNode.insertBefore(s,e);})();
  </script>` : ''}`;
  if (mode === 'inline') {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Campaign Panels</title>
<style>${state.baseAssets.styles}</style>
</head>
<body>
<main class="campaign-app">
  <div class="panel-shell">
    <div class="panel-stage" aria-live="polite"></div>
    <div class="panel-navigation">
      <button class="nav-button" data-nav="prev" aria-label="Go back">&larr;</button>
      <button class="nav-button" data-nav="next" aria-label="Skip ahead">&rarr;</button>
    </div>
    <div class="panel-timer" role="timer"><div class="bar"></div></div>
  </div>
</main>
<script>window.campaignPanels = ${panelsJSON};</script>
<script>window.campaignAnalytics = ${analyticsJSON};</script>
${gaLoader}
${pianoLoader}
${analyticsScript}
<script>${state.baseAssets.player}</script>
</body>
</html>`;
  }
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Campaign Panels</title>
<link rel="stylesheet" href="assets/css/styles.css" />
</head>
<body>
<main class="campaign-app">
  <div class="panel-shell">
    <div class="panel-stage" aria-live="polite"></div>
    <div class="panel-navigation">
      <button class="nav-button" data-nav="prev" aria-label="Go back">&larr;</button>
      <button class="nav-button" data-nav="next" aria-label="Skip ahead">&rarr;</button>
    </div>
    <div class="panel-timer" role="timer"><div class="bar"></div></div>
  </div>
</main>
<script>window.campaignPanels = ${panelsJSON};</script>
<script>window.campaignAnalytics = ${analyticsJSON};</script>
${gaLoader}
${pianoLoader}
${analyticsScript}
<script src="assets/js/app.js"></script>
</body>
</html>`;
}

async function buildZipArchive(panels) {
  const prepared = await sanitizePanels(panels, 'zip');
  const html = buildHtmlFromPanels(prepared.panels, 'zip');
  const zip = new SimpleZip();
  zip.addTextFile('index.html', html);
  zip.addTextFile('assets/css/styles.css', state.baseAssets.styles);
  zip.addTextFile('assets/js/app.js', state.baseAssets.player);
  for (const asset of prepared.assets) {
    zip.addBinaryFile(asset.path, asset.bytes);
  }
  return zip.generate();
}

async function sanitizePanels(panels, mode) {
  const clone = JSON.parse(JSON.stringify(panels));
  const assets = [];
  const cache = new Map();
  const usedNames = new Set();

  const processAsset = async (src, suggestedName = 'asset') => {
    if (!src) return src;
    if (mode === 'inline') {
      if (src.startsWith('data:')) return src;
      if (cache.has(src)) return cache.get(src);
      const dataUrl = await fetchAsDataUrl(src);
      cache.set(src, dataUrl || src);
      return cache.get(src);
    }
    if (cache.has(src)) return cache.get(src);
    let bytes;
    let name = suggestedName;
    if (src.startsWith('data:')) {
      const parsed = dataUrlToBytes(src);
      bytes = parsed.bytes;
      const ext = guessExtension(parsed.mime);
      name = `${suggestedName}.${ext}`;
    } else if (src.startsWith('assets/')) {
      bytes = await fetchAsBytes(src);
      name = src.split('/').pop();
    } else {
      cache.set(src, src);
      return src;
    }
    name = ensureUniqueName(name, usedNames);
    const path = `assets/images/${name}`;
    assets.push({ path, bytes });
    cache.set(src, path);
    return path;
  };

  for (const panel of clone) {
    if (panel.background?.image) {
      const label = panel.background.imageName || `${panel.id}-background`;
      panel.background.image = await processAsset(panel.background.image, label);
    }
    if (panel.logo) {
      const label = panel.logoName || `${panel.id}-logo`;
      panel.logo = await processAsset(panel.logo, label);
    }
    if (panel.blocks) {
      for (const block of panel.blocks) {
        if (block.src) {
          const label = block.assetName || `${panel.id}-${block.type}-${Math.random().toString(36).slice(-3)}`;
          block.src = await processAsset(block.src, label);
        }
      }
    }
  }

  return { panels: clone, assets };
}

function ensureUniqueName(name, used) {
  let base = name;
  let ext = '';
  const dot = name.lastIndexOf('.');
  if (dot !== -1) {
    base = name.slice(0, dot);
    ext = name.slice(dot);
  }
  let candidate = name;
  let counter = 1;
  while (used.has(candidate)) {
    candidate = `${base}-${counter}${ext}`;
    counter += 1;
  }
  used.add(candidate);
  return candidate;
}

async function fetchAsDataUrl(path) {
  try {
    const response = await fetch(path);
    if (!response.ok) throw new Error('Request failed');
    const buffer = await response.arrayBuffer();
    const mime = response.headers.get('content-type') || 'application/octet-stream';
    const base64 = arrayBufferToBase64(buffer);
    return `data:${mime};base64,${base64}`;
  } catch (error) {
    console.warn('Unable to inline asset', path, error);
    return null;
  }
}

async function fetchAsBytes(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Unable to fetch ${path}`);
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function dataUrlToBytes(dataUrl) {
  const match = dataUrl.match(/^data:(.*?);base64,(.*)$/);
  if (!match) throw new Error('Invalid data URL');
  const mime = match[1] || 'application/octet-stream';
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, mime };
}

function guessExtension(mime) {
  if (!mime) return 'bin';
  if (mime.includes('svg')) return 'svg';
  if (mime.includes('png')) return 'png';
  if (mime.includes('jpeg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('gif')) return 'gif';
  return 'bin';
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

class SimpleZip {
  constructor() {
    this.files = [];
  }

  addTextFile(path, content) {
    const bytes = textEncoder.encode(content);
    this.addBinaryFile(path, bytes);
  }

  addBinaryFile(path, bytes) {
    this.files.push({ path, bytes, crc32: crc32(bytes) });
  }

  generate() {
    const chunks = [];
    const central = [];
    let offset = 0;
    this.files.forEach((file) => {
      const nameBytes = textEncoder.encode(file.path);
      const header = new ArrayBuffer(30);
      const view = new DataView(header);
      const now = new Date();
      const dosTime = toDosTime(now);
      const dosDate = toDosDate(now);
      view.setUint32(0, 0x04034b50, true);
      view.setUint16(4, 20, true);
      view.setUint16(6, 0, true);
      view.setUint16(8, 0, true);
      view.setUint16(10, dosTime, true);
      view.setUint16(12, dosDate, true);
      view.setUint32(14, file.crc32 >>> 0, true);
      view.setUint32(18, file.bytes.length, true);
      view.setUint32(22, file.bytes.length, true);
      view.setUint16(26, nameBytes.length, true);
      view.setUint16(28, 0, true);
      chunks.push(new Uint8Array(header));
      chunks.push(nameBytes);
      chunks.push(file.bytes);
      const localHeaderOffset = offset;
      offset += header.byteLength + nameBytes.length + file.bytes.length;

      central.push({ file, nameBytes, dosTime, dosDate, localHeaderOffset });
    });

    const centralStart = offset;
    central.forEach((entry) => {
      const header = new ArrayBuffer(46);
      const view = new DataView(header);
      view.setUint32(0, 0x02014b50, true);
      view.setUint16(4, 20, true);
      view.setUint16(6, 20, true);
      view.setUint16(8, 0, true);
      view.setUint16(10, 0, true);
      view.setUint16(12, entry.dosTime, true);
      view.setUint16(14, entry.dosDate, true);
      view.setUint32(16, entry.file.crc32 >>> 0, true);
      view.setUint32(20, entry.file.bytes.length, true);
      view.setUint32(24, entry.file.bytes.length, true);
      view.setUint16(28, entry.nameBytes.length, true);
      view.setUint16(30, 0, true);
      view.setUint16(32, 0, true);
      view.setUint16(34, 0, true);
      view.setUint16(36, 0, true);
      view.setUint32(38, 0, true);
      view.setUint32(42, entry.localHeaderOffset, true);
      chunks.push(new Uint8Array(header));
      chunks.push(entry.nameBytes);
      offset += header.byteLength + entry.nameBytes.length;
    });

    const centralSize = offset - centralStart;
    const footer = new ArrayBuffer(22);
    const footerView = new DataView(footer);
    footerView.setUint32(0, 0x06054b50, true);
    footerView.setUint16(4, 0, true);
    footerView.setUint16(6, 0, true);
    footerView.setUint16(8, this.files.length, true);
    footerView.setUint16(10, this.files.length, true);
    footerView.setUint32(12, centralSize, true);
    footerView.setUint32(16, centralStart, true);
    footerView.setUint16(20, 0, true);
    chunks.push(new Uint8Array(footer));

    const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const merged = new Uint8Array(totalLength);
    let pointer = 0;
    chunks.forEach((chunk) => {
      merged.set(chunk, pointer);
      pointer += chunk.length;
    });
    return new Blob([merged], { type: 'application/zip' });
  }
}
function crc32(bytes) {
  const table = crc32.table || (crc32.table = buildCrcTable());
  let crc = -1;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

function buildCrcTable() {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
}

function toDosTime(date) {
  return (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
}

function toDosDate(date) {
  return ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
}

function buildPersistPayload() {
  return { panels: state.panels, selectedId: state.selectedId, analytics: state.analytics };
}

function persistState() {
  const payload = buildPersistPayload();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  document.cookie = `${COOKIE_KEY}=${encodeURIComponent(btoa(JSON.stringify(payload)))};path=/;max-age=31536000`;
}

function hydrateFromStorage() {
  let payload = null;
  const fromLocal = localStorage.getItem(STORAGE_KEY);
  if (fromLocal) {
    try { payload = JSON.parse(fromLocal); } catch (err) { payload = null; }
  }
  if (!payload) {
    const match = document.cookie.split('; ').find((row) => row.startsWith(`${COOKIE_KEY}=`));
    if (match) {
      try {
        const base = decodeURIComponent(match.split('=')[1]);
        payload = JSON.parse(atob(base));
      } catch (err) {
        payload = null;
      }
    }
  }
  if (payload?.panels?.length) {
    state.panels = payload.panels;
    state.selectedId = payload.selectedId || payload.panels[0]?.id || null;
    state.analytics = payload.analytics || state.analytics;
  } else {
    state.panels = [];
    state.selectedId = null;
  }
}

function applyLoadedState(payload) {
  if (!payload || !Array.isArray(payload.panels)) return;
  state.panels = payload.panels;
  state.selectedId = payload.selectedId || payload.panels[0]?.id || null;
  state.analytics = payload.analytics || state.analytics;
  persistState();
  renderPanelList();
  renderPanelEditor();
  renderPreview();
}

async function readZipState(buffer) {
  const view = new DataView(buffer);
  let ptr = 0;
  const files = {};
  while (ptr + 30 < buffer.byteLength && view.getUint32(ptr, true) === 0x04034b50) {
    const nameLen = view.getUint16(ptr + 26, true);
    const extraLen = view.getUint16(ptr + 28, true);
    const compSize = view.getUint32(ptr + 18, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, ptr + 30, nameLen));
    const start = ptr + 30 + nameLen + extraLen;
    const fileBytes = new Uint8Array(buffer, start, compSize);
    files[name] = fileBytes;
    ptr = start + compSize;
  }
  if (!files['panels.json']) throw new Error('panels.json missing in zip');
  const text = new TextDecoder().decode(files['panels.json']);
  return JSON.parse(text);
}

function bindPreviewActions() {
  const toggle = document.getElementById('toggle-preview');
  const refresh = document.getElementById('refresh-preview');
  toggle.addEventListener('click', () => {
    state.previewEnabled = !state.previewEnabled;
    document.getElementById('preview-pane').classList.toggle('hidden', !state.previewEnabled);
    toggle.textContent = state.previewEnabled ? 'Hide' : 'Show';
  });
  refresh.addEventListener('click', () => renderPreview());
}

function renderPreview() {
  const pane = document.getElementById('preview-pane');
  if (!pane) return;
  const body = document.getElementById('preview-body');
  if (!state.previewEnabled) {
    body.innerHTML = '<p class="muted">Preview hidden.</p>';
    return;
  }
  body.innerHTML = '';
  if (!state.panels.length) {
    body.innerHTML = '<p class="muted">Panels will appear here.</p>';
    return;
  }
  state.panels.forEach((panel) => {
    const card = document.createElement('div');
    card.className = 'preview-card';
    card.style.background = panel.background?.color || '#111';
    card.style.color = panel.textColor || '#fff';
    const head = document.createElement('div');
    head.className = 'preview-card__head';
    head.textContent = `${panel.id} - ${panel.type || 'story'}`;
    card.appendChild(head);
    const content = document.createElement('div');
    content.className = 'preview-card__body';
    (panel.blocks || []).forEach((block, idx) => {
      if (block.type === 'text') {
        const text = document.createElement('div');
        text.className = `preview-text ${block.size || 'medium'}`;
        text.textContent = block.text;
        text.contentEditable = true;
        text.addEventListener('blur', (event) => {
          block.text = event.target.textContent;
          persistState();
        });
        content.appendChild(text);
      } else if (block.src) {
        const img = document.createElement('img');
        img.src = block.src;
        img.alt = block.alt || `block-${idx}`;
        img.className = 'preview-media';
        content.appendChild(img);
      }
    });
    if (panel.question?.prompt) {
      const q = document.createElement('div');
      q.className = 'preview-question';
      q.textContent = panel.question.prompt;
      q.contentEditable = true;
      q.addEventListener('blur', (event) => {
        panel.question.prompt = event.target.textContent;
        persistState();
      });
      content.appendChild(q);
      const choices = document.createElement('div');
      choices.className = 'preview-choices';
      panel.question.options.forEach((option) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = option.label || 'Choice';
        btn.addEventListener('click', () => {
          state.selectedId = option.next || state.selectedId;
          renderPanelList();
          renderPanelEditor();
        });
        choices.appendChild(btn);
      });
      content.appendChild(choices);
    }
    if (panel.type === 'final') {
      const foot = document.createElement('div');
      foot.className = 'preview-final';
      foot.textContent = panel.buttonLabel || 'CTA';
      content.appendChild(foot);
    }
    card.appendChild(content);
    body.appendChild(card);
  });
}

function createButtonChoices(label, value, options, onChange) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field-group';
  const labelEl = document.createElement('label');
  labelEl.textContent = label;
  const row = document.createElement('div');
  row.className = 'button-row tight';
  options.forEach((option) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill';
    btn.textContent = option;
    btn.classList.toggle('active', option === value);
    btn.addEventListener('click', () => {
      onChange(option);
      row.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    });
    row.appendChild(btn);
  });
  wrapper.appendChild(labelEl);
  wrapper.appendChild(row);
  return wrapper;
}
