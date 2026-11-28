(() => {
  'use strict';

  /* ---------- Data ---------- */
  const RIDDLES = [
    { q: 'Makin diambil, makin besar. Apakah aku?', a: 'LUBANG', clue: 'Ada di tanah, di baju, di jalan.' },
    { q: 'Punya dua tangan tapi tidak bisa bertepuk. Apakah aku?', a: 'JAM', clue: 'Menunjukkan waktu.' },
    { q: 'Selalu bertambah setiap tahun, tapi tidak pernah turun.', a: 'USIA', clue: 'Dirayakan saat ulang tahun.' },
    { q: 'Punya kunci tapi tidak bisa membuka pintu. Punya spasi tapi tidak ada ruangan.', a: 'KEYBOARD', clue: 'Dipakai untuk mengetik.' },
    { q: 'Makin lama dipakai, makin basah. Padahal tugasnya mengeringkan.', a: 'HANDUK', clue: 'Ada di kamar mandi.' },
    { q: 'Bisa bicara tanpa mulut dan mendengar tanpa telinga. Muncul di gua dan lembah.', a: 'GEMA', clue: 'Suara yang memantul.' },
    { q: 'Punya kota tapi tidak ada rumah. Punya sungai tapi tidak ada air.', a: 'PETA', clue: 'Dipakai untuk mencari arah.' },
    { q: 'Dipotong tidak berdarah, tapi bikin yang memotong menangis.', a: 'BAWANG', clue: 'Bumbu dapur.' },
    { q: 'Milikmu, tapi orang lain yang lebih sering memakainya.', a: 'NAMA', clue: 'Disebut saat memanggilmu.' },
    { q: 'Tidak punya paru-paru tapi butuh udara. Tidak punya mulut tapi bisa mati kalau disiram.', a: 'API', clue: 'Panas dan menyala.' },
    { q: 'Makin banyak kamu ambil, makin banyak yang kamu tinggalkan di belakang.', a: 'LANGKAH', clue: 'Dihitung saat berjalan.' },
    { q: 'Dibeli untuk dimakan, tapi tidak pernah ikut dimakan.', a: 'PIRING', clue: 'Tempat nasi.' }
  ];
  const COIN_PER_RIGHT = 10;
  const HINT_COST = 20;
  const DAILY_BONUS = 30;
  const MAX_LIVES = 5;

  /* ---------- State ---------- */
  const defaults = { coins: 0, lives: MAX_LIVES, index: 0, firstWithdrawDone: false, lastDaily: '', history: [], theme: 'light' };
  let state = load();

  function load() {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem('tekateki') || '{}') }; }
    catch { return { ...defaults }; }
  }
  function save() {
    try { localStorage.setItem('tekateki', JSON.stringify(state)); } catch {}
  }

  /* ---------- Helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const rupiah = (n) => 'Rp ' + n.toLocaleString('id-ID');
  const balanceRp = () => Math.floor(state.coins / 10);
  const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  let toastTimer;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }
  function addHistory(text, amount) {
    state.history.unshift({ text, amount, time: new Date().toLocaleDateString('id-ID') });
    state.history = state.history.slice(0, 20);
  }

  /* ---------- Render status ---------- */
  function renderStatus() {
    $('lives').textContent = state.lives;
    $('coins').textContent = state.coins;
    $('coins2').textContent = state.coins;
    $('balanceRp').textContent = rupiah(balanceRp());
    $('minInfo').textContent = state.firstWithdrawDone
      ? 'Minimal penarikan Rp 10.000.'
      : 'Penarikan pertama cukup Rp 1.000. Setelah itu minimal Rp 10.000.';
    renderHistory();
    save();
  }
  function renderHistory() {
    const ul = $('history');
    ul.innerHTML = '';
    if (!state.history.length) {
      ul.innerHTML = '<li class="empty">Belum ada aktivitas. Mulai main untuk dapat koin.</li>';
      return;
    }
    state.history.forEach((h) => {
      const li = document.createElement('li');
      const sign = h.amount >= 0 ? 'plus' : 'minus';
      const txt = h.unit === 'rp' ? rupiah(Math.abs(h.amount)) : Math.abs(h.amount) + ' koin';
      li.innerHTML = `<span>${h.text} <small>· ${h.time}</small></span><span class="${sign}">${h.amount >= 0 ? '+' : '−'}${txt}</span>`;
      ul.appendChild(li);
    });
  }

  /* ---------- Navigation ---------- */
  function go(view) {
    document.querySelectorAll('.view').forEach((v) => v.classList.remove('is-active'));
    $('view-' + view).classList.add('is-active');
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.nav === view));
    if (view === 'main') startRound(false);
    history.replaceState(null, '', '#' + view);
  }
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => { e.preventDefault(); go(el.dataset.nav); });
  });

  /* ---------- Game ---------- */
  let current, answer = [], tileData = [], locked = false, hintUsed = 0;

  function startRound(forceNew) {
    if (state.index >= RIDDLES.length) state.index = 0;
    current = RIDDLES[state.index];
    answer = []; locked = false; hintUsed = 0;
    const letters = current.a.split('');
    const extras = shuffle('ABCDEFGHIJKLMNOPRSTUY'.split('').filter((c) => !letters.includes(c))).slice(0, Math.max(3, 12 - letters.length));
    tileData = shuffle([...letters, ...extras]).map((ch, i) => ({ ch, id: i, used: false }));
    $('riddle').textContent = current.q;
    $('clue').hidden = true;
    $('feedback').textContent = '';
    $('feedback').className = 'feedback';
    $('levelLabel').textContent = `Soal ${state.index + 1} dari ${RIDDLES.length}`;
    $('progressBar').style.width = (state.index / RIDDLES.length * 100) + '%';
    renderGame();
  }

  function renderGame() {
    const slots = $('slots'); slots.innerHTML = '';
    for (let i = 0; i < current.a.length; i++) {
      const d = document.createElement('div');
      d.className = 'slot' + (answer[i] ? ' filled' : '');
      d.textContent = answer[i] ? answer[i].ch : '';
      if (answer[i]) d.addEventListener('click', () => removeAt(i));
      slots.appendChild(d);
    }
    const tiles = $('tiles'); tiles.innerHTML = '';
    tileData.forEach((t) => {
      const b = document.createElement('button');
      b.className = 'tile' + (t.used ? ' used' : '');
      b.textContent = t.ch;
      b.setAttribute('aria-label', 'Huruf ' + t.ch);
      b.addEventListener('click', () => pick(t.id));
      tiles.appendChild(b);
    });
  }

  function pick(id) {
    if (locked || answer.length >= current.a.length) return;
    const t = tileData.find((x) => x.id === id);
    if (!t || t.used) return;
    t.used = true; answer.push(t);
    renderGame();
    if (answer.length === current.a.length) check();
  }
  function removeAt(i) {
    if (locked) return;
    const removed = answer.splice(i, 1)[0];
    removed.used = false;
    renderGame();
  }
  function clearAnswer() {
    if (locked) return;
    answer.forEach((t) => (t.used = false)); answer = [];
    $('feedback').textContent = '';
    renderGame();
  }

  function check() {
    const guess = answer.map((t) => t.ch).join('');
    const slots = [...$('slots').children];
    const fb = $('feedback');
    if (guess === current.a) {
      locked = true;
      slots.forEach((s) => s.classList.add('correct'));
      state.coins += COIN_PER_RIGHT;
      addHistory('Jawaban benar', COIN_PER_RIGHT);
      fb.textContent = `Benar! +${COIN_PER_RIGHT} koin`; fb.className = 'feedback ok';
      state.index++;
      renderStatus();
      setTimeout(() => {
        if (state.index >= RIDDLES.length) {
          toast('Semua soal selesai. Mulai lagi dari awal.');
          state.index = 0; save();
        }
        startRound(true);
      }, 1100);
    } else {
      slots.forEach((s) => s.classList.add('wrong'));
      state.lives--;
      fb.textContent = 'Belum tepat. Nyawa berkurang 1.'; fb.className = 'feedback bad';
      renderStatus();
      if (state.lives <= 0) { openModal(); return; }
      setTimeout(clearAnswer, 700);
    }
  }

  function hint() {
    if (locked) return;
    if (!$('clue').hidden) { toast('Petunjuk sudah dibuka.'); return; }
    if (state.coins < HINT_COST) { toast('Koin belum cukup untuk petunjuk.'); return; }
    state.coins -= HINT_COST;
    addHistory('Buka petunjuk', -HINT_COST);
    $('clue').textContent = 'Petunjuk: ' + current.clue;
    $('clue').hidden = false;
    renderStatus();
  }
  function skip() {
    if (locked) return;
    state.lives--;
    state.index++;
    renderStatus();
    if (state.lives <= 0) { openModal(); return; }
    startRound(true);
  }

  $('btnClear').addEventListener('click', clearAnswer);
  $('btnHint').addEventListener('click', hint);
  $('btnSkip').addEventListener('click', skip);

  // Dukungan keyboard
  document.addEventListener('keydown', (e) => {
    if (!$('view-main').classList.contains('is-active') || !$('modal').hidden) return;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    if (e.key === 'Backspace') { if (answer.length) removeAt(answer.length - 1); return; }
    if (/^[a-zA-Z]$/.test(e.key)) {
      const t = tileData.find((x) => !x.used && x.ch === e.key.toUpperCase());
      if (t) pick(t.id);
    }
  });

  /* ---------- Modal ---------- */
  function openModal() { $('modal').hidden = false; $('btnAd').focus(); }
  function closeModal() { $('modal').hidden = true; }
  $('btnAd').addEventListener('click', () => {
    state.lives = 3; renderStatus(); closeModal(); toast('Kamu dapat 3 nyawa.');
    startRound(true);
  });
  $('btnCloseModal').addEventListener('click', () => { closeModal(); go('beranda'); });

  /* ---------- Dompet ---------- */
  $('btnDaily').addEventListener('click', () => {
    const today = new Date().toISOString().slice(0, 10);
    if (state.lastDaily === today) { toast('Bonus hari ini sudah diambil. Kembali besok.'); return; }
    state.lastDaily = today; state.coins += DAILY_BONUS;
    addHistory('Bonus harian', DAILY_BONUS);
    renderStatus(); toast(`+${DAILY_BONUS} koin dari bonus harian`);
  });

  $('btnWithdraw').addEventListener('click', () => {
    const fb = $('wFeedback');
    const acc = $('account').value.trim();
    const min = state.firstWithdrawDone ? 10000 : 1000;
    const bal = balanceRp();
    fb.className = 'feedback bad';
    if (!/^0\d{8,13}$/.test(acc)) { fb.textContent = 'Nomor tujuan belum valid. Contoh: 081234567890.'; return; }
    if (bal < min) { fb.textContent = `Saldo kamu ${rupiah(bal)}. Minimal penarikan ${rupiah(min)}.`; return; }
    const amount = state.firstWithdrawDone ? bal : min;
    state.coins -= amount * 10;
    state.firstWithdrawDone = true;
    addHistory(`Tarik ke ${$('method').value}`, -amount);
    state.history[0].unit = 'rp';
    fb.textContent = `Permintaan ${rupiah(amount)} ke ${$('method').value} dikirim (simulasi).`;
    fb.className = 'feedback ok';
    renderStatus();
  });

  /* ---------- Tema ---------- */
  function applyTheme() {
    document.documentElement.dataset.theme = state.theme;
    $('themeToggle').textContent = state.theme === 'dark' ? '☀' : '☾';
  }
  $('themeToggle').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(); save();
  });

  /* ---------- Demo di beranda ---------- */
  (function demo() {
    const box = $('demoTiles');
    const word = 'LUBANG'.split('');
    word.forEach((c) => {
      const d = document.createElement('div'); d.className = 'tile-demo'; d.textContent = c; box.appendChild(d);
    });
    let i = 0;
    const tick = () => {
      const kids = [...box.children];
      kids.forEach((k, idx) => k.classList.toggle('on', idx === i));
      i = (i + 1) % kids.length;
    };
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setInterval(tick, 700);
  })();

  /* ---------- Init ---------- */
  applyTheme();
  renderStatus();
  const start = location.hash.replace('#', '');
  go(['beranda', 'main', 'dompet'].includes(start) ? start : 'beranda');
})();
