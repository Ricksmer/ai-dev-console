// Interactive GAEO Robot Companion:
// - Enlarged with full interactions (Pet, Dance, Wink, Snack, Sleep/Wake) on blank/empty chat
// - Minimizes to the bottom-right corner once chat starts, where tapping him pets GAEO

const PARTICLE_SVGS = {
  heart: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
  note: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>',
  bolt: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  spark: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>',
  zzz: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 7 15 7 5 17 15 17"></polyline></svg>'
};

const PET_LINES = ['HEHE, THANKS!', 'SYSTEMS PURRING...', 'HAPPY BOT MODE', 'GOOD VIBES ONLY'];
const SNACK_LINES = ['FULLY CHARGED!', '100% POWER!', 'CRUNCHY TOKENS!'];
const DANCE_LINES = ['GROOVING...', 'SYNCING BEATS...', 'HAPPY DANCE!'];

export function initGaeoBuddy() {
  const heroWrap = document.getElementById('gaeoBuddyHero');
  const heroBot = document.getElementById('gaeoHeroBot');
  const heroParticles = document.getElementById('gaeoHeroParticles');
  const heroStatus = document.getElementById('gaeoBuddyStatus');
  const sleepBtn = document.getElementById('gaeoSleepBtn');
  const sleepLabel = document.getElementById('gaeoSleepLabel');

  const miniWrap = document.getElementById('gaeoBuddyMini');
  const miniBot = document.getElementById('gaeoMiniBot');
  const miniParticles = document.getElementById('gaeoMiniParticles');

  if (!heroBot && !miniBot) {
    return { setChatActive: () => {}, setThinking: () => {} };
  }

  let sleeping = false;
  let thinking = false;
  let activeMood = 'idle';
  let moodTimer = null;
  let blinkTimer = null;
  let petCount = 0;

  const ALL_MOODS = ['mood-pet', 'mood-dance', 'mood-wink', 'mood-snack', 'mood-sleep', 'mood-wake', 'mood-blink', 'mood-thinking'];

  function applyMoodClass(botEl, mood) {
    if (!botEl) return;
    ALL_MOODS.forEach((c) => botEl.classList.remove(c));
    if (mood && mood !== 'idle') botEl.classList.add(`mood-${mood}`);
  }

  function setStatus(text) {
    if (heroStatus) heroStatus.textContent = text;
  }

  function spawnParticles(layer, type, count = 3) {
    if (!layer) return;
    const svg = PARTICLE_SVGS[type] || PARTICLE_SVGS.heart;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = `gaeo-particle p-${type}`;
      el.innerHTML = svg;
      const offsetX = (Math.random() - 0.5) * 64;
      const delay = i * 90;
      el.style.left = `calc(50% + ${offsetX.toFixed(0)}px)`;
      el.style.animationDelay = `${delay}ms`;
      layer.appendChild(el);
      setTimeout(() => el.remove(), 1150 + delay);
    }
  }

  function setEyesOffset(botEl, dx, dy) {
    if (!botEl) return;
    botEl.style.setProperty('--eye-x', `${dx.toFixed(1)}px`);
    botEl.style.setProperty('--eye-y', `${dy.toFixed(1)}px`);
  }

  function resetToBaseState() {
    if (sleeping) {
      activeMood = 'sleep';
      applyMoodClass(heroBot, 'sleep');
      setStatus('SLEEPING...');
    } else {
      activeMood = thinking ? 'thinking' : 'idle';
      applyMoodClass(heroBot, activeMood);
      applyMoodClass(miniBot, activeMood);
      setStatus(thinking ? 'THINKING...' : 'READY TO BUILD');
    }
  }

  function triggerMood(mood, durationMs, statusText, particleType, target = 'hero') {
    clearTimeout(moodTimer);
    if (sleeping && mood !== 'sleep') {
      sleeping = false;
      updateSleepButton();
    }
    activeMood = mood;

    if (target === 'mini') {
      setEyesOffset(miniBot, 0, 0);
      applyMoodClass(miniBot, mood);
      spawnParticles(miniParticles, particleType || 'heart', 2);
      moodTimer = setTimeout(() => {
        activeMood = thinking ? 'thinking' : 'idle';
        applyMoodClass(miniBot, activeMood);
      }, durationMs);
      return;
    }

    setEyesOffset(heroBot, 0, 0);
    applyMoodClass(heroBot, mood);
    if (statusText) setStatus(statusText);
    if (particleType) spawnParticles(heroParticles, particleType, mood === 'dance' ? 4 : 3);
    moodTimer = setTimeout(resetToBaseState, durationMs);
  }

  function updateSleepButton() {
    if (!sleepBtn) return;
    sleepBtn.classList.toggle('active', sleeping);
    sleepBtn.title = sleeping ? 'Wake Up' : 'Sleep';
    sleepBtn.setAttribute('aria-label', sleeping ? 'Wake Up' : 'Sleep');
    if (sleepLabel) sleepLabel.textContent = sleeping ? 'Wake Up' : 'Sleep';
  }

  // Hero interaction buttons (ONLY available in empty/blank chat)
  heroWrap?.querySelectorAll('[data-gaeo-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.gaeoAction;
      if (action === 'pet') {
        petCount++;
        triggerMood('pet', 1500, PET_LINES[petCount % PET_LINES.length], 'heart', 'hero');
      } else if (action === 'dance') {
        triggerMood('dance', 2200, DANCE_LINES[Math.floor(Math.random() * DANCE_LINES.length)], 'note', 'hero');
      } else if (action === 'wink') {
        triggerMood('wink', 1200, 'WINK!', 'spark', 'hero');
      } else if (action === 'snack') {
        triggerMood('snack', 1700, SNACK_LINES[Math.floor(Math.random() * SNACK_LINES.length)], 'bolt', 'hero');
      } else if (action === 'sleep') {
        clearTimeout(moodTimer);
        sleeping = !sleeping;
        updateSleepButton();
        if (sleeping) {
          activeMood = 'sleep';
          applyMoodClass(heroBot, 'sleep');
          setStatus('SLEEPING...');
          spawnParticles(heroParticles, 'zzz', 2);
        } else {
          triggerMood('wake', 1300, 'WAKING UP...', 'spark', 'hero');
        }
      }
    });
  });

  // Tapping directly on enlarged GAEO head pets him
  heroBot?.addEventListener('click', () => {
    petCount++;
    triggerMood('pet', 1500, PET_LINES[petCount % PET_LINES.length], 'heart', 'hero');
  });

  // Minimized corner GAEO: ONLY tap-to-pet interaction!
  miniWrap?.addEventListener('click', () => {
    petCount++;
    triggerMood('pet', 1350, null, 'heart', 'mini');
  });

  // Natural blinking loop
  function scheduleBlink() {
    clearTimeout(blinkTimer);
    blinkTimer = setTimeout(() => {
      if (activeMood === 'idle' && !sleeping) {
        heroBot?.classList.add('mood-blink');
        miniBot?.classList.add('mood-blink');
        setTimeout(() => {
          heroBot?.classList.remove('mood-blink');
          miniBot?.classList.remove('mood-blink');
        }, 160);
      }
      scheduleBlink();
    }, 2800 + Math.random() * 2900);
  }
  scheduleBlink();

  // Smooth full-visor mouse eye tracking (returns cleanly to dead-center by default)
  window.addEventListener('pointermove', (e) => {
    if (sleeping || activeMood !== 'idle') return;
    if (heroBot && !heroWrap?.closest('.hidden')) {
      const rect = heroBot.getBoundingClientRect();
      if (rect.width) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = Math.max(-22, Math.min(22, (e.clientX - cx) / 14));
        const dy = Math.max(-14, Math.min(14, (e.clientY - cy) / 16));
        setEyesOffset(heroBot, dx, dy);
      }
    }
    if (miniBot && !miniWrap?.classList.contains('hidden')) {
      const rect = miniBot.getBoundingClientRect();
      if (rect.width) {
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = Math.max(-6, Math.min(6, (e.clientX - cx) / 45));
        const dy = Math.max(-4, Math.min(4, (e.clientY - cy) / 45));
        setEyesOffset(miniBot, dx, dy);
      }
    }
  }, { passive: true });

  document.addEventListener('pointerleave', () => {
    setEyesOffset(heroBot, 0, 0);
    setEyesOffset(miniBot, 0, 0);
  });

  return {
    setChatActive(hasMessages) {
      if (miniWrap) {
        miniWrap.classList.toggle('hidden', !hasMessages);
      }
      if (hasMessages) {
        sleeping = false;
        updateSleepButton();
        activeMood = thinking ? 'thinking' : 'idle';
        applyMoodClass(miniBot, activeMood);
      }
    },
    setThinking(isThinking) {
      thinking = !!isThinking;
      if (activeMood === 'idle' || activeMood === 'thinking') {
        activeMood = thinking ? 'thinking' : 'idle';
        applyMoodClass(miniBot, activeMood);
        if (!sleeping) applyMoodClass(heroBot, activeMood);
      }
    }
  };
}
