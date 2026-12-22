const tones = {
  click: [520, 0.045, 'sine'],
  resource: [760, 0.14, 'triangle'],
  move: [330, 0.09, 'sine'],
  attack: [175, 0.16, 'sawtooth'],
  age: [660, 0.38, 'triangle'],
  diplomacy: [235, 0.32, 'sine']
};

export function createAudio(button) {
  let context;
  let muted = false;

  function play(kind = 'click') {
    if (muted) return;
    const [frequency, duration, type] = tones[kind] ?? tones.click;
    const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextClass) return;
    context ??= new AudioContextClass();
    if (context.state === 'suspended') context.resume();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, context.currentTime);
    if (kind === 'age') oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.5, context.currentTime + duration);
    if (kind === 'attack') oscillator.frequency.exponentialRampToValueAtTime(70, context.currentTime + duration);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.065, context.currentTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration + 0.02);
  }

  button.addEventListener('click', () => {
    muted = !muted;
    button.setAttribute('aria-pressed', String(muted));
    button.setAttribute('aria-label', muted ? 'Unmute sounds' : 'Mute sounds');
    button.querySelector('span').textContent = muted ? '♪̸' : '♪';
    if (!muted) play('click');
  });
  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('button') && !event.target.closest('#sound-button')) play('click');
  });

  return { play };
}
