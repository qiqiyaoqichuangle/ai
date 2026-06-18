// ========== 番茄钟应用逻辑 ==========

// 配置
const CONFIG = {
  WORK: 25 * 60,        // 25 分钟（秒）
  SHORT_BREAK: 5 * 60,  // 5 分钟
  LONG_BREAK: 15 * 60,  // 15 分钟
  LONG_BREAK_INTERVAL: 4, // 每 4 个番茄后长休息
};

const STATES = {
  IDLE: 'idle',
  WORK: 'work',
  SHORT_BREAK: 'short-break',
  LONG_BREAK: 'long-break',
};

const STATE_LABELS = {
  [STATES.IDLE]: '准备开始',
  [STATES.WORK]: '专注工作中',
  [STATES.SHORT_BREAK]: '短休息',
  [STATES.LONG_BREAK]: '长休息',
};

const STATE_CSS_CLASS = {
  [STATES.IDLE]: '',
  [STATES.WORK]: 'work-label',
  [STATES.SHORT_BREAK]: 'short-break-label',
  [STATES.LONG_BREAK]: 'long-break-label',
};

// RING 周长 = 2 * PI * 88 ≈ 552.92
const RING_CIRCUMFERENCE = 2 * Math.PI * 88;

// ========== DOM 引用 ==========
const progressRing = document.getElementById('progressRing');
const ringSvg = progressRing.closest('.progress-ring');
const timerTimeEl = document.getElementById('timerTime');
const timerStatusEl = document.getElementById('timerStatus');
const btnStart = document.getElementById('btnStart');
const btnReset = document.getElementById('btnReset');
const btnSkip = document.getElementById('btnSkip');
const pomodoroDots = document.getElementById('pomodoroDots');
const pomodoroLabel = document.getElementById('pomodoroLabel');
const pinBtn = document.getElementById('pinBtn');
const minBtn = document.getElementById('minBtn');
const closeBtn = document.getElementById('closeBtn');
const titleBar = document.getElementById('titleBar');

// ========== 状态 ==========
let currentState = STATES.IDLE;
let timeRemaining = CONFIG.WORK;  // 当前阶段剩余秒数
let totalTime = CONFIG.WORK;      // 当前阶段总秒数
let timerInterval = null;
let pomodoroCount = 0;            // 今日已完成番茄数
let isPaused = false;
let isPinned = false;

// ========== 初始化 ==========
function init() {
  setRingProgress(1);  // 满进度
  updateDisplay(formatTime(CONFIG.WORK), STATE_LABELS[STATES.IDLE]);
  renderPomodoroDots();
  updateSkipButton();
  updateTray();  // 初始托盘图标
  bindEvents();
}

// ========== 事件绑定 ==========
function bindEvents() {
  // 开始/暂停
  btnStart.addEventListener('click', () => {
    if (currentState === STATES.IDLE) {
      startWork();
    } else if (isPaused) {
      resume();
    } else {
      pause();
    }
  });

  // 重置
  btnReset.addEventListener('click', reset);

  // 跳过
  btnSkip.addEventListener('click', skip);

  // 窗口置顶
  pinBtn.addEventListener('click', togglePin);

  // 最小化
  minBtn.addEventListener('click', () => {
    window.pomodoroAPI.minimizeWindow();
  });

  // 关闭到托盘
  closeBtn.addEventListener('click', () => {
    window.pomodoroAPI.closeWindow();
  });

  // 拖拽窗口（标题栏双击最大化备选 - 这里不需要）
  titleBar.addEventListener('dblclick', () => {
    window.pomodoroAPI.closeWindow();
  });

  // 键盘快捷键
  document.addEventListener('keydown', (e) => {
    switch (e.code) {
      case 'Space':
        e.preventDefault();
        if (currentState === STATES.IDLE) {
          startWork();
        } else if (isPaused) {
          resume();
        } else {
          pause();
        }
        break;
      case 'Escape':
        reset();
        break;
      case 'KeyS':
        skip();
        break;
    }
  });
}

// ========== 计时器核心 ==========
function startWork() {
  // 确保先 clean 之前的 interval
  clearInterval(timerInterval);

  currentState = STATES.WORK;
  timeRemaining = CONFIG.WORK;
  totalTime = CONFIG.WORK;
  isPaused = false;
  startTimer();
  updateUIForState();
  updateSkipButton();
}

function startBreak(type) {
  clearInterval(timerInterval);

  currentState = type; // short-break 或 long-break
  timeRemaining = type === STATES.LONG_BREAK ? CONFIG.LONG_BREAK : CONFIG.SHORT_BREAK;
  totalTime = timeRemaining;
  isPaused = false;
  startTimer();
  updateUIForState();
  updateSkipButton();
}

function startTimer() {
  updateDisplay(formatTime(timeRemaining), STATE_LABELS[currentState]);
  setRingProgress(1);
  updateTray();

  let lastTrayMinute = Math.ceil(timeRemaining / 60);

  timerInterval = setInterval(() => {
    timeRemaining--;

    if (timeRemaining <= 0) {
      clearInterval(timerInterval);
      onTimerComplete();
      return;
    }

    // 更新 UI
    const progress = timeRemaining / totalTime;
    updateDisplay(formatTime(timeRemaining), STATE_LABELS[currentState]);
    setRingProgress(progress);

    // 每分钟更新托盘图标
    const currentMinute = Math.ceil(timeRemaining / 60);
    if (currentMinute !== lastTrayMinute) {
      lastTrayMinute = currentMinute;
      updateTray();
    }
  }, 1000);
}

function pause() {
  clearInterval(timerInterval);
  isPaused = true;
  updateUIForState();
  // 暂停时不需要 skip 按钮
  btnSkip.disabled = true;
}

function resume() {
  isPaused = false;
  startTimer();
  updateUIForState();
  updateSkipButton();
}

function reset() {
  clearInterval(timerInterval);
  currentState = STATES.IDLE;
  timeRemaining = CONFIG.WORK;
  totalTime = CONFIG.WORK;
  isPaused = false;
  timerInterval = null;

  updateDisplay(formatTime(CONFIG.WORK), STATE_LABELS[STATES.IDLE]);
  setRingProgress(1);
  updateUIForState();
  updateSkipButton();
  updateTray();
}

function skip() {
  if (isPaused || currentState === STATES.IDLE) return;
  clearInterval(timerInterval);
  onTimerComplete();
}

// ========== 计时完成 ==========
function onTimerComplete() {
  if (currentState === STATES.WORK) {
    // 完成一个番茄！
    pomodoroCount++;
    renderPomodoroDots();
    playSound();
    showNotification('🍅 番茄完成！', '一个番茄钟已完成，休息一下吧~');

    // 判断进入短休息还是长休息
    if (pomodoroCount % CONFIG.LONG_BREAK_INTERVAL === 0) {
      startBreak(STATES.LONG_BREAK);
    } else {
      startBreak(STATES.SHORT_BREAK);
    }
  } else {
    // 休息结束，开始新的工作
    playSound();
    showNotification('☕ 休息结束', '休息时间到，开始新的番茄钟吧！');
    startWork();
  }
}

// ========== UI 更新 ==========
function updateDisplay(timeStr, statusStr) {
  timerTimeEl.textContent = timeStr;
  timerStatusEl.textContent = statusStr;
  // 移除所有状态 class，添加当前状态 class
  timerStatusEl.className = 'timer-status ' + (STATE_CSS_CLASS[currentState] || '');
}

function setRingProgress(progress) {
  // progress: 1 = 满，0 = 空
  const offset = RING_CIRCUMFERENCE * (1 - progress);
  progressRing.setAttribute('stroke-dashoffset', offset);
  progressRing.setAttribute('stroke-dasharray', RING_CIRCUMFERENCE);
}

function updateUIForState() {
  // 按钮文字和样式
  if (currentState === STATES.IDLE) {
    btnStart.textContent = '开始';
    btnStart.classList.remove('pause');
    btnReset.disabled = true;
    btnSkip.disabled = true;
  } else if (isPaused) {
    btnStart.textContent = '继续';
    btnStart.classList.remove('pause');
    btnReset.disabled = false;
    btnSkip.disabled = true;
  } else {
    btnStart.textContent = '暂停';
    btnStart.classList.add('pause');
    btnReset.disabled = false;
    btnSkip.disabled = false;
  }

  // 进度环颜色 class
  ringSvg.classList.remove('work', 'short-break', 'long-break');
  if (currentState === STATES.WORK) {
    ringSvg.classList.add('work');
  } else if (currentState === STATES.SHORT_BREAK) {
    ringSvg.classList.add('short-break');
  } else if (currentState === STATES.LONG_BREAK) {
    ringSvg.classList.add('long-break');
  }
}

function updateSkipButton() {
  if (currentState === STATES.IDLE || isPaused) {
    btnSkip.disabled = true;
  } else {
    btnSkip.disabled = false;
  }
}

// ========== 番茄计数 ==========
function renderPomodoroDots() {
  const total = Math.max(pomodoroCount, 0);
  // 显示当前已完成数 + 空槽位提示
  const displayCount = Math.max(total, 1); // 至少显示 1 个
  pomodoroDots.innerHTML = '';
  for (let i = 0; i < Math.max(displayCount, 8); i++) {
    const dot = document.createElement('span');
    dot.className = 'pomodoro-dot';
    if (i < total) {
      dot.classList.add('filled');
    }
    pomodoroDots.appendChild(dot);
  }
  pomodoroLabel.textContent = `今日完成：${pomodoroCount} 个番茄`;
}

// ========== 音效（Web Audio API） ==========
function playSound() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    // 播放旋律：简单的三音符
    const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
    const duration = 0.15;
    const gap = 0.08;

    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime + i * (duration + gap));
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        audioCtx.currentTime + i * (duration + gap) + duration
      );

      osc.start(audioCtx.currentTime + i * (duration + gap));
      osc.stop(audioCtx.currentTime + i * (duration + gap) + duration);
    });

    // 自动关闭 AudioContext
    setTimeout(() => audioCtx.close(), 1000);
  } catch (e) {
    // 静默处理音频错误
  }
}

// ========== 通知 ==========
function showNotification(title, body) {
  try {
    window.pomodoroAPI.showNotification(title, body);
  } catch (e) {
    // 预加载 API 不可用时静默
  }
}

// ========== 托盘更新 ==========
// 用 Canvas 绘制托盘图标，转为 dataURL 发送给主进程
let trayCanvas = null;
let trayCtx = null;

function getTrayCanvas() {
  if (!trayCanvas) {
    trayCanvas = document.createElement('canvas');
    trayCanvas.width = 32;
    trayCanvas.height = 32;
    trayCtx = trayCanvas.getContext('2d');
  }
  return { canvas: trayCanvas, ctx: trayCtx };
}

function updateTray() {
  try {
    const { canvas, ctx } = getTrayCanvas();
    const size = 32;
    const minutes = Math.ceil(timeRemaining / 60);
    const minsStr = String(minutes);

    // 清空
    ctx.clearRect(0, 0, size, size);

    // 背景圆（番茄色或休息色）
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
    if (currentState === STATES.WORK || currentState === STATES.IDLE) {
      ctx.fillStyle = '#E34F33';
    } else if (currentState === STATES.SHORT_BREAK) {
      ctx.fillStyle = '#2ECC71';
    } else {
      ctx.fillStyle = '#3498DB';
    }
    ctx.fill();

    // 数字
    ctx.fillStyle = '#FFF';
    ctx.font = 'bold 14px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(minsStr, size / 2, size / 2 + 1);

    const dataURL = canvas.toDataURL('image/png');
    window.pomodoroAPI.updateTray(dataURL);
  } catch (e) {
    // 静默
  }
}

// ========== 窗口置顶 ==========
function togglePin() {
  isPinned = !isPinned;
  pinBtn.classList.toggle('pinned', isPinned);
  pinBtn.title = isPinned ? '取消置顶' : '窗口置顶';
  try {
    window.pomodoroAPI.toggleAlwaysOnTop(isPinned);
  } catch (e) {
    // 静默
  }
}

// ========== 工具函数 ==========
function formatTime(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ========== 启动 ==========
init();
