const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('#primary-nav');
function closeNavigation(){nav?.classList.remove('open');toggle?.setAttribute('aria-expanded','false');}
toggle?.addEventListener('click',()=>{const open=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeNavigation();document.querySelectorAll('.nav details[open]').forEach(el=>el.open=false);}});
document.addEventListener('click',event=>{if(!event.target.closest('.site-header')){closeNavigation();document.querySelectorAll('.nav details[open]').forEach(el=>el.open=false);}});
nav?.addEventListener('click',event=>{if(event.target.closest('a'))closeNavigation();});
window.matchMedia('(min-width:951px)').addEventListener('change',event=>{if(event.matches)closeNavigation();});
