const get = id => document.getElementById(id);
const toggle = get('movie-toggle');
const stop = get('movie-stop');
const seek = get('movie-seek');
const time = get('movie-time');
const message = get('movie-message');

let api;
let player;
let interval;
let loadingTimeout;
let selecting = false;
let pendingSeek;

function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!api) {
    api = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      script.onerror = () => {
        script.remove();
        api = undefined;
        reject(new Error('YouTube IFrame API'));
      };
      document.head.append(script);
    });
  }
  return api;
}

function clock(value) {
  const seconds = Math.floor(value);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function showTime() {
  const label = clock(Number(seek.value)) + ' / ' + clock(Number(seek.max));
  time.textContent = label;
  seek.setAttribute('aria-valuetext', label);
}

function showPlaying(playing) {
  const label = playing ? '一時停止' : '再生';
  toggle.title = label;
  toggle.setAttribute('aria-label', label);
  get('toggle-icon').setAttribute('d', playing ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M6 3v18l15-9z');
}

function update() {
  const state = player.getPlayerState();
  const duration = player.getDuration();
  const current = player.getCurrentTime();
  showPlaying(state === YT.PlayerState.PLAYING || state === YT.PlayerState.BUFFERING);
  if (!duration || selecting) return;
  seek.disabled = false;
  seek.max = duration;
  // The iframe's clock can briefly report the previous position after a seek.
  if (pendingSeek && performance.now() < pendingSeek.until && Math.abs(current - pendingSeek.position) > 1) return;
  pendingSeek = undefined;
  seek.value = current;
  showTime();
}

function jump(position) {
  pendingSeek = {position, until: performance.now() + 1200};
  player.seekTo(position, true);
  seek.value = position;
  showTime();
}

toggle.addEventListener('click', () => {
  const state = player.getPlayerState();
  if (state === YT.PlayerState.PLAYING || state === YT.PlayerState.BUFFERING) player.pauseVideo();
  else player.playVideo();
});

stop.addEventListener('click', () => {
  jump(0);
  // Seeking can start playback on a cued or ended video.
  player.pauseVideo();
});

seek.addEventListener('input', () => {
  selecting = true;
  showTime();
});
seek.addEventListener('change', () => {
  selecting = false;
  jump(Number(seek.value));
});
// Releasing the slider at its starting value does not always fire change.
for (const event of ['pointerup', 'pointercancel', 'blur']) {
  seek.addEventListener(event, () => { selecting = false; });
}

function unavailable() {
  clearInterval(interval);
  clearTimeout(loadingTimeout);
  toggle.disabled = stop.disabled = seek.disabled = true;
  message.textContent = '再生操作を読み込めませんでした。YouTube で動画を開けます。';
  message.hidden = false;
}

export async function connectControls(frame) {
  message.hidden = true;
  loadingTimeout = setTimeout(unavailable, 12000);
  try {
    const youtube = await loadApi();
    if (!frame.isConnected) return;
    player = new youtube.Player(frame, {
      events: {
        onReady() {
          if (!frame.isConnected) return;
          clearTimeout(loadingTimeout);
          message.hidden = true;
          toggle.disabled = stop.disabled = false;
          update();
          interval = setInterval(update, 200);
        },
        onError() { if (frame.isConnected) unavailable(); }
      }
    });
  } catch {
    if (frame.isConnected) unavailable();
  }
}

export function disconnectControls() {
  clearInterval(interval);
  clearTimeout(loadingTimeout);
  player?.destroy();
  player = undefined;
  pendingSeek = undefined;
  selecting = false;
  toggle.disabled = stop.disabled = seek.disabled = true;
  seek.value = seek.max = 0;
  showPlaying(false);
  showTime();
}
