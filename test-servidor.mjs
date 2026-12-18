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
  assert.equal(carga.max_output_tokens, 1000);
  assert.equal(carga.reasoning.effort, 'medium');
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
    assert.equal(carga.max_output_tokens, 1200);
    assert.equal(carga.reasoning.effort, 'low');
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

test('la lectura que excede la salida se distingue de un límite del proveedor, sin reintentar', () => {
  const t = entorno();
  t.cuerpo = JSON.stringify({status:'incomplete',incomplete_details:{reason:'max_output_tokens'}});
  assert.match(t.post({accion:'evaluar'}).error,/espacio disponible/);
  t.status = 429;
  assert.match(t.post({accion:'evaluar'}).error,/límite de uso/);
  assert.equal(t.llamadas.length,2);
  assert.equal(t.props.AGORA_RESERVAS,'2');
});

test('mantiene la conversación íntegra y caben los cinco modos sin llamadas adicionales', () => {
  for (const modo of ['paseo','mayeutica','debate','tribuna','mundo']) {
    const t = entorno();
    const mensajes = [...base.mensajes, {role:'assistant',content:'¿A quién debes responder?'}, {role:'user',content:'a'}];
    mensajes.at(-1).content += 'x'.repeat(11000 - Buffer.byteLength(JSON.stringify(mensajes)));
    assert.equal(t.post({modo,mensajes,recortado:true}).texto,'Respuesta.');
    assert.equal(t.llamadas.length,1);
    const payload = t.llamadas[0].opciones.payload;
    assert(Buffer.byteLength(payload)<=16000);
    const d = JSON.parse(payload);
    assert.deepEqual(d.input,mensajes);
    assert.match(d.instructions,/Se omitieron turnos/);
    assert.match(d.instructions,/retira la disyuntiva/);
    assert.equal(t.props.AGORA_RESERVAS,'1');
  }
});

test('el recorte protege el segundo compromiso, rectificaciones y pares recientes sin inventar texto', () => {
  const js = readFileSync(new URL('app.js', import.meta.url), 'utf8');
  const recorte = js.slice(js.indexOf('function contexto('),js.indexOf('function chat('));
  const plain = js.match(/plain=(.*?);\n/)[1];
  const ctx={TextEncoder};
  runInNewContext('const plain='+plain+';\n'+recorte,ctx);
  const m = [];
  const par=(q,a)=>m.push({role:'assistant',content:q},{role:'user',content:a});
  par('¿Qué defiendes?','Protejo el secreto.');
  par('¿Incluso entonces?','Jamás culparía al inocente.');
  par('¿Estás seguro?','Retiro lo de jamás. Depende de lo que sepa.');
  assert.deepEqual(Array.from(ctx.contexto(m)),m);
  for(let i=0;i<65;i++)par('Pregunta '+i,'Otras consideraciones. '.repeat(18)+i);
  par('¿Qué decides?','Hablaré.');
  const res=Array.from(ctx.contexto(m));
  assert.equal(res.length%2,0);
  assert(res.length<=120);
  assert(Buffer.byteLength(JSON.stringify(res))<=11000);
  assert.deepEqual(res.slice(0,6),m.slice(0,6));
  assert.deepEqual(res.slice(-4),m.slice(-4));
  for(let i=0;i<res.length;i+=2){
    assert.equal(m.indexOf(res[i])+1,m.indexOf(res[i+1]));
    if(i)assert(m.indexOf(res[i])>m.indexOf(res[i-1]));
  }
});

test('la crítica omite las órdenes de sesión y respeta las citas y frases sustantivas', () => {
  const t = entorno();
  const ms = ['Mi palabra obliga. Cerremos.', 'Guarda el hilo', 'No quiero que cerremos.', 'Dijo «mójate».', '¿Qué te debo? ¡Mójate!'];
  const mensajes = ms.map(content => ({role:'user',content}));
  assert.equal(t.post({accion:'evaluar',mensajes}).texto,'Respuesta.');
  const c = JSON.parse(t.llamadas[0].opciones.payload);
  assert.deepEqual(JSON.parse(c.input[0].content).intervenciones,
    ['Mi palabra obliga.', 'No quiero que cerremos.', 'Dijo «mójate».', '¿Qué te debo?']);
  errorSeguro(t.post({accion:'evaluar',mensajes:[{role:'user',content:'Cerremos.'}]}));
  assert.equal(t.llamadas.length,1);
  assert.equal(t.post({accion:'texto',mensajes}).texto,'Respuesta.');
  assert.deepEqual(JSON.parse(t.llamadas[1].opciones.payload).input,mensajes);
});

test('el balance conserva la rectificación del usuario al distinguir una alternativa descartada', () => {
  const t = entorno();
  const antes = 'Los cupos deben sortearse. Mantendré la promesa que hice antes.';
  const despues = 'Le debo otra oportunidad. Pero si le asigno el próximo cupo, repito el agravio.';
  const mensajes = [{role:'user',content:antes}, {role:'assistant',content:'¿Le darás el próximo cupo?'}, {role:'user',content:despues+' Cerremos.'}];
  assert.equal(t.post({accion:'evaluar',libre:true,mensajes}).texto,'Respuesta.');
  const c = JSON.parse(t.llamadas[0].opciones.payload);
  assert.deepEqual(JSON.parse(c.input[0].content),{situacion:'', intervenciones:[antes,despues]});
  assert.match(c.instructions,/contempla y descarta/);
  assert.match(c.instructions,/perjudicado inicial/);
});
