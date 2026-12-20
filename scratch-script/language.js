import catalog from './catalog.js';
import {defaultProject, defaultState} from './starter.js';
import {parse, SourceError, isCall} from './syntax.js';
import {aliases, signature} from './ss2.js';

const own = (object, key) => Object.hasOwn(object ?? {}, key);
const entry = opcode => own(catalog, opcode) ? catalog[opcode] : {};
const quote = JSON.stringify;
const same = (a, b) => quote(a) === quote(b);
const identifier = name => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : quote(name);
const structures = new Set(['opcode', 'next', 'parent', 'inputs', 'fields', 'shadow', 'topLevel', 'x', 'y']);
const symbolTables = {11: 'broadcasts', 12: 'variables', 13: 'lists'};
const symbolFields = {BROADCAST_OPTION: 11, VARIABLE: 12, LIST: 13};
const numeric = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const svgNumber = value => typeof value === 'string' && numeric.test(value) && String(Number(value)) === value ? Number(value) : value;
const dictionaries = () => Object.create(null);

function primitive(slot, value) {
  const [code, sample] = slot.fallback;
  return [code, typeof sample === 'number' && typeof value === 'number' ? value : String(value)];
}

export function compile(source) {
  const parsed = parse(source);
  const definition = {...(parsed.project ?? defaultProject)};
  const meta = definition.meta;
  if (meta !== undefined && (meta === null || typeof meta !== 'object' || Array.isArray(meta)))
    throw new Error('project の meta は JSON オブジェクトで指定してください。');
  definition.meta = {...defaultProject.meta, ...meta};
  if (typeof definition.meta.semver !== 'string' || !/^3\.[0-9]+\.[0-9]+$/.test(definition.meta.semver))
    throw new Error('project の meta.semver は "3.0.0" のような Scratch 3 の形式で指定してください。');
  const targets = parsed.targets.map((target, index) => ({
    ...(!target.state || target.partialState ? defaultState(target.isStage, index) : {}), ...target.state,
    name: target.name, isStage: target.isStage, blocks: dictionaries()
  }));
  const stage = targets.find(target => target.isStage);
  const usedExtensions = new Set();
  const view = [];
  function compileTarget(target, targetSource) {
    const reserved = new Set(targetSource.orphans.map(([id]) => id));
    const errors = (node, message) => { throw new SourceError(message, source, node.position); };
    function reserve(node) {
      if (!isCall(node)) return;
      const id = node.name === 'menu' ? node.args[1] : node.id;
      if (id !== undefined) {
        if (typeof id !== 'string' || !id || reserved.has(id)) errors(node, 'ブロック ID が空か、重複しています');
        reserved.add(id);
      }
      for (const value of node.args) reserve(Array.isArray(value) ? value[1] : value);
      for (const [, subtree] of node.body) subtree.forEach(reserve);
    }
    for (const script of targetSource.scripts) script.blocks.forEach(reserve);
    for (const [id, block] of targetSource.orphans) {
      if (own(target.blocks, id)) throw new Error('ブロック ID が重複しています：' + id);
      target.blocks[id] = block;
    }
    let serial = 0;
    function allocate() {
      let id;
      do { id = '_ss' + ++serial; } while (reserved.has(id));
      reserved.add(id);
      return id;
    }
    function symbol(code, name, id, node) {
      if (typeof name !== 'string' || (id !== undefined && typeof id !== 'string' && id !== null))
        errors(node, '名前と ID は文字列で指定してください');
      if (id !== undefined) return [code, name, id];
      const table = symbolTables[code];
      const matching = holder => Object.entries(holder[table] ?? {}).filter(([, value]) =>
        (code === 11 ? value : value?.[0]) === name);
      const local = matching(code === 11 ? stage : target);
      const matches = local.length || target === stage || code === 11 ? local : matching(stage);
      if (!matches.length && parsed.version === 2) {
        const hint = code === 11 ? 'stage 内に settings {"broadcasts":{"m":' + quote(name) + '}}' :
          (code === 12 ? 'vars {' + quote(name) + ':0}' : 'lists {' + quote(name) + ':[]}');
        errors(node, '「' + name + '」が未定義です。名前の綴りを確認するか、script の外に ' + hint + ' を宣言してください');
      }
      if (matches.length !== 1) errors(node, '「' + name + '」を一意に特定できません。state または ID を確認してください');
      return [code, name, matches[0][0]];
    }
    const symbolCodes = {var: 12, list: 13, broadcast: 11};
    const symbolDescriptor = (value, code) => symbol(code, value.args[0], value.args[1], value);
    function literal(value) {
      if (!Number.isInteger(value.args[0]) || value.args.length < 2 || value.args.some(isCall))
        errors(value, 'literal に型番号と JSON 値を指定してください');
      return value.args;
    }
    function descriptor(value, parent, shadow, at) {
      if (value === null) return null;
      if (!isCall(value)) errors(at, '入力にはブロック、literal(…) または null が必要です');
      if (value.name === 'literal') return literal(value);
      if (value.name === 'ref') {
        if (value.args.length !== 1 || typeof value.args[0] !== 'string') errors(value, 'ref にはブロック ID が必要です');
        return value.args[0];
      }
      if (own(symbolCodes, value.name)) return symbolDescriptor(value, symbolCodes[value.name]);
      return emit(value, parent, shadow, false, {});
    }
    function encodeInput(value, slot, parent, node, key) {
      const alias = aliases.get(node.name);
      const label = parsed.version === 2 && alias ? alias : node.name;
      const keys = Object.keys(entry(node.name).slots ?? {});
      const invalid = () => {
        if (node.name === 'procedures_call') {
          const proc = node.meta?.mutation;
          errors(node, '呼び出し「' + (proc?.proccode ?? '') + '」の引数「' + key +
            '」を確認してください。定義の argumentids ' + (proc?.argumentids ?? '[]') +
            ' に合わせ、値は shadow(literal(10,"1"))、式は withShadow(var("値"),literal(10,"")) と書きます');
        }
        const hint = parsed.version === 2 && alias ? signature(alias) : node.name + '(' + keys.map(k => k + '=…').join(', ') + ')';
        errors(node, label + ' に未知の引数「' + key + '」があります。書式 ' + hint);
      };
      let booleanSlot = slot?.kind === 'boolean';
      if (node.name === 'procedures_call' && node.meta?.mutation?.argumentids) {
        const mutation = node.meta.mutation;
        let ids;
        try { ids = JSON.parse(mutation.argumentids); } catch { invalid(); }
        if (!Array.isArray(ids) || !ids.includes(key)) invalid();
        const index = ids.indexOf(key);
        booleanSlot = mutation.proccode?.match(/%[snb]/g)?.[index] === '%b';
      }
      if (booleanSlot) {
        let active = value;
        if (isCall(value) && ['connected','shadow','withShadow','input'].includes(value.name))
          active = value.args[value.name === 'input' ? 1 : 0];
        if (active !== null && active?.name !== 'ref' && entry(active?.name).shape !== 'boolean') {
          const variable = quote(active?.name === 'var' ? active.args[0] : 'flag');
          const read = active?.name === 'var' && /^[\p{L}_][\p{L}\p{M}\p{N}_]*$/u.test(active.args[0]) ?
            '$' + active.args[0] : 'var(' + variable + ')';
          const example = parsed.version === 2 ? read + ' == "true"' :
            'operator_equals(OPERAND1=var(' + variable + '), OPERAND2="true")';
          const location = parsed.version === 2 ? (node.name === 'procedures_call' ? 'call("' + node.meta.mutation.proccode + '") の %b' : label) : label + ' の ' + key;
          errors(isCall(active) ? active : node, location + ' には六角形の真偽ブロックが必要です。文字列なら ' +
            example + '、0/1 なら比較する値を 1 にしてください');
        }
      }
      if (isCall(value)) {
        const args = value.args;
        switch (value.name) {
          case 'input': {
            const [mode, active, fallback] = args;
            if (![1, 2, 3].includes(mode) || args.length !== (mode === 3 ? 3 : 2))
              errors(value, 'input の接続モードは 1、2、3 のいずれかです');
            return [mode, descriptor(active, parent, mode === 1, value),
              ...(mode === 3 ? [descriptor(fallback, parent, true, value)] : [])];
          }
          case 'shadow': case 'connected':
            if (args.length !== 1) errors(value, '引数を1つ指定してください');
            return [value.name === 'shadow' ? 1 : 2, descriptor(args[0], parent, value.name === 'shadow', value)];
          case 'withShadow':
            if (args.length !== 2) errors(value, 'ブロックと隠れた既定値の両方を指定してください');
            return [3, descriptor(args[0], parent, false, value), descriptor(args[1], parent, true, value)];
          case 'menu':
            if (slot?.kind !== 'menu' || args.length < 1 || args.length > 2 ||
              (args[1] !== undefined && typeof args[1] !== 'string'))
              errors(value, 'menu は対応する入力に menu(値, "ID") として使います');
            return [1, menuBlock(slot, args[0], parent, args[1])];
          case 'literal': return [1, literal(value)];
          case 'broadcast': return [1, symbolDescriptor(value, 11)];
        }
        if (!slot) invalid();
        const active = descriptor(value, parent, false, node);
        if (slot.kind === 'literal') return [3, active, slot.fallback];
        if (slot.kind === 'menu') return [3, active, menuBlock(slot, slot.sample, parent)];
        return [2, active];
      }
      if (!slot) invalid();
      if (value === null) return [2, null];
      if (slot.kind === 'menu') return [1, menuBlock(slot, value, parent)];
      if (slot.kind === 'boolean') errors(node, key + ' には真偽ブロックを指定してください');
      if (slot.kind === 'literal') {
        if (slot.fallback[0] === 11) return [1, symbol(11, value, undefined, node)];
        return [1, primitive(slot, value)];
      }
      return [1, [typeof value === 'number' ? 4 : 10, String(value)]];
    }
    function menuBlock(slot, value, parent, id = allocate()) {
      target.blocks[id] = {opcode: slot.opcode, next: null, parent, inputs: {}, fields: {[slot.field]: [value, null]},
        shadow: true, topLevel: false};
      return id;
    }
    function sequence(nodes, parent, xy) {
      let head = null;
      let previous = parent;
      for (const node of nodes) {
        if (parsed.version === 2 && !node.id) {
          const shape = entry(node.name).shape;
          if ((shape === 'hat' || node.name === 'procedures_definition') && previous !== null)
            errors(node, 'イベントや def は新しい script { … } の先頭に置いてください');
          if (['reporter','boolean'].includes(shape) && (parent !== null || nodes.length !== 1))
            errors(node, '値を返すブロックは命令の引数か単独の script に置いてください');
        }
        const id = emit(node, previous, false, previous === null, head === null ? xy : {});
        if (head !== null) {
          if (Array.isArray(target.blocks[previous])) errors(node, '変数やリストのレポーターは単独の script に置いてください');
          target.blocks[previous].next = id;
        }
        head ??= id;
        previous = id;
      }
      return head;
    }
    function emit(node, parent, shadow, topLevel, xy) {
      const {name, args, meta, body} = node;
      const id = node.id ?? allocate();
      if (own(target.blocks, id)) errors(node, 'ブロック ID が重複しています');
      if (name === 'var' || name === 'list' || name === 'literal') {
        if (!topLevel) errors(node, 'このレポーターは単独の script または値の入力として使います');
        const value = name === 'literal' ? literal(node) : symbolDescriptor(node, symbolCodes[name]);
        if (meta || body.length) errors(node, 'このレポーターに meta や本体は指定できません');
        target.blocks[id] = [...value, ...(name === 'literal' ? [] : [xy.x ?? 0, xy.y ?? 0])];
        return id;
      }
      if (args.some(item => !Array.isArray(item) || typeof item[0] !== 'string'))
        errors(node, 'この構文はブロックの入力内で使います');
      if (meta && Object.keys(meta).some(key => structures.has(key))) errors(node, 'meta にブロック構造のキーは指定できません');
      const {slots, extension} = entry(name);
      if (extension && (parsed.project === undefined || node.id === undefined)) usedExtensions.add(extension);
      const block = {opcode: name, next: null, parent, inputs: dictionaries(), fields: dictionaries(),
        shadow, topLevel, ...xy, ...meta};
      target.blocks[id] = block;
      const seen = new Set();
      for (const [key, value] of args) {
        if (seen.has(key)) errors(node, '引数「' + key + '」が重複しています');
        seen.add(key);
        const slot = slots?.[key];
        const isField = isCall(value) && value.name === 'field';
        if (isField || (slot?.kind === 'field' && !isCall(value))) {
          if (isField && (!value.args.length || value.args.some(isCall))) errors(value, 'field には JSON 値が必要です');
          const code = symbolFields[key];
          block.fields[key] = isField ? value.args
            : code ? symbol(code, value, undefined, node).slice(1) : [value, null];
        } else {
          block.inputs[key] = encodeInput(value, slot, id, node, key);
        }
      }
      for (const [key, blocks] of body) {
        if (seen.has(key)) errors(node, key + ' が重複しています');
        block.inputs[key] = blocks.length ? [2, sequence(blocks, id, {})] : [1, null];
      }
      if (name === 'control_stop' && own(block.fields, 'STOP_OPTION') &&
          (node.id === undefined || own(block.mutation, 'hasnext'))) {
        const hasnext = String(block.fields.STOP_OPTION[0] === 'other scripts in sprite');
        block.mutation = {...(block.mutation ?? {tagName: 'mutation', children: []}), hasnext};
      }
      return id;
    }
    const roots = targetSource.scripts.map(({blocks, xy}, index) => {
      const coords = xy === undefined ? {x: 48 + Math.floor(index / 5) * 320, y: 48 + (index % 5) * 220}
        : Array.isArray(xy) ? (xy.length ? {x: xy[0], y: xy[1]} : {}) : xy;
      return {id: sequence(blocks, null, coords), position: blocks[0]?.position ?? 0};
    }).filter(root => root.id !== null);
    view.push({roots});
  }
  targets.forEach((target, index) => compileTarget(target, parsed.targets[index]));
  if (usedExtensions.size) definition.extensions = [...new Set([...(definition.extensions ?? []), ...usedExtensions])];
  return {project: {...definition, targets}, view, version:parsed.version};
}

export function decompile(project) {
  if (!project || !Array.isArray(project.targets) || project.targets.filter(target => target?.isStage).length !== 1)
    throw new Error('Scratch 3 のステージを含む project.json が必要です。');
  const {targets, ...definition} = project;
  const sections = targets.map(target => {
    const {name, isStage, blocks, ...state} = target;
    if (typeof name !== 'string' || !blocks || typeof blocks !== 'object' || Array.isArray(blocks))
      throw new Error('スプライトの名前または blocks が見つかりません。');
    const emitted = new Set();
    const lines = [(isStage ? 'stage ' : 'sprite ') + quote(name) + ' {'];
    lines.push('  state ' + JSON.stringify(state, null, 2).split('\n').join('\n  '));
    const coordinates = block => {
      const xy = Object.fromEntries(['x', 'y'].filter(key => own(block, key)).map(key => [key, block[key]]));
      return own(xy, 'x') && own(xy, 'y') && typeof xy.x === 'number' && typeof xy.y === 'number' ? [xy.x, xy.y] : xy;
    };
    function normal(id, parent, shadow, root = false) {
      const block = own(blocks, id) && blocks[id];
      return block && !Array.isArray(block) && typeof block.opcode === 'string' &&
        /^[A-Za-z_][A-Za-z0-9_]*$/.test(block.opcode) && block.topLevel === root &&
        block.shadow === shadow && block.parent === parent && block.inputs && block.fields &&
        (root || (!own(block, 'x') && !own(block, 'y')));
    }
    function canWalk(id, parent, root = false) {
      const visited = new Set();
      while (id !== null) {
        if (emitted.has(id) || visited.has(id) || !normal(id, parent, false, root)) return false;
        visited.add(id);
        root = false;
        parent = id;
        id = blocks[id].next;
      }
      return true;
    }
    function inline(value, parent, shadow) {
      if (value === null) return 'null';
      if (Array.isArray(value)) {
        if (value[0] === 12 || value[0] === 13) {
          if (value.length === 3) return (value[0] === 12 ? 'var' : 'list') + '(' + value.slice(1).map(quote).join(', ') + ')';
        }
        if (value[0] === 11 && value.length === 3) return 'broadcast(' + value.slice(1).map(quote).join(', ') + ')';
        return 'literal(' + value.map(quote).join(', ') + ')';
      }
      if (!emitted.has(value) && normal(value, parent, shadow) && blocks[value].next === null)
        return blockText(value, '', false);
      return 'ref(' + quote(value) + ')';
    }
    function inputText(tuple, slot, id) {
      const [mode, active, fallback] = tuple;
      if (mode === 1) {
        if (slot?.kind === 'literal' && Array.isArray(active)) {
          const value = active[0] === 10 ? active[1] : svgNumber(active[1]);
          if (active[0] !== 11 && value !== undefined && same(primitive(slot, value), active)) return quote(value);
          if (active[0] === 11 && active.length === 3) return inline(active, id, true);
        }
        if (slot?.kind === 'menu' && typeof active === 'string' && !emitted.has(active) && normal(active, id, true)) {
          const menu = blocks[active];
          if (menu.opcode === slot.opcode && menu.next === null && !Object.keys(menu.inputs).length &&
            Object.keys(menu).every(key => structures.has(key)) && Object.keys(menu.fields).length === 1 &&
            Array.isArray(menu.fields[slot.field]) && menu.fields[slot.field].length === 2 && menu.fields[slot.field][1] === null) {
            emitted.add(active);
            return 'menu(' + quote(menu.fields[slot.field][0]) + ', ' + quote(active) + ')';
          }
        }
        return 'shadow(' + inline(active, id, true) + ')';
      }
      const value = inline(active, id, false);
      if (mode === 3) return 'withShadow(' + value + ', ' + inline(fallback, id, true) + ')';
      if (slot?.kind === 'boolean' && active !== null && !value.startsWith('ref(')) return value;
      return 'connected(' + value + ')';
    }
    function blockText(id, indent, withBody = true) {
      emitted.add(id);
      const block = blocks[id];
      const info = entry(block.opcode);
      const args = [];
      const body = [];
      for (const [key, field] of Object.entries(block.fields)) {
        const simple = info.slots?.[key]?.kind === 'field' && !symbolFields[key] && field.length === 2 && field[1] === null;
        args.push(identifier(key) + '=' + (simple ? quote(field[0]) : 'field(' + field.map(quote).join(', ') + ')'));
      }
      for (const [key, tuple] of Object.entries(block.inputs)) {
        if (withBody && (key === 'SUBSTACK' || key === 'SUBSTACK2') && (
          (tuple[0] === 2 && typeof tuple[1] === 'string' && canWalk(tuple[1], id)) ||
          (tuple[0] === 1 && tuple[1] === null))) {
          body.push([key, tuple[1]]);
        } else {
          args.push(identifier(key) + '=' + inputText(tuple, info.slots?.[key], id));
        }
      }
      const extra = Object.fromEntries(Object.entries(block).filter(([key]) => !structures.has(key)));
      let result = indent + block.opcode + '(' + args.join(', ') + ') @ ' + quote(id);
      if (Object.keys(extra).length) result += ' meta ' + quote(extra);
      body.sort(([a], [b]) => a.localeCompare(b));
      for (const [key, start] of body) result += (key === 'SUBSTACK2' ? ' else' : '') + ' {' +
        (start ? '\n' + chain(start, indent + '  ').join('\n') + '\n' + indent : '') + '}';
      return result;
    }
    function chain(id, indent) {
      const blockLines = [];
      while (id !== null) {
        blockLines.push(blockText(id, indent));
        id = blocks[id].next;
      }
      return blockLines;
    }
    for (const [id, block] of Object.entries(blocks)) {
      if (emitted.has(id)) continue;
      if (Array.isArray(block) && block.length === 5 && [12, 13].includes(block[0]) &&
        block.slice(3).every(value => typeof value === 'number')) {
        lines.push('', '  script at ' + quote(block.slice(3)) + ' {',
          '    ' + inline(block.slice(0, 3), null, false) + ' @ ' + quote(id), '  }');
        emitted.add(id);
      } else if (block?.topLevel && canWalk(id, null, true)) {
        lines.push('', '  script at ' + quote(coordinates(block)) + ' {', ...chain(id, '    '), '  }');
      }
    }
    for (const [id, block] of Object.entries(blocks)) {
      if (!emitted.has(id)) lines.push('  orphan ' + quote(id) + ' ' + quote(block));
    }
    lines.push('}');
    return lines.join('\n');
  });
  return 'scratch 1\nproject ' + JSON.stringify(definition, null, 2) + '\n\n' + sections.join('\n\n') + '\n';
}
