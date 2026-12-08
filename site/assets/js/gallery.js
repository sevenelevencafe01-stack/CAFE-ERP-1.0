const dialog=document.querySelector('#image-lightbox');
const fullImage=dialog?.querySelector('img');
const caption=dialog?.querySelector('#lightbox-caption');
let currentImage=0,opener=null,visibleImages=[];
function displayImage(index){if(!visibleImages.length)return;currentImage=(index+visibleImages.length)%visibleImages.length;const el=visibleImages[currentImage];fullImage.src=el.dataset.full||el.querySelector('img').src;fullImage.alt=el.dataset.caption||el.querySelector('img').alt;caption.textContent=fullImage.alt+' · '+(currentImage+1)+' / '+visibleImages.length;}
document.querySelectorAll('[data-lightbox]').forEach(button=>button.addEventListener('click',()=>{opener=button;visibleImages=[...document.querySelectorAll('[data-lightbox]')].filter(el=>!el.hidden);displayImage(visibleImages.indexOf(button));dialog.showModal();}));
dialog?.querySelector('[data-close]')?.addEventListener('click',()=>dialog.close());
dialog?.querySelector('[data-prev]')?.addEventListener('click',()=>displayImage(currentImage-1));
dialog?.querySelector('[data-next]')?.addEventListener('click',()=>displayImage(currentImage+1));
dialog?.addEventListener('close',()=>opener?.focus());
dialog?.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
dialog?.addEventListener('keydown',event=>{if(event.key==='ArrowRight'){event.preventDefault();displayImage(currentImage+1);}if(event.key==='ArrowLeft'){event.preventDefault();displayImage(currentImage-1);}});
document.querySelectorAll('[data-gallery-filter]').forEach(button=>button.addEventListener('click',()=>{const group=button.dataset.galleryFilter;document.querySelectorAll('[data-gallery-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el===button)));document.querySelectorAll('[data-gallery-group]').forEach(el=>{el.hidden=group!=='all'&&el.dataset.galleryGroup!==group;});}));
