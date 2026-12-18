# Ágora · Conversar con Sócrates

[Entrar a Ágora](https://javsdr.github.io/agora-socrates/)

¿Aceptarías el don de persuadir a cualquiera si eso te impidiera volver a escuchar un desacuerdo sincero?

Ese es el punto de partida de un recorrido de treinta encuentros. Puedes seguirlo en orden o traer un problema a la charla libre. Ágora interpreta al Sócrates de los diálogos de Platón. Las escenas son originales y las respuestas pueden contener errores.

## Para empezar

- **El paseo** explora una decisión y qué te costaría sostenerla.
- **Mayéutica** pone a prueba una definición con un caso límite.
- **La tribuna** te permite ensayar un discurso frente a la persona que podría objetarlo.
- **Debate** busca una objeción fuerte a tu argumento.
- **El mundo** contrasta explicaciones y pregunta qué evidencia las distinguiría.

Con la IA activa, escribe «mójate» para que Sócrates tome postura o «cerremos» para resumir el desacuerdo. Pide una **segunda lectura** después de ensayar una respuesta. En la práctica local las preguntas son fijas y la interfaz lo señala. La biblioteca incluye dieciséis pasajes parafraseados en español y enlaces a las traducciones en inglés.

## Cuando dos razones tuyas chocan

En una decisión con consecuencias para otros, Sócrates busca dos obligaciones que tú mismo hayas defendido. Antes de ponerlas en conflicto, te deja corregir su lectura. Después de tu decisión puede darte la réplica en voz de quien sale perdiendo. Si propones una salida que conserva ambos bienes, la examina. Si la salida es válida, debe concederlo.

Puedes ensayarlo con «Jamás rompería una promesa» y, más adelante, «Tampoco dejaría que se culpara a un inocente». Prueba a pedir permiso para hablar. Si el permiso llega a tiempo y resuelve el problema, un buen diálogo reconoce la solución. Si eliges revelar lo que sabes, queda abierta la pregunta de qué le debes a quien confió en ti.

La segunda lectura se centra en las razones que diste. El cuaderno te permite anotar a qué renuncias y quién asume el costo. En preguntas de hechos, el examen sigue centrado en la evidencia.

## Privacidad

El sitio se puede usar sin cuenta. Evita compartir datos sensibles. La conversación vive en la pestaña y se pierde al recargar. El cuaderno solo conserva lo que guardes en este navegador. Quienes usen tu mismo perfil podrían leerlo. El archivo de exportación es texto sin cifrar.

En el modo con IA, la aplicación envía el diálogo a Google Apps Script, que consulta la API Responses de OpenAI con `store: false`. En diálogos largos se conserva la apertura junto con la primera respuesta y el último intercambio. Entre los demás turnos se da prioridad a los recientes, las rectificaciones y los compromisos expresos. El recorte puede omitir matices. Las notas quedan fuera de la solicitud. El script guarda un contador y marcas de tiempo con identificadores de sesión resumidos para controlar la frecuencia. Los proveedores pueden procesar datos conforme a sus políticas. El dictado y la lectura son opcionales y dependen de los servicios de voz del navegador.

## Ejecutar y probar

Abre `index.html` en un navegador moderno. Para una copia independiente, deja `ENDPOINT` vacío en `config.js` o configura tu propio servidor. Para servir los archivos localmente ejecuta `python3 -m http.server 8000 --bind 127.0.0.1` desde esta carpeta. Las pruebas de servidor simulan Google y OpenAI, sin claves ni llamadas de red.

```sh
node --test test-servidor.mjs
```

## Configurar una instancia propia

1. Copia `Servidor.gs` a un proyecto privado de Apps Script con V8. Revisa la fecha de cierre y ajusta el presupuesto de tu instancia antes de habilitarla.
2. Publica el script como aplicación web que se ejecute con la cuenta propietaria y permita acceso anónimo. Limita los permisos a conexiones externas. El código solo consulta la API Responses.
3. Escribe únicamente la URL pública terminada en `/exec` en `config.js`. Publica la raíz de la rama principal con GitHub Pages.
4. Comprueba el acceso y la facturación antes de poner una clave restringida en la propiedad privada `OPENAI_API_KEY`. Cualquier editor del proyecto de Apps Script podría leerla. Nunca la incluyas en el repositorio, el navegador del visitante ni el código.
5. Para pausar la IA, retira la clave del servidor o revócala en OpenAI. Conserva `AGORA_RESERVAS` al actualizar el proyecto. Crea pruebas de acceso anónimo antes de difundir el enlace.

## Límites del piloto

El servidor reserva media centésima de dólar por intento, con un máximo global de 4.000 reservas y sin reposición. El tope presupuestado es de 20 dólares. El contador es conservador y no representa la factura del proveedor. Cada petición tiene un máximo de 16.000 bytes de entrada serializada con GPT-6 Luna en tarifa estándar. Los máximos de salida, incluido el razonamiento, son 1.000 tokens para conversar y 1.200 para la segunda lectura. Las comprobaciones de disponibilidad no invocan al modelo. Un error posterior a la reserva consume ese turno.

La ventana móvil permite hasta 24 solicitudes por minuto en total y 6 por identificador de pestaña. El identificador puede cambiar y el servicio público puede agotar su cupo. El piloto se detiene el 3 de enero de 2027 a las 00:00 UTC o al completar sus reservas, lo que ocurra primero. El presupuesto cubre exclusivamente esta instancia. El servidor no controla las demás aplicaciones de una organización ni la procedencia de los créditos. Revisa la [tarifa de OpenAI](https://developers.openai.com/api/docs/pricing) y el saldo si cambias la configuración.
