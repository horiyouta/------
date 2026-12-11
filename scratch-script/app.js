import {compile, decompile} from './language.js';
import {drawScript} from './preview.js';
import {example, starterAssets} from './starter.js';
import {readSb3, writeSb3} from './zip.js';
import {renderGuide} from './guide-view.js';

const get = id => document.getElementById(id);
const source = get('source');
const highlight = get('source-highlight');
const guide = get('docs');
const targetSelect = get('preview-target');
const preview = get('preview');
const status = get('editor-status');
const dropZone = get('drop-zone');
const fileInput = get('file-input');
const zoomOut = get('zoom-out');
const zoomIn = get('zoom-in');
const zoomReset = get('zoom-reset');
const zoomFit = get('zoom-fit');
const defaultZoom = 75;
const minZoom = 25;
const maxZoom = 150;
const zoomStep = 10;
let importedAssets = new Map();
let saveName = 'scratch-project';
let loadedText = '';
let latest;
let sourceTimer;
let noticeTimer;
let operation = false;
let manualZoom = defaultZoom;
let zoom = defaultZoom;
let fitWidth = false;
let widestScript = 0;

function notify(message, error = false) {
  const notice = get('notice');
  clearTimeout(noticeTimer);
  notice.hidden = !message;
  notice.textContent = message;
  notice.dataset.error = String(error);
  if (!error) noticeTimer = setTimeout(() => { notice.hidden = true; }, 4500);
}

function statusText(message, state) {
  status.dataset.state = state;
  status.lastElementChild.textContent = message;
}

function element(tag, className, text) {
  const out = document.createElement(tag);
  if (className) out.className = className;
  if (text !== undefined) out.textContent = text;
  return out;
}

function syncScroll() {
  get('highlight-scroll').scrollTop = source.scrollTop;
  get('highlight-scroll').scrollLeft = source.scrollLeft;
  get('line-numbers').scrollTop = source.scrollTop;
}

function updateCursor() {
  const before = source.value.slice(0, source.selectionStart);
  const line = before.split('\n').length;
  get('cursor').textContent = line + ' 行 ' + (before.length - before.lastIndexOf('\n')) + ' 列';
}

function highlightCode() {
  const text = source.value;
  const fragment = document.createDocumentFragment();
  const tokens = /#[^\n]*|\/\/[^\n]*|"(?:[^"\\\n]|\\.)*"?|[A-Za-z_]\w*|-?\d+(?:\.\d+)?|[@=(){}\[\],:;]/g;
  let end = 0;
  for (const match of text.matchAll(tokens)) {
    const [raw] = match;
    if (match.index > end) fragment.append(text.slice(end, match.index));
    let color = 'punct';
    if (/^#|^\/\//.test(raw)) color = 'comment';
    else if (raw[0] === '"') color = 'string';
    else if (/^-?\d/.test(raw)) color = 'number';
    else if (/^(scratch|project|stage|sprite|state|settings|script|at|meta|else|orphan|null|false|true)$/.test(raw)) color = 'keyword';
    else if (/^[A-Za-z_]/.test(raw)) color = text[match.index + raw.length] === '(' ? 'call' : 'name';
    fragment.append(element('span', 'token-' + color, raw));
    end = match.index + raw.length;
  }
  fragment.append(text.slice(end) + '\n');
  highlight.replaceChildren(fragment);
  get('line-numbers').textContent = Array.from({length: text.split('\n').length}, (_, index) => index + 1).join('\n') + '\n';
  updateCursor();
  syncScroll();
}

function jumpTo(position) {
  source.focus({preventScroll: true});
  source.setSelectionRange(position, position);
  const line = source.value.slice(0, position).split('\n').length;
  const lineHeight = parseFloat(getComputedStyle(source).lineHeight);
  source.scrollTop = Math.max(0, (line - 3) * lineHeight);
  source.scrollLeft = 0;
  syncScroll();
  updateCursor();
}

function updateZoom() {
  zoom = manualZoom;
  if (fitWidth && widestScript > 0) {
    const style = getComputedStyle(preview);
    const available = preview.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (available > 1) zoom = Math.min(100, (available - 1) * 100 / widestScript);
  }
  preview.style.setProperty('--preview-scale', zoom / 100);
  const label = zoom < 1 ? '<1%' : Math.round(zoom) + '%';
  zoomReset.textContent = label;
  zoomReset.setAttribute('aria-label', '現在の倍率 ' + label + '。既定の倍率に戻す');
  zoomOut.disabled = zoom <= minZoom;
  zoomIn.disabled = zoom >= maxZoom;
  zoomFit.setAttribute('aria-pressed', String(fitWidth));
}

function setManualZoom(percent) {
  fitWidth = false;
  manualZoom = Math.max(minZoom, Math.min(maxZoom, Math.round(percent)));
  updateZoom();
}

function updatePreview() {
  if (!latest) return;
  const index = Number(targetSelect.value);
  const target = latest.project.targets[index];
  const roots = latest.view[index]?.roots ?? [];
  const fragment = document.createDocumentFragment();
  widestScript = 0;
  get('preview-count').textContent = roots.length + ' スクリプト';
  if (!roots.length) {
    const empty = element('div', 'preview-empty');
    empty.append(element('strong', '', 'スクリプトがありません'),
      element('p', '', 'コードを書くとブロックがここに表示されます。'));
    fragment.append(empty);
  }
  for (const {id, position} of roots) {
    const card = element('div', 'script-card');
    const jump = element('button', 'script-jump');
    const line = source.value.slice(0, position).split('\n').length;
    jump.type = 'button';
    jump.textContent = line + ' 行目';
    jump.setAttribute('aria-label', 'コードの ' + line + ' 行目へ移動');
    jump.addEventListener('click', () => {
      if (latest?.text === source.value) jumpTo(position);
    });
    card.append(jump);
    try {
      const svg = drawScript(target, id);
      const {width, height} = svg.viewBox.baseVal;
      svg.style.setProperty('--script-width', width + 'px');
      svg.style.setProperty('--script-height', height + 'px');
      widestScript = Math.max(widestScript, width);
      card.append(svg);
    } catch (error) {
      console.error('Scratch block preview', error);
      card.append(element('p', 'script-fallback', 'このスクリプトのブロックを描画できませんでした。'));
    }
    fragment.append(card);
  }
  const {scrollTop, scrollLeft} = preview;
  preview.replaceChildren(fragment);
  updateZoom();
  preview.scrollTop = scrollTop;
  preview.scrollLeft = fitWidth ? 0 : scrollLeft;
}

function updateModel(resetTarget = false) {
  try {
    const selectedKey = resetTarget ? '' : targetSelect.options[targetSelect.selectedIndex]?.dataset.key;
    latest = {...compile(source.value), text: source.value};
    const options = latest.project.targets.map((item, index) => {
      const option = element('option', '', item.isStage ? 'ステージ' : item.name);
      option.value = String(index);
      option.dataset.key = (item.isStage ? 'stage:' : 'sprite:') + item.name;
      return option;
    });
    targetSelect.replaceChildren(...options);
    const selected = options.find(option => option.dataset.key === selectedKey) ??
      options.find((_, index) => latest.view[index].roots.length) ?? options[options.length - 1];
    targetSelect.value = selected.value;
    updatePreview();
    preview.classList.remove('preview-stale');
    statusText('構文 OK', 'valid');
    get('export-sb3').disabled = false;
  } catch (error) {
    preview.classList.add('preview-stale');
    statusText(error.message, 'error');
    get('export-sb3').disabled = true;
  }
}

function sourceChanged() {
  highlightCode();
  clearTimeout(sourceTimer);
  statusText('構文を確認中', 'checking');
  get('export-sb3').disabled = true;
  sourceTimer = setTimeout(updateModel, 150);
}

function showText(text, title, filename, assetCount = null) {
  clearTimeout(sourceTimer);
  loadedText = text;
  saveName = filename || 'scratch-project';
  source.value = text;
  source.setSelectionRange(0, 0);
  source.scrollTop = 0;
  source.scrollLeft = 0;
  preview.scrollTop = 0;
  preview.scrollLeft = 0;
  get('project-name').textContent = title;
  get('file-hint').textContent = assetCount === null ? '.sb3 / .scratchscript をここにドロップ'
    : assetCount + ' 件の素材を保持中';
  highlightCode();
  updateModel(true);
}

async function allowReplace() {
  if (source.value === loadedText) return true;
  const dialog = get('replace-dialog');
  if (dialog.open) return false;
  dialog.returnValue = 'cancel';
  dialog.showModal();
  await new Promise(resolve => dialog.addEventListener('close', resolve, {once: true}));
  return dialog.returnValue === 'replace';
}

async function loadFile(file) {
  if (!file || operation) return;
  operation = true;
  try {
    if (!(await allowReplace())) return;
    notify('');
    const extension = file.name.split('.').pop().toLowerCase();
    const name = file.name.replace(/\.[^.]+$/, '');
    if (extension === 'sb3') {
      if (file.size > 256 * 1024 * 1024) throw new Error('読み込めるファイルは 256 MiB までです。');
      const {project, assets} = await readSb3(await file.arrayBuffer());
      const text = decompile(project);
      compile(text);
      importedAssets = assets;
      showText(text, file.name, name, assets.size);
    } else if (['scratchscript', 'txt'].includes(extension)) {
      if (file.size > 16 * 1024 * 1024) throw new Error('読み込めるテキストは 16 MiB までです。');
      showText(await file.text(), file.name, name, importedAssets.size || null);
    } else {
      throw new Error('.sb3、.scratchscript または .txt ファイルを選んでください。');
    }
  } catch (error) {
    notify(error.message, true);
  } finally {
    operation = false;
  }
}

function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function reset(useExample) {
  if (operation) return;
  operation = true;
  try {
    if (!(await allowReplace())) return;
    importedAssets = new Map();
    notify('');
    showText(useExample ? example : '', useExample ? 'サンプルスクリプト' : '新規プロジェクト', 'scratch-project');
    source.focus();
  } finally {
    operation = false;
  }
}

get('open-file').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  void loadFile(file);
});
window.addEventListener('paste', event => {
  const file = [...(event.clipboardData?.files ?? [])].find(item => /\.(sb3|scratchscript)$/i.test(item.name));
  if (!file) return;
  event.preventDefault();
  void loadFile(file);
});
for (const name of ['dragenter', 'dragover', 'dragleave', 'drop']) {
  window.addEventListener(name, event => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    if (name === 'drop') {
      dropZone.classList.remove('dragging');
      void loadFile(event.dataTransfer.files[0]);
    } else if (name === 'dragleave' && !event.relatedTarget) {
      dropZone.classList.remove('dragging');
    } else if (name !== 'dragleave') {
      dropZone.classList.add('dragging');
    }
  });
}
source.addEventListener('input', sourceChanged);
source.addEventListener('scroll', syncScroll);
source.addEventListener('select', updateCursor);
source.addEventListener('click', updateCursor);
source.addEventListener('keyup', updateCursor);
source.addEventListener('keydown', event => {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  const {selectionStart: start, selectionEnd: end, value} = source;
  if (event.key === 'Tab' && !event.shiftKey) {
    event.preventDefault();
    source.setRangeText('  ', start, end, 'end');
    sourceChanged();
  } else if (event.key === 'Enter' && start === end) {
    const line = value.slice(value.lastIndexOf('\n', start - 1) + 1, start);
    const indentation = line.match(/^[ \t]*/)[0] + (line.trimEnd().endsWith('{') ? '  ' : '');
    if (!indentation) return;
    event.preventDefault();
    source.setRangeText('\n' + indentation, start, end, 'end');
    sourceChanged();
  }
});
targetSelect.addEventListener('change', () => {
  preview.scrollTop = 0;
  preview.scrollLeft = 0;
  updatePreview();
});
zoomOut.addEventListener('click', () => setManualZoom(zoom - zoomStep));
zoomIn.addEventListener('click', () => setManualZoom(zoom + zoomStep));
zoomReset.addEventListener('click', () => setManualZoom(defaultZoom));
zoomFit.addEventListener('click', () => {
  fitWidth = !fitWidth;
  updateZoom();
  if (fitWidth) preview.scrollLeft = 0;
});
new ResizeObserver(() => {
  if (fitWidth) updateZoom();
}).observe(preview);
get('new-project').addEventListener('click', () => void reset(false));
get('example-project').addEventListener('click', () => void reset(true));
get('copy-script').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(source.value);
    notify('コードをコピーしました。');
  } catch {
    source.focus();
    source.select();
    notify('コードを選択しました。コピーのショートカットを使ってください。');
  }
});
get('export-script').addEventListener('click', () => {
  download(new Blob([source.value], {type: 'text/plain;charset=utf-8'}), saveName + '.scratchscript');
  loadedText = source.value;
});
get('export-sb3').addEventListener('click', () => {
  try {
    const {project} = compile(source.value);
    const assets = new Map([...starterAssets(), ...importedAssets]);
    const knownFiles = new Set([...importedAssets.keys()]);
    for (const target of project.targets) {
      for (const asset of [...(target.costumes ?? []), ...(target.sounds ?? [])])
        knownFiles.add(asset.md5ext ?? asset.assetId + '.' + asset.dataFormat);
    }
    download(writeSb3(project, new Map([...assets].filter(([name]) => knownFiles.has(name)))), saveName + '.sb3');
    loadedText = source.value;
    notify('.sb3 を保存しました。');
  } catch (error) {
    notify(error.message, true);
  }
});
get('open-docs').addEventListener('click', async () => {
  guide.showModal();
  const content = get('docs-content');
  if (content.dataset.loaded) return;
  content.textContent = '言語ガイドを読み込んでいます…';
  try {
    const response = await fetch('./language-guide.md');
    if (!response.ok) throw new Error();
    renderGuide(content, await response.text());
    content.dataset.loaded = 'true';
  } catch {
    content.textContent = '言語ガイドを表示できませんでした。ガイドの保存ボタンから開けます。';
  }
});

showText(example, 'サンプルスクリプト', 'scratch-project');
