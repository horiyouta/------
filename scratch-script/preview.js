import renderer from './vendor/scratchblocks/index.js';
import {Block, Comment, Document, Icon, Input, Label, Script} from './vendor/scratchblocks/syntax/index.js';
import catalog from './catalog.js';

const scratchblocks = renderer(window);
scratchblocks.appendStyles();
const has = (object, key) => Object.hasOwn(object ?? {}, key);
const infoFor = opcode => has(catalog, opcode) ? catalog[opcode] : {};
const optionLabels = new Map(Object.entries({
  _mouse_: 'マウスのポインター', _random_: 'どこかの場所', _edge_: '端', _stage_: 'ステージ', _myself_: '自分自身',
  space: 'スペース', 'up arrow': '上向き矢印', 'down arrow': '下向き矢印', 'left arrow': '左向き矢印',
  'right arrow': '右向き矢印', any: 'どれかの', number: '番号', name: '名前',
  'all around': '自由に回転', 'left-right': '左右のみ', "don't rotate": '回転しない',
  all: 'すべてを止める', 'this script': 'このスクリプトを止める', 'other scripts in sprite': 'スプライトの他のスクリプト',
}));

function labelText(value) {
  return String(value ?? '').replace(/[\r\n\t]/g, ' ').slice(0, 250);
}

const dropdown = value => new Input('dropdown', labelText(optionLabels.get(value) ?? value));
const penLabels = {
  pen_setPenSizeTo: 'ペンの太さを %SIZE にする',
  pen_changePenSizeBy: 'ペンの太さを %SIZE ずつ変える',
  pen_setPenColorToColor: 'ペンの色を %COLOR にする',
  pen_setPenColorParamTo: 'ペンの %COLOR_PARAM を %VALUE にする',
  pen_changePenColorParamBy: 'ペンの %COLOR_PARAM を %VALUE ずつ変える'
};
const caption = value => new Label(labelText(value));

function literal(value) {
  const [code, data] = value;
  if (code === 12 || code === 13)
    return new Block({shape: 'reporter', category: code === 12 ? 'variables' : 'list'}, [caption(data)]);
  if (code === 11) return dropdown(data);
  if (code === 9 && /^#[\da-f]{6}$/i.test(data)) return new Input('color', data);
  return new Input(code >= 4 && code <= 8 ? 'number' : 'string', labelText(data));
}

function tokens(text, get) {
  const parts = text.split(/(%[A-Za-z_][A-Za-z0-9_]*|@[\w]+)/g);
  return parts.flatMap(part => {
    if (part.startsWith('%')) return [get(part.slice(1))];
    if (part.startsWith('@') && has(Icon.icons, part.slice(1))) return [new Icon(part.slice(1))];
    return part.trim() ? [caption(part.trim())] : [];
  });
}

export function drawScript(target, root, language = 'ja') {
  const {blocks} = target;
  function chain(id, ancestors) {
    const result = [];
    const visited = new Set(ancestors);
    while (typeof id === 'string' && has(blocks, id) && !visited.has(id)) {
      result.push(renderBlock(id, visited));
      visited.add(id);
      id = blocks[id]?.next;
    }
    return new Script(result);
  }
  function renderBlock(id, ancestors) {
    const block = blocks[id];
    if (Array.isArray(block)) return literal(block);
    const active = new Set([...ancestors, id]);
    const info = infoFor(block.opcode);
    const slots = info.slots ?? {};
    const inputs = block.inputs ?? {};
    const fields = block.fields ?? {};
    function input(name) {
      const field = fields[name];
      const descriptor = inputs[name]?.[1];
      const slot = slots[name];
      if (field) return dropdown(field[0]);
      if (Array.isArray(descriptor)) return literal(descriptor);
      if (typeof descriptor === 'string' && has(blocks, descriptor) && !active.has(descriptor)) {
        const child = blocks[descriptor];
        if (child.shadow && Object.keys(child.fields ?? {}).length === 1 &&
            (slot?.kind === 'menu' || /menu|note|matrix/.test(child.opcode))) {
          return dropdown(Object.values(child.fields)[0][0]);
        }
        return renderBlock(descriptor, active);
      }
      return new Input(slot?.kind === 'boolean' ? 'boolean' : 'string', '');
    }
    function procedure(mutation, definition, get) {
      let argumentIds = [];
      let names = [];
      try {
        argumentIds = JSON.parse(mutation?.argumentids ?? '[]');
        names = JSON.parse(mutation?.argumentnames ?? '[]');
      } catch {
        // Display the procedure label when a legacy mutation has malformed argument arrays.
      }
      let index = 0;
      return String(mutation?.proccode ?? 'カスタムブロック').split(/(%[sbn])/g).flatMap(part => {
        if (!/^%[sbn]$/.test(part)) return part.trim() ? [caption(part.trim())] : [];
        const current = index++;
        if (!definition) return [get(argumentIds[current])];
        return [new Block({shape: part === '%b' ? 'boolean' : 'reporter', category: 'custom-arg'},
          [caption(names[current] ?? '引数')])];
      });
    }
    const template = (language === 'ja' ? info.ja ?? penLabels[block.opcode] : undefined) ?? info.template;
    let shape = info.shape ?? 'stack';
    let children;
    if (block.opcode === 'procedures_definition') {
      const proto = has(blocks, inputs.custom_block?.[1]) ? blocks[inputs.custom_block[1]] : null;
      children = [caption(language === 'ja' ? '定義' : 'define'),
        new Block({shape: 'stack', category: 'custom'}, procedure(proto?.mutation, true, input))];
    } else if (block.opcode === 'procedures_call' || block.opcode === 'procedures_prototype') {
      children = procedure(block.mutation, block.opcode === 'procedures_prototype', input);
    } else if (block.opcode.startsWith('argument_reporter_') || /^data_(variable|listcontents)$/.test(block.opcode)) {
      children = [caption(Object.values(fields)[0]?.[0])];
    } else if (template) {
      children = tokens(template, input);
      if (language === 'ja' && block.opcode === 'sensing_of' && !info.ja)
        children = [input('OBJECT'), caption('の'), input('PROPERTY')];
    } else {
      children = [caption(block.opcode), ...new Set([...Object.keys(fields), ...Object.keys(inputs)]
        .filter(key => !/^SUBSTACK2?$/.test(key)))].flatMap(item => typeof item === 'string' ? [input(item)] : [item]);
    }
    if (block.opcode === 'control_stop' && block.mutation?.hasnext === 'true') shape = 'stack';
    if (has(inputs, 'SUBSTACK') || info.stack?.includes('SUBSTACK')) {
      children.push(chain(inputs.SUBSTACK?.[1], active));
      if (/^control_(repeat|repeat_until|forever)$/.test(block.opcode)) children.push(new Icon('loopArrow'));
    }
    if (has(inputs, 'SUBSTACK2') || info.stack?.includes('SUBSTACK2')) {
      children.push(caption(language === 'ja' ? 'でなければ' : 'else'), chain(inputs.SUBSTACK2?.[1], active));
    }
    const note = has(target.comments, block.comment) ? target.comments[block.comment] : null;
    return new Block({shape, category: info.category ?? 'obsolete'}, children,
      note?.text ? new Comment(labelText(note.text), true) : null);
  }
  const svg = scratchblocks.render(new Document([chain(root, new Set())]), {style: 'scratch3', scale: 1});
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Scratch ブロックのプレビュー');
  return svg;
}
