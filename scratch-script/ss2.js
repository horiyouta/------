import catalog from './catalog.js';

const names = {
  motion: {
    movesteps:'move', turnright:'right', turnleft:'left', gotoxy:'go', goto:'goTo',
    glidesecstoxy:'glide', glideto:'glideTo', pointindirection:'point', pointtowards:'face',
    changexby:'dx', changeyby:'dy', setx:'setX', sety:'setY', ifonedgebounce:'bounce',
    setrotationstyle:'rotation', xposition:'x', yposition:'y', direction:'direction'
  },
  looks: {
    say:'say', sayforsecs:'sayFor', think:'think', thinkforsecs:'thinkFor', show:'show', hide:'hide',
    switchcostumeto:'costume', nextcostume:'nextCostume', switchbackdropto:'backdrop',
    switchbackdroptoandwait:'backdropWait', nextbackdrop:'nextBackdrop', changeeffectby:'addEffect',
    seteffectto:'effect', cleargraphiceffects:'clearEffects', changesizeby:'grow', setsizeto:'setSize',
    size:'size', gotofrontback:'layer', goforwardbackwardlayers:'shiftLayer',
    costumenumbername:'costumeInfo', backdropnumbername:'backdropInfo'
  },
  sound: {
    play:'play', playuntildone:'playWait', stopallsounds:'silence', changeeffectby:'addSoundFx',
    seteffectto:'soundFx', cleareffects:'clearSoundFx', changevolumeby:'addVolume',
    setvolumeto:'setVolume', volume:'volume'
  },
  event: {
    whenflagclicked:'flag', whenkeypressed:'onKey', whenthisspriteclicked:'click', whenstageclicked:'stageClick',
    whenbackdropswitchesto:'onBackdrop', whengreaterthan:'onGreater', whenbroadcastreceived:'receive',
    broadcast:'send', broadcastandwait:'sendWait'
  },
  control: {
    wait:'wait', repeat:'repeat', forever:'forever', if:'if', if_else:'ifElse', wait_until:'waitUntil',
    repeat_until:'until', stop:'stop', start_as_clone:'onClone', create_clone_of:'clone', delete_this_clone:'deleteClone'
  },
  sensing: {
    touchingobject:'touch', touchingcolor:'touchColor', coloristouchingcolor:'colorsTouch',
    distanceto:'distance', askandwait:'ask', answer:'answer', keypressed:'key', mousedown:'mouseDown',
    mousex:'mx', mousey:'my', setdragmode:'drag', loudness:'loudness', timer:'timer', resettimer:'resetTimer',
    of:'of', current:'date', dayssince2000:'days', username:'user', online:'online'
  },
  operator: {
    add:'add', subtract:'sub', multiply:'mul', divide:'div', random:'rand', gt:'gt', lt:'lt', equals:'eq',
    and:'and', or:'or', not:'not', join:'join', letter_of:'letter', length:'len', contains:'contains',
    mod:'mod', round:'round', mathop:'math'
  },
  data: {
    setvariableto:'set', changevariableby:'inc', showvariable:'showVar', hidevariable:'hideVar',
    addtolist:'push', deleteoflist:'del', deletealloflist:'clear', insertatlist:'insert',
    replaceitemoflist:'put', itemoflist:'item', itemnumoflist:'index', lengthoflist:'count',
    listcontainsitem:'has', showlist:'showList', hidelist:'hideList'
  },
  pen: {
    penDown:'down', penUp:'up', clear:'erase', stamp:'stamp', setPenColorToColor:'color',
    changePenColorParamBy:'addInk', setPenColorParamTo:'ink', changePenSizeBy:'addWidth', setPenSizeTo:'width'
  },
  argument: {reporter_boolean:'boolArg', reporter_string_number:'arg'}
};

export const commands = new Map();
export const aliases = new Map();
for (const [opcode, info] of Object.entries(catalog)) {
  const group = opcode.split('_')[0];
  const suffix = opcode.slice(group.length + 1);
  const name = names[group]?.[suffix] ??
    (info.extension && !suffix.startsWith('menu_') ? group + suffix[0].toUpperCase() + suffix.slice(1) : null);
  if (!name) continue;
  const keys = Object.keys(info.slots);
  if (opcode === 'operator_letter_of') keys.reverse();
  commands.set(name, {opcode, keys, info});
  aliases.set(opcode, name);
}

export const binary = new Map([
  ['||',['or',1]], ['&&',['and',2]], ['==',['eq',3]], ['<',['lt',3]], ['>',['gt',3]],
  ['+',['add',4]], ['-',['sub',4]], ['*',['mul',5]], ['/',['div',5]], ['%',['mod',5]]
]);
const parameters = {letter:['index','text'], arg:['name'], boolArg:['name'], onGreater:['sensor','threshold'],
  touch:['object'],distance:['object'],key:['key'],onKey:['key'],date:['unit']};
export const signature = name => name + '(' + (parameters[name] ??
  commands.get(name).keys.map(key => key.toLowerCase())).join(', ') + ')';
export const makeNode = (name, args, position) => ({name, args, position, body: []});
export function positional(name, values, position, error) {
  const {opcode, keys} = commands.get(name);
  if (values.length !== keys.length)
    error(position, name + ' の引数は ' + keys.length + ' 個です。現在 ' + values.length + ' 個。書式 ' + signature(name));
  return makeNode(opcode, keys.map((key, i) => [key, values[i]]), position);
}

export function suggest(name) {
  function distance(candidate) {
    let row = Array.from({length: candidate.length + 1}, (_, i) => i);
    for (const ch of name.toLowerCase()) {
      const next = [row[0] + 1];
      for (let i = 0; i < candidate.length; i++)
        next.push(Math.min(row[i] + Number(candidate[i].toLowerCase() !== ch), row[i+1]+1, next[i]+1));
      row = next;
    }
    return row.at(-1);
  }
  let best = 3;
  let hint = '';
  if (name.length < 40) for (const candidate of commands.keys()) {
    const score = distance(candidate);
    if (score < best) {
      hint = '。候補 ' + signature(candidate);
      best = score;
    }
  }
  return hint || '。言語ガイドの命令一覧を確認してください';
}

export function procedureLabel(code) {
  return code.replace(/%[snb]/g, '').trim();
}

export function declaration(code, names, warp = false, ids = names) {
  const types = code.match(/%[snb]/g) ?? [];
  return {tagName:'mutation', children:[], proccode:code, argumentids:JSON.stringify(ids),
    argumentnames:JSON.stringify(names), argumentdefaults:JSON.stringify(types.map(t => t === '%b' ? 'false' : '')),
    warp:String(warp)};
}

export function callMutation(proto) {
  const {proccode, argumentids, warp} = proto;
  return {tagName:'mutation', children:[], proccode, argumentids, warp};
}

// Resolve calls after reading the whole sprite, so definitions can follow their callers.
export function resolveProcedures(target, error) {
  const definitions = new Map();
  const calls = [];
  const helper = (name, args, node) => makeNode(name, args, node.position);
  function visit(blocks) {
    for (const node of blocks) {
      const fail = message => error(node.position, message);
      if (node.name === 'def') {
        const [code, names = [], warp = false, ids = names, blockIds] = node.args;
        if (typeof code !== 'string' || !code || node.args.length > 5 || typeof warp !== 'boolean' ||
          ![names, ids].every(list => Array.isArray(list) && list.every(item => typeof item === 'string')))
          fail('定義例 def("進む %s",["歩数"],true)。第3引数は画面再描画を省略するかどうかです');
        const types = code.match(/%[snb]/g) ?? [];
        if (names.length !== types.length || ids.length !== types.length || new Set(ids).size !== ids.length)
          fail(code + ' の %s・%b は計 ' + types.length + ' 個です。引数名と重複しない ID を同じ数にしてください');
        if (blockIds !== undefined && (!Array.isArray(blockIds) || blockIds.length !== ids.length + 1 ||
            !blockIds.every(id => typeof id === 'string' && id)))
          fail('def の第5引数には原型と各引数ブロックの保存 ID を配列で指定してください');
        const parts = ids.map((id, i) => {
          const reporter = types[i] === '%b' ? 'argument_reporter_boolean' : 'argument_reporter_string_number';
          const child = helper(reporter, [['VALUE', names[i]]], node);
          child.id = blockIds?.[i+1];
          return [id, helper('shadow', [child], node)];
        });
        const proto = helper('procedures_prototype', parts, node);
        proto.id = blockIds?.[0];
        proto.meta = {mutation:declaration(code, names, warp, ids)};
        node.name = 'procedures_definition';
        node.args = [['custom_block', helper('shadow', [proto], node)]];
      }
      if (node.name === 'procedures_definition') {
        let proto = node.args.find(([key]) => key === 'custom_block')?.[1];
        if (['shadow','connected'].includes(proto?.name)) proto = proto.args[0];
        const mutation = proto?.meta?.mutation;
        if (mutation?.proccode) {
          if (definitions.has(mutation.proccode)) fail('定義が重複しています。' + mutation.proccode);
          definitions.set(mutation.proccode, mutation);
        }
      }
      if (node.name === 'call') calls.push(node);
      for (const [, body] of node.body) visit(body);
    }
  }
  for (const script of target.scripts) visit(script.blocks);
  for (const node of calls) {
    const [name, ...args] = node.args;
    const matches = [...definitions.values()].filter(item => procedureLabel(item.proccode) === name);
    const proto = definitions.get(name) ?? (matches.length === 1 ? matches[0] : null);
    if (!proto) error(node.position, 'call の定義「' + name + '」を特定できません。同じスプライトに def を置き、%s・%b を含む定義名を指定してください');
    const ids = JSON.parse(proto.argumentids);
    const types = proto.proccode.match(/%[snb]/g) ?? [];
    if (args.length !== ids.length) error(node.position, proto.proccode + ' には ' + ids.length + ' 個の引数が必要です。現在 ' + args.length + ' 個です');
    node.name = 'procedures_call';
    node.meta = {...node.meta, mutation:callMutation(proto)};
    node.args = ids.flatMap((key, i) => {
      const value = args[i];
      if (value === null) return [];
      if (types[i] === '%b') return [[key, helper('connected', [value], node)]];
      const text = data => helper('literal', [10, String(data)], node);
      const input = value?.name ? helper('withShadow', [value, text('')], node) : helper('shadow', [text(value)], node);
      return [[key, input]];
    });
  }
  // New argument reporters are scoped to the definition at the top of their stack.
  // Imported projects can also contain disconnected reporters with saved IDs.
  function checkArgument(node, scope) {
    if (!Array.isArray(node?.args) || !Array.isArray(node.body)) return;
    if (!node.id && ['argument_reporter_boolean','argument_reporter_string_number'].includes(node.name)) {
      const value = node.args[0]?.[1];
      const name = value?.name === 'field' ? value.args[0] : value;
      const required = scope.get(name);
      if (!required) error(node.position, '引数「' + name + '」はこの script に定義されていません。def の引数名を確認してください');
      const actual = node.name === 'argument_reporter_boolean' ? 'boolArg' : 'arg';
      if (actual !== required) error(node.position, '引数の型が違います。' + required + '(' + JSON.stringify(name) + ') を使ってください');
    }
    for (const value of node.args) checkArgument(Array.isArray(value) ? value[1] : value, scope);
    for (const [,body] of node.body) for (const child of body) checkArgument(child, scope);
  }
  for (const {blocks} of target.scripts) {
    const scope = new Map();
    const definition = blocks[0]?.name === 'procedures_definition' ? blocks[0] : null;
    const proto = definition?.args.find(([key]) => key === 'custom_block')?.[1]?.args?.[0];
    const mutation = proto?.meta?.mutation;
    if (mutation?.argumentnames) {
      const types = mutation.proccode.match(/%[snb]/g) ?? [];
      JSON.parse(mutation.argumentnames).forEach((name,i) => scope.set(name, types[i] === '%b' ? 'boolArg' : 'arg'));
    }
    for (const node of blocks) if (node !== definition) checkArgument(node, scope);
  }
}
