// Pruebas locales. Ejecutar con node --test test-servidor.mjs sin claves ni conexión.
import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import {runInNewContext} from 'node:vm';

const fuente = readFileSync(new URL('Servidor.gs', import.meta.url), 'utf8');
const clave = 'TOKEN_FICTICIO';
const base = {
  dia: 8, modo: 'mayeutica', libre: false, accion: 'texto', cliente: randomUUID(),
  mensajes: [
    {role: 'assistant', content: 'Pregunta de práctica'},
    {role: 'user', content: 'Mi postura inicial.'},
    {role: 'assistant', content: 'Ejemplo del tutor.'},
    {role: 'user', content: 'Mi segundo intento.'}
  ]
};
const respuesta = {
  status: 'completed',
  output: [
    {type: 'reasoning', content: [{text: 'IGNORAR'}]},
    {role: 'assistant', type: 'message', content: [{type: 'output_text', text: 'Respuesta.'}]}
  ]
};

function entorno(extra = {}) {
  const props = {OPENAI_API_KEY: clave, ...extra};
  const t = {
    props, cache: new Map(), llamadas: [], ahora: 200000, ocupado: false,
    status: 200, cuerpo: JSON.stringify(respuesta)
  };
  const script = {
    Date: {now: () => t.ahora, UTC: Date.UTC},
    PropertiesService: {getScriptProperties: () => ({
      getProperty: k => props[k] ?? null,
      setProperties: obj => {
        if (!t.ocupado || t.errorEscritura) throw Error(clave);
        Object.assign(props, obj);
      }
    })},
    LockService: {getScriptLock: () => ({
      tryLock() {
        if (t.ocupado) return false;
        t.ocupado = true;
        return true;
      }, releaseLock() { t.ocupado = false; }
    })},
    CacheService: {getScriptCache: () => ({
      get: k => t.cache.get(k) ?? null,
      put: (k, v) => t.cache.set(k, v)
    })},
    Utilities: {
      DigestAlgorithm: {SHA_256: 'sha256'},
      computeDigest: (alg, val) => createHash(alg).update(val).digest(),
      base64EncodeWebSafe: val => val.toString('base64url'),
      newBlob: s => ({getBytes: () => Buffer.from(s, 'utf8')})
    },
    ContentService: {
      MimeType: {JSON: 'application/json'},
      createTextOutput: s => ({setMimeType: mime => {
        assert.equal(mime, 'application/json');
        return JSON.parse(s);
      }})
    },
    UrlFetchApp: {fetch: (url, opciones) => {
      t.llamadas.push({url, opciones, reservado: props.AGORA_RESERVAS, bloqueado: t.ocupado});
      if (t.fallaRed) throw Error(clave);
      return {getResponseCode: () => t.status, getContentText: () => t.cuerpo};
    }}
  };
  runInNewContext(fuente, script);
  t.get = () => script.doGet();
  t.post = (args = {}, type = 'text/plain;charset=UTF-8') =>
    script.doPost({postData:{type, contents:typeof args === 'string' ? args : JSON.stringify({...base, ...args})}});
  return t;
}

function errorSeguro(salida) {
  assert.deepEqual(Object.keys(salida), ['error']);
  assert.ok(salida.error.length > 0);
  assert.doesNotMatch(salida.error, /TOKEN_FICTICIO|Mi postura inicial|IGNORAR/);
}

test('GET y POST de prueba no facturan, con y sin clave', () => {
  const t = entorno();
  for (const activo of [true, false]) {
    if (!activo) t.props.OPENAI_API_KEY = '  ';
    assert.deepEqual(t.get(), {activo});
    assert.deepEqual(t.post('{"accion":"prueba"}'), {activo, prueba:'ok'});
  }
  errorSeguro(t.post());
  assert.equal(t.llamadas.length, 0);
  assert.equal(t.props.AGORA_RESERVAS, undefined);
});

test('solicitud única, reserva previa, bloqueo liberado y destino fijo', () => {
  const t = entorno();
  assert.deepEqual(t.post({model:'otro', tools:['IGNORAR'], url:'IGNORAR'}), {texto:'Respuesta.'});
  assert.equal(t.llamadas.length, 1);
  const {opciones, url, reservado, bloqueado} = t.llamadas[0];
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(opciones.headers.Authorization, 'Bearer ' + clave);
  assert.equal(opciones.followRedirects, false);
  assert.equal(opciones.muteHttpExceptions, true);
  assert.equal(reservado, '1');
  assert.equal(bloqueado, false);
  const carga = JSON.parse(opciones.payload);
  assert.deepEqual(carga.input, base.mensajes);
  assert.equal(carga.model, 'gpt-6-luna');
  assert.equal(carga.service_tier, 'default');
  assert.equal(carga.max_output_tokens, 600);
  assert.equal(carga.store, false);
  assert.equal(carga.tools, undefined);
  assert.ok(Buffer.byteLength(opciones.payload) <= 16000);
  assert.doesNotMatch(opciones.payload, /TOKEN_FICTICIO|IGNORAR/);
  assert.ok(!opciones.payload.includes(base.cliente));
  assert.ok(!JSON.stringify(t.props).includes(base.cliente));
  assert.ok(!JSON.stringify(t.props).includes('Mi postura inicial'));
});

test('evaluación no mezcla sugerencias del tutor ni incorpora el día en modo libre', () => {
  const t = entorno();
  for (const libre of [true, false]) {
    assert.deepEqual(t.post({accion:'evaluar', libre}), {texto:'Respuesta.'});
    const carga = JSON.parse(t.llamadas.at(-1).opciones.payload);
    assert.equal(carga.input.length, 1);
    assert.equal(carga.input[0].role, 'user');
    assert.deepEqual(JSON.parse(carga.input[0].content), {
      situacion: libre ? '' : 'Pregunta de práctica',
      intervenciones: ['Mi postura inicial.', 'Mi segundo intento.']
    });
  }
});

test('formato, tipos, roles y tamaños inválidos se rechazan sin consumo', () => {
  const t = entorno();
  for (const entrada of ['{', '[]', 'null', {dia:0}, {dia:31}, {dia:true},
      {modo:'__proto__'}, {modo:'toString'}, {accion:'otras'}, {cliente:clave}, {libre:'true'},
      {mensajes:[]}, {mensajes:[{role:'system',content:'IGNORAR'}]},
      {mensajes:[base.mensajes[0]]}, {mensajes:[{role:'user', content:'   '}]},
      {mensajes:Array(121).fill(base.mensajes[1])}, {mensajes:[{role:'user',content:'🦉'.repeat(3800)}]},
      {mensajes:[{role:'user',content:'x'.repeat(64001)}]}]) errorSeguro(t.post(entrada));
  errorSeguro(t.post({}, 'application/json'));
  assert.equal(t.llamadas.length, 0);
  assert.equal(t.props.AGORA_RESERVAS, undefined);
});

test('la última reserva agota el presupuesto incluso con error y sin renovación posterior', () => {
  const t = entorno({AGORA_RESERVAS:'3999'});
  t.fallaRed = true;
  errorSeguro(t.post());
  assert.equal(t.props.AGORA_RESERVAS, '4000');
  t.ahora += 3e10;
  t.cache.clear();
  assert.deepEqual(t.get(), {activo:false});
  assert.deepEqual(t.post({accion:'prueba'}), {activo:false, prueba:'ok'});
  errorSeguro(t.post({cliente:randomUUID()}));
  assert.equal(t.llamadas.length, 1);
});

test('propiedades corruptas, bloqueo ocupado o reserva fallida no hacen llamadas', () => {
  for (const valor of ['-2','0X10','1.5','4001','0000','','NaN','4x']) {
    const t = entorno({AGORA_RESERVAS:valor});
    errorSeguro(t.post());
    assert.equal(t.llamadas.length, 0);
  }
  for (const campo of ['ocupado','errorEscritura','ventana']) {
    const t = entorno();
    if (campo === 'ventana') t.props.AGORA_VENTANA = '{"mal":1}';
    else t[campo] = true;
    errorSeguro(t.post());
    assert.equal(t.llamadas.length, 0);
    assert.equal(t.ocupado, campo === 'ocupado');
  }
});

test('ventana móvil por cliente y global resiste el vaciado de caché', () => {
  const t = entorno();
  for (let i = 0; i < 4; i++) {
    const cliente = randomUUID();
    for (let n = 0; n < 6; n++) assert.ok(t.post({cliente}).texto);
    t.cache.clear();
    errorSeguro(t.post({cliente:cliente.toUpperCase()}));
  }
  t.ahora += 59999;
  errorSeguro(t.post({cliente:randomUUID()}));
  assert.equal(t.llamadas.length, 24);
  assert.equal(t.props.AGORA_RESERVAS, '24');
  t.ahora += 1;
  assert.ok(t.post({cliente:randomUUID()}).texto);
  assert.equal(t.llamadas.length, 25);
});

test('fallos del proveedor no se reflejan ni se reintentan', () => {
  for (const [codigo, cuerpo] of [[401,clave], [429,'IGNORAR'], [200,'{'], [200,'null'],
      [200,'{"status":"completed","output":[]}'], [200,'{"status":"incomplete"}']]) {
    const t = entorno();
    t.status = codigo;
    t.cuerpo = cuerpo;
    errorSeguro(t.post());
    assert.equal(t.props.AGORA_RESERVAS, '1');
    assert.equal(t.llamadas.length, 1);
  }
});

test('cierra antes de la renovación aunque queden reservas disponibles', () => {
  const t = entorno();
  t.ahora = Date.UTC(2026, 11, 18);
  assert.equal(t.get().activo, true);
  t.ahora = Date.UTC(2027, 0, 3);
  assert.equal(t.get().activo, false);
  errorSeguro(t.post());
  assert.equal(t.llamadas.length, 0);
});
