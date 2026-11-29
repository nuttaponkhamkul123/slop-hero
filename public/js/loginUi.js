// Login screen helpers: reveal a password in place, switch between the login
// and register tabs, and mute the realm's music before entering the game.
(function () {
  'use strict';

  const soundButton = document.getElementById('btnLoginSound');
  const soundIcon = soundButton && soundButton.querySelector('.login-sound-icon');
  const soundLabel = document.getElementById('loginSoundLabel');

  function paintSoundState() {
    if (!soundButton) return;
    const muted = !!(window.soundEngine && window.soundEngine.muted);
    soundButton.classList.toggle('is-muted', muted);
    soundButton.setAttribute('aria-pressed', muted ? 'true' : 'false');
    soundButton.title = muted ? 'Sound off — click to unmute' : 'Sound on — click to mute';
    if (soundLabel) soundLabel.textContent = muted ? 'MUTED' : 'SOUND ON';
    if (soundIcon) soundIcon.dataset.pxi = muted ? 'mute' : 'sound';
  }

  if (soundButton) {
    soundButton.addEventListener('click', () => {
      const engine = window.soundEngine;
      if (!engine) return;
      engine.init();
      engine.setMuted(!engine.muted);
      paintSoundState();
    });
    paintSoundState();
  }

  document.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-toggle-password]');
    if (toggle) {
      const input = document.getElementById(toggle.dataset.togglePassword);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggle.textContent = show ? 'HIDE' : 'SHOW';
      toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      input.focus();
      return;
    }

    const link = event.target.closest('[data-auth-tab]');
    if (link) {
      const tab = document.getElementById(link.dataset.authTab === 'register' ? 'tabAuthRegister' : 'tabAuthLogin');
      if (tab) tab.click();
    }
  });
})();
