// Deterministic virtual-time & animation stepping preload for frame-accurate 60fps rendering.
(() => {
  let virtualTimeMs = 0;
  const startWallEpoch = Date.now();
  let rafIdCounter = 1;
  let timerIdCounter = 1;
  const rafCallbacks = new Map();
  const timeouts = new Map();

  const origNow = performance.now.bind(performance);
  const origDateNow = Date.now.bind(Date);
  const origRAF = window.requestAnimationFrame.bind(window);
  const origCAF = window.cancelAnimationFrame.bind(window);
  const origSetTimeout = window.setTimeout.bind(window);
  const origClearTimeout = window.clearTimeout.bind(window);

  let deterministicActive = false;

  performance.now = () => (deterministicActive ? virtualTimeMs : origNow());
  Date.now = () => (deterministicActive ? startWallEpoch + virtualTimeMs : origDateNow());

  window.requestAnimationFrame = (cb) => {
    if (!deterministicActive) {
      return origRAF(cb);
    }
    const id = rafIdCounter++;
    rafCallbacks.set(id, cb);
    return id;
  };

  window.cancelAnimationFrame = (id) => {
    if (!deterministicActive) {
      return origCAF(id);
    }
    rafCallbacks.delete(id);
  };

  window.setTimeout = (fn, delay = 0, ...args) => {
    if (!deterministicActive) {
      return origSetTimeout(fn, delay, ...args);
    }
    const id = timerIdCounter++;
    timeouts.set(id, {
      fn: typeof fn === 'function' ? () => fn(...args) : () => eval(fn),
      triggerAt: virtualTimeMs + Math.max(0, Number(delay) || 0)
    });
    return id;
  };

  window.clearTimeout = (id) => {
    if (!deterministicActive) {
      return origClearTimeout(id);
    }
    timeouts.delete(id);
  };

  window.__STOCK_RENDER_TIME__ = {
    enable() {
      deterministicActive = true;
      virtualTimeMs = 0;
      try {
        document.getAnimations().forEach((anim) => {
          anim.pause();
          anim.currentTime = 0;
        });
      } catch (_) {}
    },
    stepTo(targetMs) {
      deterministicActive = true;
      virtualTimeMs = targetMs;

      // Sync Web Animations / CSS Animations
      try {
        document.getAnimations().forEach((anim) => {
          if (anim.playState !== 'paused') {
            anim.pause();
          }
          anim.currentTime = virtualTimeMs;
        });
      } catch (_) {}

      // Fire due timeouts
      for (const [id, item] of Array.from(timeouts.entries())) {
        if (item.triggerAt <= virtualTimeMs) {
          timeouts.delete(id);
          try {
            item.fn();
          } catch (err) {
            console.error('[StockRender] timeout error:', err);
          }
        }
      }

      // Fire queued requestAnimationFrame callbacks for this frame
      const pending = Array.from(rafCallbacks.entries());
      rafCallbacks.clear();
      for (const [, cb] of pending) {
        try {
          cb(virtualTimeMs);
        } catch (err) {
          console.error('[StockRender] rAF error:', err);
        }
      }
    }
  };
})();
