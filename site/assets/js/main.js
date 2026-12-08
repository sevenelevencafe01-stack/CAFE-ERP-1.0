const permanentMenu='https://www.sevenelevencafe.com/menu/';
const status=document.querySelector('#share-status');
async function copyMenu(){try{await navigator.clipboard.writeText(permanentMenu);if(status)status.textContent='Menu link copied.';}catch{if(status)status.textContent='Copy this link: '+permanentMenu;}}
document.querySelectorAll('[data-copy-menu]').forEach(button=>button.addEventListener('click',copyMenu));
document.querySelectorAll('[data-share-menu]').forEach(button=>button.addEventListener('click',async()=>{if(navigator.share){try{await navigator.share({title:'7/11 Café & Chinese · Digital Menu',url:permanentMenu});}catch(error){if(error.name!=='AbortError')copyMenu();}}else copyMenu();}));
document.querySelector('[data-back-top]')?.addEventListener('click',()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'}));
document.querySelector('#enquiry-form')?.addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;if(!form.reportValidity())return;const name=form.elements.namedItem('name').value.trim();const message=form.elements.namedItem('message').value.trim();const text=`Hello Seven Eleven Café & Chinese,\nMy name is ${name}.\n${message}`;window.location.href='https://wa.me/919322783432?text='+encodeURIComponent(text);});
