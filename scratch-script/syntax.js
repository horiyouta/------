const tokensPattern = /[ \t\r\n]+|#[^\n]*|\/\/[^\n]*|"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|[()[\]{}@=,:;]/y;
const JSON_WORDS = new Map([['true', true], ['false', false], ['null', null]]);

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
  function next() {
    while (cursor < source.length) {
      tokensPattern.lastIndex = cursor;
      const raw = tokensPattern.exec(source)?.[0];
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
      if (is('{')) return object();
      if (accept('[')) return separated(']', json);
      if (token.type === 'string' || token.type === 'number') return take().value;
      if (JSON_WORDS.has(token.raw)) return JSON_WORDS.get(take().raw);
      fail('JSON の値が必要です');
    });
  }
  function expression() {
    if (token.type !== 'name' || JSON_WORDS.has(token.raw)) return json();
    return call(false);
  }
  const helpers = new Set(['literal', 'ref', 'menu', 'shadow', 'connected', 'withShadow', 'input', 'field', 'var', 'list', 'broadcast']);
  function call(statement) {
    return nested(() => {
      const {value: name, position} = token;
      typed('name', 'ブロック名');
      expect('(');
      const args = helpers.has(name)
        ? separated(')', expression)
        : separated(')', () => {
          if (!['name', 'string'].includes(token.type)) fail('引数名が必要です');
          const key = take().value;
          expect('=');
          return [key, expression()];
        });
      const id = accept('@') ? typed('string', 'ブロック ID') : undefined;
      const meta = accept('meta') ? object() : undefined;
      const body = [];
      if (statement) {
        if (is('{')) body.push(['SUBSTACK', statements()]);
        if (accept('else')) body.push(['SUBSTACK2', statements()]);
      }
      return {name, position, args, id, meta, body};
    });
  }
  function statements() {
    expect('{');
    const blocks = [];
    while (!accept('}')) {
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
      if (is('state') || is('settings')) {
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

  if (accept('scratch') && typed('number', 'バージョン番号') !== 1) fail('この Scratch Script バージョンに対応していません');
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
  return {project, targets};
}

export const isCall = value => value !== null && typeof value === 'object' &&
  typeof value.name === 'string' && Number.isInteger(value.position) && Array.isArray(value.args) && Array.isArray(value.body);
