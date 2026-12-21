"""Keeps the Safari engine silent in tests: WebKit has no --mute-audio."""
HOOK = '''delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = window.webkitAudioContext = undefined; window.__a = []; window.__plays = []; const A = window.Audio; window.Audio = function (...x) { const a = new A(...x); __a.push(a);
  a.volume = 0; Object.defineProperty(a, 'volume', { set() {}, get: () => 0 }); const play = a.play.bind(a); a.play = () => { __plays.push([a.src, navigator.userActivation ? navigator.userActivation.isActive : null]); return play(); }; return a; };'''
