export function renderGuide(container, markdown) {
  const fragment = document.createDocumentFragment();
  const create = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function inline(node, text) {
    for (const item of text.split(/(\x60[^\x60]+\x60|\*\*[^*]+\*\*)/g)) {
      if (item.startsWith('\x60')) node.append(create('code', item.slice(1, -1)));
      else if (item.startsWith('**')) node.append(create('strong', item.slice(2, -2)));
      else node.append(item);
    }
  }
  let list;
  let code;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\x60{3}/.test(line)) {
      if (code) {
        const pre = create('pre');
        pre.append(create('code', code.join('\n')));
        fragment.append(pre);
        code = undefined;
      } else {
        code = [];
      }
      list = undefined;
    } else if (code) {
      code.push(line);
    } else if (line.startsWith('- ')) {
      if (!list) {
        list = create('ul');
        fragment.append(list);
      }
      const item = create('li');
      inline(item, line.slice(2));
      list.append(item);
    } else {
      list = undefined;
      const heading = line.match(/^(#{1,4}) (.*)$/);
      if (line && heading?.[1] !== '#') {
        const node = create(heading ? 'h' + Math.min(heading[1].length, 3) : 'p');
        inline(node, heading?.[2] ?? line);
        fragment.append(node);
      }
    }
  }
  container.replaceChildren(fragment);
  container.scrollTop = 0;
}
