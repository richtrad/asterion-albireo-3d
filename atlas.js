'use strict';
const $=s=>document.getElementById(s)
const zones={all:'Vše',ulice:'Lidé',krajina:'Krajina',soutok:'Soutok',zlata:'Zlatá',pristav:'Přístavní',vychod:'Východní',vnitrni:'Vnitřní',mala:'Malá',diaspora:'Diaspora',kolonie:'Kolonie',hradby:'Opevnění',mosty:'Mosty',hranice:'Mezi čtvrtěmi'}
const catalog=new Map(fotografie.map(f=>[f.id,f]))
const file=(i,dir='pohledy')=>dir+'/'+String(i).padStart(3,'0')+'.webp'
const hero=[107,6,2,249,242],picks=[249,236,2,188,238,245,218,3,207,243,216,246,79,232,223,107,230,51,235,60,220,118,224,228,112,192,160,1,16,30,4,19,5,217,149,81]
let slide=0,zone='all',visible=[],count=0,browse=[],focus=0,pointer=0
const order=[...new Set([...picks,...fotografie.map(f=>f.id).sort((a,b)=>a-b)])].filter(k=>catalog.has(k))
const fold=s=>s.toLocaleLowerCase('cs').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
function showMenu(open){
 $('navlinks').classList.toggle('open',open)
 $('burger').setAttribute('aria-expanded',String(open))
}
$('burger').onclick=()=>showMenu(!$('navlinks').classList.contains('open'))
$('navlinks').onclick=()=>showMenu(false)
document.addEventListener('keydown',e=>{if(e.key==='Escape')showMenu(false)})
function switchHero(delta){
 slide=(slide+delta+hero.length)%hero.length
 const f=catalog.get(hero[slide])
 $('mainPhoto').src=file(f.id)
 $('mainPhoto').alt=f.title
 $('photoName').textContent=f.title
 $('current').textContent=String(slide+1).padStart(2,'0')
 document.querySelector('.counter i').style.setProperty('--progress',((slide+1)*20)+'%')
}
$('prevHero').onclick=()=>switchHero(-1)
$('nextHero').onclick=()=>switchHero(1)
$('detailPhoto').onclick=()=>view(hero[slide],hero)
function more(){
 const group=document.createDocumentFragment(),n=Math.min(count+12,visible.length)
 for(let idx=count;idx<n;idx++){
  const id=visible[idx],f=catalog.get(id),item=document.createElement('button')
  item.className='card'
  item.innerHTML='<span><img alt="" loading="lazy" width="560" height="350"></span><small></small><strong></strong>'
  item.querySelector('img').src=file(id,'nahledy')
  item.querySelector('small').textContent=zones[f.zone]+'   /   '+String(id).padStart(3,'0')
  item.querySelector('strong').textContent=f.title
  item.onclick=()=>view(id,visible)
  group.append(item)
 }
 const prev=count
 count=n
 $('photos').append(group)
 $('more').hidden=count>=visible.length
 $('found').textContent=visible.length?'Zobrazeno '+count+' z '+visible.length:'Nenašli jsme odpovídající snímek. Zkus jiné slovo nebo změň oblast.'
 if(prev&&prev<count)$('photos').children[prev].focus({preventScroll:true})
}
function filter(){
 const q=fold($('query').value).split(/\s+/)
 visible=order.filter(i=>{
   const f=catalog.get(i)
   const words=fold([f.title,f.caption,zones[f.zone],String(i).padStart(3,'0')].join(' '))
   return (zone==='all'||f.zone===zone)&&q.every(word=>words.includes(word))
 })
 for(const b of $('zones').children)b.setAttribute('aria-pressed',String(b.dataset.zone===zone))
 $('photos').replaceChildren()
 count=0;more()
}
for(const [id,title]of Object.entries(zones)){
 if(id!=='all'&&!fotografie.some(f=>f.zone===id))continue
 const b=document.createElement('button')
 b.textContent=title;b.dataset.zone=id
 b.onclick=()=>{zone=id;filter()}
 $('zones').append(b)
}
$('query').addEventListener('input',filter)
$('more').onclick=more
function details(delta){
 focus=(focus+browse.length+delta)%browse.length
 const f=catalog.get(browse[focus]),path=file(f.id)
 $('pictureTitle').textContent=f.title
 $('pictureText').textContent=f.caption
 $('picture').alt=f.title
 $('picture').src=path
 $('enter').href='prochazka.html#m'+f.go
 $('lens13').hidden=f.id<236
 $('lens13').href='prochazka.html?nadhled=1#m'+f.go
 $('whole').href=path
 $('numeral').textContent=zones[f.zone]+'  ·  '+(focus+1)+' / '+browse.length
 $('backward').disabled=$('forward').disabled=browse.length===1
}
function view(id,list){
 browse=list;focus=browse.indexOf(id);details(0)
 $('viewer').showModal()
}
$('backward').onclick=()=>details(-1)
$('forward').onclick=()=>details(1)
$('closePhoto').onclick=()=>$('viewer').close()
$('viewer').addEventListener('keydown',e=>{
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();details(e.key==='ArrowRight'?1:-1)}
})
$('picture').addEventListener('touchstart',e=>{pointer=e.changedTouches[0].clientX},{passive:true})
$('picture').addEventListener('touchend',e=>{const d=pointer-e.changedTouches[0].clientX;if(Math.abs(d)>52)details(Math.sign(d))},{passive:true})
const markers=[[963,970,224,'U Modrého stínu'],[1166,908,229,'Strážnice u řeky'],[719,590,4,'Lordův palác'],[553,994,86,'Univerzita magie'],[1005,427,7,'Velká tržnice'],[1251,728,210,'Elfská diaspora'],[93,669,166,'Sarindarská kolonie'],[1004,658,6,'Přístav'],[439,553,114,'Chrám Auriona'],[1228,862,21,'Východní čtvrť'],[710,831,71,'Malá tržnice'],[877,479,195,'Riodenův most']]
for(const [x,y,j,title]of markers){
 const pin=document.createElement('a')
 pin.href='prochazka.html#m'+j
 pin.className='pin';pin.setAttribute('aria-label',title)
 pin.style.left=x/17.6+'%';pin.style.top=y/12.6+'%'
 const label=document.createElement('span');label.textContent=title
 pin.append(label);$('map').append(pin)
}
filter()
if(location.protocol.startsWith('http'))fetch('model/index.json').then(r=>r.json()).then(data=>{
 for(const el of document.querySelectorAll('.downloadTotal'))el.textContent=Math.round(data.packed/1000000)+' MB'
}).catch(()=>{})


// Positions projected by the north-facing panorama camera, relative to the 3840 × 1440 frame.
const skyline=[["Montarova brána",12.14,28.51,185],["Montarův most",36.77,43.08,203],["Přístav",41.22,52.56,6],["Riodenova brána",52.03,86.17,179],["Sloní věž",55.94,53.42,3],["Univerzita",64.52,31.42,86],["Aurionův chrám",71.38,56.98,114],["Firunova brána",88.1,28.35,182]]
for(const [i,[name,x,y,go]] of skyline.entries()){
 const pin=document.createElement('a'),legend=document.createElement('a')
 pin.href=legend.href='prochazka.html?rok=845#m'+go
 pin.style.left=x+'%';pin.style.top=y+'%'
 pin.textContent=i+1;pin.title=name;pin.className='spot'
 pin.setAttribute('aria-label',(i+1)+' · '+name)
 const sym=document.createElement('b');sym.textContent=i+1
 legend.append(sym,document.createTextNode(name))
 const link=on=>{pin.classList.toggle('selected',on);legend.classList.toggle('selected',on)}
 for(const el of [legend,pin]){
  el.onpointerenter=el.onfocus=()=>link(true)
  el.onpointerleave=el.onblur=()=>link(false)
 }
 $('skyline').append(pin)
 document.querySelector('.places').append(legend)
}
$('largePan').onclick=document.querySelector('.bigView').onclick=()=>view(216,[216])
const mapImage=$('map').querySelector('img')
for(const flip of document.querySelectorAll('.years button'))flip.onclick=()=>{
 const late=flip.dataset.epoch==='852'
 for(const b of document.querySelectorAll('.years button'))b.setAttribute('aria-pressed',String(b===flip))
 const picture='model/'+(late?'plan':'845')+'.webp'
 mapImage.src=picture
 mapImage.alt=late?'Plán Albirea po roce 852 s elfskou diasporou a sarindarskou kolonií':'Albireo roku 845, před založením diaspory a kolonie'
 $('mapFull').href=picture
 $('mapAge').textContent=late?'Za západní zdí leží sarindarská kolonie. Na východě se mezi domy rozkládá elfská diaspora.':'V roce 845 ještě ve městě nejsou usazené obě komunity a za západní zdí zůstává volná krajina.'
 for(const el of document.querySelectorAll('#map a,#register a')){
  const go=el.hash.slice(2)
  el.hidden=!late&&(go==='166'||go==='210')
  el.href='prochazka.html'+(late?'':'?rok=845')+'#m'+go
 }
}

// Frames 232 and 233 deliberately share one camera and identical exposure.
const epoch=$('epoch')
epoch.oninput=()=>{
 const amount=Number(epoch.value)
 $('compare').style.setProperty('--wipe',amount+'%')
 epoch.setAttribute('aria-valuetext',amount===0?'Od roku 852':amount===100?'Rok 845':'Rok 845 tvoří '+amount+' % snímku')
 document.querySelector('.eraA').hidden=amount<14
 document.querySelector('.eraB').hidden=amount>86
}

function showIndex(){if(location.hash==='#domy')$('domy').open=true}
showIndex()
window.addEventListener('hashchange',showIndex)
