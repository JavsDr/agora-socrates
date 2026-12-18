'use strict';
const {dias,libros,modos}=DATA;
const $=sel=>document.querySelector(sel), vista=$('#vista'), modal=$('#modal'), panel=$('#panel');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Primero se escapa todo el texto. Solo se agregan estilos tipográficos fijos.
function prosa(valor){
 return esc(valor).replace(/^#{1,4}\s+(.+)$/gm,'<strong>$1</strong>')
   .replace(/\*\*([^*\n]{1,260})\*\*/g,'<strong>$1</strong>')
   .replace(/^\s*[-*]\s+/gm,'• ')
   .replace(/(^|[\s¿(])\*([^*\n]+)\*(?=\W|$)/g,'$1<em>$2</em>')
}
function revision(texto){
 return texto.trim().split(/\n[ \t]*\n/).map(p=>'<p>'+prosa(p)+'</p>').join('')
}
const audioIcon='<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2.1" stroke-linecap="round"><path d="M2 10v4m5-9v14m5-17v20m5-16v12m5-9v6"/></svg>';
const key='agora-socrates.cuaderno.1',fmt=n=>String(n).padStart(2,'0'),plain=x=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
let fichas=[],actual=1,reloj,voz,dialogo=null,cliente;
const leerNota=dia=>fichas.find(f=>f.dia===dia);
const sig=()=>dias.find(d=>!leerNota(d.dia))?.dia||30;
const abrir=(html)=>{panel.innerHTML=html;if(!modal.open)modal.showModal();modal.scrollTop=0};
function aviso(txt){clearTimeout(reloj);$('#aviso').textContent=txt;reloj=setTimeout(()=>$('#aviso').textContent='',5700)}
function iniciar(){
 try{
  const datos=JSON.parse(localStorage.getItem(key)||'[]');
  if(!Array.isArray(datos))throw Error();
  fichas=datos.filter(f=>Number.isInteger(f?.dia)&&f.dia>0&&f.dia<=30);
 }catch{aviso('No se pudo abrir el cuaderno. Revisa si el almacenamiento local está disponible.')}
 actual=sig();render()
}
function ir(n){if(location.hash==='#'+n)render();else location.hash=n}
function render(){
 voz?.parar();
 const partes=location.hash.slice(1).split('/');let zona=partes[0]||'hoy';
 if(+partes[1]>0&&+partes[1]<=30&&Number.isInteger(+partes[1]))actual=+partes[1];
 if(!['ruta','libros','notas','hoy','charla'].includes(zona))zona='hoy';
 for(const a of document.querySelectorAll('nav a')){a.removeAttribute('aria-current');if(a.hash==='#'+(zona==='charla'?'hoy':zona))a.setAttribute('aria-current','page')}
 if(modal.open)modal.close();
 if(zona==='libros')biblioteca();else if(zona==='ruta')ruta();else if(zona==='notas')cuaderno();else if(zona==='charla')chat(partes[2]);else inicio();
 vista.focus({preventScroll:true});
 if(zona==='hoy'&&partes[1]&&$('#dilema')){
  $('#dilema').focus({preventScroll:true});$('#dilema').scrollIntoView({block:'start'})
 }
 else window.scrollTo(0,0)
}
const icono=(d,cl='')=>`<svg class="${cl}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const flecha=icono('M3 12h17m-7-7 7 7-7 7','flecha');
const caminos={
 paseo:['Elige una decisión que te inquieta.','M3 21c2-7 10-10 13-15M6 16C1 5 15 6 21 2c0 10-4 17-15 14Z'],
 mayeutica:['Pon a prueba lo que das por cierto.','M10 3a7 7 0 1 0 .01 14A7 7 0 1 0 10 3M15 15l6 6M7 10a3 3 0 0 1 3-3'],
 tribuna:['Ensaya un discurso ante un oyente crítico.','M2 8 12 3l10 5H2Zm2 12h16M2 22h20M6 11v6m4-6v6m4-6v6m4-6v6'],
 debate:['Enfrenta la mejor objeción a tu tesis.','M12 3v17M7 21h10M3 7l9-2 9 2M5 7l-4 8a5 5 0 0 0 8 0L5 7Zm14 0-4 8a5 5 0 0 0 8 0l-4-8ZM1 15h8m6 0h8'],
 mundo:['Distingue la evidencia de una suposición.','M12 2a10 10 0 1 0 .01 20A10 10 0 1 0 12 2M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z']
};
function inicio(){
 const d=dias[actual-1];
 const seguir=dialogo&&(dialogo.mensajes.length>1||dialogo.borrador);
 const destino=seguir?'#charla/'+dialogo.dia+(dialogo.libre?'/'+dialogo.modo:''):'#charla/'+actual+'/paseo';
 vista.innerHTML=`<section class="portico">
 <div class="wrap portada">
   <div class="origen">Atenas <span aria-hidden="true"></span> Siglo V a. C.</div>
   <h1>Diálogos con <em>Sócrates</em></h1>
   <p>Trae una idea. Ponla a prueba y descubre qué te haría cambiar de opinión.</p>
   <div class="actions"><a class="button oro" href="${destino}">${seguir?'Retomar diálogo':'Iniciar diálogo'} ${flecha}</a><button class="bajar" data-act="bajar">Dilema del día ${icono('M5 9l7 7 7-7')}</button></div>
 </div></section>
 <div class="columnas">
 <section class="dilema" id="dilema" tabindex="-1">
  <div class="eyebrow marca">Día ${fmt(actual)} de 30 <span>·</span> ${modos[d.modo]}</div>
  <h2>${esc(d.titulo)}</h2><p class="pregunta">${esc(d.inicio)}</p>
  <div class="actions"><button class="primary" data-act="iniciar">Responder al dilema ${flecha}</button><button class="ghost" data-act="nota">${leerNota(actual)?'Ver mi cierre':'Anotar cierre'}</button></div>
  <a href="#ruta" class="avance"><span>Tu recorrido</span><span>${fichas.length} de 30 encuentros</span><span class="segmentos" aria-hidden="true">${dias.map(d=>' <i'+(leerNota(d.dia)?' class="hecho"':'')+'></i>').join('')}</span></a>
 </section>
 <section class="caminos"><h2>Formas de dialogar</h2>
 ${Object.entries(modos).map(([k,t])=>`<a href="#charla/${actual}/${k}">${icono(caminos[k][1])}<span><strong>${t}</strong><small>${caminos[k][0]}</small></span>${icono('M9 5l7 7-7 7','ir')}</a>`).join('')}
 </section></div>
 <div class="pie">Una interpretación del Sócrates de Platón con inteligencia artificial.</div>`;
}

const opciones=()=>Object.entries(modos).map(([k,t])=>`<option value="${k}">${t}</option>`).join('');
function fila(d){return `<a class="item" href="#hoy/${d.dia}"><span class="num">${fmt(d.dia)}</span><span><strong>${esc(d.titulo)}</strong><small>${modos[d.modo]}</small></span><i>${leerNota(d.dia)?'Registrado':'Abrir'}</i></a>`}
function ruta(){
 vista.innerHTML=`<div class="eyebrow marca">El recorrido</div><h1>Treinta encuentros</h1><p class="sub">Puedes seguir el orden propuesto o elegir un tema para hoy. Cada cierre que guardes suma una sesión al recorrido.</p><div class="row filter"><input type="search" id="q" aria-label="Buscar sesión" placeholder="Buscar por título, tema o día"><select id="filtro" aria-label="Filtrar por modalidad"><option value="">Todas las modalidades</option>${opciones()}</select></div><div class="links" id="lista" aria-live="polite"></div>`;
 const filtrar=()=>{const q=plain($('#q').value.trim()),tipo=$('#filtro').value;$('#lista').innerHTML=dias.filter(d=>(!tipo||d.modo===tipo)&&plain([d.titulo,d.inicio,'día '+d.dia,fmt(d.dia)].join(' ')).includes(q)).map(fila).join('')||'<p>No hay coincidencias. Prueba otra palabra.</p>'};
 $('#q').oninput=filtrar;$('#filtro').onchange=filtrar;filtrar()
}
function biblioteca(){
 vista.innerHTML=`<div class="eyebrow marca">Lecturas de Platón</div><h1>Biblioteca</h1><p class="sub">Dieciséis pasajes de ocho obras de Platón. Las paráfrasis están en español y las traducciones enlazadas, en inglés.</p><div class="row filter"><input id="q" type="search" aria-label="Buscar pasaje" placeholder="Prueba con justicia, poder o valentía"><select id="filtro" aria-label="Filtrar por obra"><option value="">Todas las obras</option>${[...new Set(libros.map(l=>l.obra))].map(t=>'<option>'+esc(t)+'</option>').join('')}</select></div><div class="books" id="lista" aria-live="polite"></div>`;
 const filtrar=()=>{const q=plain($('#q').value.trim()),obra=$('#filtro').value;$('#lista').innerHTML=libros.filter(l=>(!obra||l.obra===obra)&&plain(Object.values(l).join(' ')).includes(q)).map(l=>`<article><div class="eyebrow">${esc(l.obra+' · '+l.pasaje)}</div><h3>${esc(l.titulo)}</h3><p>${esc(l.texto)}</p><details><summary>Para conversar</summary>${esc(l.recurso)}</details><a class="booklink" href="${esc(l.url)}" rel="noreferrer" target="_blank">Leer la obra en inglés</a></article>`).join('')||'<p>No hay pasajes con ese filtro.</p>'};
 $('#q').oninput=filtrar;$('#filtro').onchange=filtrar;filtrar()
}
const criterios=['Tesis','Evidencia','Supuestos','Objeción','Rectificación','Retórica'];
function cuaderno(){
 let apuntes=fichas.slice().sort((a,b)=>a.dia-b.dia);
 let pares=dias.filter(d=>d.par&&leerNota(d.dia)&&leerNota(d.par));
 vista.innerHTML=`<div class="eyebrow marca">Tus reflexiones</div><div class="row"><h1>Cuaderno</h1><div class="actions">${apuntes.length?'<button data-act="export">Exportar notas</button>':''}<button class="primary" data-act="nota">Anotar día ${actual}</button></div></div><p class="sub">Tus notas quedan en este navegador. Puedes exportarlas antes de cambiar de dispositivo o borrar los datos del sitio.</p>
 <div class="barra"><div style="width:${100*fichas.length/30}%"></div></div><span class="tiny">${fichas.length} de 30 cierres</span>
 ${pares.map(d=>`<details><summary>Comparar días ${d.par} y ${d.dia}</summary><p>${esc(dias[d.par-1].objetivo)}. Lee tus dos posturas e identifica la razón que usaste sin ayuda en el segundo contexto.</p><div class="books">${[d.par,d.dia].map(k=>`<article><h3>Día ${k}</h3><p>${esc(leerNota(k).tesis||leerNota(k).cierre)}</p></article>`).join('')}</div></details>`).join('')}
 ${apuntes.length?'<div class="books">'+apuntes.map(f=>`<article><div class="eyebrow">Día ${fmt(f.dia)} · ${esc(dias[f.dia-1].titulo)}</div><p class="nota">${esc(f.tesis||f.cierre)}</p><p class="tiny">${esc(f.pendiente)}</p><div class="actions"><button data-editar="${f.dia}">Revisar</button><a href="#hoy/${f.dia}">Sesión</a></div></article>`).join('')+'</div>':'<div class="blank"><h3>¿Qué idea merece una segunda mirada?</h3><p>Al terminar una conversación, elige «Guardar cierre» y revisa qué quieres conservar.</p><a href="#ruta">Elegir un encuentro</a></div>'}`
}
const campos={tesis:'Mi primera postura',objecion:'La objeción más fuerte',costo:'Qué protejo, a qué renuncio y quién paga el costo (opcional)',cierre:'Lo que sostengo ahora',pendiente:'Una pregunta abierta',notas:'Mis notas'};
function nota(dia){
 const f=leerNota(dia),d=dias[dia-1],m=dialogo?.dia===dia?dialogo.mensajes.filter(t=>t.role==='user'):[],def={tesis:m[0]?.content||'',cierre:m.length>1?m.at(-1).content:''};
 abrir(`<div class="eyebrow">Día ${fmt(dia)} · ${modos[d.modo]}</div><h2>${esc(d.titulo)}</h2><form id="ficha"><p class="tiny">Escribe al menos una de tus dos posturas. Revisa el texto antes de guardarlo.</p>${Object.entries(campos).map(([k,v])=>`<label>${v}<textarea name="${k}" maxlength="3000">${esc(f?f[k]:def[k])}</textarea></label>`).join('')}
 <details><summary>Evaluación opcional</summary><p class="tiny">0 si faltó, 1 si se enunció y 2 si se demostró. Deja N/E si no hubo ocasión de mostrar esa habilidad.</p><div class="scores">${criterios.map(k=>`<label>${k}<select name="${k}">${['N/E',0,1,2].map(n=>`<option ${n===f?.valoraciones?.[k]?'selected':''}>${n}</option>`).join('')}</select></label>`).join('')}</div></details>
 <p class="tiny">Esta nota queda solo en el navegador. Se guarda un cierre por día.</p>
 <div class="err" role="alert"></div><div class="actions"><button type="submit" class="primary">Guardar cierre</button>${f?'<button type="button" id="eliminar" class="bad">Borrar</button>':''}</div></form>`);
 $('#ficha').onsubmit=async e=>{e.preventDefault();const data=new FormData(e.target),v={dia,valoraciones:{}};
 Object.keys(campos).forEach(k=>v[k]=data.get(k).trim());criterios.forEach(k=>{if(data.get(k)!=='N/E')v.valoraciones[k]=Number(data.get(k))});
 if(!v.tesis&&!v.cierre){$('.err').textContent='Falta la primera postura o lo que sostienes ahora.';return}await persistir(dia,v)};
 if(f)$('#eliminar').onclick=async()=>{if(confirm('¿Borrar este cierre del cuaderno?'))await persistir(dia,null)}
}
async function persistir(n,v){
 try{
 let next=fichas.filter(f=>f.dia!==n);
 if(v)next.push({...v,actualizado:new Date().toISOString()});
 localStorage.setItem(key,JSON.stringify(next));
 fichas=next;modal.close();actual=n;ir('notas');aviso(v?'Cierre guardado.':'Cierre borrado.')
 }catch(e){$('.err').textContent='No se guardó el cambio. '+'Comprueba tu almacenamiento local.'}
}

const aperturas={
 paseo:'¿Qué idea te ha estado dando vueltas últimamente?',
 mayeutica:'¿Qué afirmación te parece tan evidente que rara vez te detienes a examinarla?',
 debate:'Dime qué defiendes y qué razón te parece más difícil de refutar.',
 tribuna:'¿A quién intentas convencer? Cuéntame qué está en juego y ensaya tus primeras frases.',
 mundo:'¿Qué fenómeno quieres entender y qué crees que lo explica?'
};
const guias={
 paseo:['¿Qué estarías defendiendo aunque nadie te lo agradeciera?', '¿Qué otra obligación tuya podría pedirte que hicieras lo contrario?', 'Imagina un caso en que solo puedas cumplir una de las dos. ¿Qué harías?', 'Habla como la persona a la que tu decisión deja en deuda. ¿Qué te reclamaría?', 'Cambia de lugar con ella y conserva los demás hechos. ¿Qué parte de tu razón sigue en pie?'],
 mayeutica:['¿Qué condición tendría que cumplirse para que tu afirmación fuera cierta?', '¿Qué otra convicción tuya podría llevarte a rechazar un caso que cumple con esa condición?', 'Cambia un solo detalle del caso. ¿Dónde deja de servirte la definición inicial?'],
 debate:['¿Qué diría en su defensa la persona más razonable que discrepa contigo?', '¿Qué principio suyo querrías que se respetara si estuvieras en su lugar?', 'Describe un caso en que tu postura obligue a sacrificar ese principio. ¿Cómo defenderías la decisión ante esa persona?'],
 tribuna:['Ponte en el lugar de quien más pierde con tu propuesta. ¿Qué te reclamaría en primera persona?', '¿Qué parte de ese reclamo defenderías tú también?', 'Vuelve a tu papel. Explica a esa persona por qué le pides que pague ese costo.'],
 mundo:['¿Qué otra causa podría producir el mismo resultado?', '¿Qué observación sería más probable bajo una explicación que bajo la otra?']
};
function identificador(){
 if(cliente)return cliente;
 try{cliente=sessionStorage.getItem('agora-socrates.sesion')}catch{}
 if(!cliente){
  cliente=crypto.randomUUID();
  try{sessionStorage.setItem('agora-socrates.sesion',cliente)}catch{}
 }
 return cliente
}
async function solicitar(datos){
 const prueba=datos.accion==='prueba';
 const control=new AbortController(),limite=setTimeout(()=>control.abort(),prueba?18000:60000);
 let r;
 try{
  const res=await fetch(ENDPOINT,{method:'POST',body:JSON.stringify(datos),
   headers:{'Content-Type':'text/plain;charset=UTF-8'},credentials:'omit',
   redirect:'follow',referrerPolicy:'no-referrer',signal:control.signal});
  if(!res.ok)throw Error();
  r=await res.json()
 }catch{throw Error('Se interrumpió la conexión con Ágora. Puedes volver a intentarlo.')}
 finally{clearTimeout(limite)}
 if(r?.error)throw Error(r.error);
 if(prueba?r?.prueba!=='ok':typeof r?.texto!=='string'||!r.texto.trim())throw Error('La respuesta llegó incompleta. Inténtalo más tarde.');
 return r
}
// Cada pregunta viaja con su respuesta. En diálogos extensos damos preferencia
// a las rectificaciones y los compromisos sin sintetizar creencias ni incluir notas.
function contexto(m){
 const bytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
 const limite=11000;
 if(m.length<=120&&bytes(m)<=limite)return m.slice();
 const pares=[];
 for(let j=0;j<m.length;j+=2){
  const par=m.slice(j,j+2),opinion=plain(par[1]?.content||'');
  const revision=/\b(retiro|rectifico|me equivoque|ya no|no quise|cambio de opinion|no dije|renuncio|lo corrijo|no sostengo|me retracto|eso no es lo que)\b/.test(opinion);
  const valor=/\b(defiendo|priorizo|prefiero|elijo|creo|debo|no puedo aceptar|irrenunciable|importa|obliga|jamas|nunca|siempre|principio|prometi|deber|costo|injusto|sacrificar)\b/.test(opinion);
  const peso=j>=m.length-2?8:j===0?7:j>=m.length-4?6:revision?5:j===2?4:valor?3:1;
  pares.push({j,par,peso,tam:bytes(par)-1})
 }
 const elegidos=[];
 let restante=limite-1,turnos=0;
 for(const p of pares.sort((a,b)=>b.peso-a.peso||b.j-a.j)){
  if(p.tam>restante||turnos+p.par.length>120){
   if(p.j>=m.length-2||p.j===0)throw Error('El diálogo es muy largo. Acorta tu mensaje o guarda un cierre antes de empezar de nuevo.');
   continue
  }
  elegidos.push(p);restante-=p.tam;turnos+=p.par.length
 }
 return elegidos.sort((a,b)=>a.j-b.j).flatMap(p=>p.par)
}
function chat(modo){
 const d=dias[actual-1],libre=Object.hasOwn(modos,modo),tipo=libre?modo:d.modo;
 if(dialogo?.dia!==actual||dialogo.libre!==libre||dialogo.modo!==tipo){
  dialogo={dia:actual,modo:tipo,libre,borrador:'',estado:'probando',esperando:false,
   mensajes:[{role:'assistant',content:libre?aperturas[tipo]:d.inicio}]}
 }
 const s=dialogo;
 vista.innerHTML=`<section class="chat"><div class="row cabChat"><div class="busto" aria-hidden="true"></div>
 <div><div class="eyebrow">${libre?'Charla libre':'Día '+fmt(actual)+' · '+modos[tipo]}</div>
 <h1>${libre?modos[tipo]:esc(d.titulo)}</h1></div>
 <div class="actions"><button id="reiniciar" class="ghost">Reiniciar</button><button data-act="nota">Guardar cierre</button></div></div>
 <p class="ribbon tiny" role="status" id="conexion"></p>
 <div id="hilo" aria-live="polite"></div>
 <div class="composer"><div id="estado" role="status"></div><div id="alerta" role="alert"></div>
 <form id="envio"><div class="caja"><textarea id="frase" maxlength="2400" aria-label="Tu intervención" placeholder="Escribe tu respuesta…" rows="2" required></textarea>
 <div class="actions"><button class="primary" id="enviar">Enviar</button>
 <button type="button" id="hablar">${audioIcon} Dictar</button>
 <button type="button" id="leer">Escuchar</button>
 <button type="button" id="critica">Segunda lectura</button></div></div>
 <p id="privacidad" class="tiny">Al dictar o escuchar, tu navegador puede procesar audio o texto en sus servidores.</p></form>
 </div></section>`;
 const hilo=$('#hilo'),estado=$('#estado'),alerta=$('#alerta'),frase=$('#frase'),hablar=$('#hablar'),
       boton=$('#enviar'),critica=$('#critica'),leer=$('#leer'),conexion=$('#conexion'),reiniciar=$('#reiniciar');
 let grabando='',visible=()=>dialogo===s&&vista.contains(hilo);
 frase.value=s.borrador;
 frase.oninput=()=>s.borrador=frase.value;
 const fin=()=>{grabando='';estado.textContent='';bloquear()};
 const altavoz=icono('M3 9h4l6-5v16l-6-5H3ZM16 8c2 2 2 6 0 8M19 5c4 4 4 10 0 14');
 const mic=window.crearVozNavegador({
  estado:t=>estado.textContent=t,error:t=>alerta.textContent=t,fin,
  resultado:t=>{
   const v=[frase.value.trim(),t].filter(Boolean).join(' ');
   if(v.length>2400)alerta.textContent='Acorta el dictado antes de enviarlo.';
   frase.value=s.borrador=v
  }
 });
 voz=mic;
 hablar.hidden=!mic.admiteDictado;leer.hidden=!mic.admiteLectura;
 $('#privacidad').hidden=hablar.hidden&&leer.hidden;
 function bloquear(){
  const espera=s.esperando||s.estado==='probando';
  frase.disabled=boton.disabled=critica.disabled=espera||!!grabando;
  hablar.disabled=espera||grabando==='leer';leer.disabled=espera||grabando==='dictar';
  hablar.innerHTML=audioIcon+(grabando==='dictar'?' Cancelar dictado':' Dictar');
  leer.innerHTML=altavoz+(grabando==='leer'?'Detener':'Escuchar');
  boton.innerHTML=(s.estado==='local'?'Continuar':'Enviar')+icono('M12 20V4m-7 7 7-7 7 7');
  critica.hidden=s.estado!=='ia';
  reiniciar.disabled=s.esperando
 }
 function pintar(){
  const local=s.estado==='local';
  conexion.dataset.modo=s.estado;
  conexion.textContent=s.estado==='probando'?'Comprobando si la conversación con IA está disponible…':
   local?'Práctica guiada sin IA. Las preguntas son fijas. Tus respuestas quedan aquí. Pulsa Reiniciar para comprobar la conexión.':
   'Diálogo con IA · Google Apps Script y OpenAI procesan tus mensajes al enviarlos. Evita datos sensibles. '+(s.recortada?'En diálogos largos se seleccionan turnos anteriores y se conserva tu última intervención.':'');
  hilo.innerHTML=s.mensajes.map(t=>`<div class="speech ${t.role}"><span class="eyebrow">${t.role==='user'?'Tú':local?'Guía':'Sócrates'}</span>${t.role==='user'?esc(t.content):prosa(t.content)}</div>`).join('');
  estado.textContent=s.esperando?s.esperando:'';
  alerta.textContent=s.error||'';
  frase.value=s.borrador;
  bloquear()
 }
 s.pintar=pintar;
 pintar();
 if(s.estado==='probando'&&!s.comprobando){
  s.comprobando=true;
  (async()=>{
   try{s.estado=typeof ENDPOINT==='string'&&ENDPOINT&&(await solicitar({accion:'prueba'})).activo===true?'ia':'local'}
   catch{s.estado='local'}
   if(s===dialogo)s.pintar()
  })()
 }
 async function consultar(evaluar){
  if(s.esperando||grabando||s.estado==='probando')return;
  const texto=frase.value.trim(),cuenta=s.mensajes.filter(t=>t.role==='user').length;
  alerta.textContent=s.error='';
  if(evaluar&&!cuenta){alerta.textContent='Responde una vez antes de pedir una segunda lectura.';return}
  if(!evaluar&&!texto){alerta.textContent='Escribe una idea para comenzar.';return}
  if(!evaluar&&texto.length>2400){alerta.textContent='Acorta el mensaje a 2400 caracteres.';return}
  if(!evaluar){s.mensajes.push({role:'user',content:texto});s.borrador=''}
  s.esperando=s.estado==='local'?'':evaluar?'Revisando tu argumento…':'Sócrates está pensando…';
  pintar();
  try{
   if(s.estado==='local'){
    const pasos=[...guias[tipo],'Tras considerar el caso más difícil para tu idea, ¿qué sostienes ahora?',
     'Compara el comienzo con tu última intervención. Puedes guardar un cierre o continuar con otra idea.'];
    s.mensajes.push({role:'assistant',content:pasos[cuenta%pasos.length]})
   }else{
    const mensajes=contexto(s.mensajes);
    s.recortada=mensajes.length<s.mensajes.length;
    const r=await solicitar({dia:s.dia,modo:tipo,libre,recortado:s.recortada,accion:evaluar?'evaluar':'texto',mensajes,cliente:identificador()});
    if(evaluar){
     if(visible()&&!modal.open)abrir(`<div class="eyebrow">Segunda lectura · IA</div><h2>Tu argumento</h2><div class="informe">${revision(r.texto)}</div>`)
    }else s.mensajes.push({role:'assistant',content:r.texto})
   }
  }catch(e){
   s.error=e.message;
   if(!evaluar){s.mensajes.pop();s.borrador=texto}
  }finally{
   s.esperando=false;
   if(s===dialogo)s.pintar();
   if(visible()&&!modal.open){
    if(!evaluar&&!s.error&&hilo.lastElementChild){
     const linea=hilo.lastElementChild;
     if(linea.getBoundingClientRect().bottom>window.innerHeight-150)linea.scrollIntoView({block:'start'});
     if(matchMedia('(pointer:fine)').matches)frase.focus({preventScroll:true})
    }else if(s.error)alerta.scrollIntoView({block:'center'})
   }
  }
 }
 $('#envio').onsubmit=e=>{e.preventDefault();return consultar(false)};
 frase.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();consultar(false)}};
 critica.onclick=()=>consultar(true);
 hablar.onclick=()=>{
  if(grabando)return mic.parar();
  grabando='dictar';bloquear();alerta.textContent='';mic.dictar()
 };
 leer.onclick=()=>{
  if(grabando)return mic.parar();
  grabando='leer';bloquear();alerta.textContent='';mic.leer(s.mensajes.at(-1).content)
 };
 reiniciar.onclick=()=>{
  if((s.mensajes.length>1||s.borrador)&&!confirm('¿Empezar de nuevo? Se perderá esta conversación. Tus notas guardadas se conservan.'))return;
  mic.parar();dialogo=null;chat(modo)
 }
}
function ayuda(){
 abrir(`<h2>Un rato con Sócrates</h2>
 <p>Empieza con el dilema de hoy o trae tu propia idea. Para practicar retórica, elige <b>La tribuna</b> y ensaya una objeción difícil. En <b>El mundo</b>, contrasta dos explicaciones de un mismo hecho.</p>
 <p>Si dos convicciones tuyas chocan, Sócrates te pedirá que decidas y escuches a quien asume el costo. Puedes cuestionar el dilema. Si hay una salida que protege ambas, defiéndela.</p>
 <p>Con la IA disponible, escribe <b>«Mójate»</b> para pedirle a Sócrates que defienda una postura. <b>«Cerremos»</b> resume la discusión. Pulsa <b>Segunda lectura</b> para que la IA examine tus argumentos y proponga un ajuste.</p>
 <p>Cuando la IA está en pausa, puedes escribir tus respuestas a preguntas ya preparadas. Usa Reiniciar para comprobar de nuevo la disponibilidad.</p>
 <p>La charla se pierde al recargar, reiniciar o cambiar de conversación. <b>Guardar cierre</b> te deja editar una nota por día, incluso en charla libre. Solo se guarda en este navegador. El archivo que exportes contiene texto legible.</p>
 <p class="tiny">Ágora es una interpretación del Sócrates de Platón. La IA puede equivocarse. En línea se procesa el diálogo mediante Google Apps Script y OpenAI. El cuaderno no se adjunta. El dictado y la lectura opcionales dependen del navegador, que puede procesar audio o texto fuera del dispositivo.</p>`)
}

function exportar(){
 const lineas=fichas.slice().sort((a,b)=>a.dia-b.dia).map(f=>['## Día '+f.dia+' · '+dias[f.dia-1].titulo,...Object.entries(campos).filter(([k])=>f[k]).map(([k,l])=>l+'\n'+f[k]),Object.entries(f.valoraciones||{}).map(([k,v])=>k+' '+v+'/2').join(' · ')].join('\n\n'));
 const blob=new Blob(['# Ágora · Cuaderno privado\n\n'+lineas.join('\n\n')],{type:'text/plain;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Mis-encuentros.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('#ayuda').onclick=ayuda;$('#salir').onclick=()=>modal.close();
vista.addEventListener('click',async e=>{
 const enlace=e.target.closest('a[href^="#charla/"]');
 const btn=e.target.closest('button');
 if((enlace||btn?.dataset.act==='iniciar')&&dialogo&&(dialogo.mensajes.length>1||dialogo.borrador)){
  const destino=enlace?.hash||'#charla/'+actual;
  const previo='#charla/'+dialogo.dia+(dialogo.libre?'/'+dialogo.modo:'');
  if(previo!==destino&&!confirm('Se cerrará el diálogo actual. Las notas guardadas se conservan. ¿Abrir el nuevo diálogo?')){
   e.preventDefault();return
  }
 }
 if(!btn)return;
 if(btn.dataset.editar){nota(Number(btn.dataset.editar));return}
 switch(btn.dataset.act){
 case 'nota':nota(actual);break;
 case 'iniciar':ir('charla/'+actual);break;
 case 'bajar':$('#dilema').focus({preventScroll:true});$('#dilema').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});break;
 case 'export':exportar();break;
 }
});
window.addEventListener('hashchange',render);window.addEventListener('pagehide',()=>voz?.parar());iniciar()

