import {commands, binary, makeNode, positional, resolveProcedures, suggest, signature} from './ss2.js';
import catalog from './catalog.js';

const tokensPattern = /[\s]+|#[^\n]*|\/\/[^\n]*|"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"|(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|\$[\p{L}_][\p{L}\p{M}\p{N}_]*|[A-Za-z_][A-Za-z0-9_]*|==|&&|\|\||[()[\]{}@=,:;+\-*\/%<>!]/uy;
const JSON_WORDS = new Map([['true', true], ['false', false], ['null', null]]);
const unsupported = new Map([['!=','!(a==b)'],['>=','!(a<b)'],['<=','!(a>b)']]);

export class SourceError extends Error {
  constructor(message, source, index) {
    const before = source.slice(0, index);
    super(message + '（' + (before.split('\n').length) + '行 ' + (index - before.lastIndexOf('\n')) + '列）');
    this.index = index;
  }
}

export function parse(source) {
  let cursor = 0;
  let depth = 0;
  let version = 1;
  let explicitVersion = false;
  const error = (index, message) => { throw new SourceError(message, source, index); };
  function next() {
    while (cursor < source.length) {
      tokensPattern.lastIndex = cursor;
      const raw = tokensPattern.exec(source)?.[0];
      const pair = source.slice(cursor,cursor+2);
      if (version === 2 && unsupported.has(pair)) error(cursor, '「' + pair + '」は ' + unsupported.get(pair) + ' と書いてください');
      if (!raw) throw new SourceError('解釈できない文字、または閉じていない文字列があります', source, cursor);
      const position = cursor;
      cursor += raw.length;
      if (/^\s|^#|^\/\//.test(raw)) continue;
      if (/^"|^-?\d/.test(raw)) {
        const value = JSON.parse(raw);
        if (typeof value === 'number' && !Number.isFinite(value))
          throw new SourceError('有限の数値を使ってください', source, position);
        return {type: typeof value, value, raw, position};
      }
      return {type: /^[A-Za-z_]/.test(raw) ? 'name' : raw, raw, value: raw, position};
    }
    return {type: 'eof', raw: '', position: cursor};
  }
  let token = next();
  const fail = message => { throw new SourceError(message, source, token.position); };
  const is = raw => token.raw === raw;
  function take() {
    const current = token;
    token = next();
    return current;
  }
  function accept(raw) {
    if (!is(raw)) return false;
    take();
    return true;
  }
  function expect(raw) {
    if (!accept(raw)) fail('「' + raw + '」が必要です');
  }
  function typed(type, label) {
    if (token.type !== type) fail(label + 'が必要です');
    return take().value;
  }
  function nested(callback) {
    if (++depth > 160) fail('入れ子の深さが上限を超えています');
    try { return callback(); } finally { depth--; }
  }
  function separated(end, item) {
    const items = [];
    while (!is(end)) {
      items.push(item());
      if (!accept(',')) break;
    }
    expect(end);
    return items;
  }
  function object() {
    expect('{');
    const entries = separated('}', () => {
      const key = typed('string', '二重引用符つきの JSON キー');
      expect(':');
      return [key, json()];
    });
    if (new Set(entries.map(([key]) => key)).size !== entries.length) fail('JSON キーが重複しています');
    return Object.fromEntries(entries);
  }
  function json() {
    return nested(() => {
      if (accept('-')) return -typed('number', '負号に続く数値');
      if (is('{')) return object();
      if (accept('[')) return separated(']', json);
      if (token.type === 'string' || token.type === 'number') return take().value;
      if (JSON_WORDS.has(token.raw)) return JSON_WORDS.get(take().raw);
      fail('JSON の値が必要です');
    });
  }
  function atom() {
    const start = token.position;
    if (version === 2) {
      if (token.raw.startsWith('$')) return makeNode('var', [take().raw.slice(1)], start);
      if (accept('(')) {
        const value = expression();
        expect(')');
        return value;
      }
      if (accept('!')) return positional('not', [expression(6)], start, error);
    }
    return token.type === 'name' && !JSON_WORDS.has(token.raw) ? call(false) : json();
  }
  function expression(min = 1) {
    return nested(() => {
      let value = atom();
      while (version === 2 && binary.has(token.raw)) {
        const [name, precedence] = binary.get(token.raw);
        if (precedence < min) break;
        const op = take();
        value = positional(name, [value, expression(precedence + 1)], op.position, error);
      }
      if (version === 2 && is('=')) fail('等しいか比較するには == を使います。変数への代入は set("名前",値) です');
      return value;
    });
  }
  const helpers = new Set(['literal', 'ref', 'menu', 'shadow', 'connected', 'withShadow', 'input', 'field', 'var', 'list', 'broadcast']);
  function call(statement) {
    return nested(() => {
      const {value: name, position} = token;
      typed('name', 'ブロック名');
      if (!explicitVersion && (commands.has(name) || name === 'def' || name === 'call')) version = 2;
      const short = version === 2 && commands.has(name);
      const custom = version === 2 && (name === 'def' || name === 'call');
      if (version === 2 && !short && !custom && !helpers.has(name) && !Object.hasOwn(catalog, name) && !name.includes('_'))
        error(position, '未知の命令「' + name + '」' + suggest(name));
      if (custom && !statement) error(position, name + ' は独立した命令として書いてください');
      expect('(');
      let args;
      if (short || custom || helpers.has(name)) {
        args = [];
        while (!is(')')) {
          if (token.type === 'eof' || is('}')) error(position, name + ' の閉じ括弧「)」が必要です');
          if (short && token.type === 'name' && /^\s*=(?!=)/.test(source.slice(cursor)))
            fail('SS2 では引数名を省きます。書式 ' + signature(name));
          args.push(expression());
          if (!accept(',')) break;
        }
        if (!accept(')')) fail(name + ' の引数の区切り「,」または閉じ括弧「)」が必要です');
      } else {
        args = separated(')', () => {
          if (!['name', 'string'].includes(token.type)) fail('引数名が必要です');
          const key = take().value;
          expect('=');
          return [key, expression()];
        });
      }
      const id = accept('@') ? typed('string', 'ブロック ID') : undefined;
      const meta = accept('meta') ? object() : undefined;
      const body = [];
      if (statement) {
        if (is('{')) body.push(['SUBSTACK', statements()]);
        if (accept('else')) body.push(['SUBSTACK2', statements()]);
      }
      const node = short ? positional(name, args, position, error) : makeNode(name, args, position);
      if (short) {
        const info = commands.get(name).info;
        if (!id && info.stack.length && !body.some(([key]) => key === 'SUBSTACK'))
          error(position, name + ' の本体を { … } で囲んでください。例 ' + signature(name) + ' { move(10) }');
        if (body.length && !info.stack.length) error(position, name + ' には { … } を付けられません');
        if (body.some(([key]) => key === 'SUBSTACK2')) {
          if (!['if','ifElse'].includes(name)) error(position, 'else は if の直後に置いてください');
          node.name = 'control_if_else';
        }
        if (!statement && !['boolean','reporter'].includes(info.shape))
          error(position, name + ' は値として使えません。命令を別の行に置いてください');
        for (const [key,value] of node.args) {
          const slot = info.slots[key];
          if (slot.kind === 'field' && isCall(value) && value.name !== 'field')
            error(value.position, name + ' の ' + key + ' は固定の選択欄です。名前を "…" で囲んでください');
          if (slot.kind === 'field' && slot.choices && !isCall(value) && !slot.choices.includes(value) &&
              !['PROPERTY','KEY_OPTION'].includes(key))
            error(position, name + ' の ' + key + ' は次から選んでください。' + slot.choices.map(v => JSON.stringify(v)).join(', '));
        }
      }
      return {...node, id, meta, body};
    });
  }
  function statements() {
    expect('{');
    const blocks = [];
    while (!accept('}')) {
      if (token.type === 'eof') fail('スクリプトの閉じ括弧「}」が必要です');
      blocks.push(call(true));
      accept(';');
    }
    return blocks;
  }
  function script() {
    expect('script');
    const xy = accept('at') ? json() : undefined;
    if (xy !== undefined && !(Array.isArray(xy) ? (
      xy.length === 0 || (xy.length === 2 && xy.every(value => typeof value === 'number'))
    ) : xy && typeof xy === 'object' && Object.keys(xy).every(key => key === 'x' || key === 'y')))
      fail('script at には座標 [x, y] が必要です');
    return {xy, blocks: statements()};
  }
  function target() {
    const isStage = take().raw === 'stage';
    const name = typed('string', '名前');
    const result = {name, isStage, scripts: [], orphans: []};
    expect('{');
    while (!accept('}')) {
      if (!explicitVersion && (is('vars') || is('lists'))) version = 2;
      if (version === 2 && (is('vars') || is('lists'))) {
        const table = take().raw === 'vars' ? 'variables' : 'lists';
        if (!result.state) {
          result.state = {};
          result.partialState = true;
        }
        if (Object.hasOwn(result.state,table)) fail(table + ' が重複しています');
        const values = object();
        const scalar = value => ['number','boolean','string'].includes(typeof value);
        result.state[table] = Object.fromEntries(Object.entries(values).map(([key,value]) => {
          if (table === 'lists' ? !Array.isArray(value) || !value.every(scalar) : !scalar(value))
            fail(key + ' の初期値を確認してください。変数は数値・文字列・真偽値、リストはその配列です');
          const id = (isStage ? 'g' : 's') + (table === 'lists' ? 'l' : 'v') + ':' +
            encodeURIComponent(name) + ':' + encodeURIComponent(key);
          return [id, [key,value]];
        }));
      } else if (is('state') || is('settings')) {
        if (result.state) fail('state が重複しています');
        result.partialState = take().raw === 'settings';
        result.state = object();
      } else if (accept('orphan')) {
        result.orphans.push([typed('string', 'ブロック ID'), json()]);
      } else {
        result.scripts.push(script());
      }
    }
    return result;
  }

  explicitVersion = is('ss2') || is('scratch');
  if (accept('ss2')) version = 2;
  else if (accept('scratch')) version = typed('number', 'バージョン番号');
  else if (commands.has(token.raw) || ['call','def'].includes(token.raw)) version = 2;
  if (![1,2].includes(version)) fail('この Scratch Script バージョンに対応していません');
  const project = accept('project') ? object() : undefined;
  const targets = [];
  const loose = [];
  const bare = [];
  while (token.type !== 'eof') {
    if (is('stage') || is('sprite')) targets.push(target());
    else if (is('script')) loose.push(script());
    else {
      bare.push(call(true));
      accept(';');
    }
  }
  if (targets.length && (loose.length || bare.length)) fail('script を stage または sprite の中に書いてください');
  if (loose.length && bare.length) fail('ブロックを script { … } の内側に書いてください');
  if (targets.filter(item => item.isStage).length > 1) fail('stage は1つだけ定義できます');
  if (!targets.length) targets.push({name: 'スプライト1', isStage: false,
    scripts: bare.length ? [{blocks: bare}] : loose, orphans: []});
  if (!targets.some(item => item.isStage)) targets.unshift({name: 'Stage', isStage: true, scripts: [], orphans: []});
  if (version === 2) for (const item of targets) resolveProcedures(item, error);
  return {project, targets, version};
}

export const isCall = value => value !== null && typeof value === 'object' &&
  typeof value.name === 'string' && Number.isInteger(value.position) && Array.isArray(value.args) && Array.isArray(value.body);
