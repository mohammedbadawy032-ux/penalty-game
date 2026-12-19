const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const BASE_W = 480;
const BASE_H = 600;

function setupHiDPI() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = BASE_W * dpr;
  canvas.height = BASE_H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
setupHiDPI();
window.addEventListener('resize', setupHiDPI);

function safeStorageGet(key, fallback) {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {}
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

// === عناصر الواجهة ===
const scoreEl = document.getElementById('score');
const shotsEl = document.getElementById('shots');
const levelEl = document.getElementById('level');
const bestEl = document.getElementById('best');
const qualifyEl = document.getElementById('qualify');
const challengeEl = document.getElementById('challenge');
const msgEl = document.getElementById('msg');
const overlay = document.getElementById('overlay');
const ovTitle = document.getElementById('ovTitle');
const ovDesc = document.getElementById('ovDesc');
const ovTotal = document.getElementById('ovTotal');
const leaderboardEl = document.getElementById('leaderboard');
const startBtn = document.getElementById('startBtn');
const shareBtn = document.getElementById('shareBtn');
const clearStatsBtn = document.getElementById('clearStatsBtn');
const restartBtn = document.getElementById('restartBtn');
const menuBtn = document.getElementById('menuBtn');
const themeBtn = document.getElementById('themeBtn');
const muteBtn = document.getElementById('muteBtn');
const installBtn = document.getElementById('installBtn');

// === الصوت والاهتزاز اللمسي ===
let audioCtx = null;
let isMuted = false;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function playTone(type, freqStart, freqEnd, duration, gainVal) {
  if (isMuted) return;
  initAudio();
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
  gain.gain.setValueAtTime(gainVal, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.01);
}

function playWhistle() {
  if (isMuted) return;
  initAudio();
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(2600, now);
  osc.frequency.linearRampToValueAtTime(2950, now + 0.14);
  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.43);
}

function playKick() { playTone('triangle', 175, 45, 0.13, 0.32); }
function playPostHit() { playTone('square', 680, 340, 0.16, 0.14); }
function playSave() { playTone('sawtooth', 210, 85, 0.3, 0.16); }

function playGoal(bonus) {
  if (isMuted) return;
  initAudio();
  const notes = bonus ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
  notes.forEach((f, i) => {
    const now = audioCtx.currentTime + i * 0.08;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  });
}

function playVibration(type) {
  if (isMuted || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    if (type === 'goal-bonus') navigator.vibrate([60, 40, 90]);
    else if (type === 'goal') navigator.vibrate([45, 40, 70]);
    else if (type === 'post') navigator.vibrate(85);
    else if (type === 'save') navigator.vibrate([35, 30, 35]);
  } catch {}
}

muteBtn?.addEventListener('click', () => {
  isMuted = !isMuted;
  muteBtn.textContent = isMuted ? '🔇 الصوت: مكتوم' : '🔊 الصوت: شغال';
});

let isNight = true;
themeBtn?.addEventListener('click', () => {
  isNight = !isNight;
  themeBtn.textContent = isNight ? '🌙 وضع ليلي' : '☀️ وضع نهاري';
});

// === الإحصائيات ولوحة الصدارة ===
let totalGoals = Number(safeStorageGet('total_football_goals', '0')) || 0;
let topScores = [];
try {
  topScores = JSON.parse(safeStorageGet('top_football_scores', '[]'));
  if (!Array.isArray(topScores)) topScores = [];
} catch {
  topScores = [];
}

function saveScoreToBoard(finalScore) {
  if (finalScore <= 0) return;
  const today = new Date().toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' });
  topScores.push({ score: finalScore, date: today });
  topScores.sort((a, b) => b.score - a.score);
  topScores = topScores.slice(0, 3);
  safeStorageSet('top_football_scores', JSON.stringify(topScores));
}

function renderLeaderboard() {
  const best = topScores[0]?.score || 0;
  if (bestEl) bestEl.textContent = best;
  if (ovTotal) ovTotal.textContent = totalGoals;
  const activeTabBtn = document.querySelector('#boardTabs .board-tab.active');
  const currentTab = activeTabBtn?.dataset.tab || 'classic';
  if (currentTab !== 'local') return;
  if (!leaderboardEl) return;
  if (topScores.length === 0) {
    leaderboardEl.innerHTML = '<li><span>لا توجد نتائج مسجلة بعد</span><span>—</span></li>';
  } else {
    leaderboardEl.innerHTML = topScores
      .map((item, idx) => `<li><span>#${idx + 1} — ${item.score} نقطة</span><span>${item.date}</span></li>`)
      .join('');
  }
}
renderLeaderboard();

clearStatsBtn?.addEventListener('click', () => {
  topScores = [];
  totalGoals = 0;
  safeStorageRemove('top_football_scores');
  safeStorageRemove('total_football_goals');
  renderLeaderboard();
  window.KickHeroCloud?.refreshBoard?.();
  if (msgEl) msgEl.textContent = 'تم مسح السجل المحلي.';
});

shareBtn?.addEventListener('click', async () => {
  const best = topScores[0]?.score || score;
  const text = `⚽ حققت ${score} نقطة في المستوى ${level} بلعبة «بطل الركلات» (أعلى نتيجة: ${best})!`;
  if (navigator.share) {
    try {
      await navigator.share({ title: 'بطل الركلات', text });
      if (msgEl) msgEl.textContent = 'تمت مشاركة النتيجة بنجاح!';
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      if (msgEl) msgEl.textContent = 'تم نسخ نص النتيجة للحافظة!';
      return;
    } catch {}
  }
  if (msgEl) msgEl.textContent = text;
});

// === حالة اللعبة ===
const CHALLENGES = [
  { id: 'topbins', text: 'سجّل في المقص (+2)', bonus: 2 },
  { id: 'curve', text: 'سجّل بتسديدة مقوسة (+2)', bonus: 2 },
  { id: 'wall', text: 'تجاوز حائط الصد (+1)', bonus: 1 }
];

let score = 0;
let shotsLeft = 5;
let level = 1;
let combo = 0;
let goalsInRound = 0;
let currentChallenge = CHALLENGES[0];
let gameActive = false;
let shotSettled = false;

let pendingResetTimer = null;
let pendingEndTimer = null;
let shakeTime = 0;
let netShake = 0;
let confetti = [];
let floatingText = null;
let activePointerId = null;
let isDragging = false;
let dragStart = { x: 0, y: 0 };
let dragCurrent = { x: 0, y: 0 };

const goal = { x: 90, y: 110, w: 300, h: 110 };
const keeper = {
  x: 240, y: 185, baseY: 185,
  speed: 2.8, dir: 1,
  diving: false, diveTargetX: 240, tilt: 0, mode: 'normal'
};
const wall = { active: false, x: 205, y: 315, w: 70, h: 48 };
const ball = {
  x: 240, y: 520, r: 16, angle: 0,
  startX: 240, startY: 520,
  targetX: 240, targetY: 160,
  curve: 0, moving: false, bouncing: false,
  vx: 0, vy: 0, progress: 0
};

function clearRoundTimers() {
  if (pendingResetTimer) { clearTimeout(pendingResetTimer); pendingResetTimer = null; }
  if (pendingEndTimer) { clearTimeout(pendingEndTimer); pendingEndTimer = null; }
}

function pickChallenge() {
  currentChallenge = CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];
  if (challengeEl) challengeEl.textContent = currentChallenge.text;
}

function updateHUD() {
  if (scoreEl) scoreEl.textContent = score;
  if (shotsEl) shotsEl.textContent = shotsLeft;
  if (levelEl) levelEl.textContent = level;
  if (qualifyEl) qualifyEl.textContent = `${goalsInRound}/3 أهداف`;
  renderLeaderboard();
}

function resetBall() {
  shotSettled = false;
  ball.x = ball.startX;
  ball.y = ball.startY;
  ball.r = 16;
  ball.angle = 0;
  ball.curve = 0;
  ball.moving = false;
  ball.bouncing = false;
  ball.progress = 0;
  keeper.diving = false;
  keeper.tilt = 0;
}

function openMenu() {
  clearRoundTimers();
  gameActive = false;
  isDragging = false;
  activePointerId = null;
  resetBall();
  if (ovTitle) ovTitle.textContent = '⚽ بطل الركلات';
  if (ovDesc) ovDesc.textContent = 'اختر الوضع أو ابدأ مباراة جديدة.';
  if (startBtn) startBtn.textContent = 'ابدأ المباراة';
  overlay?.classList.remove('hidden');
  window.KickHeroCloud?.refreshBoard?.();
}

function startMatch() {
  clearRoundTimers();
  score = 0;
  shotsLeft = 5;
  level = 1;
  combo = 0;
  goalsInRound = 0;
  keeper.speed = 2.8;
  keeper.mode = 'normal';
  wall.active = false;
  gameActive = true;
  pickChallenge();
  updateHUD();
  overlay?.classList.add('hidden');
  if (msgEl) msgEl.textContent = 'المستوى 1 — اسحب الكرة نحو المرمى!';
  resetBall();
  playWhistle();
}

function endMatch() {
  clearRoundTimers();
  gameActive = false;
  saveScoreToBoard(score);
  window.KickHeroCloud?.submitScore?.('classic', score);
  renderLeaderboard();
  if (ovTitle) ovTitle.textContent = score > 0 ? '🏆 انتهت المباراة!' : 'انتهت المحاولات';
  if (ovDesc) ovDesc.textContent = `وصلت إلى المستوى ${level} وحققت ${score} نقطة.`;
  if (startBtn) startBtn.textContent = 'العب مرة أخرى';
  overlay?.classList.remove('hidden');
}

function spawnConfetti(x, y) {
  const colors = ['#fde047', '#22c55e', '#38bdf8', '#f43f5e', '#ffffff'];
  for (let i = 0; i < 36; i++) {
    confetti.push({
      x, y,
      vx: (Math.random() - 0.5) * 9,
      vy: (Math.random() - 0.8) * 8,
      size: Math.random() * 6 + 3,
      color: colors[Math.floor(Math.random() * colors.length)],
      life: 1
    });
  }
}

function showFloat(text, color) {
  floatingText = { text, color, y: 205, life: 1 };
}

function getShotPreview() {
  const dx = dragCurrent.x - dragStart.x;
  const dy = dragCurrent.y - dragStart.y;
  const targetX = Math.max(goal.x - 30, Math.min(goal.x + goal.w + 30, 240 + dx * 1.1));
  const targetY = Math.max(goal.y + 8, Math.min(goal.y + goal.h + 10, 175 + dy * 0.45));
  const curve = Math.max(-95, Math.min(95, dx * 0.55));
  return { targetX, targetY, curve };
}

function drawField() {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 170);
  if (isNight) {
    skyGrad.addColorStop(0, '#020617');
    skyGrad.addColorStop(1, '#1e293b');
  } else {
    skyGrad.addColorStop(0, '#0284c7');
    skyGrad.addColorStop(1, '#7dd3fc');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, BASE_W, 170);

  if (isNight) {
    [60, 420].forEach(lx => {
      const glow = ctx.createRadialGradient(lx, 30, 5, lx, 30, 95);
      glow.addColorStop(0, 'rgba(255,255,220,0.85)');
      glow.addColorStop(1, 'rgba(255,255,220,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, 30, 95, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = isNight ? (i % 2 === 0 ? '#14532d' : '#166534') : (i % 2 === 0 ? '#16a34a' : '#15803d');
    ctx.fillRect(0, 170 + i * 55, BASE_W, 55);
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 3;
  ctx.strokeRect(50, 210, 380, 190);
  ctx.beginPath();
  ctx.arc(240, 400, 55, 0, Math.PI, false);
  ctx.stroke();

  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(240, 520, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawGoal() {
  const nShift = netShake > 0 ? Math.sin(netShake * 25) * netShake * 4 : 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.38)';
  ctx.lineWidth = 1;
  for (let x = goal.x; x <= goal.x + goal.w; x += 15) {
    ctx.beginPath();
    ctx.moveTo(x, goal.y);
    ctx.lineTo(x + nShift, goal.y + goal.h);
    ctx.stroke();
  }
  for (let y = goal.y; y <= goal.y + goal.h; y += 15) {
    ctx.beginPath();
    ctx.moveTo(goal.x + nShift, y);
    ctx.lineTo(goal.x + goal.w + nShift, y);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
  ctx.fillRect(goal.x + 4, goal.y + 4, 48, 36);
  ctx.fillRect(goal.x + goal.w - 52, goal.y + 4, 48, 36);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.strokeRect(goal.x, goal.y, goal.w, goal.h);
}

function drawWall() {
  if (!wall.active) return;
  [wall.x + 15, wall.x + 55].forEach(px => {
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(px - 14, wall.y, 28, 42);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(px, wall.y - 10, 10, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawKeeper() {
  ctx.save();
  ctx.translate(keeper.x, keeper.y);
  ctx.rotate(keeper.tilt);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-18, -20, 36, 42);
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(0, -32, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-24, -6, 7, 0, Math.PI * 2);
  ctx.arc(24, -6, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTrajectoryPreview() {
  if (!isDragging || ball.moving || !gameActive) return;
  const { targetX, targetY, curve } = getShotPreview();
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ball.startX, ball.startY);
  const ctrlX = (ball.startX + targetX) / 2 + curve;
  const ctrlY = (ball.startY + targetY) / 2;
  ctx.quadraticCurveTo(ctrlX, ctrlY, targetX, targetY);
  ctx.stroke();

  const curvePct = Math.round((Math.abs(curve) / 95) * 100);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
  ctx.fillRect(150, 560, 180, 22);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 12px Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`انحناء: ${curvePct}%`, 240, 575);
  ctx.restore();
}

function drawBall() {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + ball.r * 0.9, ball.r * 0.9, ball.r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, 0, ball.r * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-ball.r * 0.12, -ball.r * 0.9, ball.r * 0.24, ball.r * 0.4);
  ctx.restore();
}

function drawEffects() {
  confetti.forEach(p => {
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  });
  ctx.globalAlpha = 1;

  if (floatingText) {
    ctx.globalAlpha = floatingText.life;
    ctx.font = 'bold 26px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = floatingText.color;
    ctx.fillText(floatingText.text, 240, floatingText.y);
    ctx.globalAlpha = 1;
  }
}

function finalizeShot() {
  if (shotSettled) return;
  shotSettled = true;
  ball.moving = false;
  ball.bouncing = false;

  const hitWall = wall.active &&
    ball.x > wall.x && ball.x < wall.x + wall.w &&
    ball.y > wall.y && ball.y < wall.y + wall.h + 15;

  const inGoal =
    ball.x > goal.x + 6 &&
    ball.x < goal.x + goal.w - 6 &&
    ball.y > goal.y + 4 &&
    ball.y < goal.y + goal.h + 12;

  const isTopBin = inGoal &&
    ball.y < goal.y + 42 &&
    (ball.x < goal.x + 56 || ball.x > goal.x + goal.w - 56);

  const isCurved = Math.abs(ball.curve) > 26;

  const saved =
    Math.abs(ball.x - keeper.x) < 35 &&
    Math.abs(ball.y - keeper.y) < 38;

  shotsLeft = Math.max(0, shotsLeft - 1);

  if (hitWall) {
    combo = 0;
    shakeTime = 12;
    if (msgEl) msgEl.textContent = 'اصطدمت بحائط الصد! 🧱';
    showFloat('حائط صد!', '#f87171');
    playSave();
    playVibration('save');
  } else if (inGoal && !saved) {
    combo++;
    goalsInRound++;
    totalGoals++;
    safeStorageSet('total_football_goals', totalGoals);

    let gained = isTopBin ? 2 : 1;
    if (currentChallenge.id === 'topbins' && isTopBin) gained += currentChallenge.bonus;
    if (currentChallenge.id === 'curve' && isCurved) gained += currentChallenge.bonus;
    if (currentChallenge.id === 'wall' && wall.active) gained += currentChallenge.bonus;
    if (combo >= 3) gained += 1;

    score += gained;
    netShake = 1.25;
    spawnConfetti(ball.x, ball.y);
    const isBonusGoal = isTopBin || isCurved;
    playGoal(isBonusGoal);
    playVibration(isBonusGoal ? 'goal-bonus' : 'goal');
    if (msgEl) msgEl.textContent = `جووول! +${gained} نقطة ⚽`;
    showFloat(`+${gained} هدف!`, '#4ade80');
    pickChallenge();
  } else if (saved) {
    combo = 0;
    shakeTime = 12;
    if (msgEl) msgEl.textContent = 'تصدى لها الحارس! 🧤';
    showFloat('تصدّي!', '#f87171');
    playSave();
    playVibration('save');
  } else {
    combo = 0;
    if (msgEl) msgEl.textContent = 'خارج المرمى!';
    showFloat('خارج المرمى', '#cbd5e1');
    playSave();
    playVibration('save');
  }

  if (shotsLeft <= 0) {
    if (goalsInRound >= 3) {
      level++;
      shotsLeft = 5;
      goalsInRound = 0;
      keeper.speed += 0.65;
      keeper.mode = level % 2 === 0 ? 'fake' : 'late';
      wall.active = level >= 2;
      wall.x = 120 + Math.random() * 170;
      if (msgEl) msgEl.textContent = `ترقية للمستوى ${level}!`;
      playWhistle();
    } else {
      updateHUD();
      pendingEndTimer = setTimeout(endMatch, 700);
      return;
    }
  }

  updateHUD();
  pendingResetTimer = setTimeout(resetBall, 700);
}

function update() {
  if (keeper.diving) {
    keeper.x += (keeper.diveTargetX - keeper.x) * 0.14;
    keeper.tilt = keeper.diveTargetX > keeper.x ? 0.55 : -0.55;
  } else {
    keeper.x += keeper.speed * keeper.dir;
    if (keeper.x > goal.x + goal.w - 30 || keeper.x < goal.x + 30) keeper.dir *= -1;
  }

  if (ball.moving) {
    ball.progress += 0.042;
    const t = Math.min(ball.progress, 1);
    const ctrlX = (ball.startX + ball.targetX) / 2 + ball.curve;
    const ctrlY = (ball.startY + ball.targetY) / 2;

    ball.x = (1 - t) * (1 - t) * ball.startX + 2 * (1 - t) * t * ctrlX + t * t * ball.targetX;
    ball.y = (1 - t) * (1 - t) * ball.startY + 2 * (1 - t) * t * ctrlY + t * t * ball.targetY;
    ball.r = 16 - 6 * t;
    ball.angle += 0.36;

    const hitPost =
      (Math.abs(ball.y - goal.y) < 12 && ball.x >= goal.x - 8 && ball.x <= goal.x + goal.w + 8) ||
      (Math.abs(ball.x - goal.x) < 10 && ball.y >= goal.y && ball.y <= goal.y + goal.h) ||
      (Math.abs(ball.x - (goal.x + goal.w)) < 10 && ball.y >= goal.y && ball.y <= goal.y + goal.h);

    if (hitPost && t > 0.72 && !ball.bouncing) {
      ball.bouncing = true;
      ball.moving = false;
      ball.vx = (Math.random() - 0.5) * 9;
      ball.vy = 6;
      shakeTime = 14;
      playPostHit();
      playVibration('post');
      showFloat('عارضة!', '#fbbf24');
      pendingResetTimer = setTimeout(finalizeShot, 320);
    } else if (t >= 1) {
      ball.moving = false;
      finalizeShot();
    }
  } else if (ball.bouncing) {
    ball.x += ball.vx;
    ball.y += ball.vy;
    ball.vy += 0.35;
  }

  if (shakeTime > 0) shakeTime--;
  if (netShake > 0) netShake = Math.max(0, netShake - 0.04);

  confetti = confetti.filter(p => p.life > 0);
  confetti.forEach(p => {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.25;
    p.life -= 0.025;
  });

  if (floatingText) {
    floatingText.y -= 1.2;
    floatingText.life -= 0.02;
    if (floatingText.life <= 0) floatingText = null;
  }
}

function loop() {
  ctx.save();
  if (shakeTime > 0) ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
  drawField();
  drawGoal();
  drawKeeper();
  drawWall();
  drawTrajectoryPreview();
  drawBall();
  drawEffects();
  ctx.restore();
  update();
  requestAnimationFrame(loop);
}

function getCanvasPoint(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (BASE_W / rect.width),
    y: (clientY - rect.top) * (BASE_H / rect.height)
  };
}

canvas.addEventListener('pointerdown', (e) => {
  if (!gameActive || ball.moving || ball.bouncing || shotSettled || shotsLeft <= 0) return;
  activePointerId = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  isDragging = true;
  const p = getCanvasPoint(e.clientX, e.clientY);
  dragStart = p;
  dragCurrent = p;
});

canvas.addEventListener('pointermove', (e) => {
  if (!isDragging || e.pointerId !== activePointerId) return;
  dragCurrent = getCanvasPoint(e.clientX, e.clientY);
});

function releasePointer(e) {
  if (!isDragging || e.pointerId !== activePointerId) return;
  isDragging = false;
  activePointerId = null;

  const { targetX, targetY, curve } = getShotPreview();
  ball.targetX = targetX;
  ball.targetY = targetY;
  ball.curve = curve;
  ball.moving = true;
  playKick();

  keeper.diving = true;
  if (keeper.mode === 'fake') {
    keeper.diveTargetX = targetX > 240 ? goal.x + 45 : goal.x + goal.w - 45;
  } else {
    keeper.diveTargetX = Math.random() < 0.5
      ? targetX + (Math.random() - 0.5) * 35
      : goal.x + 35 + Math.random() * (goal.w - 70);
  }
}

canvas.addEventListener('pointerup', releasePointer);
canvas.addEventListener('pointercancel', releasePointer);

menuBtn?.addEventListener('click', openMenu);
startBtn?.addEventListener('click', startMatch);
restartBtn?.addEventListener('click', startMatch);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') openMenu();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    navigator.serviceWorker.register('./sw.js').then((reg) => {
      if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            newWorker.postMessage({ type: 'SKIP_WAITING' });
            if (msgEl) msgEl.textContent = 'تم تجهيز تحديث جديد للعبة!';
          }
        });
      });
    }).catch(() => {});
  });
}

let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (installBtn) installBtn.style.display = 'inline-block';
});
installBtn?.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  if (installBtn) installBtn.style.display = 'none';
});

loop();
