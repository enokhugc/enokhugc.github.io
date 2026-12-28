// Menu (phones)
const menuButton = document.querySelector('.menu-button');
const menu = document.querySelector('.menu');

function setMenu(open) {
  menu.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', open);
}

menuButton.addEventListener('click', () => setMenu(!menu.classList.contains('is-open')));
document.addEventListener('click', (event) => {
  if (!menuButton.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.classList.contains('is-open')) {
    setMenu(false);
    menuButton.focus();
  }
});

// Discord: copy the username
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and pages opened without HTTPS
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;opacity:0';
    document.body.append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  }
}

document.querySelectorAll('[data-copy]').forEach((button) => {
  const message = button.querySelector('.copied');
  let timer;
  button.addEventListener('click', async () => {
    const copied = await copyText(button.dataset.copy);
    button.focus({ preventScroll: true });
    message.textContent = copied ? 'Copied' : button.dataset.copy;
    clearTimeout(timer);
    timer = setTimeout(() => { message.textContent = ''; }, 2000);
  });
});

// Videos. Nothing downloads or plays until its card is clicked.
const players = [];
const PLAY_ICON = '<svg class="icon-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';

function createPlayer(box) {
  const button = document.createElement('button');
  let video = null;
  let retrying = false; // Downloading the whole file after a failed start
  let wanted = false; // The visitor asked for it to play
  let resumeAt = 0;

  const isPlaying = () => (retrying ? wanted : Boolean(video) && !video.paused);

  const update = () => {
    const playing = isPlaying();
    box.classList.toggle('is-playing', playing);
    if (!playing) box.classList.remove('is-loading');
    if (retrying && playing) box.classList.add('is-loading');
    button.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'}: ${box.dataset.title}`);
  };

  const play = () => {
    wanted = true;
    if (!video.hasAttribute('src')) video.src = box.dataset.video;
    if (!retrying) video.play().catch(() => {}); // A file that fails to load is handled by the error event
    update();
  };

  const pause = () => {
    wanted = false;
    video?.pause();
    update();
  };

  // Go back to the cover image and stop downloading. Several half-loaded videos
  // would otherwise fill the connection and keep the next one from starting.
  const release = (time) => {
    wanted = false;
    if (video && !retrying) {
      resumeAt = time;
      video.pause();
      if (!video.src.startsWith('blob:')) video.removeAttribute('src');
      video.load();
    }
    update();
  };

  const createVideo = () => {
    video = document.createElement('video');
    video.playsInline = true;
    video.tabIndex = -1;
    ['play', 'pause', 'emptied'].forEach((name) => video.addEventListener(name, update));
    video.addEventListener('waiting', () => box.classList.add('is-loading'));
    video.addEventListener('playing', () => box.classList.remove('is-loading'));
    video.addEventListener('ended', () => release(0));
    video.addEventListener('loadedmetadata', () => {
      if (resumeAt) video.currentTime = resumeAt;
      resumeAt = 0;
    });

    // Safari can refuse to stream from Cloudflare Pages, so download the whole file and try again.
    // If that fails too, the file is missing: go back to the plain placeholder.
    let retried = false;
    video.addEventListener('error', async () => {
      if (!retried) {
        retried = true;
        retrying = true;
        update();
        try {
          const response = await fetch(box.dataset.video);
          if (response.ok) {
            video.src = URL.createObjectURL(await response.blob());
            retrying = false;
            if (wanted) play();
            else update();
            return;
          }
        } catch {} // Offline, or opened as a local file
      }
      box.classList.remove('is-ready', 'is-playing', 'is-loading');
      video.remove();
      button.remove();
    });

    button.before(video);
  };

  button.type = 'button';
  button.innerHTML = PLAY_ICON;
  button.addEventListener('click', () => {
    if (!video) createVideo();
    if (isPlaying()) {
      pause();
      return;
    }
    players.forEach((other) => {
      if (other.box !== box) other.stop();
    });
    play();
  });

  box.classList.add('is-ready');
  box.append(button);
  update();
  players.push({ box, pause, stop: () => release(video?.currentTime || resumeAt) });
}

// Pause a video when it is scrolled out of view
const pauseObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.intersectionRatio < 0.25) players.find((player) => player.box === entry.target).pause();
  });
}, { threshold: 0.25 });

document.querySelectorAll('.player').forEach((box) => {
  createPlayer(box);
  pauseObserver.observe(box);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) players.forEach((player) => player.pause());
});
