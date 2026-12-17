// =========================================================
// GAEO Motion, Choreography & Gesture-Driven UI Engine
// Principles:
// - 1:1 pointer tracking during drag (transition disabled, direct transform writes)
// - Apple WWDC rubber-banding & exponential momentum projection on release
// - Interruptible spring physics for snap-back and velocity-matched dismiss
// - Smooth non-uniform staggered entrance + minimal branded boot loader
// - Hardware-accelerated sliding segmented-control thumb
// - Full prefers-reduced-motion support
// =========================================================

const REDUCED_MOTION_MQ = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : null;

export function prefersReducedMotion() {
  return Boolean(REDUCED_MOTION_MQ && REDUCED_MOTION_MQ.matches);
}

// Apple WWDC 2018 progressive edge resistance
export function rubberband(overshoot, dimension, constant = 0.55) {
  const dim = Math.max(80, dimension || 300);
  return (overshoot * dim * constant) / (dim + constant * Math.abs(overshoot));
}

// Apple WWDC 2018 exponential momentum projection (velocity in px/s)
export function projectMomentum(velocityPxPerSec, decelerationRate = 0.992) {
  return (velocityPxPerSec / 1000) * decelerationRate / (1 - decelerationRate);
}

// Interruptible spring physics integrator (damped harmonic oscillator)
export function animateSpring({
  from = 0,
  to = 0,
  velocity = 0,
  stiffness = 320,
  damping = 30,
  mass = 1,
  precision = 0.8,
  stopAtEdge = false,
  onUpdate,
  onComplete
}) {
  if (prefersReducedMotion()) {
    onUpdate?.(to);
    onComplete?.();
    return { stop() {} };
  }

  let position = from;
  let vel = velocity;
  let rafId = null;
  let stopped = false;
  let lastTs = performance.now();
  const dir = to >= from ? 1 : -1;

  function tick(now) {
    if (stopped) return;
    const rawDt = (now - lastTs) / 1000;
    lastTs = now;
    // Cap dt to prevent huge jumps after backgrounding tab
    const dt = Math.min(0.032, Math.max(0.001, rawDt));

    const displacement = position - to;
    const springForce = -stiffness * displacement;
    const dampingForce = -damping * vel;
    const accel = (springForce + dampingForce) / mass;

    vel += accel * dt;
    position += vel * dt;

    const clearedEdge = stopAtEdge && ((dir > 0 && position >= to - 12) || (dir < 0 && position <= to + 12));
    if (clearedEdge || (Math.abs(position - to) <= precision && Math.abs(vel) <= 24)) {
      position = to;
      onUpdate?.(to);
      stopped = true;
      onComplete?.();
      return;
    }

    onUpdate?.(position);
    rafId = requestAnimationFrame(tick);
  }

  rafId = requestAnimationFrame(tick);

  return {
    stop() {
      stopped = true;
      if (rafId != null) cancelAnimationFrame(rafId);
    },
    getValue: () => position,
    getVelocity: () => vel
  };
}

// Compute recent pointer velocity (px/s) over a short sliding window
class VelocityTracker {
  constructor(windowMs = 95) {
    this.windowMs = windowMs;
    this.samples = [];
  }
  add(pos, ts = performance.now()) {
    this.samples.push({ pos, ts });
    const cutoff = ts - this.windowMs;
    while (this.samples.length > 2 && this.samples[0].ts < cutoff) {
      this.samples.shift();
    }
  }
  getVelocity() {
    if (this.samples.length < 2) return 0;
    const first = this.samples[0];
    const last = this.samples[this.samples.length - 1];
    const dt = (last.ts - first.ts) / 1000;
    if (dt < 0.004) return 0;
    return (last.pos - first.pos) / dt;
  }
  reset() {
    this.samples = [];
  }
}

function isInteractiveTarget(target) {
  if (!target || !(target instanceof Element)) return false;
  return Boolean(target.closest('button, a, input, textarea, select, label, [role="button"], [data-no-drag]'));
}

// ---------- Initial Page Boot Veil & Non-Uniform Staggered Reveal ----------

const STAGGER_DELAYS_MS = [0, 42, 78, 108, 134, 156, 174, 190, 204, 216];

export function runStaggerReveal(root = document) {
  const targets = [...root.querySelectorAll('[data-reveal], [data-reveal-desktop]')];
  if (!targets.length) return;

  if (prefersReducedMotion()) {
    targets.forEach((el) => {
      el.style.removeProperty('--reveal-delay');
      el.classList.add('is-revealed');
    });
    return;
  }

  targets.forEach((el, idx) => {
    const customStep = Number(el.dataset.revealOrder);
    const step = Number.isFinite(customStep) ? customStep : idx;
    const delay = STAGGER_DELAYS_MS[Math.min(step, STAGGER_DELAYS_MS.length - 1)]
      + Math.max(0, step - (STAGGER_DELAYS_MS.length - 1)) * 18;
    el.style.setProperty('--reveal-delay', `${Math.min(delay, 380)}ms`);
    el.classList.remove('is-revealed');
  });

  // Two frames ensure initial hidden styles paint before transitioning in
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      targets.forEach((el) => el.classList.add('is-revealed'));
    });
  });
}

let bootDismissed = false;
const bootStartTs = typeof performance !== 'undefined' ? performance.now() : 0;

export function dismissBootVeil({ revealApp = false } = {}) {
  const veil = document.getElementById('gaeoBootVeil');
  const finish = () => {
    if (veil && !bootDismissed) {
      bootDismissed = true;
      veil.classList.add('is-leaving');
      setTimeout(() => veil.classList.add('hidden'), prefersReducedMotion() ? 140 : 280);
    }
    if (revealApp) {
      runStaggerReveal(document);
    }
  };

  if (prefersReducedMotion()) {
    finish();
    return;
  }

  const elapsed = performance.now() - bootStartTs;
  const minHold = bootDismissed ? 0 : 180;
  const wait = Math.max(0, minHold - elapsed);
  if (wait > 12) setTimeout(finish, wait);
  else finish();
}

// ---------- Animated Modal / Bottom Sheet with Drag-Down-to-Dismiss ----------

const modalRegistry = new WeakMap();
const openModalStack = [];

function registerOpenModal(backdrop, closeFn) {
  const idx = openModalStack.findIndex((m) => m.backdrop === backdrop);
  if (idx >= 0) openModalStack.splice(idx, 1);
  openModalStack.push({ backdrop, closeFn });
}

function unregisterOpenModal(backdrop) {
  const idx = openModalStack.findIndex((m) => m.backdrop === backdrop);
  if (idx >= 0) openModalStack.splice(idx, 1);
}

// Global Escape closes topmost open modal/sheet cleanly
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const top = openModalStack[openModalStack.length - 1];
    if (top && !top.backdrop.classList.contains('hidden')) {
      e.preventDefault();
      top.closeFn();
    }
  });
}

export function openAnimatedModal(backdrop, { onClose } = {}) {
  if (!backdrop) return;
  const state = modalRegistry.get(backdrop) || {};
  clearTimeout(state.closeTimer);
  state.activeSpring?.stop();
  state.activeSpring = null;

  const card = backdrop.querySelector('.modal-card, .node-bottom-sheet');
  backdrop.classList.remove('hidden', 'is-closing');
  backdrop.style.removeProperty('opacity');
  if (card) {
    card.removeAttribute('data-dragging');
    card.style.removeProperty('transform');
    card.style.removeProperty('opacity');
  }

  // Force frame before toggling is-open so CSS transition animates smoothly from starting state
  void backdrop.offsetWidth;
  requestAnimationFrame(() => {
    backdrop.classList.add('is-open');
    // Re-sync any segmented controls inside this modal (e.g. Settings tabs)
    backdrop.querySelectorAll('[data-segmented]').forEach((seg) => seg._syncSegmented?.(false));
  });

  if (typeof onClose === 'function') {
    state.onClose = onClose;
    modalRegistry.set(backdrop, state);
    registerOpenModal(backdrop, onClose);
  }
}

export function closeAnimatedModal(backdrop, { immediate = false, afterClose } = {}) {
  if (!backdrop) return;
  const state = modalRegistry.get(backdrop) || {};
  clearTimeout(state.closeTimer);
  state.activeSpring?.stop();
  state.activeSpring = null;
  unregisterOpenModal(backdrop);

  const card = backdrop.querySelector('.modal-card, .node-bottom-sheet');
  if (immediate || prefersReducedMotion() || backdrop.classList.contains('hidden')) {
    backdrop.classList.remove('is-open', 'is-closing');
    backdrop.classList.add('hidden');
    backdrop.style.removeProperty('opacity');
    if (card) {
      card.removeAttribute('data-dragging');
      card.style.removeProperty('transform');
      card.style.removeProperty('opacity');
    }
    afterClose?.();
    return;
  }

  backdrop.classList.remove('is-open');
  backdrop.classList.add('is-closing');
  state.closeTimer = setTimeout(() => {
    backdrop.classList.remove('is-closing');
    backdrop.classList.add('hidden');
    backdrop.style.removeProperty('opacity');
    if (card) {
      card.removeAttribute('data-dragging');
      card.style.removeProperty('transform');
      card.style.removeProperty('opacity');
    }
    afterClose?.();
  }, 240);
  modalRegistry.set(backdrop, state);
}

// Attach physical 1:1 drag-down-to-dismiss to any modal / bottom sheet
export function attachModalDragDismiss(backdrop, onDismiss, { allowBackdropClick = true } = {}) {
  if (!backdrop) return;
  const card = backdrop.querySelector('.modal-card, .node-bottom-sheet');
  if (!card) return;

  // Ensure a physical grabber zone exists at the top of every sheet card
  if (!card.querySelector('.sheet-grabber, .sheet-handle')) {
    const grabber = document.createElement('div');
    grabber.className = 'sheet-grabber';
    grabber.setAttribute('aria-hidden', 'true');
    grabber.innerHTML = '<span class="sheet-grabber-pill"></span>';
    card.prepend(grabber);
  }

  const state = modalRegistry.get(backdrop) || {};
  state.onClose = onDismiss;
  modalRegistry.set(backdrop, state);

  if (allowBackdropClick) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) onDismiss();
    });
  }

  const tracker = new VelocityTracker(95);
  let activePointerId = null;
  let startX = 0;
  let startY = 0;
  let startOffset = 0;
  let currentY = 0;
  let dragging = false;
  let startedFromScrollBody = false;
  let scrollBody = null;

  function applyDragY(y) {
    currentY = y;
    const h = Math.max(240, card.getBoundingClientRect().height || 480);
    card.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
    if (y > 0) {
      const progress = Math.min(1, y / (h * 0.92));
      backdrop.style.opacity = String(Math.max(0.08, 1 - progress * 0.85));
    } else {
      backdrop.style.opacity = '1';
    }
  }

  card.addEventListener('pointerdown', (e) => {
    if (activePointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isInteractiveTarget(e.target)) return;

    const inGrabber = Boolean(e.target.closest('.sheet-grabber, .sheet-handle, .modal-header'));
    const bodyEl = e.target.closest('.modal-body, .sheet-body, .file-viewer-body');

    // Allow dragging from grabber/header ALWAYS, or from body when scrolled to top (touch or mouse)
    if (!inGrabber) {
      if (!bodyEl || bodyEl.scrollTop > 2) return;
      // Don't hijack iframe/canvas/text selection on desktop mouse inside modal body
      if (e.pointerType === 'mouse') return;
    }

    // Interrupt any active spring seamlessly from its live presentation value
    if (state.activeSpring) {
      startOffset = state.activeSpring.getValue();
      state.activeSpring.stop();
      state.activeSpring = null;
    } else {
      startOffset = 0;
    }

    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    currentY = startOffset;
    dragging = false;
    startedFromScrollBody = !inGrabber && Boolean(bodyEl);
    scrollBody = bodyEl;
    tracker.reset();
    tracker.add(startOffset);
  });

  card.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!dragging) {
      // Hysteresis: wait ~8px and ensure downward/vertical intent
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.1) {
        activePointerId = null;
        return;
      }
      if (startedFromScrollBody && (dy <= 0 || (scrollBody && scrollBody.scrollTop > 2))) {
        activePointerId = null;
        return;
      }
      dragging = true;
      card.setAttribute('data-dragging', 'true');
      backdrop.setAttribute('data-dragging', 'true');
      try { card.setPointerCapture(e.pointerId); } catch { /* noop */ }
    }

    const rawY = startOffset + dy;
    const h = Math.max(240, card.getBoundingClientRect().height || 480);
    const nextY = rawY < 0 ? rubberband(rawY, h * 0.45, 0.35) : rawY;
    tracker.add(nextY);
    applyDragY(nextY);
  });

  function finishDrag(e) {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    if (!dragging) return;
    dragging = false;
    try { card.releasePointerCapture(e.pointerId); } catch { /* noop */ }

    const h = Math.max(240, card.getBoundingClientRect().height || 480);
    const velY = tracker.getVelocity(); // px/s
    const projectedY = currentY + projectMomentum(velY, 0.99);
    const shouldDismiss = currentY > h * 0.28 || velY > 520 || (currentY > 36 && projectedY > h * 0.44);

    if (shouldDismiss) {
      const targetY = Math.max(h + 24, window.innerHeight * 0.85);
      state.activeSpring = animateSpring({
        from: currentY,
        to: targetY,
        velocity: Math.max(velY, 420),
        stiffness: 310,
        damping: 34, // critically damped clean exit, zero bounce
        stopAtEdge: true,
        onUpdate: (v) => applyDragY(v),
        onComplete: () => {
          state.activeSpring = null;
          card.removeAttribute('data-dragging');
          backdrop.removeAttribute('data-dragging');
          backdrop.classList.remove('is-open', 'is-closing');
          backdrop.classList.add('hidden');
          backdrop.style.removeProperty('opacity');
          card.style.removeProperty('transform');
          onDismiss();
        }
      });
    } else {
      state.activeSpring = animateSpring({
        from: currentY,
        to: 0,
        velocity: velY,
        stiffness: 360,
        damping: 29, // snappy tactile settle with subtle physical feel
        onUpdate: (v) => applyDragY(v),
        onComplete: () => {
          state.activeSpring = null;
          card.removeAttribute('data-dragging');
          backdrop.removeAttribute('data-dragging');
          backdrop.style.removeProperty('opacity');
          card.style.removeProperty('transform');
        }
      });
    }
  }

  card.addEventListener('pointerup', finishDrag);
  card.addEventListener('pointercancel', finishDrag);
}

// ---------- Left Sidebar Drawer Drag-Left-to-Dismiss (+ Edge Swipe Open) ----------

export function attachLeftDrawerGesture({
  drawer,
  backdrop,
  isOpen,
  onOpen,
  onClose,
  mobileMaxWidth = 780
}) {
  if (!drawer || !backdrop) return { open: onOpen, close: onClose };

  const tracker = new VelocityTracker(95);
  let activeSpring = null;
  let activePointerId = null;
  let dragging = false;
  let mode = null; // 'close' | 'open'
  let startX = 0;
  let startY = 0;
  let startOffset = 0;
  let currentX = 0;

  function isMobileViewport() {
    return window.innerWidth <= mobileMaxWidth;
  }

  function drawerWidth() {
    return Math.max(240, drawer.getBoundingClientRect().width || 292);
  }

  function setDrawerX(x) {
    currentX = x;
    const w = drawerWidth();
    drawer.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    const progress = Math.max(0, Math.min(1, 1 + x / w));
    backdrop.style.opacity = String(progress.toFixed(3));
  }

  function clearInlineStyles() {
    drawer.removeAttribute('data-dragging');
    backdrop.removeAttribute('data-dragging');
    drawer.style.removeProperty('transform');
    backdrop.style.removeProperty('opacity');
  }

  // Drag left anywhere on open sidebar to dismiss
  drawer.addEventListener('pointerdown', (e) => {
    if (!isMobileViewport() || !isOpen() || activePointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('input, textarea, select')) return;

    if (activeSpring) {
      startOffset = activeSpring.getValue();
      activeSpring.stop();
      activeSpring = null;
    } else {
      startOffset = 0;
    }

    activePointerId = e.pointerId;
    mode = 'close';
    startX = e.clientX;
    startY = e.clientY;
    currentX = startOffset;
    dragging = false;
    tracker.reset();
    tracker.add(startOffset);
  });

  // Left-edge swipe-right on screen to smoothly open sidebar on mobile
  document.addEventListener('pointerdown', (e) => {
    if (!isMobileViewport() || isOpen() || activePointerId !== null) return;
    if (e.pointerType === 'mouse') return;
    if (e.clientX > 22) return;
    if (document.body.classList.contains('auth-locked')) return;
    if (openModalStack.length > 0) return;

    const w = drawerWidth();
    activePointerId = e.pointerId;
    mode = 'open';
    startX = e.clientX;
    startY = e.clientY;
    startOffset = -w;
    currentX = -w;
    dragging = false;
    tracker.reset();
    tracker.add(-w);
  }, { passive: true });

  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!dragging) {
      if (Math.hypot(dx, dy) < 9) return;
      if (Math.abs(dy) > Math.abs(dx) * 0.95) {
        activePointerId = null;
        mode = null;
        return;
      }
      if (mode === 'close' && dx > 4) {
        // Allow subtle rightward rubberband only if grabbing non-scrollable header, otherwise ignore
        if (!e.target?.closest?.('.sidebar-header')) {
          activePointerId = null;
          mode = null;
          return;
        }
      }
      if (mode === 'open' && dx < 4) {
        activePointerId = null;
        mode = null;
        return;
      }
      dragging = true;
      drawer.setAttribute('data-dragging', 'true');
      backdrop.setAttribute('data-dragging', 'true');
      backdrop.classList.remove('hidden');
      backdrop.classList.add('is-open');
    }

    const w = drawerWidth();
    const rawX = startOffset + dx;
    const nextX = rawX > 0 ? rubberband(rawX, w * 0.35, 0.32) : Math.max(-w - 16, rawX);
    tracker.add(nextX);
    setDrawerX(nextX);
  }, { passive: true });

  function finishDrawerGesture(e) {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    if (!dragging) {
      mode = null;
      return;
    }
    dragging = false;

    const w = drawerWidth();
    const velX = tracker.getVelocity();
    const projectedX = currentX + projectMomentum(velX, 0.99);
    const shouldClose = mode === 'close'
      ? (currentX < -w * 0.3 || velX < -460 || projectedX < -w * 0.45)
      : !(currentX > -w * 0.65 || velX > 420 || projectedX > -w * 0.5);

    mode = null;

    if (shouldClose) {
      activeSpring = animateSpring({
        from: currentX,
        to: -w - 14,
        velocity: Math.min(velX, -380),
        stiffness: 320,
        damping: 35,
        stopAtEdge: true,
        onUpdate: (v) => setDrawerX(v),
        onComplete: () => {
          activeSpring = null;
          clearInlineStyles();
          onClose();
        }
      });
    } else {
      activeSpring = animateSpring({
        from: currentX,
        to: 0,
        velocity: velX,
        stiffness: 360,
        damping: 30,
        onUpdate: (v) => setDrawerX(v),
        onComplete: () => {
          activeSpring = null;
          clearInlineStyles();
          onOpen();
        }
      });
    }
  }

  window.addEventListener('pointerup', finishDrawerGesture);
  window.addEventListener('pointercancel', finishDrawerGesture);

  // Escape closes mobile drawer
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isMobileViewport() && isOpen() && openModalStack.length === 0) {
      onClose();
    }
  });
}

// ---------- Adaptive Side Panel / Bottom Sheet Gesture (Artifacts Node Details) ----------

export function attachAdaptivePanelGesture({
  panel,
  backdrop,
  isOpen,
  onClose,
  mobileMaxWidth = 820
}) {
  if (!panel) return;
  const tracker = new VelocityTracker(95);
  let activeSpring = null;
  let activePointerId = null;
  let dragging = false;
  let axis = 'y'; // 'y' on mobile bottom sheet, 'x' on desktop right panel
  let startX = 0;
  let startY = 0;
  let startOffset = 0;
  let currentOffset = 0;

  function isMobile() {
    return window.innerWidth <= mobileMaxWidth;
  }

  function applyOffset(v) {
    currentOffset = v;
    const rect = panel.getBoundingClientRect();
    if (axis === 'y') {
      const h = Math.max(240, rect.height || 460);
      panel.style.transform = `translate3d(0, ${v.toFixed(1)}px, 0)`;
      if (backdrop && v > 0) {
        backdrop.style.opacity = String(Math.max(0.08, 1 - (v / (h * 0.9)) * 0.85));
      }
    } else {
      const w = Math.max(240, rect.width || 320);
      panel.style.transform = `translate3d(${v.toFixed(1)}px, 0, 0)`;
      panel.style.opacity = String(Math.max(0.35, 1 - Math.max(0, v) / (w * 1.2)));
    }
  }

  function resetInline() {
    panel.removeAttribute('data-dragging');
    backdrop?.removeAttribute('data-dragging');
    panel.style.removeProperty('transform');
    panel.style.removeProperty('opacity');
    backdrop?.style.removeProperty('opacity');
  }

  panel.addEventListener('pointerdown', (e) => {
    if (!isOpen() || activePointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isInteractiveTarget(e.target)) return;

    const mobile = isMobile();
    const inHeader = Boolean(e.target.closest('.sheet-handle, .sheet-grabber, .side-panel-head'));
    const bodyEl = e.target.closest('.side-panel-body');

    if (mobile) {
      if (!inHeader && (!bodyEl || bodyEl.scrollTop > 2 || e.pointerType === 'mouse')) return;
      axis = 'y';
    } else {
      if (!inHeader) return;
      axis = 'x';
    }

    if (activeSpring) {
      startOffset = activeSpring.getValue();
      activeSpring.stop();
      activeSpring = null;
    } else {
      startOffset = 0;
    }

    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    currentOffset = startOffset;
    dragging = false;
    tracker.reset();
    tracker.add(startOffset);
  });

  panel.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!dragging) {
      if (Math.hypot(dx, dy) < 8) return;
      if (axis === 'y' && Math.abs(dx) > Math.abs(dy) * 1.1) {
        activePointerId = null;
        return;
      }
      if (axis === 'x' && Math.abs(dy) > Math.abs(dx) * 1.1) {
        activePointerId = null;
        return;
      }
      dragging = true;
      panel.setAttribute('data-dragging', 'true');
      backdrop?.setAttribute('data-dragging', 'true');
      try { panel.setPointerCapture(e.pointerId); } catch { /* noop */ }
    }

    const delta = axis === 'y' ? dy : dx;
    const dim = axis === 'y'
      ? Math.max(240, panel.getBoundingClientRect().height || 460)
      : Math.max(240, panel.getBoundingClientRect().width || 320);
    const raw = startOffset + delta;
    const next = raw < 0 ? rubberband(raw, dim * 0.4, 0.34) : raw;
    tracker.add(next);
    applyOffset(next);
  });

  function finish(e) {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    if (!dragging) return;
    dragging = false;
    try { panel.releasePointerCapture(e.pointerId); } catch { /* noop */ }

    const rect = panel.getBoundingClientRect();
    const dim = axis === 'y' ? Math.max(240, rect.height || 460) : Math.max(240, rect.width || 320);
    const vel = tracker.getVelocity();
    const projected = currentOffset + projectMomentum(vel, 0.99);
    const shouldDismiss = currentOffset > dim * 0.28 || vel > 480 || (currentOffset > 30 && projected > dim * 0.42);

    if (shouldDismiss) {
      activeSpring = animateSpring({
        from: currentOffset,
        to: dim + 24,
        velocity: Math.max(vel, 420),
        stiffness: 320,
        damping: 34,
        stopAtEdge: true,
        onUpdate: (v) => applyOffset(v),
        onComplete: () => {
          activeSpring = null;
          resetInline();
          onClose();
        }
      });
    } else {
      activeSpring = animateSpring({
        from: currentOffset,
        to: 0,
        velocity: vel,
        stiffness: 360,
        damping: 29,
        onUpdate: (v) => applyOffset(v),
        onComplete: () => {
          activeSpring = null;
          resetInline();
        }
      });
    }
  }

  panel.addEventListener('pointerup', finish);
  panel.addEventListener('pointercancel', finish);
}

// ---------- Swipe-Up-to-Dismiss on Dynamic Island Toast ----------

export function attachToastSwipeDismiss(toastEl, onDismiss) {
  if (!toastEl) return;
  let activeId = null;
  let startY = 0;
  let currentY = 0;
  let dragging = false;
  const tracker = new VelocityTracker(85);

  toastEl.addEventListener('pointerdown', (e) => {
    if (activeId !== null) return;
    activeId = e.pointerId;
    startY = e.clientY;
    currentY = 0;
    dragging = false;
    tracker.reset();
    tracker.add(0);
  });

  toastEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activeId) return;
    const dy = e.clientY - startY;
    if (!dragging) {
      if (Math.abs(dy) < 6) return;
      dragging = true;
      toastEl.setAttribute('data-dragging', 'true');
      try { toastEl.setPointerCapture(e.pointerId); } catch { /* noop */ }
    }
    const nextY = dy > 0 ? rubberband(dy, 64, 0.35) : dy;
    currentY = nextY;
    tracker.add(nextY);
    toastEl.style.transform = `translate3d(-50%, ${nextY.toFixed(1)}px, 0)`;
    toastEl.style.opacity = String(Math.max(0.2, 1 + Math.min(0, nextY) / 72));
  });

  function end(e) {
    if (e.pointerId !== activeId) return;
    activeId = null;
    if (!dragging) return;
    dragging = false;
    try { toastEl.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    const vel = tracker.getVelocity();
    toastEl.removeAttribute('data-dragging');
    toastEl.style.removeProperty('transform');
    toastEl.style.removeProperty('opacity');
    if (currentY < -22 || vel < -280) {
      onDismiss?.();
    }
  }

  toastEl.addEventListener('pointerup', end);
  toastEl.addEventListener('pointercancel', end);
}

// ---------- Fluid Sliding Segmented-Control Thumb ----------

export function initSegmentedControl(container, itemSelector = 'button') {
  if (!container || container.dataset.segBound === '1') return;
  container.dataset.segBound = '1';
  container.setAttribute('data-segmented', '1');
  container.classList.add('has-seg-slider');

  let thumb = container.querySelector(':scope > .seg-slider');
  if (!thumb) {
    thumb = document.createElement('span');
    thumb.className = 'seg-slider';
    thumb.setAttribute('aria-hidden', 'true');
    container.prepend(thumb);
  }

  let initialized = false;

  function sync(animate = true) {
    const activeBtn = container.querySelector(`${itemSelector}.active`);
    if (!activeBtn || activeBtn.offsetWidth === 0) {
      thumb.style.opacity = '0';
      return;
    }
    const x = activeBtn.offsetLeft;
    const y = activeBtn.offsetTop;
    const w = activeBtn.offsetWidth;
    const h = activeBtn.offsetHeight;

    if (!animate || !initialized || prefersReducedMotion()) {
      thumb.style.transition = 'none';
    } else {
      thumb.style.removeProperty('transition');
    }

    thumb.style.opacity = '1';
    thumb.style.width = `${w}px`;
    thumb.style.height = `${h}px`;
    thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;

    if (!initialized) {
      initialized = true;
      void thumb.offsetWidth;
      thumb.style.removeProperty('transition');
    }
  }

  container._syncSegmented = sync;

  const mo = new MutationObserver(() => sync(true));
  mo.observe(container, { subtree: true, attributes: true, attributeFilter: ['class'] });

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => sync(false));
    ro.observe(container);
  }

  requestAnimationFrame(() => sync(false));
}

// ---------- Smooth Collapsible Height Transition ----------

export function syncAnimatedCollapse(el, collapsed, { immediate = false } = {}) {
  if (!el) return;
  clearTimeout(el._collapseTimer);

  if (immediate || prefersReducedMotion()) {
    el.style.removeProperty('max-height');
    el.style.removeProperty('opacity');
    el.classList.toggle('collapsed', collapsed);
    return;
  }

  if (collapsed) {
    const currentH = el.scrollHeight;
    el.style.maxHeight = `${currentH}px`;
    el.style.opacity = '1';
    void el.offsetHeight;
    el.classList.add('is-collapsing');
    el.style.maxHeight = '0px';
    el.style.opacity = '0';
    el._collapseTimer = setTimeout(() => {
      el.classList.add('collapsed');
      el.classList.remove('is-collapsing');
      el.style.removeProperty('max-height');
      el.style.removeProperty('opacity');
    }, 240);
  } else {
    el.classList.remove('collapsed');
    el.classList.add('is-collapsing');
    el.style.maxHeight = '0px';
    el.style.opacity = '0';
    void el.offsetHeight;
    const targetH = Math.max(40, el.scrollHeight);
    el.style.maxHeight = `${targetH}px`;
    el.style.opacity = '1';
    el._collapseTimer = setTimeout(() => {
      el.classList.remove('is-collapsing');
      el.style.removeProperty('max-height');
      el.style.removeProperty('opacity');
    }, 280);
  }
}

// ---------- Bespoke Dark (Default) & Light Theme System ----------

const THEME_STORAGE_KEY = 'gaeo_theme';
const THEME_META_COLOR = {
  dark: '#080b10',
  light: '#edf1f6'
};

export function getTheme() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function setTheme(nextTheme, { persist = true } = {}) {
  const theme = nextTheme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_META_COLOR[theme]);

  if (persist) {
    try { localStorage.setItem(THEME_STORAGE_KEY, theme); } catch { /* noop */ }
  }

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    const isLight = theme === 'light';
    btn.setAttribute('aria-pressed', String(isLight));
    btn.title = isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode';
    btn.setAttribute('aria-label', isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode');
    const lbl = btn.querySelector('[data-theme-label]');
    if (lbl) lbl.textContent = isLight ? 'Dark Mode' : 'Light Mode';
  });

  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    const active = btn.getAttribute('data-theme-choice') === theme;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  return theme;
}

export function initThemeSystem() {
  setTheme(getTheme(), { persist: false });

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    if (btn.dataset.themeBound === '1') return;
    btn.dataset.themeBound = '1';
    btn.addEventListener('click', () => {
      setTheme(getTheme() === 'light' ? 'dark' : 'light');
    });
  });

  document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
    if (btn.dataset.themeBound === '1') return;
    btn.dataset.themeBound = '1';
    btn.addEventListener('click', () => {
      setTheme(btn.getAttribute('data-theme-choice'));
    });
  });

  if (!window._gaeoThemeStorageBound) {
    window._gaeoThemeStorageBound = true;
    window.addEventListener('storage', (e) => {
      if (e.key === THEME_STORAGE_KEY) {
        setTheme(e.newValue === 'light' ? 'light' : 'dark', { persist: false });
      }
    });
  }
}
