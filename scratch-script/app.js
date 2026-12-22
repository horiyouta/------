import {compile, decompile} from './language.js';
import {toSS2} from './compact.js';
import {arrangeScripts} from './layout.js';
import {drawScript} from './preview.js';
import {example, starterAssets} from './starter.js';
import {readSb3, writeSb3} from './zip.js';
import {renderGuide} from './guide-view.js';
import './collage.js';

const get = id => document.getElementById(id);
const source = get('source');
const highlight = get('source-highlight');
const guide = get('docs');
const targetSelect = get('preview-target');
const preview = get('preview');
const format = get('format');
const arrange = get('arrange');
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
let errorIndex;
let previousFormat;
let currentVersion = 2;

function displayFormat(version) {
  currentVersion = version;
  format.value = String(version);
  get('save-label').textContent = (version === 2 ? '.ss2' : '.scratchscript') + ' を保存';
}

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

let codeLines = [];
let visibleRange;
function syncScroll() {
  const row = parseFloat(getComputedStyle(source).lineHeight);
  const first = Math.max(0, Math.floor(source.scrollTop / row) - 5);
  const last = Math.min(codeLines.length, first + Math.ceil(source.clientHeight / row) + 11);
  const range = first + '-' + last;
  if (range !== visibleRange) {
    // Tokens never cross a line. Keep the DOM small even for long projects.
    paintLines(codeLines.slice(first,last).join('\n'));
    visibleRange = range;
  }
  highlight.style.transform = 'translate(' + -source.scrollLeft + 'px,' + (first * row - source.scrollTop) + 'px)';
  const numbers = get('line-numbers');
  numbers.style.height = source.clientHeight + 'px';
  numbers.scrollTop = source.scrollTop;
}

function updateCursor() {
  const before = source.value.slice(0, source.selectionStart);
  const line = before.split('\n').length;
  get('cursor').textContent = line + ' 行 ' + (before.length - before.lastIndexOf('\n')) + ' 列';
}

function paintLines(text) {
  const fragment = document.createDocumentFragment();
  const tokens = /#[^\n]*|\/\/[^\n]*|"(?:[^"\\\n]|\\.)*"?|\$[\p{L}_][\p{L}\p{M}\p{N}_]*|[A-Za-z_]\w*|-?\d+(?:\.\d+)?|[@=(){}\[\],:;*+\/!%<>|&-]/gu;
  let end = 0;
  for (const match of text.matchAll(tokens)) {
    const [raw] = match;
    if (match.index > end) fragment.append(text.slice(end, match.index));
    let color = 'punct';
    if (/^#|^\/\//.test(raw)) color = 'comment';
    else if (raw[0] === '"') color = 'string';
    else if (/^-?\d/.test(raw)) color = 'number';
    else if (raw.startsWith('$')) color = 'variable';
    else if (/^(ss2|scratch|project|stage|sprite|state|settings|vars|lists|script|at|meta|else|orphan|null|false|true|if|repeat|until|forever|def|call)$/.test(raw)) color = 'keyword';
    else if (/^[A-Za-z_]/.test(raw)) color = text[match.index + raw.length] === '(' ? 'call' : 'name';
    fragment.append(element('span', 'token-' + color, raw));
    end = match.index + raw.length;
  }
  fragment.append(text.slice(end) + '\n');
  highlight.replaceChildren(fragment);
}

function highlightCode() {
  const text = source.value;
  codeLines = text.split('\n');
  visibleRange = undefined;
  get('char-count').textContent = [...text].length.toLocaleString('ja-JP') + ' 文字';
  get('line-numbers').textContent = Array.from({length: codeLines.length}, (_, index) => index + 1).join('\n') + '\n';
  updateCursor();
  syncScroll();
}

function jumpTo(position) {
  source.focus({preventScroll: true});
  source.setSelectionRange(position, position);
  const line = source.value.slice(0, position).split('\n').length;
  const lineHeight = parseFloat(getComputedStyle(source).lineHeight);
  source.scrollTop = Math.max(0, (line - 3) * lineHeight);
  const column = position - source.value.lastIndexOf('\n', position - 1) - 1;
  source.scrollLeft = Math.max(0, column * 8.4 - source.clientWidth * 0.55);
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

// Fingerprint just the visible block tree so an edit leaves other SVGs intact.
function scriptKey({blocks, comments}, root) {
  const ids = new Set([root]);
  const parts = [];
  for (const id of ids) {
    const block = blocks[id];
    if (!block) continue;
    parts.push(block, comments?.[block.comment]);
    if (block.next) ids.add(block.next);
    for (const [,child] of Object.values(block.inputs ?? {})) {
      if (typeof child === 'string') ids.add(child);
    }
  }
  return JSON.stringify(parts);
}

let rendered = new Map();
function updatePreview() {
  if (!latest) return;
  const index = Number(targetSelect.value);
  const target = latest.project.targets[index];
  const roots = latest.view[index]?.roots ?? [];
  const fragment = document.createDocumentFragment();
  const next = new Map();
  const {scrollTop, scrollLeft} = preview;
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
      const key = scriptKey(target, id);
      const cached = rendered.get(id);
      const svg = cached?.key === key ? cached.svg : drawScript(target, id);
      next.set(id,{key,svg});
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
  rendered = next;
  preview.replaceChildren(fragment);
  updateZoom();
  preview.scrollTop = scrollTop;
  preview.scrollLeft = fitWidth ? 0 : scrollLeft;
}

function updateModel(resetTarget = false) {
  try {
    const selectedKey = resetTarget ? '' : targetSelect.options[targetSelect.selectedIndex]?.dataset.key;
    latest = {...compile(source.value), text: source.value};
    if (source.value.trim()) displayFormat(latest.version);
    errorIndex = undefined;
    status.removeAttribute('title');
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
    errorIndex = error.index;
    status.title = errorIndex === undefined ? '' : 'エラーの位置へ移動';
    preview.classList.add('preview-stale');
    statusText(error.message, 'error');
    get('export-sb3').disabled = true;
  }
}

function sourceChanged() {
  previousFormat = undefined;
  errorIndex = undefined;
  highlightCode();
  clearTimeout(sourceTimer);
  statusText('構文を確認中', 'checking');
  get('export-sb3').disabled = true;
  sourceTimer = setTimeout(updateModel, 150);
}

function showBoard(onBoard) {
  get('studio').hidden = onBoard;
  get('ideas').hidden = !onBoard;
  get('board-link').hidden = onBoard;
  get('start-actions').hidden = !onBoard;
  get('resume').hidden = !onBoard;
  document.body.dataset.page = onBoard ? 'ideas' : 'studio';
  notify('');
  window.scrollTo(0, 0);
  if (onBoard) get('ideas-title').focus({preventScroll:true});
}

function showText(text, title, filename, assetCount = null) {
  showBoard(false);
  clearTimeout(sourceTimer);
  previousFormat = undefined;
  arrange.checked = !/\.sb3$/i.test(title);
  displayFormat(/\.scratchscript$/i.test(title) ? 1 : 2);
  saveName = filename || 'scratch-project';
  source.value = text;
  loadedText = source.value;
  source.setSelectionRange(0, 0);
  source.scrollTop = 0;
  source.scrollLeft = 0;
  preview.scrollTop = 0;
  preview.scrollLeft = 0;
  get('project-name').textContent = title;
  get('file-hint').textContent = assetCount === null ? '.sb3 / .ss2 / .scratchscript をドロップ'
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
      const text = toSS2(project);
      compile(text);
      importedAssets = assets;
      showText(text, file.name, name, assets.size);
    } else if (['ss2','scratchscript', 'txt'].includes(extension)) {
      if (file.size > 16 * 1024 * 1024) throw new Error('読み込めるテキストは 16 MiB までです。');
      showText(await file.text(), file.name, name, importedAssets.size || null);
    } else {
      throw new Error('.sb3、.ss2、.scratchscript または .txt ファイルを選んでください。');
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
    showText(useExample ? example : '', useExample ? '星を描く.ss2' : '新規プロジェクト', 'scratch-project');
    source.focus();
  } finally {
    operation = false;
  }
}

get('board-link').addEventListener('click', () => showBoard(true));
get('start-open').addEventListener('click', () => fileInput.click());
get('start-new').addEventListener('click', () => void reset(false));
get('resume').addEventListener('click', () => {
  showBoard(false);
  source.focus({preventScroll:true});
});
get('open-file').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  void loadFile(file);
});
window.addEventListener('paste', event => {
  const file = [...(event.clipboardData?.files ?? [])].find(item => /\.(sb3|ss2|scratchscript)$/i.test(item.name));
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
status.addEventListener('click', () => {
  if (errorIndex !== undefined) jumpTo(errorIndex);
});
format.addEventListener('change', () => {
  const nextVersion = Number(format.value);
  clearTimeout(sourceTimer);
  try {
    const original = source.value;
    const {project} = compile(original);
    const converted = previousFormat?.version === nextVersion ? previousFormat.text :
      (nextVersion === 2 ? toSS2(project) : decompile(project));
    previousFormat = {version: currentVersion, text:original};
    source.value = converted;
    source.setSelectionRange(0,0);
    source.scrollTop = 0;
    source.scrollLeft = 0;
    displayFormat(nextVersion);
    highlightCode();
    updateModel();
    const count = text => [...text].length.toLocaleString('ja-JP');
    notify('SS' + nextVersion + ' に変換しました。' + count(original) + ' 文字 → ' + count(converted) + ' 文字。変換後はコード内の行コメントが省略されます。');
  } catch (error) {
    displayFormat(currentVersion);
    updateModel();
    notify(error.message, true);
  }
});
source.addEventListener('scroll', syncScroll);
new ResizeObserver(syncScroll).observe(source);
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
  const suffix = currentVersion === 2 ? '.ss2' : '.scratchscript';
  download(new Blob([source.value], {type: 'text/plain;charset=utf-8'}), saveName + suffix);
  loadedText = source.value;
});
get('export-sb3').addEventListener('click', () => {
  try {
    const result = compile(source.value);
    const {project} = result;
    if (arrange.checked) arrangeScripts(result, (target,id) => {
      const cached = rendered.get(id);
      const svg = cached && cached.key === scriptKey(target,id) ? cached.svg : drawScript(target,id);
      return svg.viewBox.baseVal;
    });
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
const guideVersion = get('guide-version');
const search = get('guide-search');
function searchGuide() {
  const content = get('docs-content');
  const query = search.value.trim().toLowerCase();
  let matches = 0;
  for (const node of content.querySelectorAll('p,li,pre,h2,h3')) {
    node.hidden = !!query && !node.textContent.toLowerCase().includes(query);
    if (!node.hidden) matches++;
  }
  for (const list of content.querySelectorAll('ul')) list.hidden = !list.querySelector('li:not([hidden])');
  get('matches').textContent = query ? matches + ' 件' : '';
  content.scrollTop = 0;
}
async function loadGuide() {
  const content = get('docs-content');
  const version = guideVersion.value;
  const file = version === 'llm' ? './ss2-llm.md' : version === '2' ? './ss2-guide.md' : './language-guide.md';
  get('guide-file').href = file;
  get('docs-heading').textContent = version === 'llm' ? 'Scratch Script 2 LLM 短縮版' : 'Scratch Script ' + version + ' 言語ガイド';
  search.value = '';
  get('matches').textContent = '';
  content.textContent = '言語ガイドを読み込んでいます…';
  try {
    const response = await fetch(file);
    if (!response.ok) throw new Error();
    const text = await response.text();
    if (version !== guideVersion.value) return;
    renderGuide(content, text);
    searchGuide();
  } catch {
    if (version === guideVersion.value) content.textContent = '言語ガイドを表示できませんでした。ガイドの保存ボタンから開けます。';
  }
}
search.addEventListener('input', searchGuide);
guideVersion.addEventListener('change', loadGuide);
get('open-docs').addEventListener('click', () => {
  guideVersion.value = String(currentVersion);
  guide.showModal();
  void loadGuide();
});

