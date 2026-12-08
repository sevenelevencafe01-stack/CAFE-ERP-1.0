const scenes=[...document.querySelectorAll('.hero-scenes picture')];
const dots=[...document.querySelectorAll('.slide-dot')];
const pause=document.querySelector('.pause');
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
let current=0,timer=null,paused=reduced.matches;
function show(index){current=index;scenes.forEach((scene,i)=>scene.classList.toggle('active',i===index));dots.forEach((dot,i)=>{dot.classList.toggle('active',i===index);dot.setAttribute('aria-pressed',String(i===index));});}
function start(){clearInterval(timer);timer=null;if(!paused&&!document.hidden&&scenes.length>1)timer=setInterval(()=>show((current+1)%scenes.length),2000);if(pause){pause.textContent=paused?'Play slideshow':'Pause slideshow';pause.setAttribute('aria-pressed',String(paused));}}
dots.forEach((dot,i)=>dot.addEventListener('click',()=>{show(i);start();}));
pause?.addEventListener('click',()=>{paused=!paused;start();});
reduced.addEventListener('change',event=>{paused=event.matches;start();});
document.addEventListener('visibilitychange',start);
start();
