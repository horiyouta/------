// Append new videos here. The index gives each episode a stable number.
const series = [
  {id: 'vNbQECU2V9c', title: 'Scratch Script は AI との懸け橋'},
  {id: 'ekwcPoP1Jtc', title: 'プロジェクトを AI に解説してもらおう'},
  {id: 'QAkfMfy8h38', title: 'バグに困ったときの頼れる味方'}
];

import {connectControls, disconnectControls} from './movie-controls.js';

const get = id => document.getElementById(id);
const cards = get('idea-cards');
const player = get('player');
const pageSize = 6;
const pageCount = Math.ceil(series.length / pageSize);
const order = series.map((_, i) => i);
let page = 0;

function play({id, title}) {
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  const params = new URLSearchParams({autoplay: 1, playsinline: 1, rel: 0, controls: 1, enablejsapi: 1, origin: location.origin});
  frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?' + params;
  get('movie-title').textContent = title;
  get('youtube').href = 'https://www.youtube.com/shorts/' + id;
  get('movie').replaceChildren(frame);
  player.showModal();
  connectControls(frame);
}

function makeCard(index, slot) {
  const video = series[index];
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'print';
  card.setAttribute('aria-label', video.title + ' を再生');
  card.style.setProperty('--tilt', ([-4, 2, -2.8, 3, -2, 4][slot] + Math.random() * 2 - 1) + 'deg');
  card.style.setProperty('--lift', ([2, -4, 3, -1, 3, 0][slot] + Math.random() * 3 - 1.5) + '%');
  card.dataset.color = index % 3;
  card.innerHTML = `
    <i class="pin" aria-hidden="true"></i>
    <span class="photo">
      <span class="play"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 5.4q0-2 1.8-1l12 6.7q1.6.9 0 1.8l-12 6.7q-1.8 1-1.8-1z"/></svg></span>
    </span>
    <span class="caption"><span class="episode"></span><span class="subject"></span></span>`;
  card.querySelector('.episode').textContent = String(index + 1).padStart(2, '0');
  card.querySelector('.subject').textContent = video.title;
  const image = new Image();
  image.alt = '';
  image.loading = 'lazy';
  image.referrerPolicy = 'no-referrer';
  const sizes = ['maxresdefault', 'hqdefault'];
  function loadThumbnail() {
    if (sizes.length) image.src = 'https://i.ytimg.com/vi/' + video.id + '/' + sizes.shift() + '.jpg';
  }
  image.onload = () => {
    // YouTube returns a tiny placeholder for unavailable image sizes.
    if (image.naturalWidth > 120) image.classList.add('ready');
    else loadThumbnail();
  };
  image.onerror = loadThumbnail;
  loadThumbnail();
  card.querySelector('.photo').prepend(image);
  card.addEventListener('click', () => play(video));
  return card;
}

function render() {
  const visible = order.slice(page * pageSize, (page + 1) * pageSize);
  cards.replaceChildren(...visible.map(makeCard));
  get('pages').hidden = pageCount <= 1;
  get('page-number').textContent = (page + 1) + ' / ' + pageCount;
  get('board-status').textContent = '表示中の動画　' + visible.map(i => series[i].title).join('、');
}

function shuffle() {
  const previous = order[0];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (cards.childElementCount && order.length > 1 && order[0] === previous) order.push(order.shift());
  page = 0;
  render();
}

function turn(step) {
  page = (page + step + pageCount) % pageCount;
  render();
  get('ideas-title').focus({preventScroll:true});
  window.scrollTo(0, 0);
}

player.addEventListener('close', () => {
  disconnectControls();
  get('movie').replaceChildren();
});
player.addEventListener('click', event => {
  if (event.target === player) player.close();
});
get('shuffle').addEventListener('click', shuffle);
get('prev-page').addEventListener('click', () => turn(-1));
get('next-page').addEventListener('click', () => turn(1));
shuffle();
