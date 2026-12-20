import {compile, decompile} from './language.js';
import {parse, isCall} from './syntax.js';
import {aliases, commands, binary, callMutation, declaration, procedureLabel} from './ss2.js';
import {defaultState} from './starter.js';

const json = JSON.stringify;
const infix = new Map([...binary].map(([op,[name, rank]]) => [name,{op,rank}]));
const plain = /^[A-Za-z_][A-Za-z0-9_]*$/;
const helpers = new Set(['literal','ref','menu','shadow','connected','withShadow','input','field','var','list','broadcast']);
const fieldTables = {VARIABLE:'variables',LIST:'lists',BROADCAST_OPTION:'broadcasts'};
const numericText = value => typeof value === 'string' && Number.isFinite(Number(value)) &&
  String(Number(value)) === value ? Number(value) : value;

function same(left, right) {
  if (left === right) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' ||
      Array.isArray(left) !== Array.isArray(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right,key) && same(left[key], right[key]));
}

function printTarget(target, index, stage, compact) {
  const lines = [(target.isStage ? 'stage ' : 'sprite ') + json(target.name) + ' {'];
  const state = target.state;
  const defaults = defaultState(target.isStage, index);
  const partial = Object.keys(defaults).every(key => Object.hasOwn(state, key));
  const settings = Object.entries(state).filter(([key,value]) => !partial || !same(defaults[key], value));
  if (settings.length || !partial) {
    lines.push(partial ? ' settings {' : ' state {');
    lines.push(settings.map(([key,value]) => '  ' + json(key) + ':' + json(value)).join(',\n'));
    lines.push(' }');
  }
  const defs = new Map();
  const canShorten = compact && !target.orphans.length && !Object.keys(state.comments ?? {}).length;
  const omit = id => canShorten && /^_ss\d+$/.test(id);
  for (const {blocks} of target.scripts) {
    const definition = blocks[0];
    if (definition?.name !== 'procedures_definition') continue;
    const proto = definition.args[0]?.[1]?.args?.[0];
    const mutation = proto?.meta?.mutation;
    if (!mutation) continue;
    const {proccode:code,warp} = mutation;
    const names = JSON.parse(mutation.argumentnames);
    const ids = JSON.parse(mutation.argumentids);
    if (!same(mutation, declaration(code, names, warp === 'true', ids))) continue;
    const values = [code, names, warp === 'true', ids];
    const children = new Map(proto.args);
    const blockIds = [proto.id, ...ids.map(id => children.get(id)?.args?.[0]?.id)];
    if (!blockIds.every(omit)) values.push(blockIds);
    else if (same(ids, names)) values.pop();
    if (values.length === 3 && !values[2]) values.pop();
    if (values.length === 2 && !names.length) values.pop();
    defs.set(code,{mutation, values});
  }
  function resolves(table, name, id) {
    const matching = holder => Object.entries(holder?.[table] ?? {}).filter(([,data]) =>
      (table === 'broadcasts' ? data : data[0]) === name);
    const local = table === 'broadcasts' ? [] : matching(state);
    const matches = local.length ? local : matching(stage);
    return matches.length === 1 && matches[0][0] === id;
  }
  function simple(value, slot, key) {
    if (!isCall(value)) return slot?.fallback?.[0] === 10 ? numericText(value) : value;
    const [first, second] = value.args;
    if (value.name === 'field' && fieldTables[key] && resolves(fieldTables[key], first, second)) return first;
    if (value.name === 'menu' && omit(second) && slot?.kind === 'menu') return first;
    if (value.name === 'withShadow' && second?.name === 'literal' && same(second.args,slot?.fallback)) return first;
    return value;
  }
  function printCall(node) {
    const mutation = node.meta?.mutation;
    const def = defs.get(mutation?.proccode);
    if (!def || !same(mutation, callMutation(def.mutation))) return null;
    const inputs = new Map(node.args);
    const values = JSON.parse(mutation.argumentids).map(id => {
      const value = inputs.get(id);
      if (!value) return null;
      const [first,second] = value.args;
      if (value.name === 'connected') return first;
      if (value.name === 'shadow' && first?.name === 'literal' && first.args[0] === 10) return numericText(first.args[1]);
      if (value.name === 'withShadow' && second?.name === 'literal' && same(second.args,[10,''])) return first;
      return undefined;
    });
    if (values.includes(undefined)) return null;
    const label = procedureLabel(mutation.proccode);
    const unique = [...defs.keys()].filter(code => procedureLabel(code) === label).length === 1;
    return 'call(' + [unique ? label : mutation.proccode, ...values].map(v => print(v)).join(',') + ')';
  }
  function print(node, min = 0, statement = false) {
    if (!isCall(node)) return json(node);
    const {name,args,id,meta} = node;
    const savedId = id && !omit(id) ? '@' + json(id) : '';
    const suffix = savedId + (meta ? ' meta ' + json(meta) : '');
    if (helpers.has(name)) {
      if (name === 'var' && !statement && plain.test(args[0]) && resolves('variables', ...args)) return '$' + args[0];
      return name + '(' + args.map(v => print(v)).join(',') + ')' + suffix;
    }
    if (name === 'procedures_definition') {
      const code = args[0]?.[1]?.args?.[0]?.meta?.mutation?.proccode;
      if (defs.has(code)) return 'def(' + defs.get(code).values.map(v => json(v)).join(',') + ')' + suffix;
    }
    if (name === 'procedures_call' && Object.keys(meta ?? {}).length === 1) {
      const call = printCall(node);
      if (call) return call + savedId;
    }
    let short = aliases.get(name);
    if (name === 'control_if_else' && node.body.some(([key]) => key === 'SUBSTACK2')) short = 'if';
    const command = commands.get(short);
    const byKey = new Map(args);
    if (command && args.length === command.keys.length && command.keys.every(key => byKey.has(key))) {
      const values = command.keys.map(key => simple(byKey.get(key), command.info.slots[key], key));
      if (infix.has(short) && !suffix && !statement) {
        const {op, rank} = infix.get(short);
        const expr = print(values[0], rank) + op + print(values[1], rank + 1);
        return rank < min ? '(' + expr + ')' : expr;
      }
      return short + '(' + values.map(v => print(v)).join(',') + ')' + suffix;
    }
    const named = args.map(([key,val]) => (plain.test(key) ? key : json(key)) + '=' + print(val));
    return name + '(' + named.join(',') + ')' + suffix;
  }
  function body(nodes, indent) {
    return nodes.map(node => {
      let text = indent + print(node, 0, true);
      for (const [key,children] of node.body) {
        text += (key === 'SUBSTACK2' ? ' else' : '') + ' {';
        if (children.length) text += '\n' + body(children, indent + ' ') + '\n' + indent;
        text += '}';
      }
      return text;
    }).join('\n');
  }
  for (const script of target.scripts) {
    lines.push(' script at ' + json(script.xy) + ' {', body(script.blocks, '  '), ' }');
  }
  for (const [id,block] of target.orphans) lines.push(' orphan ' + json(id) + ' ' + json(block));
  return lines.concat('}').join('\n');
}

// Shorten only when rebuilding produces the same saved graph, including implicit IDs and hidden inputs.
export function toSS2(project) {
  const legacy = decompile(project);
  const parsed = parse(legacy);
  const stage = parsed.targets.find(item => item.isStage).state;
  const expected = compile(legacy).project;
  for (const compact of [true, false]) {
    try {
      const targets = parsed.targets.map((target,i) => printTarget(target,i,stage,compact));
      const text = 'ss2\nproject ' + json(parsed.project) + '\n' + targets.join('\n') + '\n';
      if (same(compile(text).project, expected)) return text;
    } catch (error) {
      // A shorthand may be ambiguous or unavailable for imported extension metadata.
      if (!(error instanceof SyntaxError || error instanceof TypeError || error.index !== undefined)) throw error;
    }
  }
  // Preserve irregular extension blocks in the supported named form.
  const text = legacy.replace(/^scratch 1/, 'ss2');
  if (!same(compile(text).project, expected)) throw new Error('SS2 への変換で作品の構造を保持できませんでした。');
  return text;
}
