import { db, isMockMode } from './firebase-config.js';
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

// ============================================
// UTILITIES
// ============================================
function hashString(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash |= 0;
    }
    return 'q_' + Math.abs(hash).toString(36);
}

function getFromStorage(key, fallback) {
    try {
        const val = localStorage.getItem(key);
        return val ? JSON.parse(val) : fallback;
    } catch { return fallback; }
}

function saveToStorage(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

// ============================================
// DOM ELEMENTS
// ============================================
const homeScreen = document.getElementById('home-screen');
const quizScreen = document.getElementById('quiz-screen');
const resultsScreen = document.getElementById('results-screen');
const startBtn = document.getElementById('start-btn');
const catCards = document.querySelectorAll('.cat-card');
const qText = document.getElementById('q-text');
const qOptions = document.getElementById('q-options');
const qCategory = document.getElementById('q-category');
const qNumber = document.getElementById('q-number');
const qRetry = document.getElementById('q-retry');
const explanation = document.getElementById('q-explanation');
const explanationText = document.getElementById('explanation-text');
const nextBtn = document.getElementById('next-btn');
const finishBtn = document.getElementById('finish-btn');
const scoreCorrectEl = document.getElementById('score-correct');
const scoreWrongEl = document.getElementById('score-wrong');

// Notes
const notesToggle = document.getElementById('notes-toggle');
const notesBody = document.getElementById('notes-body');
const notesTextarea = document.getElementById('notes-textarea');
const notesSaved = document.getElementById('notes-saved');
const noteIndicator = document.getElementById('note-indicator');

// Pomodoro
const pomoWidget = document.getElementById('pomodoro-widget');
const pomoToggle = document.getElementById('pomo-toggle');
const pomoTime = document.getElementById('pomo-time');
const pomoMode = document.getElementById('pomo-mode');
const pomoCycle = document.getElementById('pomo-cycle');
const pomoProgress = document.getElementById('pomo-progress');
const pomoPlay = document.getElementById('pomo-play');
const pomoReset = document.getElementById('pomo-reset');
const pomoWim = document.getElementById('pomo-wim');

// Wim Hof
const whOverlay = document.getElementById('wimhof-overlay');
const whInstruction = document.getElementById('wh-instruction');
const whCircle = document.getElementById('wh-circle');
const whCounter = document.getElementById('wh-counter');
const whCounterLabel = document.getElementById('wh-counter-label');
const whDots = document.getElementById('wh-dots');
const whSkip = document.getElementById('wh-skip');

// ============================================
// STATE
// ============================================
let selectedCategory = null;
let currentQuestions = [];
let currentQIndex = 0;
let correctCount = 0;
let wrongCount = 0;
let totalOriginalQuestions = 0;

// Spaced repetition
let errorMap = getFromStorage('inss-quiz-errors', {});

// Notes
let notesMap = getFromStorage('inss-quiz-notes', {});
let notesSaveTimer = null;

// Pomodoro
const POMO_STUDY = 25 * 60;
const POMO_SHORT_BREAK = 5 * 60;
const POMO_LONG_BREAK = 15 * 60;
let pomoState = {
    running: false,
    mode: 'study', // 'study' | 'shortBreak' | 'longBreak'
    seconds: POMO_STUDY,
    totalSeconds: POMO_STUDY,
    cycle: 1,
    intervalId: null,
    visible: false
};

// Wim Hof
const WH_TOTAL_BREATHS = 30;
const WH_INHALE_MS = 2000;
const WH_EXHALE_MS = 2000;
let whState = {
    active: false,
    breathCount: 0,
    phase: 'idle', // 'idle' | 'inhale' | 'exhale' | 'hold' | 'recovery' | 'done'
    holdTimer: 0,
    holdIntervalId: null,
    breathTimeoutId: null
};

// Mock Data
const mockQuestions = [
    {
        categoria: 'seguridade',
        enunciado: 'A Seguridade Social compreende um conjunto integrado de ações de iniciativa dos Poderes Públicos e da sociedade, destinadas a assegurar os direitos relativos a:',
        opcoes: ['Saúde, Previdência e Assistência Social.', 'Saúde, Educação e Moradia.', 'Previdência, Assistência Social e Segurança Pública.', 'Saúde, Previdência e Lazer.'],
        correta: 0,
        explicacao: 'A Seguridade Social é o conjunto integrado de ações destinadas a assegurar direitos relativos à saúde, previdência e assistência social, conforme o art. 194 da Constituição Federal.'
    },
    {
        categoria: 'administrativo',
        enunciado: 'O princípio da Administração Pública que exige que o ato administrativo seja praticado com a finalidade pública, vedando a promoção pessoal, é o princípio da:',
        opcoes: ['Impessoalidade.', 'Moralidade.', 'Legalidade.', 'Publicidade.'],
        correta: 0,
        explicacao: 'O princípio da impessoalidade estabelece que os atos devem visar sempre o interesse público, não podendo beneficiar ou prejudicar pessoas determinadas, tampouco servir para promoção pessoal do agente.'
    }
];

// ============================================
// CATEGORY SELECTION
// ============================================
catCards.forEach(card => {
    card.addEventListener('click', () => {
        catCards.forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        selectedCategory = card.dataset.category;
        startBtn.disabled = false;
        startBtn.textContent = 'Iniciar Simulado';
    });
});

// ============================================
// QUIZ LOGIC
// ============================================
startBtn.addEventListener('click', async () => {
    startBtn.disabled = true;
    startBtn.textContent = 'Carregando...';

    try {
        if (isMockMode) {
            console.warn("Usando questões simuladas (Mock) porque o Firebase não foi configurado.");
            currentQuestions = selectedCategory === 'todos' ? [...mockQuestions] : mockQuestions.filter(q => q.categoria === selectedCategory);
            if (currentQuestions.length === 0) currentQuestions = [...mockQuestions];
        } else {
            const qRef = collection(db, "questoes");
            const q = selectedCategory === 'todos' ? qRef : query(qRef, where("categoria", "==", selectedCategory));
            const querySnapshot = await getDocs(q);
            currentQuestions = [];
            querySnapshot.forEach((doc) => {
                currentQuestions.push(doc.data());
            });
        }

        if (currentQuestions.length === 0) {
            alert('Nenhuma questão encontrada para esta categoria.');
            startBtn.disabled = false;
            startBtn.textContent = 'Iniciar Simulado';
            return;
        }

        // Assign hash IDs to questions
        currentQuestions.forEach(q => {
            q._hash = hashString(q.enunciado);
            q._isRetry = false;
        });

        // Spaced repetition: prioritize questions with more errors
        currentQuestions.sort((a, b) => {
            const errA = errorMap[a._hash] || 0;
            const errB = errorMap[b._hash] || 0;
            if (errB !== errA) return errB - errA; // more errors first
            return Math.random() - 0.5; // random tiebreak
        });

        totalOriginalQuestions = currentQuestions.length;

        // Reset state
        currentQIndex = 0;
        correctCount = 0;
        wrongCount = 0;
        updateScore();

        // Switch screens
        homeScreen.classList.remove('active');
        quizScreen.classList.add('active');

        loadQuestion();
    } catch (error) {
        console.error("Erro ao buscar questões:", error);
        alert('Erro ao carregar questões. Verifique o console.');
        startBtn.disabled = false;
        startBtn.textContent = 'Iniciar Simulado';
    }
});

const CATEGORY_LABELS = { in128: 'IN 128/2022' };

function loadQuestion() {
    const q = currentQuestions[currentQIndex];
    qCategory.textContent = CATEGORY_LABELS[q.categoria] || q.categoria.toUpperCase();
    qNumber.textContent = `Questão ${currentQIndex + 1} de ${currentQuestions.length}`;
    qText.textContent = q.enunciado;

    // Retry badge
    if (q._isRetry) {
        qRetry.classList.remove('hidden');
    } else {
        qRetry.classList.add('hidden');
    }

    // Clear old options & explanation
    qOptions.innerHTML = '';
    explanation.classList.add('hidden');
    nextBtn.classList.add('hidden');
    finishBtn.classList.add('hidden');

    // Close notes panel
    notesBody.classList.remove('open');

    // Load note for this question
    loadNote(q._hash);

    const letters = ['A', 'B', 'C', 'D'];

    q.opcoes.forEach((opcaoText, idx) => {
        const optDiv = document.createElement('div');
        optDiv.className = 'option';
        optDiv.innerHTML = `
            <div class="option-letter">${letters[idx]}</div>
            <div class="option-text">${opcaoText}</div>
        `;
        optDiv.addEventListener('click', () => handleSelectOption(optDiv, idx === q.correta, q.explicacao, q));
        qOptions.appendChild(optDiv);
    });
}

function handleSelectOption(selectedDiv, isCorrect, explicacaoText, questionObj) {
    if (!explanation.classList.contains('hidden')) return; // already answered

    const allOptions = document.querySelectorAll('.option');
    allOptions.forEach(opt => opt.classList.add('disabled'));

    if (isCorrect) {
        selectedDiv.classList.add('correct');
        correctCount++;
    } else {
        selectedDiv.classList.add('wrong');
        wrongCount++;

        // Highlight correct answer
        const corretaIndex = currentQuestions[currentQIndex].correta;
        allOptions[corretaIndex].classList.add('correct');

        // SPACED REPETITION: re-insert the question further in the queue
        const reinsertPos = Math.min(currentQIndex + 3 + Math.floor(Math.random() * 3), currentQuestions.length);
        const retryQuestion = { ...questionObj, _isRetry: true };
        currentQuestions.splice(reinsertPos, 0, retryQuestion);

        // Track errors in localStorage
        const qHash = questionObj._hash;
        errorMap[qHash] = (errorMap[qHash] || 0) + 1;
        saveToStorage('inss-quiz-errors', errorMap);
    }

    updateScore();

    explanationText.textContent = explicacaoText;
    explanation.classList.remove('hidden');

    if (currentQIndex < currentQuestions.length - 1) {
        nextBtn.classList.remove('hidden');
    } else {
        finishBtn.classList.remove('hidden');
    }
}

function updateScore() {
    scoreCorrectEl.textContent = `Acertos: ${correctCount}`;
    scoreWrongEl.textContent = `Erros: ${wrongCount}`;
}

nextBtn.addEventListener('click', () => {
    currentQIndex++;
    loadQuestion();
});

finishBtn.addEventListener('click', () => {
    quizScreen.classList.remove('active');
    resultsScreen.classList.add('active');

    const total = totalOriginalQuestions;
    const percent = Math.round((correctCount / total) * 100);

    document.getElementById('res-total').textContent = total;
    document.getElementById('res-correct').textContent = correctCount;
    document.getElementById('res-wrong').textContent = wrongCount;
    document.getElementById('results-percent-text').textContent = `${percent}%`;

    const statusText = document.getElementById('results-status');
    if (percent >= 70) {
        statusText.textContent = 'Aprovado! Parabéns!';
        statusText.className = 'results-status pass';
    } else {
        statusText.textContent = 'Continue Estudando!';
        statusText.className = 'results-status fail';
    }

    // Animate circle
    const circle = document.getElementById('results-circle');
    const offset = 283 - (283 * percent) / 100;
    setTimeout(() => {
        circle.style.strokeDashoffset = offset;
    }, 100);
});

document.getElementById('quit-quiz').addEventListener('click', () => {
    if (confirm('Deseja realmente sair? Seu progresso será perdido.')) {
        quizScreen.classList.remove('active');
        homeScreen.classList.add('active');
    }
});

document.getElementById('restart-btn').addEventListener('click', () => {
    resultsScreen.classList.remove('active');
    homeScreen.classList.add('active');
    document.getElementById('results-circle').style.strokeDashoffset = 283;
});

// ============================================
// NOTES
// ============================================
function loadNote(qHash) {
    const note = notesMap[qHash] || '';
    notesTextarea.value = note;

    // Update indicator
    if (note.trim().length > 0) {
        noteIndicator.classList.add('has-note');
    } else {
        noteIndicator.classList.remove('has-note');
    }

    notesSaved.classList.remove('visible');
}

function saveNote() {
    if (currentQIndex >= currentQuestions.length) return;
    const q = currentQuestions[currentQIndex];
    const text = notesTextarea.value.trim();

    if (text.length > 0) {
        notesMap[q._hash] = text;
        noteIndicator.classList.add('has-note');
    } else {
        delete notesMap[q._hash];
        noteIndicator.classList.remove('has-note');
    }

    saveToStorage('inss-quiz-notes', notesMap);

    // Show "saved" feedback
    notesSaved.classList.add('visible');
    setTimeout(() => notesSaved.classList.remove('visible'), 2000);
}

notesToggle.addEventListener('click', () => {
    notesBody.classList.toggle('open');
});

// Auto-save on typing (debounced)
notesTextarea.addEventListener('input', () => {
    clearTimeout(notesSaveTimer);
    notesSaveTimer = setTimeout(saveNote, 600);
});

// ============================================
// POMODORO TIMER
// ============================================
function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
}

function updatePomoUI() {
    pomoTime.textContent = formatTime(pomoState.seconds);

    const pct = (pomoState.seconds / pomoState.totalSeconds) * 100;
    pomoProgress.style.width = `${pct}%`;

    const isBreak = pomoState.mode !== 'study';
    pomoTime.className = 'pomodoro-time' + (isBreak ? ' break-mode' : '');
    pomoProgress.className = 'pomodoro-progress-bar' + (isBreak ? ' break-mode' : '');

    if (pomoState.mode === 'study') {
        pomoMode.innerHTML = '<span class="mode-icon">📖</span> Tempo de Estudo';
    } else if (pomoState.mode === 'shortBreak') {
        pomoMode.innerHTML = '<span class="mode-icon">☕</span> Pausa Curta';
    } else {
        pomoMode.innerHTML = '<span class="mode-icon">🧘</span> Pausa Longa';
    }

    pomoCycle.textContent = `Ciclo ${pomoState.cycle}/4`;

    if (pomoState.running) {
        pomoPlay.textContent = '⏸ Pausar';
        pomoPlay.className = 'pomo-btn pomo-btn-pause';
        pomoToggle.classList.add('timer-active');
    } else {
        pomoPlay.textContent = '▶ Iniciar';
        pomoPlay.className = 'pomo-btn pomo-btn-play';
        if (pomoState.seconds === pomoState.totalSeconds) {
            pomoToggle.classList.remove('timer-active');
        }
    }
}

function pomoTick() {
    if (pomoState.seconds <= 0) {
        clearInterval(pomoState.intervalId);
        pomoState.intervalId = null;
        pomoState.running = false;
        pomoBeep();
        onPomoCycleEnd();
        return;
    }
    pomoState.seconds--;
    updatePomoUI();
}

function onPomoCycleEnd() {
    if (pomoState.mode === 'study') {
        // End of study session → start break
        if (pomoState.cycle % 4 === 0) {
            pomoState.mode = 'longBreak';
            pomoState.seconds = POMO_LONG_BREAK;
            pomoState.totalSeconds = POMO_LONG_BREAK;
        } else {
            pomoState.mode = 'shortBreak';
            pomoState.seconds = POMO_SHORT_BREAK;
            pomoState.totalSeconds = POMO_SHORT_BREAK;
        }
        updatePomoUI();
        // Auto-show Wim Hof breathing
        startWimHof();
    } else {
        // End of break → next study session
        if (pomoState.mode === 'longBreak') {
            pomoState.cycle = 1;
        } else {
            pomoState.cycle++;
        }
        pomoState.mode = 'study';
        pomoState.seconds = POMO_STUDY;
        pomoState.totalSeconds = POMO_STUDY;
        updatePomoUI();
        // Auto-start next study session
        pomoStartTimer();
    }
}

function pomoStartTimer() {
    if (pomoState.intervalId) clearInterval(pomoState.intervalId);
    pomoState.running = true;
    pomoState.intervalId = setInterval(pomoTick, 1000);
    updatePomoUI();
}

function pomoPauseTimer() {
    clearInterval(pomoState.intervalId);
    pomoState.intervalId = null;
    pomoState.running = false;
    updatePomoUI();
}

function pomoResetTimer() {
    clearInterval(pomoState.intervalId);
    pomoState.intervalId = null;
    pomoState.running = false;
    pomoState.mode = 'study';
    pomoState.seconds = POMO_STUDY;
    pomoState.totalSeconds = POMO_STUDY;
    pomoState.cycle = 1;
    updatePomoUI();
}

function pomoBeep() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.value = 660;
        osc.type = 'sine';
        gain.gain.value = 0.3;
        osc.start();
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
        osc.stop(ctx.currentTime + 0.8);
        // Second beep
        setTimeout(() => {
            const osc2 = ctx.createOscillator();
            const gain2 = ctx.createGain();
            osc2.connect(gain2);
            gain2.connect(ctx.destination);
            osc2.frequency.value = 880;
            osc2.type = 'sine';
            gain2.gain.value = 0.3;
            osc2.start();
            gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
            osc2.stop(ctx.currentTime + 0.8);
        }, 300);
    } catch {}
}

// Pomodoro event listeners
pomoToggle.addEventListener('click', () => {
    pomoState.visible = !pomoState.visible;
    if (pomoState.visible) {
        pomoWidget.classList.add('active');
    } else {
        pomoWidget.classList.remove('active');
    }
});

pomoPlay.addEventListener('click', () => {
    if (pomoState.running) {
        pomoPauseTimer();
    } else {
        pomoStartTimer();
    }
});

pomoReset.addEventListener('click', () => {
    pomoResetTimer();
});

pomoWim.addEventListener('click', () => {
    startWimHof();
});

// Init pomodoro UI
updatePomoUI();

// ============================================
// WIM HOF BREATHING
// ============================================
function initWhDots() {
    whDots.innerHTML = '';
    for (let i = 0; i < WH_TOTAL_BREATHS; i++) {
        const dot = document.createElement('div');
        dot.className = 'wimhof-dot';
        dot.dataset.index = i;
        whDots.appendChild(dot);
    }
}

function startWimHof() {
    whState.active = true;
    whState.breathCount = 0;
    whState.phase = 'idle';
    whState.holdTimer = 0;

    clearTimeout(whState.breathTimeoutId);
    clearInterval(whState.holdIntervalId);

    initWhDots();
    whCounter.textContent = '0';
    whCounterLabel.textContent = 'respirações';
    whCircle.className = 'wimhof-circle';
    whInstruction.textContent = 'Preparar...';

    whOverlay.classList.add('active');

    // Start after a short delay
    whState.breathTimeoutId = setTimeout(() => {
        doBreathCycle();
    }, 2000);
}

function doBreathCycle() {
    if (!whState.active) return;

    if (whState.breathCount >= WH_TOTAL_BREATHS) {
        // All breaths done → hold phase
        startHoldPhase();
        return;
    }

    // INHALE
    whState.phase = 'inhale';
    whCircle.className = 'wimhof-circle inhale';
    whInstruction.textContent = 'Inspire... 🌬️';

    whState.breathTimeoutId = setTimeout(() => {
        if (!whState.active) return;

        // EXHALE
        whState.phase = 'exhale';
        whCircle.className = 'wimhof-circle exhale';
        whInstruction.textContent = 'Expire...';

        whState.breathTimeoutId = setTimeout(() => {
            if (!whState.active) return;

            whState.breathCount++;
            whCounter.textContent = whState.breathCount;

            // Mark dot
            const dot = whDots.querySelector(`[data-index="${whState.breathCount - 1}"]`);
            if (dot) dot.classList.add('done');

            // Next breath
            doBreathCycle();
        }, WH_EXHALE_MS);
    }, WH_INHALE_MS);
}

function startHoldPhase() {
    whState.phase = 'hold';
    whCircle.className = 'wimhof-circle hold';
    whInstruction.textContent = 'Segure o ar! 💪';
    whCounterLabel.textContent = 'segundos';
    whState.holdTimer = 0;
    whCounter.textContent = '0';

    whState.holdIntervalId = setInterval(() => {
        if (!whState.active) {
            clearInterval(whState.holdIntervalId);
            return;
        }
        whState.holdTimer++;
        whCounter.textContent = whState.holdTimer;
    }, 1000);

    // After 30 seconds, suggest recovery breath (but don't force it)
    whState.breathTimeoutId = setTimeout(() => {
        if (!whState.active) return;
        startRecoveryPhase();
    }, 45000);
}

function startRecoveryPhase() {
    clearInterval(whState.holdIntervalId);
    whState.phase = 'recovery';
    whCircle.className = 'wimhof-circle recovery';
    whInstruction.textContent = 'Inspire fundo e segure 15s 🧘';
    whCounterLabel.textContent = 'segundos';
    whState.holdTimer = 15;
    whCounter.textContent = '15';

    whState.holdIntervalId = setInterval(() => {
        if (!whState.active) {
            clearInterval(whState.holdIntervalId);
            return;
        }
        whState.holdTimer--;
        whCounter.textContent = whState.holdTimer;
        if (whState.holdTimer <= 0) {
            clearInterval(whState.holdIntervalId);
            endWimHof();
        }
    }, 1000);
}

function endWimHof() {
    whState.active = false;
    whState.phase = 'done';
    clearTimeout(whState.breathTimeoutId);
    clearInterval(whState.holdIntervalId);

    whCircle.className = 'wimhof-circle';
    whInstruction.textContent = 'Excelente! 🎉';
    whCounter.textContent = '✓';
    whCounterLabel.textContent = 'completo';

    setTimeout(() => {
        closeWimHof();
    }, 2000);
}

function closeWimHof() {
    whState.active = false;
    clearTimeout(whState.breathTimeoutId);
    clearInterval(whState.holdIntervalId);
    whOverlay.classList.remove('active');

    // If pomodoro is in break mode and not running, auto-start break timer
    if (pomoState.mode !== 'study' && !pomoState.running) {
        pomoStartTimer();
    }
}

whSkip.addEventListener('click', () => {
    closeWimHof();
});
