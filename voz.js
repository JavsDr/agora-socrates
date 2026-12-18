// Solo se utilizan las funciones de voz del navegador. El navegador o el
// sistema pueden procesar audio o texto en sus servidores. Al terminar un
// dictado se devuelve un borrador, nunca se envía una intervención.
(() => {
  'use strict';

  const avisos = {
    'not-allowed': 'Permite el micrófono en los ajustes del sitio o escribe tu respuesta.',
    'service-not-allowed': 'El navegador no tiene permiso para transcribir. Usa el teclado o el dictado del sistema.',
    'audio-capture': 'No se pudo abrir el micrófono. Revisa la entrada de audio y sus permisos.',
    'network': 'El servicio de voz del navegador no respondió. Comprueba tu conexión.',
    'no-speech': 'No se oyó tu voz. Pulsa el micrófono para intentarlo de nuevo.',
    'language-not-supported': 'No hay soporte para español en este dispositivo. Prueba con el dictado del teclado.',
    'voice-unavailable': 'Instala una voz en español en los ajustes de tu dispositivo.',
    'audio-busy': 'Otra aplicación está usando el audio. Inténtalo de nuevo.',
    'aborted': 'Se interrumpió el dictado. Puedes volver a intentarlo.'
  };

  // Los motores de algunos teléfonos se interrumpen con intervenciones largas.
  function tramos(texto) {
    const lista = [];
    let resto = texto.trim().replace(/\s+/g, ' ');
    while (resto.length > 180) {
      const ventana = resto.slice(0, 180);
      const cortes = [...ventana.matchAll(/[.?!…;:]\s/g)];
      const frase = cortes[cortes.length - 1];
      const limite = frase ? frase.index + 1 : ventana.lastIndexOf(' ');
      const n = limite > 0 ? limite : 180;
      lista.push(resto.slice(0, n));
      resto = resto.slice(n).trimStart();
    }
    if (resto) lista.push(resto);
    return lista;
  }

  function elegirVoz(motor) {
    const voces = motor.getVoices() || [];
    function prioridad(v) {
      const idioma = v.lang.toLowerCase().replace(/_/g, '-');
      const zona = idioma === 'es-cl' ? 12 : idioma === 'es-mx' ? 8 : idioma === 'es-es' ? 4 : 2;
      return zona + (v.localService ? 20 : 0) + (v.default ? 1 : 0);
    }
    const opciones = voces.filter(v => /^es(?:[-_]|$)/i.test(v.lang));
    if (voces.length && !opciones.length) return false;
    // Algunos navegadores conceden acceso al listado después del primer uso.
    return opciones.sort((a, b) => prioridad(b) - prioridad(a))[0] || null;
  }

  window.crearVozNavegador = function crearVozNavegador({estado, resultado, error, fin}) {
    const Reconocedor = window.SpeechRecognition || window.webkitSpeechRecognition;
    const motor = window.speechSynthesis;
    const admiteDictado = !!(window.isSecureContext && typeof Reconocedor === 'function');
    const admiteLectura = !!(motor && typeof motor.speak === 'function' &&
      typeof window.SpeechSynthesisUtterance === 'function');
    let actual = null;

    function terminar(s, mensaje = '', texto = '') {
      if (!s || s !== actual) return;
      actual = null;
      clearTimeout(s.reloj);
      window.removeEventListener('pagehide', parar);
      if (s.micro) {
        s.micro.onstart = s.micro.onresult = s.micro.onerror = s.micro.onend = null;
        try { s.micro.abort(); } catch { /* Ya finalizó. */ }
      }
      if (s.frase) {
        s.frase.onend = s.frase.onerror = null;
        try { motor.cancel(); } catch { /* El navegador cerró la salida. */ }
      }
      try {
        if (mensaje) error(mensaje);
        else if (texto) resultado(texto);
      } finally {
        fin();
      }
    }

    function parar() { terminar(actual); }

    function comenzar() {
      parar();
      actual = {};
      window.addEventListener('pagehide', parar);
      return actual;
    }

    function dictar() {
      const s = comenzar();
      if (!admiteDictado) {
        terminar(s, 'El dictado necesita HTTPS y un navegador compatible. También puedes usar el micrófono del teclado.');
        return;
      }
      try {
        const micro = s.micro = new Reconocedor();
        micro.lang = 'es-CL';
        micro.continuous = false;
        micro.interimResults = true;
        micro.maxAlternatives = 1;
        const aviso = 'El navegador puede procesar tu voz fuera de este dispositivo.';
        estado('Preparando el micrófono. ' + aviso);
        let borrador = '';
        function completo() {
          terminar(s, borrador ? '' : avisos['no-speech'], borrador);
        }
        micro.onstart = () => {
          if (s === actual) estado('Escuchando. Haz una pausa para revisar el texto. ' + aviso);
        };
        micro.onresult = e => {
          if (s !== actual) return;
          // Los resultados son acumulativos. Sustituir el borrador evita
          // repetir la misma frase cada vez que llega una corrección.
          const partes = Array.from(e.results);
          borrador = partes.map(p => p[0]?.transcript?.trim()).filter(Boolean).join(' ');
          if (partes.length && partes.every(p => p.isFinal)) completo();
        };
        micro.onerror = e => terminar(s, avisos[e.error] || 'No se pudo transcribir tu voz. Inténtalo de nuevo o escribe.');
        micro.onend = completo;
        s.reloj = setTimeout(() => {
          if (borrador) completo();
          else terminar(s, 'El dictado se detuvo. Pulsa el micrófono para intentarlo otra vez.');
        }, 60000);
        // Único lugar que pide acceso al micrófono, tras una acción del usuario.
        micro.start();
      } catch {
        terminar(s, 'No se pudo iniciar el dictado. Revisa los permisos del micrófono o usa el teclado.');
      }
    }

    function leer(texto) {
      const s = comenzar();
      if (!admiteLectura) return terminar(s, 'Este navegador no admite la lectura en voz alta.');
      const partes = tramos(typeof texto === 'string' ? texto : '');
      if (!partes.length) return terminar(s);
      let voz;
      try { voz = elegirVoz(motor); }
      catch { return terminar(s, 'No se pudo consultar la lista de voces del navegador.'); }
      if (voz === false) return terminar(s, avisos['voice-unavailable']);
      estado('Leyendo en español. El navegador puede procesar el texto fuera del dispositivo.');
      function siguiente() {
        if (s !== actual) return;
        clearTimeout(s.reloj);
        if (!partes.length) return terminar(s);
        try {
          const frase = s.frase = new window.SpeechSynthesisUtterance(partes.shift());
          if (voz) frase.voice = voz;
          frase.lang = voz?.lang.replace(/_/g, '-') || 'es-CL';
          frase.rate = 0.95;
          frase.onend = () => {
            if (s.frase !== frase) return;
            s.frase = null;
            siguiente();
          };
          frase.onerror = e => {
            if (s.frase === frase) terminar(s, avisos[e.error] || 'La lectura se interrumpió. Puedes volver a iniciarla.');
          };
          s.reloj = setTimeout(() => terminar(s, 'La voz del navegador dejó de responder.'), 45000);
          motor.speak(frase);
        } catch {
          terminar(s, 'No se pudo leer la respuesta. Comprueba las voces en español de tu dispositivo.');
        }
      }
      siguiente();
    }
    return {admiteDictado, admiteLectura, dictar, leer, parar};
  };
})();
