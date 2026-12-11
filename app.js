const WORD_LENGTH = 5;
const MAX_GUESSES = 6;

const STORAGE_KEYS = {
  theme: 'wordle_fi_theme',
  sound: 'wordle_fi_sound'
};

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ö', 'Ä'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACKSPACE']
];

const STATUS_PRIORITY = {
  absent: 1,
  present: 2,
  correct: 3
};

let wordList = [];
let wordSet = new Set();
let targetWord = '';
let currentRow = 0;
let currentGuess = '';
let isGameOver = false;
let isRevealing = false;
let keyStatuses = {};

let soundEnabled = localStorage.getItem(STORAGE_KEYS.sound) !== 'false';
let manualTheme = localStorage.getItem(STORAGE_KEYS.theme); // 'light' | 'dark' | null

const boardEl = document.getElementById('board');
const keyboardEl = document.getElementById('keyboard');
const toastContainer = document.getElementById('toast-container');
const endgameBar = document.getElementById('endgame-bar');
const endgameMessage = document.getElementById('endgame-message');
const newGameBtn = document.getElementById('new-game-btn');
const soundToggleBtn = document.getElementById('sound-toggle-btn');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const lookupLink = document.getElementById('lookup-link');

async function init() {
  applyTheme(manualTheme);
  updateSoundButton();
  updateThemeButton();

  buildBoard();
  buildKeyboard();

  soundToggleBtn.addEventListener('click', toggleSound);
  themeToggleBtn.addEventListener('click', toggleTheme);
  document.addEventListener('keydown', handlePhysicalKey);
  newGameBtn.addEventListener('click', () => {
    newGameBtn.blur();
    startNewGame();
  });

  try {
    const res = await fetch('words.json');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const rawWords = await res.json();
    if (!Array.isArray(rawWords) || rawWords.length === 0) {
      throw new Error('Tyhjä sanalista');
    }
    wordList = rawWords.map((w) => w.trim().toUpperCase());
    wordSet = new Set(wordList);
    startNewGame();
  } catch (err) {
    showToast('Virhe sanalistan latauksessa. Tarkista words.json.', { persistent: true });
    console.error(err);
  }
  lookupLink.addEventListener('click', () => {
  playSound('/src/click.mp3');
});
}

function getEffectiveTheme() {
  if (manualTheme === 'light' || manualTheme === 'dark') {
    return manualTheme;
  }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
    ? 'light'
    : 'dark';
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function toggleTheme() {
  const current = getEffectiveTheme();
  const next = current === 'dark' ? 'light' : 'dark';
  manualTheme = next;
  localStorage.setItem(STORAGE_KEYS.theme, next);
  applyTheme(next);
  updateThemeButton();
  playSound('/src/click.mp3');
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  localStorage.setItem(STORAGE_KEYS.sound, String(soundEnabled));
  updateSoundButton();
  if (soundEnabled) {
    playSound('/src/click.mp3');
  }
}

function updateSoundButton() {
  soundToggleBtn.classList.toggle('muted', !soundEnabled);
  soundToggleBtn.setAttribute('aria-pressed', String(soundEnabled));
  soundToggleBtn.innerHTML = soundEnabled
    ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
         <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
         <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
         <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
       </svg>`
    : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
         <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
         <line x1="23" y1="9" x2="17" y2="15"></line>
         <line x1="17" y1="9" x2="23" y2="15"></line>
       </svg>`;
}

function updateThemeButton() {
  const isLight = getEffectiveTheme() === 'light';
  themeToggleBtn.innerHTML = isLight
    ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
         <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
       </svg>`
    : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
         <circle cx="12" cy="12" r="5"></circle>
         <line x1="12" y1="1" x2="12" y2="3"></line>
         <line x1="12" y1="21" x2="12" y2="23"></line>
         <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
         <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
         <line x1="1" y1="12" x2="3" y2="12"></line>
         <line x1="21" y1="12" x2="23" y2="12"></line>
         <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
         <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
       </svg>`;
}

function playSound(src) {
  if (!soundEnabled) return;
  const audio = new Audio(src);
  audio.currentTime = 0;
  audio.play().catch(() => {});
}

function startNewGame() {
  if (wordList.length === 0) return;

  targetWord = wordList[Math.floor(Math.random() * wordList.length)];
  lookupLink.href = `https://www.suomisanakirja.fi/${encodeURIComponent(targetWord.toLowerCase())}`;
  currentRow = 0;
  currentGuess = '';
  isGameOver = false;
  isRevealing = false;
  keyStatuses = {};

  endgameBar.classList.add('hidden');
  endgameMessage.textContent = '';

  for (let r = 0; r < MAX_GUESSES; r++) {
    for (let c = 0; c < WORD_LENGTH; c++) {
      const tile = getTile(r, c);
      tile.textContent = '';
      tile.className = 'tile';
    }
  }

  document.querySelectorAll('.key').forEach((keyEl) => {
    keyEl.classList.remove('absent', 'present', 'correct');
  });
}

function buildBoard() {
  boardEl.innerHTML = '';
  for (let r = 0; r < MAX_GUESSES; r++) {
    const rowEl = document.createElement('div');
    rowEl.className = 'row';
    rowEl.id = `row-${r}`;

    for (let c = 0; c < WORD_LENGTH; c++) {
      const tileEl = document.createElement('div');
      tileEl.className = 'tile';
      tileEl.id = `tile-${r}-${c}`;
      rowEl.appendChild(tileEl);
    }
    boardEl.appendChild(rowEl);
  }
}

function buildKeyboard() {
  keyboardEl.innerHTML = '';

  KEYBOARD_ROWS.forEach((row) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'kb-row';

    row.forEach((key) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key';
      btn.dataset.key = key;

      if (key === 'ENTER') {
        btn.textContent = 'ENTER';
        btn.classList.add('wide');
      } else if (key === 'BACKSPACE') {
        btn.classList.add('wide');
        btn.setAttribute('aria-label', 'Pyyhi');
        btn.innerHTML = `
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"></path>
            <line x1="18" y1="9" x2="12" y2="15"></line>
            <line x1="12" y1="9" x2="18" y2="15"></line>
          </svg>
        `;
      } else {
        btn.textContent = key;
      }

      btn.addEventListener('click', () => handleInput(key));
      rowEl.appendChild(btn);
    });

    keyboardEl.appendChild(rowEl);
  });
}

function handlePhysicalKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  const key = e.key.toUpperCase();
  if (key === 'ENTER') {
    e.preventDefault();
    handleInput('ENTER');
  } else if (key === 'BACKSPACE') {
    e.preventDefault();
    handleInput('BACKSPACE');
  } else if (/^[A-ZÄÖ]$/.test(key)) {
    handleInput(key);
  }
}

function handleInput(key) {
  if (isGameOver || isRevealing) return;

  if (key === 'BACKSPACE') {
    playSound('/src/click.mp3');
    if (currentGuess.length > 0) {
      currentGuess = currentGuess.slice(0, -1);
      const tile = getTile(currentRow, currentGuess.length);
      tile.textContent = '';
      tile.classList.remove('filled');
    }
    return;
  }

  if (key === 'ENTER') {
    playSound('/src/click.mp3');
    submitGuess();
    return;
  }

  if (currentGuess.length < WORD_LENGTH) {
    playSound('/src/click.mp3');
    const tile = getTile(currentRow, currentGuess.length);
    tile.textContent = key;
    tile.classList.add('filled');
    currentGuess += key;
  }
}

function submitGuess() {
  if (currentGuess.length < WORD_LENGTH) {
    shakeRow(currentRow);
    showToast('Liian vähän kirjaimia');
    return;
  }

  if (!wordSet.has(currentGuess)) {
    shakeRow(currentRow);
    showToast('Ei sanalistassa');
    return;
  }

  const guess = currentGuess;
  const evaluation = evaluateGuess(guess, targetWord);
  isRevealing = true;

  evaluation.forEach((status, idx) => {
    const tile = getTile(currentRow, idx);
    const letter = guess[idx];

    setTimeout(() => {
      tile.classList.add('flip');
      setTimeout(() => {
        tile.classList.add(status);
        updateKeyColor(letter, status);
      }, 220);
    }, idx * 250);
  });

  const totalRevealTime = WORD_LENGTH * 250 + 250;
  setTimeout(() => {
    isRevealing = false;

    if (guess === targetWord) {
      isGameOver = true;
      playSound('/src/victory.mp3');
      endgameMessage.textContent = 'Oikein!';
      endgameBar.classList.remove('hidden');
      return;
    }

    currentRow++;
    currentGuess = '';

    if (currentRow >= MAX_GUESSES) {
      isGameOver = true;
      endgameMessage.textContent = `Sana oli: ${targetWord}`;
      endgameBar.classList.remove('hidden');
    }
  }, totalRevealTime);
}

function evaluateGuess(guess, target) {
  const result = Array(WORD_LENGTH).fill('absent');
  const targetLetters = target.split('');
  const used = Array(WORD_LENGTH).fill(false);

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === targetLetters[i]) {
      result[i] = 'correct';
      used[i] = true;
    }
  }

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (result[i] === 'correct') continue;

    for (let j = 0; j < WORD_LENGTH; j++) {
      if (!used[j] && guess[i] === targetLetters[j]) {
        result[i] = 'present';
        used[j] = true;
        break;
      }
    }
  }

  return result;
}

function updateKeyColor(letter, newStatus) {
  const currentStatus = keyStatuses[letter];
  if (!currentStatus || STATUS_PRIORITY[newStatus] > STATUS_PRIORITY[currentStatus]) {
    keyStatuses[letter] = newStatus;
    const keyEl = document.querySelector(`.key[data-key="${letter}"]`);
    if (keyEl) {
      keyEl.classList.remove('absent', 'present', 'correct');
      keyEl.classList.add(newStatus);
    }
  }
}

function getTile(row, col) {
  return document.getElementById(`tile-${row}-${col}`);
}

function shakeRow(row) {
  const rowEl = document.getElementById(`row-${row}`);
  rowEl.classList.remove('shake');
  void rowEl.offsetWidth;
  rowEl.classList.add('shake');
}

function showToast(message, { persistent = false } = {}) {
  const toast = document.createElement('div');
  toast.className = persistent ? 'toast persistent' : 'toast';
  toast.textContent = message;
  toastContainer.appendChild(toast);

  if (!persistent) {
    setTimeout(() => {
      toast.remove();
    }, 1600);
  }
}

init();