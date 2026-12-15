const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const wave = $('#wave');
const colors = ['#b2f378','#a6e7da','#ab9bff'];
const count = 63;
function draw(){
  const narrow = wave.clientWidth < 700;
  const width = narrow ? 650 : 1200;
  wave.setAttribute('viewBox','0 0 '+width+' 350');
  wave.innerHTML = Array.from({length:count},(_,i)=>{
    const f=i/(count-1);
    const color=gsap.utils.interpolate(colors,f);
    const x=130+f*(width-260);
    return '<g transform="translate('+x+' 175)"><ellipse rx="58" ry="112" fill="#191d24" fill-opacity=".25" stroke="'+color+'" stroke-width="3"/></g>';
  }).join('');
}
const time=$('#time'), play=$('#play');
let timeline;
function update(){
  const t=timeline.time();
  time.value=Math.round(t*100);
  $('#clock').textContent=t.toFixed(2)+'s';
}
function state(playing){
  play.setAttribute('aria-label',playing?'Pause animation':'Play animation');
  play.querySelector('path').setAttribute('d',playing?'M6 5h4v14H6zM15 5h4v14h-4z':'M7 4v16l13-8Z');
}
function init(){
  const t=timeline?.time()??1.5;
  timeline?.kill();
  draw();
  timeline=gsap.timeline({paused:true,onUpdate:update,onComplete:()=>state(false)});
  const rings=all('#wave ellipse');
  gsap.set(rings,{transformOrigin:'50% 50%',rotation:i=>i*2.8,y:i=>42*Math.sin(i*.12)});
  timeline.to(rings,{rotation:i=>i*4+135,y:i=>55*Math.sin(i*.16+2),duration:1.1,stagger:{amount:.4},ease:'power2.inOut'})
    .to(rings,{rotation:i=>i*2.8+360,y:i=>42*Math.sin(i*.12),duration:1.1,stagger:{amount:.4},ease:'power2.inOut'});
  timeline.time(t);
  state(false);
}
init();
function start(){timeline.restart();state(true)}
if(!reduced.matches)start();
window.addEventListener('resize',()=>{if((wave.clientWidth<700)!==(wave.viewBox.baseVal.width===650)&&!wave.closest('[hidden]'))init()});
time.oninput=()=>{timeline.pause().time(time.value/100);state(false)};
play.onclick=()=>{
  if(timeline.isActive()){timeline.pause();state(false)}
  else if(timeline.progress()===1)start();
  else {timeline.play();state(true)}
};
$('#replay').onclick=start;
const captions=[
  ['Drag the playhead','Scrub a GSAP timeline to see how stagger changes the motion of each shape.'],
  ['Open the collection','Try a sample dropdown. Menu Builder generates separate animations for desktop and mobile.'],
  ['Swipe the slides','Set the number of visible cards per breakpoint. Leave part of the next card in view to invite a swipe.'],
  ['Select a pin','Explore a sample image. Choose where each pin comes into focus and add your own captions in Bricks.']
];
const tabs=all('.tabs button');
function select(index){
  timeline.pause();state(false);
  tabs.forEach((button,i)=>button.setAttribute('aria-pressed',i===index));
  all('.demo').forEach((demo,i)=>demo.hidden=i!==index);
  $('#caption strong').textContent=captions[index][0];
  $('#caption span').textContent=captions[index][1];
  if(index===0)init();
  if(index===2)syncArrows();
}
tabs.forEach((button,i)=>button.onclick=()=>select(i));
function illustration(i){
  const color=colors[i%3];
  const shape=[
    '<ellipse rx="29" ry="83"/>',
    '<rect x="-60" y="-60" width="120" height="120" rx="7"/>',
    '<ellipse cx="37" rx="44" ry="22"/>',
    '<rect x="-75" y="-22" width="150" height="44" rx="22"/>',
    '<ellipse cx="20" rx="58" ry="69"/>'
  ][i];
  return '<svg class="art" viewBox="-100 -100 200 200" aria-hidden="true" fill="none" stroke="'+color+'" stroke-width="2">'+Array.from({length:18},(_,j)=>'<g transform="rotate('+j*(i<2?10:20)+')">'+shape+'</g>').join('')+'</svg>';
}
const track=$('#track');
track.innerHTML=['Orbit','Fold','Bloom','Spin','Ripple'].map((label,i)=>'<div class="slide">'+illustration(i)+label+'</div>').join('');
const [prev,next]=all('.arrows button');
function syncArrows(){
  prev.disabled=track.scrollLeft<=1;
  next.disabled=track.scrollWidth-track.scrollLeft-track.clientWidth<=1;
}
track.onscroll=syncArrows;
new ResizeObserver(syncArrows).observe(track);
[prev,next].forEach((button,i)=>button.onclick=()=>track.scrollBy({left:(i?1:-1)*($('.slide').offsetWidth+16),behavior:reduced.matches?'instant':'smooth'}));
const collection=$('#collection');
$('#opener').onclick=()=>{
  collection.hidden=!collection.hidden;
  $('#opener').setAttribute('aria-expanded',!collection.hidden);
  if(!collection.hidden&&!reduced.matches)gsap.fromTo(collection.children,{opacity:0,y:-14},{opacity:1,y:0,duration:.45,ease:'expo.out',stagger:.05,overwrite:true});
};
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!collection.hidden&&!$('#menu').hidden){$('#opener').click();$('#opener').focus()}
});
all('[data-art]').forEach((button,i)=>{
  button.insertAdjacentHTML('afterbegin',illustration(i));
  button.onclick=()=>{select(2);track.scrollLeft=i*($('.slide').offsetWidth+16);tabs[2].focus()};
});
const pins=all('#map button');
pins.forEach((pin,i)=>{
  $('#map').insertAdjacentHTML('beforeend',illustration(i));
  pin.style.left='calc('+(i+.5)*100/3+'% - 22px)';
  pin.onclick=()=>{
    pins.forEach((b,n)=>b.setAttribute('aria-pressed',i===n));
    $('#note').textContent=['Orbit · layered ellipses','Fold · rotating squares','Bloom · radial petals'][i];
    gsap.to('#map .art',{scale:n=>i===n?1.24:.8,opacity:n=>i===n?1:.5,duration:reduced.matches?0:.5,overwrite:true});
  };
});
pins[0].click();
