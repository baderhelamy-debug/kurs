// Apple-style interruptible spring physics and gesture helpers

const REDUCED_MOTION = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Apple momentum projection (Designing Fluid Interfaces, WWDC 2018)
 */
export function project(velocityPxPerSec, decelerationRate = 0.998) {
  return (velocityPxPerSec / 1000) * decelerationRate / (1 - decelerationRate);
}

/**
 * Apple progressive rubber-banding resistance past bounds
 */
export function rubberband(overshoot, dimension, constant = 0.55) {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/**
 * Interruptible 1D spring controller using damping ratio & response (seconds).
 */
export function createSpring({ value = 0, damping = 1.0, response = 0.32 } = {}) {
  let current = value;
  let velocity = 0;
  let target = value;
  let rafId = null;
  let lastTime = 0;
  let listener = null;
  let resolveDone = null;

  function step(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.032);
    lastTime = now;

    // Convert Apple (damping, response) to stiffness & damping coefficient
    const omega = (2 * Math.PI) / Math.max(response, 0.05);
    const stiffness = omega * omega;
    const dampingCoeff = 2 * damping * omega;

    // Sub-step for numerical stability at any refresh rate
    const subSteps = 2;
    const subDt = dt / subSteps;
    for (let i = 0; i < subSteps; i += 1) {
      const displacement = current - target;
      const accel = -stiffness * displacement - dampingCoeff * velocity;
      velocity += accel * subDt;
      current += velocity * subDt;
    }

    if (listener) listener(current, velocity);

    const settled =
      Math.abs(current - target) < 0.35 && Math.abs(velocity) < 4;

    if (settled) {
      current = target;
      velocity = 0;
      rafId = null;
      lastTime = 0;
      if (listener) listener(current, 0);
      if (resolveDone) {
        const done = resolveDone;
        resolveDone = null;
        done(true);
      }
      return;
    }

    rafId = requestAnimationFrame(step);
  }

  return {
    get value() {
      return current;
    },
    get velocity() {
      return velocity;
    },
    stop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTime = 0;
      if (resolveDone) {
        const done = resolveDone;
        resolveDone = null;
        done(false);
      }
    },
    setImmediate(val) {
      this.stop();
      current = val;
      target = val;
      velocity = 0;
      if (listener) listener(current, 0);
    },
    onUpdate(fn) {
      listener = fn;
    },
    animateTo(nextTarget, opts = {}) {
      if (opts.damping !== undefined) damping = opts.damping;
      if (opts.response !== undefined) response = opts.response;
      if (opts.velocity !== undefined) velocity = opts.velocity;
      target = nextTarget;

      if (REDUCED_MOTION()) {
        this.setImmediate(nextTarget);
        return Promise.resolve(true);
      }

      if (resolveDone) {
        const prev = resolveDone;
        resolveDone = null;
        prev(false);
      }

      return new Promise((resolve) => {
        resolveDone = resolve;
        if (rafId === null) {
          lastTime = 0;
          rafId = requestAnimationFrame(step);
        }
      });
    },
  };
}

/**
 * 1:1 Pointer-driven bottom sheet drag with velocity handoff, projection, and interruption.
 */
export function attachSheetGesture({ sheetEl, handleEl, backdropEl, onDismiss }) {
  const spring = createSpring({ value: 0, damping: 0.88, response: 0.34 });
  let sheetHeight = 520;
  let dragging = false;
  let pointerId = null;
  let startY = 0;
  let baseY = 0;
  let samples = [];
  let closed = false;

  const applyTransform = (y) => {
    sheetEl.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
    if (backdropEl) {
      const ratio = Math.max(0, Math.min(1, 1 - y / Math.max(sheetHeight, 300)));
      backdropEl.style.opacity = String(ratio);
    }
  };

  spring.onUpdate((val) => {
    applyTransform(val);
  });

  function open() {
    closed = false;
    sheetHeight = sheetEl.getBoundingClientRect().height || 520;
    spring.setImmediate(sheetHeight);
    if (backdropEl) backdropEl.classList.add('is-open');
    return spring.animateTo(0, { damping: 0.92, response: 0.34 });
  }

  function close(velocity = 0) {
    if (closed) return Promise.resolve();
    closed = true;
    sheetHeight = sheetEl.getBoundingClientRect().height || 520;
    if (backdropEl) backdropEl.classList.remove('is-open');
    return spring.animateTo(sheetHeight + 24, {
      damping: 1.0,
      response: 0.28,
      velocity,
    }).then((finished) => {
      if (finished && closed && onDismiss) onDismiss();
    });
  }

  function recordSample(y) {
    const now = performance.now();
    samples.push({ y, t: now });
    const cutoff = now - 110;
    while (samples.length > 2 && samples[0].t < cutoff) {
      samples.shift();
    }
  }

  function computeVelocity() {
    if (samples.length < 2) return 0;
    const first = samples[0];
    const last = samples[samples.length - 1];
    const dt = (last.t - first.t) / 1000;
    if (dt <= 0.002) return 0;
    return (last.y - first.y) / dt;
  }

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest('button, input, a')) return;
    closed = false;
    spring.stop(); // interrupt in-flight animation cleanly from live position
    sheetHeight = sheetEl.getBoundingClientRect().height || 520;
    dragging = true;
    pointerId = e.pointerId;
    startY = e.clientY;
    baseY = spring.value;
    samples = [];
    recordSample(e.clientY);
    try {
      handleEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore if synthetic
    }
  };

  const onPointerMove = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    const dy = e.clientY - startY;
    const rawY = baseY + dy;
    const nextY = rawY < 0 ? rubberband(rawY, 240, 0.45) : rawY;
    recordSample(e.clientY);
    spring.setImmediate(nextY);
  };

  const finishDrag = (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    try {
      handleEl.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const v = computeVelocity();
    const currentY = spring.value;
    const projectedY = currentY + project(v, 0.996);

    if (projectedY > sheetHeight * 0.34 || v > 750) {
      close(Math.max(v, 0));
    } else {
      spring.animateTo(0, { damping: 0.85, response: 0.32, velocity: v });
    }
  };

  handleEl.addEventListener('pointerdown', onPointerDown);
  handleEl.addEventListener('pointermove', onPointerMove);
  handleEl.addEventListener('pointerup', finishDrag);
  handleEl.addEventListener('pointercancel', finishDrag);

  return {
    open,
    close,
    destroy() {
      spring.stop();
      handleEl.removeEventListener('pointerdown', onPointerDown);
      handleEl.removeEventListener('pointermove', onPointerMove);
      handleEl.removeEventListener('pointerup', finishDrag);
      handleEl.removeEventListener('pointercancel', finishDrag);
    },
  };
}
