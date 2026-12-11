let dashboardState = {
  reminders: [],
  finances: [],
  notes: [],
  trelloCards: [],
  trelloBoards: {},
  chatHistory: [],
  settings: {}
};

let alarmAudioInterval = null;
let currentActiveTab = 'chat';
let deferredPrompt = null;

// Registro de Service Worker para PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((reg) => console.log('ServiceWorker registrado:', reg.scope))
      .catch((err) => console.warn('ServiceWorker error:', err));
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const btn = document.getElementById('installPwaBtn');
  if (btn) {
    btn.classList.remove('hidden');
    btn.classList.add('flex');
    lucide.createIcons();
  }
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  const btn = document.getElementById('installPwaBtn');
  if (btn) btn.classList.add('hidden');
  console.log('Javier AI PWA instalada exitosamente.');
});

function triggerPwaInstall() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then((choiceResult) => {
      if (choiceResult.outcome === 'accepted') {
        const btn = document.getElementById('installPwaBtn');
        if (btn) btn.classList.add('hidden');
      }
      deferredPrompt = null;
    });
  } else {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    if (isIOS) {
      alert('Para instalar en tu iPhone:\n1. Toca el botón Compartir (el icono con la flecha hacia arriba en Safari).\n2. Selecciona "Agregar a pantalla de inicio" (+).\n¡Listo!');
    } else {
      alert('Para instalar en tu celular:\nToca los tres puntos de tu navegador y selecciona "Instalar aplicación" o "Agregar a pantalla principal".');
    }
  }
}

function checkIOSInstallButton() {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  const isStandalone = window.navigator.standalone === true;
  if (isIOS && !isStandalone) {
    const btn = document.getElementById('installPwaBtn');
    if (btn) {
      btn.classList.remove('hidden');
      btn.classList.add('flex');
      lucide.createIcons();
    }
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  lucide.createIcons();
  updateClock();
  setInterval(updateClock, 1000);
  initAudioAutoResponseState();
  checkIOSInstallButton();
  initMascotSystem();
  updateDailyCheckInGreeting();
  try { await fetch('/api/chat/clear', { method: 'POST' }); } catch (_) {}
  loadDashboardData();
  connectSSE();
  requestNotificationPermission();

  // Reacción sutil de antena cuando Javier empieza a escribir (throttled cada 8s)
  const chatInput = document.getElementById('chatInput');
  if (chatInput) {
    let lastTypingFlickAt = 0;
        chatInput.addEventListener('input', () => {
      if (!chatInput.value.trim()) return;
      const now = Date.now();
      if (now - lastTypingFlickAt > 8000) {
        lastTypingFlickAt = now;
        if (mascotInstances.hero) mascotInstances.hero.pluckAntenna();
        if (mascotInstances.header) mascotInstances.header.pluckAntenna();
      }
    });

    // Soporte para pegar imágenes con Ctrl + V directo al chat
    chatInput.addEventListener('paste', (e) => {
      const items = (e.clipboardData || window.clipboardData)?.items || [];
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) processImageFileForChat(file);
        }
      }
    });
  }

  // Auto-sincronización de Trello cada 45 segundos en segundo plano
  setInterval(() => {
    syncTrelloCards(true);
  }, 45000);
});

function updateClock() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('es-VE', {
    timeZone: 'America/Caracas',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  const el = document.getElementById('clockDisplay');
  if (el) el.textContent = fmt.format(now);
}

function formatMessageTime(isoStr) {
  try {
    const dt = isoStr ? new Date(isoStr) : new Date();
    return new Intl.DateTimeFormat('es-VE', {
      timeZone: 'America/Caracas',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(dt);
  } catch (_) {
    return '10:24 AM';
  }
}

function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

function playAlarmChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [587.33, 880, 1174.66, 1760];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.12);
      gain.gain.setValueAtTime(0.18, ctx.currentTime + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.12 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.12);
      osc.stop(ctx.currentTime + idx * 0.12 + 0.46);
    });
  } catch (e) {
    console.warn('AudioContext:', e);
  }
}

function showAlarmModal(title, body) {
  document.getElementById('alarmModalTitle').textContent = title;
  document.getElementById('alarmModalBody').textContent = body;
  const modal = document.getElementById('alarmModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  setMascotExpression('surprised', { persist: false });
  triggerMascotAction('jump');

  playAlarmChime();
  if (alarmAudioInterval) clearInterval(alarmAudioInterval);
  alarmAudioInterval = setInterval(playAlarmChime, 3200);

  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(`🔔 ${title}`, { body });
  }
}

function dismissAlarm() {
  const modal = document.getElementById('alarmModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  if (alarmAudioInterval) {
    clearInterval(alarmAudioInterval);
    alarmAudioInterval = null;
  }
  setMascotExpression('happy', { temporaryMs: 3000, persist: false });
}

function connectSSE() {
  const evtSource = new EventSource('/api/events');
  evtSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'REMINDER_ALERT') {
        showAlarmModal(data.title, data.body);
        loadDashboardData();
      }
    } catch (e) {
      console.error('SSE error:', e);
    }
  };
}

async function loadDashboardData() {
  try {
    const res = await fetch('/api/dashboard?t=' + Date.now(), { cache: 'no-store' });
    const data = await res.json();
    if (!data.ok) return;

    dashboardState = data;
    updateMemoryBadge();
    renderChatHistory(data.chatHistory || []);
    renderHistorialDedicated(data.chatHistory || []);
    renderOverview();
    renderClases2026();
    renderTrelloBoards();
    renderFinances();
    lucide.createIcons();
  } catch (e) {
    console.error('Error cargando dashboard:', e);
  }
}

// Formateador Markdown estilo Stitch
function formatStitchContent(text) {
  if (!text) return '';

  // Procesa listas numeradas (1. , 2. , 3.) como tarjetas Stitch interactivas
  const lines = text.split('\n');
  let inNumberedList = false;
  let parsedLines = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const numMatch = line.match(/^\s*(\d+)\.\s+(.*)$/);

    if (numMatch) {
      const num = numMatch[1];
      let content = numMatch[2]
        .replace(/\*\*(.*?)\*\*/g, '<strong class="font-bold text-slate-900">$1</strong>')
        .replace(/`(.*?)`/g, '<code class="px-1 py-0.5 rounded bg-white text-[#7C3AED] font-mono text-[11px]">$1</code>');

      parsedLines.push(`
        <div class="stitch-option-card my-1.5">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-6 h-6 rounded-full bg-[#7C3AED] text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs">${num}</span>
            <div class="text-xs text-slate-800 font-medium leading-snug">${content}</div>
          </div>
          <button onclick="fillPrompt('${content.replace(/'/g, "\\'")}')" title="Usar esta opción" class="w-7 h-7 rounded-lg hover:bg-white text-slate-400 hover:text-[#7C3AED] flex items-center justify-center transition shrink-0">
            <i data-lucide="bookmark" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      `);
    } else {
      let formatted = line
        .replace(/^###\s+(.*)$/gm, '<h4 class="font-display font-bold text-sm text-slate-900 mt-2 mb-1">$1</h4>')
        .replace(/\*\*(.*?)\*\*/g, '<strong class="font-bold text-slate-900">$1</strong>')
        .replace(/\*(.*?)\*/g, '<em class="text-slate-700">$1</em>')
        .replace(/`(.*?)`/g, '<code class="px-1.5 py-0.5 rounded bg-[#F3F0FF] text-[#7C3AED] font-mono text-[11px] font-semibold border border-[#7C3AED]/20">$1</code>');

      // Si es un bullet point, darle formato con viñeta vinotinto
      if (formatted.trim().startsWith('* ') || formatted.trim().startsWith('- ')) {
        const bulletText = formatted.trim().substring(2);
        formatted = `
          <div class="flex items-start gap-2 my-1 pl-1">
            <span class="w-1.5 h-1.5 rounded-full bg-[#7C3AED] shrink-0 mt-1.5"></span>
            <span class="text-xs text-slate-800 leading-relaxed">${bulletText}</span>
          </div>
        `;
      }

      parsedLines.push(formatted);
    }
  }

  return parsedLines.join('<br/>').replace(/<br\/><div/g, '<div').replace(/<\/div><br\/>/g, '</div>');
}

// Iniciar una conversación limpia
async function clearCurrentChat() {
  try {
    const res = await fetch('/api/chat/clear', { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      await loadDashboardData();
    }
  } catch (e) {
    console.error('Error limpiando chat:', e);
  }
}

// Renderizar el chat exactamente al estilo Stitch (Milo AI)
function renderChatHistory(history) {
  const container = document.getElementById('chatContainer');
  if (!container) return;

  const greetingEl = document.getElementById('stitchHeroGreeting');
  if (greetingEl) {
    if (history && history.length > 0) {
      greetingEl.classList.add('hidden');
    } else {
      greetingEl.classList.remove('hidden');
    }
  }

  if (!history || history.length === 0) {
    container.innerHTML = '';
    return;
  }

  let lastUserMessage = '';

  container.innerHTML = history.map((msg, index) => {
    const isUser = msg.role === 'user';
    const timeLabel = formatMessageTime(msg.timestamp);

    if (isUser) {
      lastUserMessage = msg.content;
      const animClass = index === history.length - 1 ? 'aaa-msg-enter' : '';
      return `
        <div class="flex flex-col items-end pl-8 ${animClass}">
          <div class="max-w-[85%] stitch-user-bubble text-[13.5px] leading-relaxed">
            ${msg.isVoiceNote ? `
              <div class="flex items-center gap-2 mb-1.5 pb-1 border-b border-white/20 text-[11px] font-bold text-white/95">
                <i data-lucide="mic" class="w-3.5 h-3.5"></i>
                <span>Nota de voz • ${msg.voiceDuration || '00:04'}</span>
              </div>
            ` : ''}
            ${msg.imageUrl ? `<img src="${msg.imageUrl}" alt="Foto enviada" class="rounded-xl mb-2 max-h-56 w-auto object-cover border border-white/25" />` : ''}
            <p class="whitespace-pre-wrap">${msg.content}</p>
          </div>
          <div class="flex items-center gap-1.5 mt-1 mr-1 text-[10.5px] text-slate-400 font-medium select-none">
            <span>${timeLabel}</span>
            <span>•</span>
            <span class="text-slate-500">Leído</span>
            <i data-lucide="check-check" class="w-3.5 h-3.5 text-emerald-600 stroke-[2.2]"></i>
          </div>
        </div>
      `;
    } else {
      const mascotIcon = '/Assets/SVG/orbi-mascot.svg';

      // Acciones ejecutadas en el backend
      const badgesHtml = (msg.actions || []).map(act => {
        if (act.type === 'ADD_REMINDER') {
          return `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#7C3AED]/25 text-[#7C3AED] text-[11px] font-bold shadow-xs">⏰ Agenda • ${act.data.date} ${act.data.time}</span>`;
        }
        if (act.type === 'ADD_TRELLO_CARD') {
          return `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#7C3AED]/25 text-[#7C3AED] text-[11px] font-bold shadow-xs">📌 Trello • ${act.data?.board || 'Trabajo'} (${act.data?.list || 'Tareas'})</span>`;
        }
        if (act.type === 'UPDATE_TRELLO_CARD_DESC') {
          return `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#7C3AED]/25 text-[#7C3AED] text-[11px] font-bold shadow-xs">📝 Trello • Descripción actualizada</span>`;
        }
        if (act.type === 'DELETE_REMINDER') {
          return `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-rose-200 text-rose-700 text-[11px] font-bold shadow-xs">🗑️ Agenda • Eliminado</span>`;
        }
        if (act.type === 'DELETE_TRELLO_CARD') {
          return `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-rose-200 text-rose-700 text-[11px] font-bold shadow-xs">🗑️ Trello • Tarjeta eliminada</span>`;
        }
        if (act.type === 'ADD_FINANCE') {
          const amt = act.data.amountUsd > 0 ? `$${act.data.amountUsd}` : `Bs.${act.data.amountBs}`;
          return `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#7C3AED]/25 text-[#7C3AED] text-[11px] font-bold shadow-xs">📊 Sheets • ${act.data.type} ${amt}</span>`;
        }
        if (act.type === 'LEARN_MEMORY') {
          return `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#7C3AED]/25 text-[#7C3AED] text-[11px] font-bold shadow-xs">🧠 Memoria aprendida</span>`;
        }
        if (act.type === 'CREATE_GOOGLE_DOC' && act.data?.url) {
          return `<a href="${act.data.url}" target="_blank" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#7C3AED] text-white text-[11px] font-bold shadow-xs hover:bg-[#5B21B6] transition">📄 Google Docs • Abrir ↗</a>`;
        }
        return '';
      }).join(' ');

      const rawEscaped = encodeURIComponent(msg.content);
      const userPromptEscaped = encodeURIComponent(lastUserMessage || '');
      const animClass = index === history.length - 1 ? 'aaa-msg-enter' : '';

      return `
        <div class="flex items-start gap-3 pr-4 ${animClass}">
          <!-- Mascot Circle Avatar -->
          <div class="w-8 h-8 rounded-full bg-white border border-slate-200/90 shadow-xs flex items-center justify-center p-1 shrink-0 mt-0.5">
            <img src="${mascotIcon}" alt="Javier AI" class="w-full h-full object-contain" />
          </div>

          <!-- Assistant Message Card -->
          <div class="flex-1 max-w-[92%] space-y-2">
            <div class="stitch-assistant-card text-[13.5px] leading-relaxed text-slate-800">
              <div class="space-y-2">${formatStitchContent(msg.content)}</div>
            </div>

            ${badgesHtml ? `<div class="flex flex-wrap gap-1.5 pl-1">${badgesHtml}</div>` : ''}

            <!-- Stitch Micro Toolbar (Copy, Thumbs Up, Thumbs Down, Retry, Audio, Time) -->
            <div class="flex items-center justify-between px-1 text-slate-400 text-xs">
              <div class="flex items-center gap-2.5">
                <button onclick="copyMessageText(this, decodeURIComponent('${rawEscaped}'))" title="Copiar mensaje" class="hover:text-slate-700 transition">
                  <i data-lucide="copy" class="w-3.5 h-3.5"></i>
                </button>
                <button onclick="reactThumb(this, 'up')" title="Buena respuesta" class="hover:text-emerald-600 transition">
                  <i data-lucide="thumbs-up" class="w-3.5 h-3.5"></i>
                </button>
                <button onclick="reactThumb(this, 'down')" title="Mejorar respuesta" class="hover:text-rose-600 transition">
                  <i data-lucide="thumbs-down" class="w-3.5 h-3.5"></i>
                </button>
                <button onclick="retryPrompt(decodeURIComponent('${userPromptEscaped}'))" title="Volver a generar" class="hover:text-[#7C3AED] transition">
                  <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
                </button>
                <button onclick="speakMessageText(this, decodeURIComponent('${rawEscaped}'))" title="Escuchar en voz alta" class="hover:text-[#7C3AED] transition">
                  <i data-lucide="volume-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
              <span class="text-[10.5px] font-medium text-slate-400 select-none">${timeLabel}</span>
            </div>
          </div>
        </div>
      `;
    }
  }).join('');

  const scrollArea = document.getElementById('chatScrollArea');
  if (scrollArea) {
    scrollArea.scrollTop = scrollArea.scrollHeight;
  }
  lucide.createIcons();
}

// Copiar texto con confirmación
function copyMessageText(btn, text) {
  navigator.clipboard.writeText(text);
  const originalHtml = btn.innerHTML;
  btn.innerHTML = '<i data-lucide="check" class="w-3.5 h-3.5 text-emerald-600"></i>';
  lucide.createIcons();
  setTimeout(() => {
    btn.innerHTML = originalHtml;
    lucide.createIcons();
  }, 1600);
}

let activeTtsToken = 0;

// Lectura por voz de la respuesta con acento natural latino
function speakMessageText(btn, text) {
  if (!('speechSynthesis' in window) || !text) {
    return;
  }
  const wasPlayingThis = Boolean(btn && btn.classList.contains('tts-playing'));
  activeTtsToken++;
  const myToken = activeTtsToken;
  window.speechSynthesis.cancel();

  if (wasPlayingThis) {
    btn.classList.remove('tts-playing', 'text-[#7C3AED]');
    restoreMascotAfterSpeech();
    return;
  }

  document.querySelectorAll('.tts-playing').forEach(el => {
    el.classList.remove('tts-playing', 'text-[#7C3AED]');
  });

  const clean = text
    .replace(/<[^>]*>/g, '')
    .replace(/[\*#_`~]/g, '')
    .replace(/https?:\/\/\S+/g, 'enlace')
    .replace(/\s+/g, ' ')
    .trim();

  const utterance = new SpeechSynthesisUtterance(clean);

  // Seleccionar la mejor voz en español (preferir acento venezolano, latino o mexicano)
  const voices = window.speechSynthesis.getVoices();
  const spanishVoice = voices.find(v => v.lang.startsWith('es-VE')) ||
                       voices.find(v => v.lang.startsWith('es-419')) ||
                       voices.find(v => v.lang.startsWith('es-MX')) ||
                       voices.find(v => v.lang.startsWith('es-US')) ||
                       voices.find(v => v.lang.startsWith('es'));

  if (spanishVoice) {
    utterance.voice = spanishVoice;
  }
  utterance.lang = spanishVoice ? spanishVoice.lang : 'es-VE';
  utterance.rate = 1.05;
  utterance.pitch = 1.0;

  if (btn) {
    btn.classList.add('tts-playing', 'text-[#7C3AED]');
  }

  // ORBI se alegra y baila mientras habla
  setMascotExpression('happy', { persist: false });
  if (mascotInstances.hero) mascotInstances.hero.setDancing(true);
  if (mascotInstances.header) mascotInstances.header.setDancing(true);
  if (mascotInstances.studio) mascotInstances.studio.setDancing(true);

  const finishSpeech = () => {
    if (btn) btn.classList.remove('tts-playing', 'text-[#7C3AED]');
    if (myToken === activeTtsToken) {
      restoreMascotAfterSpeech();
    }
  };

  utterance.onend = finishSpeech;
  utterance.onerror = finishSpeech;
  window.speechSynthesis.speak(utterance);
}

async function reactThumb(btn, type) {
  const isUp = type === 'up';
  btn.classList.add(isUp ? 'text-emerald-600' : 'text-rose-600');

  if (isUp) {
    setMascotExpression('love', { temporaryMs: 4000, persist: false });
    triggerMascotAction('jump');
  } else {
    setMascotExpression('shy', { temporaryMs: 4000, persist: false });
  }

  try {
    const res = await fetch('/api/style-dna/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: isUp ? 'thumbs_up' : 'thumbs_down' })
    });
    const data = await res.json();
    if (data.ok && data.styleDNA) {
      dashboardState.styleDNA = data.styleDNA;
      const brainDNA = document.getElementById('brainSectionStyleDNA');
      if (brainDNA && !brainDNA.classList.contains('hidden')) {
        renderStyleDNAPanel(data.styleDNA);
      }
    }
  } catch (err) {
    console.error('Error enviando feedback de ADN:', err);
  }

  setTimeout(() => {
    btn.classList.remove('text-emerald-600', 'text-rose-600');
  }, 1500);
}

function retryPrompt(text) {
  if (!text) return;
  const input = document.getElementById('chatInput');
  input.value = text;
  handleChatSubmit(new Event('submit'));
}

// Mostrar burbuja de espera con ORBI interactivo pensando
function showThinkingIndicator() {
  const container = document.getElementById('chatContainer');
  if (!container) return;

  setMascotExpression('curious', { persist: false });
  triggerMascotAction('flick');
  showOrbiBubble('Escuchando...', 0);
  showOrbiBubble('Pensando...', 0);

  const thinkingId = 'thinkingIndicator';
  const existing = document.getElementById(thinkingId);
  if (existing) {
    if (mascotInstances.thinking) {
      mascotInstances.thinking.destroy();
      mascotInstances.thinking = null;
    }
    existing.remove();
  }

  const thinkingHtml = `
    <div id="${thinkingId}" class="flex items-center gap-3 pl-0.5 animate-fadeIn">
      <div class="w-9 h-9 rounded-full bg-[#0F172A] border border-[#7C3AED]/25 shadow-xs overflow-hidden flex items-center justify-center shrink-0">
        <div id="thinkingMascotStage" class="w-[165%] h-[165%] -mt-1 pointer-events-none"></div>
      </div>
      <div class="px-4 py-2 rounded-full bg-white border border-slate-200/80 shadow-xs flex items-center gap-2.5">
        <div class="flex items-center gap-1">
          <span class="w-2 h-2 rounded-full bg-[#7C3AED] animate-bounce" style="animation-delay: 0s;"></span>
          <span class="w-2 h-2 rounded-full bg-[#8B5CF6] animate-bounce" style="animation-delay: 0.15s;"></span>
          <span class="w-2 h-2 rounded-full bg-amber-500 animate-bounce" style="animation-delay: 0.3s;"></span>
        </div>
        <span class="text-xs font-semibold text-slate-600">Javier IA está preparando sugerencias...</span>
      </div>
    </div>
  `;

  container.insertAdjacentHTML('beforeend', thinkingHtml);
  const thinkingStage = document.getElementById('thinkingMascotStage');
  if (thinkingStage && typeof window.createRobotMascot === 'function') {
    mascotInstances.thinking = window.createRobotMascot(thinkingStage, {
      expression: 'curious',
      outfit: mascotPrefs.outfit
    });
    mascotInstances.thinking.setSpringPhysics({
      stiffnessScale: mascotPrefs.stiffnessScale,
      bounceScale: mascotPrefs.bounceScale
    });
  }

  const scrollArea = document.getElementById('chatScrollArea');
  if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
}

function hideThinkingIndicator() {
  hideOrbiBubble();
  if (mascotInstances.thinking) {
    mascotInstances.thinking.destroy();
    mascotInstances.thinking = null;
  }
  const existing = document.getElementById('thinkingIndicator');
  if (existing) existing.remove();
}

let pendingChatImage = null;

function processImageFileForChat(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = reader.result;
    const match = String(dataUrl).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) return;
    pendingChatImage = {
      dataUrl,
      mimeType: match[1],
      base64: match[2]
    };
    const bar = document.getElementById('chatImagePreviewBar');
    const img = document.getElementById('chatImagePreviewImg');
    if (img) img.src = dataUrl;
    if (bar) {
      bar.classList.remove('hidden');
      bar.classList.add('flex');
    }
    lucide.createIcons();
  };
  reader.readAsDataURL(file);
}

function handleImageFileSelect(e) {
  const file = e.target?.files?.[0];
  if (file) processImageFileForChat(file);
  e.target.value = '';
}

function clearPendingChatImage() {
  pendingChatImage = null;
  const bar = document.getElementById('chatImagePreviewBar');
  if (bar) {
    bar.classList.add('hidden');
    bar.classList.remove('flex');
  }
}

async function handleChatSubmit(e, voiceMeta = null) {
  if (e && e.preventDefault) e.preventDefault();
  const drawer = document.getElementById('quickToolsDrawer');
  if (drawer) drawer.classList.add('hidden');
  const input = document.getElementById('chatInput');
  const rawMessage = (input ? input.value : '').trim();
  const imageToSend = pendingChatImage;
  if (!rawMessage && !imageToSend) return;

  const message = rawMessage || 'Mira esta foto, qué opinas?';
  if (input) input.value = '';
  clearPendingChatImage();
  const sendBtn = document.getElementById('sendBtn');
  if (sendBtn) sendBtn.disabled = true;

  const userMsgObj = {
    role: 'user',
    content: message,
    imageUrl: imageToSend ? imageToSend.dataUrl : null,
    timestamp: new Date().toISOString()
  };
  if (voiceMeta) {
    userMsgObj.isVoiceNote = true;
    userMsgObj.voiceDuration = voiceMeta.duration || '00:04';
  }

  dashboardState.chatHistory.push(userMsgObj);
  renderChatHistory(dashboardState.chatHistory);
  showThinkingIndicator();

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        isVoiceNote: !!voiceMeta,
        image: imageToSend ? { mimeType: imageToSend.mimeType, base64: imageToSend.base64 } : null
      })
    });
    const data = await res.json();
    hideThinkingIndicator();
    if (data.ok) {
      await loadDashboardData();
      reactMascotToAssistantReply(data.reply, data.actions, data.mood, data.outfit);

      // Si fue una nota de voz enviada o tiene el parlante activo (Auto-TTS), responder en voz alta
      if (data.reply && (voiceMeta || isAutoAudioResponseEnabled())) {
        speakMessageText(null, data.reply);
      }
    } else {
      setMascotExpression('dizzy', { temporaryMs: 4500, persist: false });
    }
  } catch (err) {
    hideThinkingIndicator();
    setMascotExpression('dizzy', { temporaryMs: 4500, persist: false });
    console.error('Error enviando mensaje:', err);
  } finally {
    if (sendBtn) sendBtn.disabled = false;
    if (input) input.focus();
  }
}

function toggleQuickTools() {
  const drawer = document.getElementById('quickToolsDrawer');
  if (drawer) {
    drawer.classList.toggle('hidden');
    lucide.createIcons();
  }
}

function selectQuickTool(text) {
  const drawer = document.getElementById('quickToolsDrawer');
  if (drawer) drawer.classList.add('hidden');
  fillPrompt(text);
}

function fillPrompt(text) {
  const drawer = document.getElementById('quickToolsDrawer');
  if (drawer && !drawer.classList.contains('hidden')) drawer.classList.add('hidden');
  switchTab('chat');
  const input = document.getElementById('chatInput');
  input.value = text;
  input.focus();
}

// Navegación de pestañas Stitch
function switchTab(tab) {
  currentActiveTab = tab;
  const views = ['chat', 'overview', 'trello', 'clases', 'sheets', 'historial'];

  views.forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (el) {
      if (v === tab) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    }
  });

  // Actualizar Bottom Nav Items
  ['chat', 'overview', 'trello', 'clases', 'sheets'].forEach(t => {
    const navBtn = document.getElementById(`nav-${t}`);
    if (navBtn) {
      if (t === tab) {
        navBtn.classList.add('active');
      } else {
        navBtn.classList.remove('active');
      }
    }
  });

  if (tab === 'trello') {
    syncTrelloCards(true);
  }

  lucide.createIcons();
}

// Render Overview / Mi Día
function renderOverview() {
  const reminders = dashboardState.reminders || [];
  const pending = reminders.filter(r => r.status !== 'Completado');
  const cards = dashboardState.trelloCards || [];
  const finances = dashboardState.finances || [];

  if (document.getElementById('kpiReminders')) document.getElementById('kpiReminders').textContent = pending.length;
  const bcvBadge = document.getElementById('bcvRateBadge');
  if (bcvBadge && dashboardState.bcvRate?.rate) {
    bcvBadge.textContent = `BCV: Bs. ${Number(dashboardState.bcvRate.rate).toFixed(2)}`;
  }
  if (document.getElementById('kpiTrello')) document.getElementById('kpiTrello').textContent = cards.length;

  const ingresos = finances.filter(f => f.type === 'Ingreso').reduce((s, f) => s + (Number(f.amountUsd) || 0), 0);
  const gastos = finances.filter(f => f.type === 'Gasto').reduce((s, f) => s + (Number(f.amountUsd) || 0), 0);
  const ahorrosBs = finances.filter(f => f.type === 'Ahorro').reduce((s, f) => s + (Number(f.amountBs) || 0), 0);
  const balance = ingresos - gastos;

  if (document.getElementById('kpiBalance')) document.getElementById('kpiBalance').textContent = `${balance >= 0 ? '+' : ''}$${balance.toFixed(2)}`;
  if (document.getElementById('kpiSavingsBs')) document.getElementById('kpiSavingsBs').textContent = `+$${ingresos.toFixed(0)} · -$${gastos.toFixed(0)}`;

  // Recordatorios
  const remEl = document.getElementById('remindersList');
  if (reminders.length === 0) {
    remEl.innerHTML = `<p class="text-xs text-slate-400 py-3 text-center">No tienes recordatorios pendientes.</p>`;
  } else {
    remEl.innerHTML = reminders.map(r => {
      const isDone = r.status === 'Completado';
      const waText = encodeURIComponent(`🔔 Recordatorio: *${r.title}* (${r.date} a las ${r.time})`);
      return `
        <div class="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 ${isDone ? 'opacity-50' : ''}">
          <div class="flex items-center gap-3 min-w-0">
            <button onclick="toggleReminderStatus('${r.id}', '${isDone ? 'Pendiente' : 'Completado'}')" class="w-5 h-5 rounded-full border-2 ${isDone ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'border-slate-300 hover:border-[#7C3AED]'} flex items-center justify-center shrink-0 transition">
              ${isDone ? '<i data-lucide="check" class="w-3 h-3 stroke-[3]"></i>' : ''}
            </button>
            <div class="min-w-0">
              <p class="text-xs font-semibold ${isDone ? 'line-through text-slate-400' : 'text-slate-900'} truncate">${r.title}</p>
              <span class="text-[10px] font-mono font-semibold text-[#7C3AED]">${r.date} · ${r.time}</span>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <a href="https://wa.me/584129648378?text=${waText}" target="_blank" title="WhatsApp" class="w-7 h-7 rounded-full bg-white hover:bg-[#7C3AED] text-[#7C3AED] hover:text-white flex items-center justify-center transition border border-slate-200 shadow-xs">
              <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
            </a>
            <button onclick="deleteReminder('${r.id}')" title="Eliminar" class="w-7 h-7 rounded-full bg-white hover:bg-rose-500 text-slate-400 hover:text-white flex items-center justify-center transition border border-slate-200 shadow-xs">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  // Tarjetas de Trello (Solo tablero TRABAJO)
  const trelloPreviewEl = document.getElementById('overviewTrelloList');
  if (trelloPreviewEl) {
    const trabajoOnly = cards.filter(c => c.board === 'TRABAJO');
    trelloPreviewEl.innerHTML = trabajoOnly.slice(0, 6).map(c => `
      <a href="${c.url}" target="_blank" class="p-3.5 rounded-2xl bg-[#FAF9FF] hover:bg-[#F3F0FF] border border-violet-100/80 hover:border-[#7C3AED]/40 transition hover:-translate-y-0.5 flex flex-col justify-between gap-1.5 shadow-2xs group">
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[#7C3AED]">
            <span class="w-1.5 h-1.5 rounded-full bg-[#7C3AED]"></span>
            ${c.list}
          </span>
          <span class="text-[10px] text-slate-300 group-hover:text-[#7C3AED] transition">↗</span>
        </div>
        <p class="text-xs font-bold text-slate-900 truncate">${c.name}</p>
      </a>
    `).join('');
  }
}

function renderClases2026() {
  const container = document.getElementById('clasesModulesContainer');
  if (!container) return;
  const mods = dashboardState.clases2026?.modules || {};

  container.innerHTML = Object.entries(mods).map(([modName, students]) => {
    if (!students || students.length === 0) return '';
    return `
      <div class="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-2.5">
        <div class="flex items-center justify-between border-b border-slate-100 pb-2">
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-[#7C3AED]"></span>
            <h4 class="font-extrabold text-xs text-slate-900">${modName}</h4>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F3F0FF] text-[#7C3AED]">${students.length} alumnos</span>
        </div>
        <div class="space-y-1.5">
          ${students.map(s => {
            const isComp = s.estado.toLowerCase().includes('completado');
            return `
              <div class="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                <div>
                  <span class="font-bold text-slate-900">${s.nombre}</span>
                  <p class="text-[10px] text-slate-500">Clases: ${s.clasesVistas}/12</p>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${isComp ? 'bg-[#7C3AED] text-white' : 'bg-slate-200 text-slate-700'}">
                  ${s.estado}
                </span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }).join('');
}

async function syncClasesSheet() {
  const btn = document.getElementById('syncClasesBtn');
  if (btn) btn.textContent = 'Sincronizando...';
  try {
    await fetch('/api/sheets/sync', { method: 'POST' });
    await loadDashboardData();
  } finally {
    if (btn) btn.innerHTML = '<i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Sincronizar';
    lucide.createIcons();
  }
}

let isSyncingTrello = false;

async function syncTrelloCards(silent = false) {
  if (isSyncingTrello) return;
  isSyncingTrello = true;
  const btn = document.getElementById('syncTrelloBtn');
  const statusEl = document.getElementById('trelloSyncStatus');

  if (btn && !silent) {
    btn.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Sincronizando...';
  }
  if (statusEl && !silent) {
    statusEl.innerText = 'Sincronizando con Trello...';
  }

  try {
    const res = await fetch('/api/trello/sync', { method: 'POST' });
    const data = await res.json();
    if (data.ok && data.cards) {
      dashboardState.trelloCards = data.cards;
      renderTrelloBoards();
      if (statusEl) {
        const timeStr = new Date().toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
        statusEl.innerText = `Auto-sincronizado a las ${timeStr} (${data.cards.length} tarjetas)`;
      }
    }
  } catch (e) {
    console.error('Error sincronizando Trello:', e);
    if (statusEl) statusEl.innerText = 'Error de sincronización';
  } finally {
    isSyncingTrello = false;
    if (btn && !silent) {
      btn.innerHTML = '<i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Sincronizar';
    }
    lucide.createIcons();
  }
}

function renderTrelloBoards() {
  const container = document.getElementById('trelloBoardsContainer');
  const cards = dashboardState.trelloCards || [];
  const trabajoCards = cards.filter(c => c.board === 'TRABAJO');
  const javiertCards = cards.filter(c => c.board !== 'TRABAJO');

  container.innerHTML = `
    <div class="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <h3 class="font-bold text-xs text-slate-900">TRABAJO (CTD)</h3>
        <a href="https://trello.com/b/RzvkXGKL/trabajo" target="_blank" class="text-[11px] font-bold text-[#7C3AED] hover:underline">Abrir ↗</a>
      </div>
      <div class="space-y-1.5">
        ${trabajoCards.map(c => `
          <a href="${c.url}" target="_blank" class="p-2.5 rounded-xl bg-slate-50 hover:bg-[#F3F0FF] border border-slate-200/60 flex items-center justify-between text-xs transition">
            <span class="font-bold text-slate-800 truncate pr-2">${c.name}</span>
            <span class="text-[10px] text-[#7C3AED] font-semibold shrink-0">${c.list}</span>
          </a>
        `).join('')}
      </div>
    </div>

    <div class="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-3">
      <div class="flex items-center justify-between border-b border-slate-100 pb-2">
        <h3 class="font-bold text-xs text-slate-900">Javiert.dg (Agencia)</h3>
        <a href="https://trello.com/b/BP4oZpBG/javiertdg" target="_blank" class="text-[11px] font-bold text-[#7C3AED] hover:underline">Abrir ↗</a>
      </div>
      <div class="space-y-1.5">
        ${javiertCards.map(c => `
          <a href="${c.url}" target="_blank" class="p-2.5 rounded-xl bg-slate-50 hover:bg-[#F3F0FF] border border-slate-200/60 flex items-center justify-between text-xs transition">
            <span class="font-bold text-slate-800 truncate pr-2">${c.name}</span>
            <span class="text-[10px] text-[#7C3AED] font-semibold shrink-0">${c.list}</span>
          </a>
        `).join('')}
      </div>
    </div>
  `;
}

function renderFinances() {
  const tbody = document.getElementById('financeTableBody');
  const finances = dashboardState.finances || [];

  tbody.innerHTML = finances.map(f => {
    const isIngreso = f.type === 'Ingreso';
    const amountDisplay = Number(f.amountUsd) > 0 ? `$${Number(f.amountUsd).toFixed(2)}` : `Bs. ${Number(f.amountBs).toFixed(2)}`;

    return `
      <tr class="hover:bg-slate-50 transition">
        <td class="py-2.5 px-2 font-mono text-slate-500">${f.date}</td>
        <td class="py-2.5 px-2"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isIngreso ? 'bg-[#F3F0FF] text-[#7C3AED]' : 'bg-slate-100 text-slate-700'}">${f.type}</span></td>
        <td class="py-2.5 px-2 text-slate-800 font-medium">${f.description}</td>
        <td class="py-2.5 px-2 text-right font-mono font-bold ${isIngreso ? 'text-[#7C3AED]' : 'text-slate-900'}">${amountDisplay}</td>
      </tr>
    `;
  }).join('');
}

function renderHistorialDedicated(history) {
  const container = document.getElementById('historialDedicatedContainer');
  if (!container) return;

  if (!history || history.length === 0) {
    container.innerHTML = `<p class="text-xs text-slate-400 py-6 text-center">No hay conversaciones registradas.</p>`;
    return;
  }

  container.innerHTML = history.slice().reverse().map(msg => {
    const isUser = msg.role === 'user';
    const timeLabel = formatMessageTime(msg.timestamp);

    return `
      <div class="p-3.5 rounded-xl bg-white border border-slate-200/80 shadow-xs space-y-1.5 text-xs">
        <div class="flex items-center justify-between">
          <span class="font-bold ${isUser ? 'text-[#7C3AED]' : 'text-slate-900'}">${isUser ? 'Javier' : 'Javier AI (Gemini)'}</span>
          <span class="text-[10px] text-slate-400">${timeLabel}</span>
        </div>
        <p class="text-slate-700 leading-relaxed">${msg.content}</p>
      </div>
    `;
  }).join('');
}

async function toggleReminderStatus(id, status) {
  await fetch(`/api/reminders/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  await loadDashboardData();
}

async function deleteReminder(id) {
  await fetch(`/api/reminders/${id}`, { method: 'DELETE' });
  await loadDashboardData();
}

async function triggerTestAlert() {
  await fetch('/api/notifications/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Recordatorio Javier Studio',
      body: 'Alarma activa en diseño Stitch Vinotinto y Blanco.'
    })
  });
}

// ============================================================================
// MODO REUNIÓN (AUDIO REAL CON MEDIARECORDER + MINUTA Y DESCARGA DOCS)
// ============================================================================
let meetingRecorder = null;
let meetingChunks = [];
let meetingStream = null;
let meetingTimerInterval = null;
let meetingStartTime = 0;

async function startMeetingRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
    alert('Tu navegador no soporta grabación de audio de reunión.');
    return;
  }
  try {
    meetingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    meetingChunks = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
    meetingRecorder = new MediaRecorder(meetingStream, { mimeType });
    meetingRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) meetingChunks.push(e.data);
    };
    meetingRecorder.start(1000);

    meetingStartTime = Date.now();
    const chatForm = document.getElementById('chatForm');
    const pill = document.getElementById('meetingRecordingPill');
    const timerEl = document.getElementById('meetingTimer');
    if (chatForm) chatForm.classList.add('hidden');
    if (pill) {
      pill.classList.remove('hidden');
      pill.classList.add('flex');
    }
    if (timerEl) timerEl.textContent = '00:00';

    clearInterval(meetingTimerInterval);
    meetingTimerInterval = setInterval(() => {
      const sec = Math.floor((Date.now() - meetingStartTime) / 1000);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      if (timerEl) timerEl.textContent = `${mm}:${ss}`;
    }, 500);

    setMascotExpression('curious', { persist: false });
    showOrbiBubble('Escuchando reunión...', 0);
  } catch (err) {
    console.error('Error iniciando reunión:', err);
    alert('No se pudo acceder al micrófono para la reunión.');
  }
}

function cleanupMeetingUI() {
  clearInterval(meetingTimerInterval);
  if (meetingStream) {
    meetingStream.getTracks().forEach(t => t.stop());
    meetingStream = null;
  }
  const chatForm = document.getElementById('chatForm');
  const pill = document.getElementById('meetingRecordingPill');
  if (pill) {
    pill.classList.add('hidden');
    pill.classList.remove('flex');
  }
  if (chatForm) chatForm.classList.remove('hidden');
}

function cancelMeetingRecording() {
  if (meetingRecorder && meetingRecorder.state !== 'inactive') {
    meetingRecorder.onstop = null;
    meetingRecorder.stop();
  }
  meetingChunks = [];
  cleanupMeetingUI();
  hideOrbiBubble();
  setMascotExpression(mascotPrefs.expression, { persist: false });
}

function finishMeetingRecording() {
  if (!meetingRecorder) return;
  const sec = Math.max(1, Math.floor((Date.now() - meetingStartTime) / 1000));
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  const duration = `${mm}:${ss}`;

  meetingRecorder.onstop = async () => {
    const mimeType = meetingRecorder.mimeType || 'audio/webm';
    const blob = new Blob(meetingChunks, { type: mimeType });
    meetingChunks = [];
    cleanupMeetingUI();
    showThinkingIndicator();

    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const base64 = String(reader.result).split(',')[1];
        const res = await fetch('/api/meeting', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audioBase64: base64, mimeType, duration })
        });
        const data = await res.json();
        hideThinkingIndicator();
        if (data.ok) {
          await loadDashboardData();
          reactMascotToAssistantReply(data.reply, [], data.mood || 'cool');
          if (!data.googleDocUrl) {
            downloadMeetingAsDoc(data.title || 'Minuta-ORBI', data.reply);
          }
        } else {
          setMascotExpression('dizzy', { temporaryMs: 4000, persist: false });
          alert(data.error || 'Error procesando la reunión');
        }
      } catch (err) {
        hideThinkingIndicator();
        setMascotExpression('dizzy', { temporaryMs: 4000, persist: false });
      }
    };
    reader.readAsDataURL(blob);
  };

  meetingRecorder.stop();
}

function downloadMeetingAsDoc(title, content) {
  const html = `<html><head><meta charset="utf-8"><title>${title}</title></head><body style="font-family:sans-serif;line-height:1.6;"><h2>${title}</h2><pre style="white-space:pre-wrap;font-family:sans-serif;">${content}</pre></body></html>`;
  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${title.replace(/[^a-z0-9áéíóúñ\s-]/gi, '').trim() || 'Minuta-ORBI'}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ============================================================================
// SISTEMA DE NOTAS DE VOZ TIPO WHATSAPP / TELEGRAM Y AUTO-TTS
// ============================================================================

let isVoiceRecording = false;
let voiceStartTime = 0;
let voiceTimerInterval = null;
let currentVoiceTranscript = '';
let speechRecognitionInstance = null;
let audioContextInstance = null;
let analyserInstance = null;
let audioStreamInstance = null;
let animFrameId = null;

function isAutoAudioResponseEnabled() {
  return localStorage.getItem('autoAudioResponse') === 'true';
}

function initAudioAutoResponseState() {
  const btn = document.getElementById('toggleAudioResponseBtn');
  const icon = document.getElementById('audioResponseIcon');
  const enabled = isAutoAudioResponseEnabled();
  if (btn && icon) {
    if (enabled) {
      btn.className = 'w-9 h-9 rounded-full bg-[#F3F0FF] flex items-center justify-center transition active:scale-95 text-[#7C3AED] shadow-2xs';
      icon.setAttribute('data-lucide', 'volume-2');
    } else {
      btn.className = 'w-9 h-9 rounded-full hover:bg-[#F3F0FF] flex items-center justify-center transition active:scale-95 text-slate-400 hover:text-[#7C3AED]';
      icon.setAttribute('data-lucide', 'volume-x');
    }
    lucide.createIcons();
  }
}

function toggleAudioAutoResponse() {
  const next = !isAutoAudioResponseEnabled();
  localStorage.setItem('autoAudioResponse', next.toString());
  initAudioAutoResponseState();
}

function toggleVoiceRecording() {
  if (isVoiceRecording) {
    sendVoiceRecording();
  } else {
    startVoiceRecording();
  }
}

async function startVoiceRecording() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    alert('Tu navegador no soporta grabación por voz. Te sugerimos usar Google Chrome o Microsoft Edge.');
    return;
  }

  isVoiceRecording = true;
  currentVoiceTranscript = '';
  voiceStartTime = Date.now();

  setMascotExpression('curious', { persist: false });
  triggerMascotAction('flick');
  showOrbiBubble('Escuchando...', 0);
  showOrbiBubble('Pensando...', 0);

  const chatForm = document.getElementById('chatForm');
  const voicePill = document.getElementById('voiceRecordingPill');
  const preview = document.getElementById('voiceTranscriptPreview');
  const timer = document.getElementById('voiceTimer');

  if (chatForm) chatForm.classList.add('hidden');
  if (voicePill) {
    voicePill.classList.remove('hidden');
    voicePill.classList.add('flex');
  }
  if (timer) timer.innerText = '00:00';
  if (preview) preview.innerText = 'Escuchando a Javier...';

  // Iniciar cronómetro visual de la nota de voz
  clearInterval(voiceTimerInterval);
  voiceTimerInterval = setInterval(() => {
    const elapsedSeconds = Math.floor((Date.now() - voiceStartTime) / 1000);
    const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
    const ss = String(elapsedSeconds % 60).padStart(2, '0');
    if (timer) timer.innerText = `${mm}:${ss}`;
  }, 500);

  // Iniciar reconocimiento de voz continuo con dictado en tiempo real
  try {
    speechRecognitionInstance = new SpeechRecognition();
    speechRecognitionInstance.lang = 'es-VE';
    speechRecognitionInstance.continuous = true;
    speechRecognitionInstance.interimResults = true;
    speechRecognitionInstance.maxAlternatives = 1;

    speechRecognitionInstance.onresult = (event) => {
      let interim = '';
      let final = '';
      for (let i = 0; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript + ' ';
        } else {
          interim += event.results[i][0].transcript;
        }
      }
      currentVoiceTranscript = (final + interim).trim();
      if (preview && currentVoiceTranscript) {
        preview.innerText = currentVoiceTranscript;
      }
    };

    speechRecognitionInstance.onerror = (err) => {
      console.warn('SpeechRecognition warning:', err.error);
    };

    speechRecognitionInstance.onend = () => {
      // Si el usuario aún no ha enviado ni cancelado, mantenerlo activo
      if (isVoiceRecording && speechRecognitionInstance) {
        try { speechRecognitionInstance.start(); } catch (e) {}
      }
    };

    speechRecognitionInstance.start();
  } catch (err) {
    console.error('Error starting speech recognition:', err);
  }

  // AudioContext para hacer bailar las barras del ecualizador con el volumen de Javier
  try {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      audioStreamInstance = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioContextInstance = new AudioCtx();
        const source = audioContextInstance.createMediaStreamSource(audioStreamInstance);
        analyserInstance = audioContextInstance.createAnalyser();
        analyserInstance.fftSize = 32;
        source.connect(analyserInstance);

        const dataArray = new Uint8Array(analyserInstance.frequencyBinCount);
        const bars = document.querySelectorAll('.voice-bar');

        const updateWave = () => {
          if (!isVoiceRecording) return;
          analyserInstance.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
          const avg = sum / dataArray.length;

          bars.forEach((bar, idx) => {
            const val = dataArray[idx % dataArray.length] || avg;
            const h = Math.max(4, Math.min(22, (val / 255) * 26));
            bar.style.height = `${h}px`;
          });
          animFrameId = requestAnimationFrame(updateWave);
        };
        updateWave();
      }
    }
  } catch (err) {
    // Si no tiene permiso de micro adicional o está en HTTP, la animación CSS se encarga elegantemente
  }

  lucide.createIcons();
}

function cleanupVoiceRecording() {
  isVoiceRecording = false;
  clearInterval(voiceTimerInterval);
  if (animFrameId) cancelAnimationFrame(animFrameId);

  if (speechRecognitionInstance) {
    speechRecognitionInstance.onend = null;
    try { speechRecognitionInstance.stop(); } catch (e) {}
    speechRecognitionInstance = null;
  }

  if (audioStreamInstance) {
    audioStreamInstance.getTracks().forEach(t => t.stop());
    audioStreamInstance = null;
  }

  if (audioContextInstance) {
    try { audioContextInstance.close(); } catch (e) {}
    audioContextInstance = null;
  }

  const chatForm = document.getElementById('chatForm');
  const voicePill = document.getElementById('voiceRecordingPill');
  if (voicePill) {
    voicePill.classList.add('hidden');
    voicePill.classList.remove('flex');
  }
  if (chatForm) chatForm.classList.remove('hidden');

  lucide.createIcons();
}

function cancelVoiceRecording() {
  cleanupVoiceRecording();
  currentVoiceTranscript = '';
  setMascotExpression('shy', { temporaryMs: 2500, persist: false });
}

function sendVoiceRecording() {
  const elapsedSeconds = Math.max(1, Math.floor((Date.now() - voiceStartTime) / 1000));
  const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const ss = String(elapsedSeconds % 60).padStart(2, '0');
  const duration = `${mm}:${ss}`;

  const textToSend = currentVoiceTranscript.trim();
  cleanupVoiceRecording();

  if (!textToSend) {
    setMascotExpression('shy', { temporaryMs: 2000, persist: false });
    alert('No se escuchó nada claro en la nota de voz. ¡Inténtalo de nuevo, mano!');
    return;
  }

  triggerMascotAction('jump');
  const input = document.getElementById('chatInput');
  if (input) input.value = textToSend;
  handleChatSubmit(new Event('submit'), { duration });
}

function openSettingsModal() {
  const s = dashboardState.settings || {};
  document.getElementById('cfgTelegramChatId').value = s.telegramChatId || '';
  if (document.getElementById('cfgTrelloKey')) document.getElementById('cfgTrelloKey').value = s.trelloApiKey || '';
  if (document.getElementById('cfgTrelloToken')) document.getElementById('cfgTrelloToken').value = s.trelloToken || '';
  if (document.getElementById('cfgGoogleDocsWebhook')) document.getElementById('cfgGoogleDocsWebhook').value = s.googleDocsWebhookUrl || '';
  const modelSelect = document.getElementById('cfgGeminiModel');
  if (modelSelect && s.geminiModel) modelSelect.value = s.geminiModel;
  const modal = document.getElementById('settingsModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeSettingsModal() {
  const modal = document.getElementById('settingsModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

async function verifyGeminiKey() {
  const apiKey = document.getElementById('cfgGeminiKey').value.trim();
  const model = document.getElementById('cfgGeminiModel').value;
  const msgEl = document.getElementById('geminiVerifyMsg');

  msgEl.textContent = 'Verificando con Google AI Studio...';
  msgEl.className = 'text-[11px] text-amber-600 font-semibold';

  try {
    const res = await fetch('/api/gemini/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey, model })
    });
    const data = await res.json();
    if (data.ok) {
      msgEl.textContent = `✓ Conectado (${data.model})`;
      msgEl.className = 'text-[11px] text-[#7C3AED] font-bold';
      await loadDashboardData();
    } else {
      msgEl.textContent = `Error: ${data.error}`;
      msgEl.className = 'text-[11px] text-rose-600 font-semibold';
    }
  } catch (err) {
    msgEl.textContent = `Error: ${err.message}`;
    msgEl.className = 'text-[11px] text-rose-600 font-semibold';
  }
}

async function saveSettings(e) {
  e.preventDefault();
  const payload = {
    geminiApiKey: document.getElementById('cfgGeminiKey').value,
    geminiModel: document.getElementById('cfgGeminiModel')?.value || 'gemini-3.5-flash-lite',
    telegramBotToken: document.getElementById('cfgTelegramToken').value,
    telegramChatId: document.getElementById('cfgTelegramChatId').value,
    trelloApiKey: document.getElementById('cfgTrelloKey')?.value || '',
    trelloToken: document.getElementById('cfgTrelloToken')?.value || '',
    googleDocsWebhookUrl: document.getElementById('cfgGoogleDocsWebhook')?.value || ''
  };

  await fetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  closeSettingsModal();
  await loadDashboardData();
}

// ============================================================================
// GESTOR DE MEMORIA A LARGO PLAZO ("CEREBRO DE JAVIER")
// ============================================================================
let currentMemFilter = 'all';

function updateMemoryBadge() {
  const badge = document.getElementById('memoryBadgeCount');
  const count = (dashboardState.memory?.memories || []).length;
  if (badge) badge.textContent = count;
}

function openMemoryModal() {
  const modal = document.getElementById('memoryModal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    renderMemoryList(currentMemFilter);
  }
}

function closeMemoryModal() {
  const modal = document.getElementById('memoryModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function filterMemories(category) {
  currentMemFilter = category;
  document.querySelectorAll('.mem-filter-btn').forEach(btn => {
    if (btn.getAttribute('data-cat') === category) {
      btn.className = 'mem-filter-btn px-3 py-1 rounded-full bg-[#7C3AED] text-white font-bold transition';
    } else {
      btn.className = 'mem-filter-btn px-3 py-1 rounded-full bg-slate-100 hover:bg-[#F3F0FF] text-slate-600 hover:text-[#7C3AED] font-semibold transition';
    }
  });
  renderMemoryList(category);
}

function renderMemoryList(category = 'all') {
  const container = document.getElementById('memoryListContainer');
  if (!container) return;

  const memories = dashboardState.memory?.memories || [];
  const filtered = category === 'all' ? memories : memories.filter(m => m.category === category);

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="py-10 text-center text-slate-400">
        <i data-lucide="brain" class="w-8 h-8 mx-auto mb-2 opacity-40"></i>
        <p class="text-xs">No hay recuerdos en esta categoría todavía.</p>
        <p class="text-[10.5px] mt-1">Escribe arriba o díselo en el chat para que lo aprenda.</p>
      </div>
    `;
    lucide.createIcons();
    return;
  }

  const catMeta = {
    visual_style: { label: 'Criterio Visual', icon: 'palette', color: 'text-amber-700 bg-amber-50 border-amber-200' },
    business_rules: { label: 'Negocio & Precios', icon: 'briefcase', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
    teaching_ctd: { label: 'Clases CTD', icon: 'graduation-cap', color: 'text-blue-700 bg-blue-50 border-blue-200' },
    personal_habits: { label: 'Hábitos & Tono', icon: 'clock', color: 'text-purple-700 bg-purple-50 border-purple-200' }
  };

  container.innerHTML = filtered.map(m => {
    const meta = catMeta[m.category] || { label: 'General', icon: 'bookmark', color: 'text-slate-700 bg-slate-50 border-slate-200' };
    const dateFormatted = m.learnedAt ? new Date(m.learnedAt).toLocaleDateString('es-VE', { day: '2-digit', month: 'short' }) : 'Reciente';

    return `
      <div class="p-3 rounded-2xl bg-white border border-slate-200 hover:border-[#7C3AED]/40 transition shadow-2xs flex items-start justify-between gap-3 group">
        <div class="flex items-start gap-2.5 min-w-0">
          <div class="w-7 h-7 rounded-xl ${meta.color} border flex items-center justify-center shrink-0 mt-0.5">
            <i data-lucide="${meta.icon}" class="w-3.5 h-3.5"></i>
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 mb-1">
              <span class="px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider ${meta.color} border">${meta.label}</span>
              <span class="text-[10px] text-slate-400 font-medium">${dateFormatted} • ${m.source || 'IA'}</span>
            </div>
            <p class="text-xs text-slate-800 leading-relaxed font-medium">${m.fact}</p>
          </div>
        </div>
        <button onclick="deleteMemoryItem('${m.id}')" title="Olvidar recuerdo" class="w-7 h-7 rounded-lg hover:bg-rose-50 text-slate-300 hover:text-rose-600 flex items-center justify-center transition shrink-0 opacity-0 group-hover:opacity-100">
          <i data-lucide="trash" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    `;
  }).join('');

  lucide.createIcons();
}

async function handleMemorySubmit(e) {
  e.preventDefault();
  const cat = document.getElementById('newMemCategory').value;
  const factInput = document.getElementById('newMemFact');
  const fact = factInput.value.trim();
  if (!fact) return;

  try {
    const res = await fetch('/api/memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: cat, fact })
    });
    const data = await res.json();
    if (data.ok) {
      dashboardState.memory = data.memory;
      factInput.value = '';
      updateMemoryBadge();
      renderMemoryList(currentMemFilter);
    }
  } catch (err) {
    console.error('Error adding memory:', err);
  }
}

async function deleteMemoryItem(id) {
  try {
    const res = await fetch(`/api/memory/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.ok) {
      dashboardState.memory = data.memory;
      updateMemoryBadge();
      renderMemoryList(currentMemFilter);
    }
  } catch (err) {
    console.error('Error deleting memory:', err);
  }
}

// ==========================================
// RED NEURONAL: ADN DE VOZ Y MIMETISMO ESTILÍSTICO
// ==========================================

let currentBrainTab = 'memories';

function switchBrainTab(tab) {
  currentBrainTab = tab;
  const tabMemories = document.getElementById('tabBtnMemories');
  const tabStyleDNA = document.getElementById('tabBtnStyleDNA');
  const sectionMemories = document.getElementById('brainSectionMemories');
  const sectionStyleDNA = document.getElementById('brainSectionStyleDNA');

  if (tab === 'memories') {
    sectionMemories.classList.remove('hidden');
    sectionMemories.classList.add('flex');
    sectionStyleDNA.classList.add('hidden');

    if (tabMemories) tabMemories.className = 'flex-1 py-1.5 px-3 rounded-xl bg-[#F3F0FF] text-[#7C3AED] font-extrabold text-xs transition flex items-center justify-center gap-1.5 border border-[#7C3AED]/20';
    if (tabStyleDNA) tabStyleDNA.className = 'flex-1 py-1.5 px-3 rounded-xl bg-slate-100 hover:bg-[#F3F0FF] text-slate-600 hover:text-[#7C3AED] font-bold text-xs transition flex items-center justify-center gap-1.5 border border-transparent';
    renderMemoryList(currentMemFilter);
  } else {
    sectionMemories.classList.add('hidden');
    sectionMemories.classList.remove('flex');
    sectionStyleDNA.classList.remove('hidden');

    if (tabMemories) tabMemories.className = 'flex-1 py-1.5 px-3 rounded-xl bg-slate-100 hover:bg-[#F3F0FF] text-slate-600 hover:text-[#7C3AED] font-bold text-xs transition flex items-center justify-center gap-1.5 border border-transparent';
    if (tabStyleDNA) tabStyleDNA.className = 'flex-1 py-1.5 px-3 rounded-xl bg-[#F3F0FF] text-[#7C3AED] font-extrabold text-xs transition flex items-center justify-center gap-1.5 border border-[#7C3AED]/20';
    renderStyleDNAPanel();
  }
  lucide.createIcons();
}

async function renderStyleDNAPanel(dnaData) {
  let dna = dnaData || dashboardState.styleDNA;
  if (!dna) {
    try {
      const res = await fetch('/api/style-dna');
      const data = await res.json();
      if (data.ok && data.styleDNA) {
        dna = data.styleDNA;
        dashboardState.styleDNA = dna;
      }
    } catch (err) {
      console.error('Error fetching style DNA:', err);
    }
  }

  if (!dna) return;

  const metrics = dna.metrics || { directness: 0.88, creativity: 0.85, humor: 0.60 };

  // Set sliders
  const sDirectness = document.getElementById('sliderDirectness');
  const sCreativity = document.getElementById('sliderCreativity');
  const sHumor = document.getElementById('sliderHumor');

  if (sDirectness) sDirectness.value = metrics.directness;
  if (sCreativity) sCreativity.value = metrics.creativity;
  if (sHumor) sHumor.value = metrics.humor;

  // Update labels
  const lDirectness = document.getElementById('labelDirectness');
  const lCreativity = document.getElementById('labelCreativity');
  const lHumor = document.getElementById('labelHumor');

  if (lDirectness) lDirectness.innerText = `${Math.round(metrics.directness * 100)}%`;
  if (lCreativity) lCreativity.innerText = `${Math.round(metrics.creativity * 100)}%`;
  if (lHumor) lHumor.innerText = `${Math.round(metrics.humor * 100)}%`;

  // Status pill
  const pill = document.getElementById('dnaStatusPill');
  if (pill && dna.feedbackStats) {
    const up = dna.feedbackStats.thumbsUpCount || 0;
    const down = dna.feedbackStats.thumbsDownCount || 0;
    pill.innerHTML = `<span>${up} 👍 · ${down} 👎 · Calibrado en vivo</span>`;
  }

  // Vocab container
  const vocabContainer = document.getElementById('dnaVocabContainer');
  if (vocabContainer) {
    const words = dna.vocabulary || [];
    if (words.length === 0) {
      vocabContainer.innerHTML = '<span class="text-xs text-slate-400">Sin modismos registrados aún.</span>';
    } else {
      vocabContainer.innerHTML = words.map(w => `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#F3F0FF] text-[#7C3AED] border border-[#7C3AED]/20 transition hover:bg-[#FBE4E9]">
          <span>${w}</span>
          <button type="button" onclick="removeVocabWord('${w.replace(/'/g, "\\'")}')" class="text-slate-400 hover:text-rose-600 font-black text-sm leading-none ml-0.5" title="Eliminar">&times;</button>
        </span>
      `).join('');
    }
  }

  lucide.createIcons();
}

function handleSliderChange() {
  const sDirectness = document.getElementById('sliderDirectness');
  const sCreativity = document.getElementById('sliderCreativity');
  const sHumor = document.getElementById('sliderHumor');

  const lDirectness = document.getElementById('labelDirectness');
  const lCreativity = document.getElementById('labelCreativity');
  const lHumor = document.getElementById('labelHumor');

  if (sDirectness && lDirectness) lDirectness.innerText = `${Math.round(parseFloat(sDirectness.value) * 100)}%`;
  if (sCreativity && lCreativity) lCreativity.innerText = `${Math.round(parseFloat(sCreativity.value) * 100)}%`;
  if (sHumor && lHumor) lHumor.innerText = `${Math.round(parseFloat(sHumor.value) * 100)}%`;
}

async function saveDnaCalibration() {
  const sDirectness = document.getElementById('sliderDirectness');
  const sCreativity = document.getElementById('sliderCreativity');
  const sHumor = document.getElementById('sliderHumor');

  const payload = {
    directness: sDirectness ? parseFloat(sDirectness.value) : 0.88,
    creativity: sCreativity ? parseFloat(sCreativity.value) : 0.85,
    humor: sHumor ? parseFloat(sHumor.value) : 0.60
  };

  try {
    const res = await fetch('/api/style-dna/calibrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.ok) {
      dashboardState.styleDNA = data.styleDNA;
      const pill = document.getElementById('dnaStatusPill');
      if (pill) {
        pill.innerHTML = '✨ ¡Calibración Guardada!';
        pill.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#7C3AED] text-white border border-[#7C3AED]';
        setTimeout(() => {
          pill.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200';
          renderStyleDNAPanel(data.styleDNA);
        }, 1800);
      }
    }
  } catch (err) {
    console.error('Error saving DNA calibration:', err);
  }
}

async function handleAddVocabWord(e) {
  e.preventDefault();
  const input = document.getElementById('newVocabInput');
  if (!input) return;
  const word = input.value.trim().toLowerCase();
  if (!word) return;

  const currentVocab = dashboardState.styleDNA?.vocabulary || [];
  if (currentVocab.includes(word)) {
    input.value = '';
    return;
  }

  const updatedVocab = [...currentVocab, word];
  try {
    const res = await fetch('/api/style-dna/calibrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vocabulary: updatedVocab })
    });
    const data = await res.json();
    if (data.ok) {
      dashboardState.styleDNA = data.styleDNA;
      input.value = '';
      renderStyleDNAPanel(data.styleDNA);
    }
  } catch (err) {
    console.error('Error adding vocab word:', err);
  }
}

async function removeVocabWord(word) {
  const currentVocab = dashboardState.styleDNA?.vocabulary || [];
  const updatedVocab = currentVocab.filter(w => w !== word);

  try {
    const res = await fetch('/api/style-dna/calibrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vocabulary: updatedVocab })
    });
    const data = await res.json();
    if (data.ok) {
      dashboardState.styleDNA = data.styleDNA;
      renderStyleDNAPanel(data.styleDNA);
    }
  } catch (err) {
    console.error('Error removing vocab word:', err);
  }
}

// ============================================================================
// CONTROLADOR INTERACTIVO DE MASCOTA ORBI (16 GESTOS, 6 TRAJES, FÍSICA)
// ============================================================================

const ORBI_EXPR_LABELS_ES = {
  idle: 'Amigable',
  happy: 'Feliz',
  excited: 'Emocionado',
  love: 'Enamorado',
  wink: 'Guiño',
  laughing: 'Riendo',
  surprised: 'Sorprendido',
  curious: 'Curioso',
  angry: 'Gruñón',
  sad: 'Triste',
  sleepy: 'Con Sueño',
  dizzy: 'Mareado',
  cool: 'Cool',
  shy: 'Tímido',
  skeptical: 'Escéptico',
  zen: 'Zen'
};

const ORBI_OUTFIT_LABELS_ES = {
  classic: 'Bot Clásico',
  astronaut: 'Explorador Estelar',
  wizard: 'Tecno-Mago',
  chef: 'Chef Creativo',
  superhero: 'Híper Héroe',
  dapper: 'Smoking Gala'
};

const MASCOT_PREFS_KEY = 'javierMascotPrefs';
const mascotInstances = {
  hero: null,
  header: null,
  studio: null,
  thinking: null
};

let mascotPrefs = loadMascotPrefs();
let isMascotDancing = false;
let mascotRevertTimer = null;
let isSyncingMascot = false;
let currentDisplayedExpr = mascotPrefs.expression;
let mascotKeyListenerBound = false;

function loadMascotPrefs() {
  const defaults = {
    expression: 'idle',
    outfit: 'classic',
    stiffnessScale: 1.0,
    bounceScale: 1.0
  };
  try {
    const raw = localStorage.getItem(MASCOT_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      expression: parsed.expression || defaults.expression,
      outfit: parsed.outfit || defaults.outfit,
      stiffnessScale: typeof parsed.stiffnessScale === 'number' ? parsed.stiffnessScale : defaults.stiffnessScale,
      bounceScale: typeof parsed.bounceScale === 'number' ? parsed.bounceScale : defaults.bounceScale
    };
  } catch (_) {
    return defaults;
  }
}

function saveMascotPrefs() {
  try {
    localStorage.setItem(MASCOT_PREFS_KEY, JSON.stringify(mascotPrefs));
  } catch (_) {}
}

function getManagedMascotInstances(includeThinking = true) {
  const list = [mascotInstances.hero, mascotInstances.header, mascotInstances.studio];
  if (includeThinking) list.push(mascotInstances.thinking);
  return list.filter(Boolean);
}

function attachMascotChangeSync(instance, sourceKey) {
  if (!instance || typeof instance.onChange !== 'function') return;
  instance.onChange((st) => {
    if (isSyncingMascot) return;
    isSyncingMascot = true;
    try {
      currentDisplayedExpr = st.expression;
      // Sincroniza reacciones directas del usuario sobre el SVG (ej. click en visor -> boop)
      Object.keys(mascotInstances).forEach((key) => {
        if (key === sourceKey || key === 'thinking') return;
        const other = mascotInstances[key];
        if (!other) return;
        const otherState = other.getState();
        if (otherState.expression !== st.expression) {
          other.setExpression(st.expression);
        }
      });
      syncMascotUI(st.expression);
    } finally {
      isSyncingMascot = false;
    }
  });
}

function initMascotSystem() {
  if (typeof window.createRobotMascot !== 'function' || typeof window.ORBI_META !== 'object') {
    return;
  }

  const headerStage = document.getElementById('headerMascotStage');
  const heroStage = document.getElementById('heroMascotStage');

  if (headerStage && !mascotInstances.header) {
    mascotInstances.header = window.createRobotMascot(headerStage, {
      expression: mascotPrefs.expression,
      outfit: mascotPrefs.outfit,
      dancing: isMascotDancing
    });
    mascotInstances.header.setSpringPhysics({
      stiffnessScale: mascotPrefs.stiffnessScale,
      bounceScale: mascotPrefs.bounceScale
    });
  }

  if (heroStage && !mascotInstances.hero) {
    mascotInstances.hero = window.createRobotMascot(heroStage, {
      expression: mascotPrefs.expression,
      outfit: mascotPrefs.outfit,
      dancing: isMascotDancing
    });
    mascotInstances.hero.setSpringPhysics({
      stiffnessScale: mascotPrefs.stiffnessScale,
      bounceScale: mascotPrefs.bounceScale
    });
    attachMascotChangeSync(mascotInstances.hero, 'hero');
  }

  buildMascotControls();
  syncMascotPhysicsSliders();
  syncMascotUI(mascotPrefs.expression);

  if (!mascotKeyListenerBound) {
    mascotKeyListenerBound = true;
    window.addEventListener('keydown', (e) => {
      const modal = document.getElementById('mascotModal');
      if (!modal || modal.classList.contains('hidden')) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        closeMascotModal();
      } else if (e.code === 'Space') {
        e.preventDefault();
        triggerMascotAction('jump');
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        triggerMascotAction('dance');
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        triggerMascotAction('random');
      } else if (e.key >= '1' && e.key <= '6') {
        const idx = parseInt(e.key, 10) - 1;
        const outfit = window.ORBI_META.outfits[idx];
        if (outfit) setMascotOutfit(outfit.id);
      }
    });
  }
}

function buildMascotControls() {
  if (!window.ORBI_META) return;

  const heroExprStrip = document.getElementById('heroExprStrip');
  const studioExprGrid = document.getElementById('studioExprGrid');
  const studioOutfitGrid = document.getElementById('studioOutfitGrid');

  if (heroExprStrip) {
    heroExprStrip.innerHTML = window.ORBI_META.expressions.map((expr) => {
      const label = ORBI_EXPR_LABELS_ES[expr.id] || expr.label;
      return `
        <button
          type="button"
          data-mascot-expr="${expr.id}"
          onclick="setMascotExpression('${expr.id}')"
          class="mascot-expr-chip shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white hover:bg-[#F3F0FF] border border-slate-200/90 text-[11px] font-bold text-slate-700 transition active:scale-95 shadow-2xs"
        >
          <span class="orbi-expr-glyph" style="color: ${expr.eyeColor};">${expr.symbol}</span>
          <span>${label}</span>
        </button>
      `;
    }).join('');
  }

  if (studioExprGrid) {
    studioExprGrid.innerHTML = window.ORBI_META.expressions.map((expr) => {
      const label = ORBI_EXPR_LABELS_ES[expr.id] || expr.label;
      return `
        <button
          type="button"
          data-studio-expr="${expr.id}"
          onclick="setMascotExpression('${expr.id}')"
          class="studio-expr-btn flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl bg-[#FCF8F9] hover:bg-[#F3F0FF] border border-slate-200/90 transition active:scale-95"
        >
          <span class="orbi-expr-glyph" style="color: ${expr.eyeColor};">${expr.symbol}</span>
          <span class="text-[11px] font-bold text-slate-700 whitespace-nowrap">${label}</span>
        </button>
      `;
    }).join('');
  }

  if (studioOutfitGrid) {
    studioOutfitGrid.innerHTML = window.ORBI_META.outfits.map((outfit, idx) => {
      const label = ORBI_OUTFIT_LABELS_ES[outfit.id] || outfit.label;
      return `
        <button
          type="button"
          data-studio-outfit="${outfit.id}"
          onclick="setMascotOutfit('${outfit.id}')"
          class="studio-outfit-btn flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl bg-[#FCF8F9] hover:bg-[#F3F0FF] border border-slate-200/90 text-xs font-bold text-slate-800 transition active:scale-95"
        >
          <span class="flex items-center gap-2 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background: ${outfit.accent}; box-shadow: 0 0 8px ${outfit.accent};"></span>
            <span class="truncate">${label}</span>
          </span>
          <span class="text-[10px] font-mono text-slate-400 shrink-0">${idx + 1}</span>
        </button>
      `;
    }).join('');
  }
}

function openMascotModal() {
  const modal = document.getElementById('mascotModal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');

  const studioStage = document.getElementById('studioMascotStage');
  if (studioStage && typeof window.createRobotMascot === 'function') {
    if (mascotInstances.studio) {
      mascotInstances.studio.destroy();
      mascotInstances.studio = null;
    }
    mascotInstances.studio = window.createRobotMascot(studioStage, {
      expression: currentDisplayedExpr || mascotPrefs.expression,
      outfit: mascotPrefs.outfit,
      dancing: isMascotDancing
    });
    mascotInstances.studio.setSpringPhysics({
      stiffnessScale: mascotPrefs.stiffnessScale,
      bounceScale: mascotPrefs.bounceScale
    });
    attachMascotChangeSync(mascotInstances.studio, 'studio');
  }

  syncMascotPhysicsSliders();
  syncMascotUI(currentDisplayedExpr || mascotPrefs.expression);
  lucide.createIcons();
}

function closeMascotModal() {
  const modal = document.getElementById('mascotModal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
  if (mascotInstances.studio) {
    mascotInstances.studio.destroy();
    mascotInstances.studio = null;
  }
}

function setMascotExpression(exprId, { temporaryMs = 0, persist = true } = {}) {
  clearTimeout(mascotRevertTimer);
  mascotRevertTimer = null;

  if (persist) {
    mascotPrefs.expression = exprId;
    saveMascotPrefs();
  }
  currentDisplayedExpr = exprId;

  isSyncingMascot = true;
  try {
    getManagedMascotInstances(false).forEach((inst) => {
      inst.setExpression(exprId);
    });
  } finally {
    isSyncingMascot = false;
  }

  syncMascotUI(exprId);

  if (temporaryMs > 0) {
    mascotRevertTimer = setTimeout(() => {
      setMascotExpression(mascotPrefs.expression, { persist: false });
    }, temporaryMs);
  }
}

function setMascotOutfit(outfitId) {
  mascotPrefs.outfit = outfitId;
  saveMascotPrefs();

  isSyncingMascot = true;
  try {
    getManagedMascotInstances(true).forEach((inst) => {
      inst.setOutfit(outfitId);
    });
  } finally {
    isSyncingMascot = false;
  }

  syncMascotUI(currentDisplayedExpr || mascotPrefs.expression);
}

function triggerMascotAction(action) {
  const instances = getManagedMascotInstances(false);
  if (instances.length === 0) return;

  if (action === 'jump') {
    instances.forEach((inst) => inst.jump());
  } else if (action === 'boop') {
    isSyncingMascot = true;
    try {
      instances.forEach((inst) => inst.boop());
    } finally {
      isSyncingMascot = false;
    }
    if (mascotInstances.hero) {
      syncMascotUI(mascotInstances.hero.getState().expression);
    }
  } else if (action === 'flick') {
    instances.forEach((inst) => inst.pluckAntenna());
  } else if (action === 'spin') {
    instances.forEach((inst) => inst.spin());
  } else if (action === 'dance') {
    isMascotDancing = !isMascotDancing;
    isSyncingMascot = true;
    try {
      instances.forEach((inst) => inst.setDancing(isMascotDancing));
    } finally {
      isSyncingMascot = false;
    }
    syncMascotUI(currentDisplayedExpr || mascotPrefs.expression);
  } else if (action === 'random' && window.ORBI_META) {
    const exprs = window.ORBI_META.expressions;
    const outfits = window.ORBI_META.outfits;
    const randExpr = exprs[Math.floor(Math.random() * exprs.length)];
    const randOutfit = outfits[Math.floor(Math.random() * outfits.length)];
    setMascotOutfit(randOutfit.id);
    setMascotExpression(randExpr.id);
    getManagedMascotInstances(false).forEach((inst) => inst.jump());
  }
}

function syncMascotPhysicsSliders() {
  const sK = document.getElementById('sliderMascotStiffness');
  const sB = document.getElementById('sliderMascotBounce');
  const vK = document.getElementById('valMascotStiffness');
  const vB = document.getElementById('valMascotBounce');

  if (sK) sK.value = String(mascotPrefs.stiffnessScale);
  if (sB) sB.value = String(mascotPrefs.bounceScale);
  if (vK) vK.textContent = `${Number(mascotPrefs.stiffnessScale).toFixed(2)}x`;
  if (vB) vB.textContent = `${Number(mascotPrefs.bounceScale).toFixed(2)}x`;
}

function handleMascotPhysicsSlider() {
  const sK = document.getElementById('sliderMascotStiffness');
  const sB = document.getElementById('sliderMascotBounce');
  const k = sK ? parseFloat(sK.value) : 1.0;
  const b = sB ? parseFloat(sB.value) : 1.0;

  mascotPrefs.stiffnessScale = k;
  mascotPrefs.bounceScale = b;
  saveMascotPrefs();
  syncMascotPhysicsSliders();

  isSyncingMascot = true;
  try {
    getManagedMascotInstances(true).forEach((inst) => {
      inst.setSpringPhysics({ stiffnessScale: k, bounceScale: b });
    });
  } finally {
    isSyncingMascot = false;
  }
}

function resetMascotPhysics() {
  mascotPrefs.stiffnessScale = 1.0;
  mascotPrefs.bounceScale = 1.0;
  saveMascotPrefs();
  syncMascotPhysicsSliders();

  isSyncingMascot = true;
  try {
    getManagedMascotInstances(true).forEach((inst) => {
      inst.setSpringPhysics({ stiffnessScale: 1.0, bounceScale: 1.0 });
    });
  } finally {
    isSyncingMascot = false;
  }
  triggerMascotAction('boop');
}

function syncMascotUI(activeExprId = currentDisplayedExpr || mascotPrefs.expression) {
  const exprLabel = ORBI_EXPR_LABELS_ES[activeExprId] || 'Amigable';
  const outfitLabel = ORBI_OUTFIT_LABELS_ES[mascotPrefs.outfit] || 'Bot Clásico';
  const statusText = `${exprLabel} • ${outfitLabel}${isMascotDancing ? ' • Bailando' : ''}`;

  const heroPill = document.getElementById('heroMascotStatusPill');
  const studioPill = document.getElementById('studioStatusPill');
  if (heroPill) heroPill.textContent = statusText;
  if (studioPill) studioPill.textContent = statusText;

  // Resaltar expresión activa en la tira del hero
  document.querySelectorAll('[data-mascot-expr]').forEach((btn) => {
    const isActive = btn.getAttribute('data-mascot-expr') === activeExprId;
    btn.className = isActive
      ? 'mascot-expr-chip shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#7C3AED] text-white border border-[#7C3AED] text-[11px] font-extrabold transition active:scale-95 shadow-xs'
      : 'mascot-expr-chip shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white hover:bg-[#F3F0FF] border border-slate-200/90 text-[11px] font-bold text-slate-700 transition active:scale-95 shadow-2xs';
  });

  // Resaltar expresión activa en el modal
  document.querySelectorAll('[data-studio-expr]').forEach((btn) => {
    const isActive = btn.getAttribute('data-studio-expr') === activeExprId;
    btn.className = isActive
      ? 'studio-expr-btn flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl bg-[#F3F0FF] border-2 border-[#7C3AED] shadow-xs transition active:scale-95'
      : 'studio-expr-btn flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl bg-[#FCF8F9] hover:bg-[#F3F0FF] border border-slate-200/90 transition active:scale-95';
  });

  // Resaltar traje activo en el modal
  document.querySelectorAll('[data-studio-outfit]').forEach((btn) => {
    const isActive = btn.getAttribute('data-studio-outfit') === mascotPrefs.outfit;
    btn.className = isActive
      ? 'studio-outfit-btn flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl bg-[#F3F0FF] border-2 border-[#7C3AED] text-xs font-extrabold text-[#7C3AED] shadow-xs transition active:scale-95'
      : 'studio-outfit-btn flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl bg-[#FCF8F9] hover:bg-[#F3F0FF] border border-slate-200/90 text-xs font-bold text-slate-800 transition active:scale-95';
  });

  // Estado del botón de baile en Hero y Estudio
  const heroDanceBtn = document.getElementById('heroDanceBtn');
  if (heroDanceBtn) {
    heroDanceBtn.setAttribute('aria-pressed', String(isMascotDancing));
    heroDanceBtn.className = isMascotDancing
      ? 'px-2.5 py-1 rounded-full bg-[#7C3AED] border border-[#7C3AED] text-[11px] font-extrabold text-white transition active:scale-95 shadow-xs'
      : 'px-2.5 py-1 rounded-full bg-white hover:bg-[#F3F0FF] border border-slate-200 hover:border-[#7C3AED]/40 text-[11px] font-bold text-slate-700 hover:text-[#7C3AED] transition active:scale-95 shadow-2xs';
  }

  const studioDanceBtn = document.getElementById('studioDanceBtn');
  if (studioDanceBtn) {
    studioDanceBtn.setAttribute('aria-pressed', String(isMascotDancing));
    studioDanceBtn.className = isMascotDancing
      ? 'py-2 px-2.5 rounded-xl bg-[#7C3AED] border border-[#7C3AED] text-white font-extrabold text-xs transition active:scale-95 shadow-xs'
      : 'py-2 px-2.5 rounded-xl bg-[#FCF8F9] hover:bg-[#F3F0FF] border border-slate-200 hover:border-[#7C3AED]/40 text-slate-800 font-bold text-xs transition active:scale-95';
  }
}

function restoreMascotAfterSpeech() {
  isSyncingMascot = true;
  try {
    if (mascotInstances.hero) mascotInstances.hero.setDancing(isMascotDancing);
    if (mascotInstances.header) mascotInstances.header.setDancing(isMascotDancing);
    if (mascotInstances.studio) mascotInstances.studio.setDancing(isMascotDancing);
  } finally {
    isSyncingMascot = false;
  }
  setMascotExpression(mascotPrefs.expression, { persist: false });
}

let orbiBubbleTimer = null;

function showOrbiBubble(text, durationMs = 2800) {
  const bubble = document.getElementById('orbiSpeechBubble');
  if (!bubble) return;
  clearTimeout(orbiBubbleTimer);
  bubble.textContent = text;
  bubble.classList.remove('hidden');
  if (durationMs > 0) {
    orbiBubbleTimer = setTimeout(() => {
      bubble.classList.add('hidden');
    }, durationMs);
  }
}

function hideOrbiBubble() {
  const bubble = document.getElementById('orbiSpeechBubble');
  if (!bubble) return;
  clearTimeout(orbiBubbleTimer);
  bubble.classList.add('hidden');
}

function reactMascotToAssistantReply(reply = '', actions = [], chosenMood = null, chosenOutfit = null) {
  const actionTypes = (actions || []).map((a) => a.type);

  // Si ORBI (Gemini) escogió cambiar su traje según el tema de la charla, aplicarlo
  if (chosenOutfit && ORBI_OUTFIT_LABELS_ES[chosenOutfit] && chosenOutfit !== mascotPrefs.outfit) {
    setMascotOutfit(chosenOutfit);
  }

  // Si ORBI (Gemini) escogió su propio estado de ánimo, respetarlo primero
  if (chosenMood && ORBI_EXPR_LABELS_ES[chosenMood]) {
    setMascotExpression(chosenMood, { temporaryMs: 10000, persist: false });
    const moodBubbles = {
      laughing: '¡Jajaja! 😂',
      excited: '¡Brutal! ✨',
      love: '¡Te quiero, mano! ❤️',
      curious: 'Hmm... 🤔',
      wink: '¡De una! 😉',
      angry: '😤 ¡Grrr!',
      sad: '🥺 Puchero...',
      sleepy: '😴 Zzz...',
      dizzy: '😵‍💫 ¡Me mareé!',
      surprised: '😲 ¡Wepa!',
      cool: '😎 Modo Pro',
      shy: '😳 Epa...',
      skeptical: '🤨 ¿Seguro?',
      zen: '🧘‍♂️ Modo Zen',
      happy: '¡Activo! ✨'
    };
    if (moodBubbles[chosenMood]) showOrbiBubble(moodBubbles[chosenMood], 3500);

    if (chosenMood === 'excited' || chosenMood === 'happy' || chosenMood === 'love') {
      triggerMascotAction('jump');
    } else if (chosenMood === 'cool') {
      triggerMascotAction('spin');
    } else if (chosenMood === 'wink') {
      triggerMascotAction('boop');
    } else if (chosenMood === 'curious' || chosenMood === 'surprised' || chosenMood === 'angry') {
      triggerMascotAction('flick');
    }
    return;
  }

  if (actionTypes.includes('LEARN_MEMORY')) {
    setMascotExpression('excited', { temporaryMs: 5500, persist: false });
    triggerMascotAction('jump');
    return;
  }
  if (actionTypes.includes('ADD_FINANCE')) {
    setMascotExpression('cool', { temporaryMs: 5000, persist: false });
    triggerMascotAction('spin');
    return;
  }
  if (
    actionTypes.includes('ADD_REMINDER') ||
    actionTypes.includes('ADD_TRELLO_CARD') ||
    actionTypes.includes('UPDATE_TRELLO_CARD_DESC')
  ) {
    setMascotExpression('wink', { temporaryMs: 4500, persist: false });
    triggerMascotAction('boop');
    return;
  }

  if (/jaja|jeje|😂|🤣/i.test(reply)) {
    setMascotExpression('laughing', { temporaryMs: 5000, persist: false });
    return;
  }
  if (/abrazo|hermano|pana|❤️|🔥|brutal|romperla|éxito|excelente/i.test(reply)) {
    setMascotExpression('happy', { temporaryMs: 4500, persist: false });
    triggerMascotAction('jump');
    return;
  }
  if ((reply || '').trim().endsWith('?')) {
    setMascotExpression('curious', { temporaryMs: 4000, persist: false });
    return;
  }

  setMascotExpression('happy', { temporaryMs: 3500, persist: false });
}

function updateDailyCheckInGreeting() {
  const titleEl = document.getElementById('dailyCheckInTitle');
  const subEl = document.getElementById('dailyCheckInSubtitle');
  if (!titleEl || !subEl) return;

  const greetings = [
    { title: 'Qué hacemos hoy, Javier?', sub: 'Tu pana ORBI está activo. Cuéntame lo que quieras o mándame una foto.' },
    { title: 'Tienes algo pensado?', sub: 'Podemos hablar de tu día, echar broma o jugar algo rápido.' },
    { title: 'De qué hablamos ahorita?', sub: 'Aquí estoy para escucharte, tirarte un vibe musical o vacilar un rato.' },
    { title: 'Cómo va todo, hermano?', sub: 'Suelta lo que tengas en mente. Cero formalidades, aquí somos panas.' },
    { title: 'Qué se te ocurre para hoy?', sub: 'Mándame un audio, una foto o escríbeme de una.' }
  ];

  const pick = greetings[Math.floor(Math.random() * greetings.length)];
  titleEl.textContent = pick.title;
  subEl.textContent = pick.sub;
}

function setOrbiScene(scene) {
  const el = document.getElementById('orbiSceneBackdrop');
  if (!el) return;
  el.className = '';
  el.innerHTML = '';

  if (scene === 'gala') {
    el.classList.add('scene-gala');
    el.innerHTML = `<div class="w-full h-full relative"><span class="absolute top-2 left-1/2 -translate-x-1/2 text-sm opacity-90">🕯️✨🕯️</span><div class="absolute bottom-0 inset-x-0 h-4 bg-gradient-to-t from-rose-700/80 to-transparent"></div></div>`;
  } else if (scene === 'sleep') {
    el.classList.add('scene-sleep');
    el.innerHTML = `<div class="w-full h-full relative"><span class="absolute top-2 right-3 text-sm">🌙</span><span class="absolute top-3 left-3 text-[10px] opacity-80">✦ ✧</span><div class="absolute bottom-0 inset-x-2 h-5 rounded-t-xl bg-indigo-950/90 border-t-2 border-indigo-300/40"></div></div>`;
  } else if (scene === 'bath') {
    el.classList.add('scene-bath');
    el.innerHTML = `<div class="w-full h-full relative"><span class="absolute top-2 left-3 text-xs animate-bounce">🫧</span><span class="absolute top-4 right-3 text-sm animate-pulse">🫧</span><span class="absolute bottom-2 left-4 text-xs">🫧</span></div>`;
  } else if (scene === 'space') {
    el.classList.add('scene-space');
    el.innerHTML = `<div class="w-full h-full relative"><span class="absolute top-2 left-3 text-xs">🪐</span><span class="absolute top-4 right-3 text-[10px] text-white/80">✦ ✧ ✦</span></div>`;
  } else if (scene === 'magic') {
    el.classList.add('scene-magic');
    el.innerHTML = `<div class="w-full h-full relative"><span class="absolute top-2 left-3 text-xs animate-pulse">✨</span><span class="absolute top-3 right-3 text-xs animate-pulse">🔮</span></div>`;
  } else if (scene === 'chef') {
    el.classList.add('scene-chef');
    el.innerHTML = `<div class="w-full h-full relative"><span class="absolute top-2 left-3 text-xs">🍳</span><span class="absolute top-2 right-3 text-xs">🥐</span></div>`;
  }
}

const ORBI_SELF_LESSONS = [
  'Atajos de teclado para editar más rápido ⌨️',
  'Cómo resumir reuniones largas en 3 puntos 📝',
  'Trucos de productividad con Pomodoro 🍅',
  'Cómo organizar tareas urgentes vs importantes 📌',
  'Nuevas expresiones de cariño para saludarte 💜',
  'Cómo detectar tareas ocultas en un audio 🎙️',
  'Técnicas de diseño limpio y minimalista 🎨',
  'Cómo preparar un buen café virtual ☕',
];

function learnNewOrbiSkill() {
  let learned = [];
  try { learned = JSON.parse(localStorage.getItem('orbi_learned_skills') || '[]'); } catch {}
  const remaining = ORBI_SELF_LESSONS.filter((s) => !learned.includes(s));
  const pool = remaining.length > 0 ? remaining : ORBI_SELF_LESSONS;
  const lesson = pool[Math.floor(Math.random() * pool.length)];
  if (!learned.includes(lesson)) {
    learned.push(lesson);
    try { localStorage.setItem('orbi_learned_skills', JSON.stringify(learned)); } catch {}
  }
  setOrbiScene('magic');
  setMascotExpression('curious', { temporaryMs: 5500, persist: false });
  triggerMascotAction('jump');
  showOrbiBubble(`📚 Aprendí (${learned.length}): ${lesson}`, 4200);
  setTimeout(() => setOrbiScene(''), 5600);
}

function runOrbiNpcLifeTick() {
  if (isVoiceRecording || isMascotDancing || mascotInstances.thinking || meetingRecorder?.state === 'recording') return;
  const modal = document.getElementById('mascotModal');
  if (modal && !modal.classList.contains('hidden')) return;
  if (currentDisplayedExpr !== 'idle') return;

  const roll = Math.random();
  const heroStage = document.getElementById('heroMascotStage');

  if (roll < 0.22 && heroStage) {
    const awayMsgs = ['Ya vengo, voy por café ☕', 'Fui a estirar las patas 🏃‍♂️', 'Buscando mis corotos...'];
    showOrbiBubble(awayMsgs[Math.floor(Math.random() * awayMsgs.length)], 2200);
    setTimeout(() => {
      heroStage.classList.add('orbi-away');
      setTimeout(() => {
        heroStage.classList.remove('orbi-away');
        triggerMascotAction('jump');
        showOrbiBubble('¡Volví, mano! ✨', 2400);
      }, 4500);
    }, 800);
  } else if (roll < 0.46 && window.ORBI_META) {
    const outfits = window.ORBI_META.outfits;
    const nextOutfit = outfits[Math.floor(Math.random() * outfits.length)];
    setMascotOutfit(nextOutfit.id);
    const sceneMap = { dapper: 'gala', astronaut: 'space', wizard: 'magic', chef: 'chef', superhero: 'magic', classic: '' };
    setOrbiScene(sceneMap[nextOutfit.id] || '');
    triggerMascotAction('spin');
    showOrbiBubble(nextOutfit.id === 'dapper' ? '🎩 Salón de Gala!' : '¡Cambio de look! 😎', 2800);
  } else if (roll < 0.68) {
    setOrbiScene('bath');
    setMascotExpression('zen', { temporaryMs: 5500, persist: false });
    triggerMascotAction('flick');
    showOrbiBubble('🚿 ¡Ducha rápida!', 3200);
    setTimeout(() => setOrbiScene(''), 5600);
  } else if (roll < 0.76) {
    setOrbiScene('sleep');
    setMascotExpression('sleepy', { temporaryMs: 6000, persist: false });
    showOrbiBubble('😴 A dormir un ratico...', 3000);
    setTimeout(() => setOrbiScene(''), 6100);
  } else if (roll < 0.92) {
    learnNewOrbiSkill();
  } else {
    if (mascotInstances.hero) mascotInstances.hero.setDancing(true);
    if (mascotInstances.header) mascotInstances.header.setDancing(true);
    setMascotExpression('happy', { temporaryMs: 4200, persist: false });
    showOrbiBubble('🕺 ¡Temazo en mi cabeza!', 3000);
    setTimeout(() => {
      if (mascotInstances.hero) mascotInstances.hero.setDancing(isMascotDancing);
      if (mascotInstances.header) mascotInstances.header.setDancing(isMascotDancing);
    }, 4200);
  }
}

setTimeout(runOrbiNpcLifeTick, 8000);
setInterval(runOrbiNpcLifeTick, 18000);

// Dismiss ORBI Pro Splash Loading smoothly
window.addEventListener('DOMContentLoaded', () => {
  const splash = document.getElementById('orbiSplash');
  if (!splash) return;
  setTimeout(() => {
    splash.style.opacity = '0';
    splash.style.pointerEvents = 'none';
    setTimeout(() => splash.remove(), 520);
  }, 1350);
});
