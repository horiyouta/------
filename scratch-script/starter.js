const backdrop = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><path fill="#fff" d="M0 0h480v360H0z"/></svg>';
const costume = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><path d="M12 10L71 40 12 70 24 40Z" fill="#8759ed" stroke="#6336b9" stroke-width="4" stroke-linejoin="round"/></svg>';
const svgAssets = new Map([
  ['3ab5adf30df30968a2c034f3d81a05cd', backdrop],
  ['f839e7f2468d3f1ef9e4ecaef261f165', costume],
]);
const ids = [...svgAssets.keys()];

export const defaultProject = {monitors: [], extensions: [], meta: {semver: '3.0.0'}};

export function defaultState(isStage, layerOrder) {
  const assetId = ids[isStage ? 0 : 1];
  return {
    variables: {}, lists: {}, broadcasts: {}, comments: {}, currentCostume: 0,
    costumes: [{name: isStage ? '背景1' : 'ポインター', assetId, dataFormat: 'svg',
      md5ext: assetId + '.svg', bitmapResolution: 1, rotationCenterX: isStage ? 240 : 40,
      rotationCenterY: isStage ? 180 : 40}],
    sounds: [], volume: 100, layerOrder,
    ...(isStage ? {tempo: 60, videoTransparency: 50, videoState: 'off', textToSpeechLanguage: null}
      : {visible: true, x: 0, y: 0, size: 100, direction: 90, draggable: false, rotationStyle: 'all around'})
  };
}

export function starterAssets() {
  const encoder = new TextEncoder();
  return new Map([...svgAssets].map(([id, svg]) => [id + '.svg', encoder.encode(svg)]));
}

export const example = [
  'ss2',
  '# 星を描く',
  'script {',
  '  flag()',
  '  erase()',
  '  go(-90, 30)',
  '  point(90)',
  '  color("#7651ee")',
  '  width(4)',
  '  down()',
  '  repeat(5) {',
  '    move(180)',
  '    right(144)',
  '    wait(0.2)',
  '  }',
  '  up()',
  '  sayFor("できた！", 2)',
  '}',
  '',
  'script {',
  '  onKey("space")',
  '  erase()',
  '}',
  ''
].join('\n');
