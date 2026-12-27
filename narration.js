// Reuse one media element so a tap can start narration on mobile browsers.
function createNarrator(host, settings) {
  const audio = host.Audio ? new host.Audio() : null;
  const synth = host.speechSynthesis;
  let generation = 0;
  let timer;
  let utterance;

  function stop() {
    generation++;
    clearTimeout(timer);
    if (audio?.hasAttribute('src')) {
      audio.onerror = audio.onplaying = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if (utterance) {
      utterance = null;
      synth.cancel();
    }
  }

  function deviceVoice({ text, voice }) {
    if (!synth || !host.SpeechSynthesisUtterance) return;
    const korean = synth.getVoices().filter(v => /^ko(?:[-_]|$)/i.test(v.lang));
    const preferred = korean.find(v => /natural|neural|premium|고급/i.test(v.name)) || korean[0];
    const message = new host.SpeechSynthesisUtterance(text);
    message.lang = 'ko-KR';
    if (preferred) message.voice = preferred;
    message.rate = 0.94;
    message.pitch = voice === 'mongsil' ? 1.05 : 1;
    message.onend = message.onerror = () => {
      if (utterance === message) utterance = null;
    };
    utterance = message;
    synth.speak(message);
  }

  function speak(line, id) {
    stop();
    if (!settings.speech || host.document.hidden) return;
    if (!id || !settings.recorded || !audio) return deviceVoice(line);

    // A rejected play() may arrive after another animal was selected.
    const token = generation;
    function fallback() {
      if (token !== generation) return;
      stop();
      if (settings.speech && !host.document.hidden) deviceVoice(line);
    }
    audio.onerror = fallback;
    audio.onplaying = () => clearTimeout(timer);
    timer = setTimeout(fallback, 4500);
    audio.src = 'voices/' + id + '.mp3';
    try { audio.play()?.catch(fallback); } catch { fallback(); }
  }

  return { stop, speak };
}

if (typeof module !== 'undefined') module.exports = { createNarrator };
