class CampaignPlayer {
  constructor(root, panels = []) {
    this.root = root;
    this.panels = panels;
    this.panelMap = new Map(panels.map((panel) => [panel.id, panel]));
    this.history = [];
    this.currentPanelId = panels[0]?.id;
    this.timer = null;
    this.timerBar = root.querySelector('.panel-timer .bar');
    this.stage = root.querySelector('.panel-stage');
    this.navPrev = root.querySelector('[data-nav="prev"]');
    this.navNext = root.querySelector('[data-nav="next"]');
    this.analytics = window.__campaignAnalytics;
    this.bindNav();
    if (!this.currentPanelId) {
      throw new Error('No panels found.');
    }
    this.showPanel(this.currentPanelId, { instant: true });
  }

  bindNav() {
    if (!this.navPrev || !this.navNext) return;
    this.navPrev.addEventListener('click', () => {
      if (this.history.length > 1) {
        this.history.pop();
        const previous = this.history.pop();
        this.showPanel(previous, { direction: -1 });
      }
    });
    this.navNext.addEventListener('click', () => {
      const next = this.getNextId(this.currentPanelId);
      if (next) {
        this.showPanel(next, { direction: 1 });
      }
    });
  }

  getNextId(currentId) {
    const panel = this.panelMap.get(currentId);
    if (panel?.next) return panel.next;
    const idx = this.panels.findIndex((p) => p.id === currentId);
    return idx >= 0 && idx + 1 < this.panels.length ? this.panels[idx + 1].id : null;
  }

  showPanel(panelId, options = {}) {
    const panel = this.panelMap.get(panelId);
    if (!panel) return;
    this.currentPanelId = panelId;
    this.history.push(panelId);
    this.track('panel_view', { panelId, type: panel.type });

    this.stopTimer();
    this.updateNav();

    const panelElement = this.buildPanelElement(panel);
    panelElement.classList.add('entering');
    this.stage.appendChild(panelElement);
    requestAnimationFrame(() => panelElement.classList.add('active'));

    const current = this.stage.querySelector('.panel.active-view');
    if (current) {
      current.classList.add('leaving');
      requestAnimationFrame(() => current.classList.add('active'));
      setTimeout(() => current.remove(), 700);
    }
    panelElement.classList.add('active-view');

    if (panel.video?.mode === 'full') {
      this.setTimerVisible(false);
      this.initFullVideoTimer(panelElement, panel);
      return;
    }

    if (panel.autoplay === false) {
      this.setTimerVisible(false);
      return;
    }

    const duration = this.computeDuration(panel);
    this.startTimer(duration, () => {
      const nextId = this.getNextId(panel.id);
      if (nextId) this.showPanel(nextId, { direction: 1 });
    });
  }

  buildPanelElement(panel) {
    const element = document.createElement('section');
    element.className = 'panel';
    element.style.setProperty('color', panel.textColor || '#050505');
    if (panel.background) {
      if (panel.background.color) {
        element.style.background = panel.background.color;
      }
      if (panel.background.image) {
        element.style.background = `${panel.background.color || '#fff'} url(${panel.background.image}) center/cover no-repeat`;
      }
    } else {
      element.style.background = '#fff';
    }

    if (panel.video?.mode === 'full') {
      element.classList.add('panel-full-video');
      this.buildFullVideoPanel(element, panel);
      return element;
    }

    const wrapper = document.createElement('div');
    wrapper.className = `panel-content ${panel.fullBleed ? 'full-bleed' : ''}`;
    element.appendChild(wrapper);

    if (panel.video?.mode === 'background') {
      element.classList.add('panel-with-video-bg');
      const videoWrap = document.createElement('div');
      videoWrap.className = 'panel-video panel-video-bg';
      const videoEl = this.createVideoElement(panel.video, { loopDefault: true });
      videoWrap.appendChild(videoEl);
      element.insertBefore(videoWrap, element.firstChild);
    }

    if (panel.credit) {
      const creditEl = document.createElement('div');
      creditEl.className = 'panel-credits';
      creditEl.textContent = panel.credit;
      element.appendChild(creditEl);
    }

    (panel.blocks || []).forEach((block) => {
      if (block.type === 'text') {
        const p = document.createElement(block.as || 'p');
        p.className = `panel-text ${block.size || 'medium'}`;
        p.textContent = block.text;
        p.style.color = block.color || 'inherit';
        if (block.font === 'serif') p.style.fontFamily = 'var(--font-serif)';
        if (block.font === 'mono') p.style.fontFamily = 'var(--font-mono)';
        if (block.align) p.style.textAlign = block.align;
        wrapper.appendChild(p);
      }
      if (block.type === 'media') {
        const media = document.createElement('div');
        media.className = 'panel-media';
        const figure = document.createElement('figure');
        const img = document.createElement('img');
        img.src = block.src;
        img.alt = block.alt || '';
        figure.appendChild(img);
        if (block.credit) {
          const cap = document.createElement('figcaption');
          cap.textContent = block.credit;
          figure.appendChild(cap);
        }
        media.appendChild(figure);
        wrapper.appendChild(media);
      }
      if (block.type === 'chart') {
        const media = document.createElement('div');
        media.className = 'panel-media';
        const figure = document.createElement('figure');
        const img = document.createElement('img');
        img.src = block.src;
        img.alt = block.alt || 'chart';
        figure.appendChild(img);
        if (block.credit) {
          const cap = document.createElement('figcaption');
          cap.textContent = block.credit;
          figure.appendChild(cap);
        }
        media.appendChild(figure);
        wrapper.appendChild(media);
      }
    });

    if (panel.question) {
      const question = document.createElement('p');
      question.className = 'panel-text medium';
      question.textContent = panel.question.prompt;
      wrapper.appendChild(question);

      const choices = document.createElement('div');
      choices.className = 'choice-set';
      panel.question.options.forEach((option) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'choice-button';
        button.textContent = option.label;
        button.addEventListener('click', () => {
          this.track('choice', { panelId: panel.id, choice: option.label, next: option.next });
          if (option.next) this.showPanel(option.next, { direction: 1 });
        });
        choices.appendChild(button);
      });
      wrapper.appendChild(choices);
    }

    if (panel.type === 'final') {
      element.classList.add('final-panel');
      const logo = document.createElement('img');
      logo.src = panel.logo;
      logo.alt = panel.logoAlt || 'campaign logo';
      logo.className = 'logo';
      wrapper.prepend(logo);
      const form = document.createElement('form');
      form.innerHTML = `
        <input type="email" name="email" placeholder="Your email" aria-label="Email" required />
        <button type="submit" class="cta">${panel.buttonLabel || 'Submit'}</button>
      `;
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        this.track('form_submit', { panelId: panel.id });
        alert(panel.formMessage || 'Thanks! We will be in touch soon.');
      });
      const note = document.createElement('p');
      note.className = 'panel-text small';
      note.textContent = panel.formNote || '';
      wrapper.appendChild(form);
      wrapper.appendChild(note);
    }

    return element;
  }

  buildFullVideoPanel(element, panel) {
    const videoWrap = document.createElement('div');
    videoWrap.className = 'panel-video panel-video-full';
    const videoEl = this.createVideoElement(panel.video, { loopDefault: false });
    videoWrap.appendChild(videoEl);
    element.appendChild(videoWrap);

    if (panel.credit) {
      const creditEl = document.createElement('div');
      creditEl.className = 'panel-credits';
      creditEl.textContent = panel.credit;
      element.appendChild(creditEl);
    }

    const audioToggle = this.createAudioToggle(videoEl);
    element.appendChild(audioToggle);
  }

  createVideoElement(config = {}, { loopDefault = false } = {}) {
    const video = document.createElement('video');
    video.src = config.src;
    video.autoplay = true;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.setAttribute('autoplay', '');
    video.loop = typeof config.loop === 'boolean' ? config.loop : loopDefault;
    video.preload = config.preload || 'auto';
    video.controls = false;
    video.poster = config.poster || '';
    video.style.objectFit = config.objectFit || 'cover';
    if (config.backgroundColor) {
      video.style.backgroundColor = config.backgroundColor;
    }
    return video;
  }

  createAudioToggle(video) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'video-audio-toggle';
    button.textContent = '🔇';
    button.setAttribute('aria-label', 'Unmute video audio');
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      video.muted = !video.muted;
      if (!video.muted) {
        video.play().catch(() => {});
      }
      button.textContent = video.muted ? '🔇' : '🔊';
      button.setAttribute('aria-label', video.muted ? 'Unmute video audio' : 'Mute video audio');
      button.setAttribute('aria-pressed', video.muted ? 'false' : 'true');
    });
    return button;
  }

  computeDuration(panel) {
    if (panel.timerSeconds) return panel.timerSeconds * 1000;
    let textContent = '';
    panel.blocks?.forEach((block) => {
      if (block.type === 'text' && block.text) {
        textContent += ' ' + block.text;
      }
    });
    if (panel.question?.prompt) textContent += ' ' + panel.question.prompt;
    const wordCount = textContent.trim() ? textContent.trim().split(/\s+/).length : 0;
    const seconds = wordCount > 0 ? wordCount * 2 + 2 : 4;
    return seconds * 1000;
  }

  startTimer(duration, onComplete) {
    this.setTimerVisible(true);
    this.timerBar.style.transition = 'none';
    this.timerBar.style.transform = 'scaleX(1)';
    requestAnimationFrame(() => {
      this.timerBar.style.transition = `transform ${duration}ms linear`;
      this.timerBar.style.transform = 'scaleX(0)';
    });
    this.timer = setTimeout(onComplete, duration);
  }

  stopTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.timerBar.style.transition = 'none';
    this.timerBar.style.transform = 'scaleX(1)';
  }

  setTimerVisible(visible) {
    const timerEl = this.root.querySelector('.panel-timer');
    if (timerEl) timerEl.style.opacity = visible ? '1' : '0';
  }

  track(eventName, payload = {}) {
    try {
      if (this.analytics?.send) {
        this.analytics.send(eventName, payload);
      }
    } catch (error) {
      console.warn('Analytics send failed', error);
    }
  }

  updateNav() {
    if (!this.navPrev || !this.navNext) return;
    this.navPrev.disabled = this.history.length <= 1;
    this.navNext.disabled = !this.getNextId(this.currentPanelId);
  }

  initFullVideoTimer(panelElement, panel) {
    const video = panelElement.querySelector('video');
    if (!video) {
      this.setTimerVisible(false);
      return;
    }
    let advanced = false;
    const goNext = () => {
      if (advanced) return;
      advanced = true;
      const nextId = this.getNextId(panel.id);
      if (nextId) this.showPanel(nextId, { direction: 1 });
    };
    const startWithDuration = () => {
      const duration = video.duration;
      if (!duration || !Number.isFinite(duration)) {
        this.setTimerVisible(false);
        return;
      }
      this.startTimer(duration * 1000, goNext);
    };
    if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0) {
      startWithDuration();
    } else {
      video.addEventListener('loadedmetadata', startWithDuration, { once: true });
    }
    video.addEventListener('ended', goNext, { once: true });
    video.play().catch(() => {});
  }
}

function bootstrapCampaign() {
  const root = document.querySelector('.panel-shell');
  if (!root || !window.campaignPanels) return;
  new CampaignPlayer(root, window.campaignPanels);
}

document.addEventListener('DOMContentLoaded', bootstrapCampaign);
