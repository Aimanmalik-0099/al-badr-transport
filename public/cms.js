let cms;
window.applyCmsText=()=>{
 if(!cms)return;
 document.querySelectorAll('[data-cms-text]').forEach(el=>{const t=cms.texts[el.dataset.cmsText];if(t){el.dataset.ar=t.ar;el.dataset.en=t.en;}});
};
window.applyCmsDetails=()=>{
 if(!cms)return;
 document.querySelectorAll('[data-cms-phone]').forEach(el=>{const n=cms[el.dataset.cmsPhone];el.href='tel:+'+n;if(el.dataset.cmsPhoneLabel)el.textContent='+'+n;});
 document.querySelectorAll('[data-cms-wa]').forEach(el=>{const u=new URL(el.href);u.pathname='/'+cms[el.dataset.cmsWa];el.href=u.href;});
 document.querySelectorAll('[data-cms-image]').forEach(el=>{const img=cms.images[el.dataset.cmsImage];if(img){el.src=img.src;el.alt=img.alt;if(el.parentElement.tagName==='A'&&/\.(jpg|jpeg|webp|png)$/.test(el.parentElement.getAttribute('href')))el.parentElement.href=img.src;}});
 document.documentElement.style.setProperty('--cms-hero',`url("${cms.hero}")`);
 const grid=document.getElementById('managed-gallery');
 if(grid){grid.replaceChildren();for(const item of cms.gallery){const fig=document.createElement('figure'),link=document.createElement('a'),img=document.createElement('img'),caption=document.createElement('figcaption'),phone=document.createElement('a');link.href=item.src;link.target='_blank';link.rel='noopener';img.src=item.src;img.alt=item[language];img.loading='lazy';link.append(img);caption.textContent=item[language];phone.href='tel:+'+cms.whatsapp;phone.textContent='+'+cms.whatsapp;phone.dir='ltr';phone.className='photo-contact';fig.append(link,phone,caption);grid.append(fig);}}
};
fetch('/api/site').then(r=>{if(!r.ok)throw Error();return r.json();}).then(({settings})=>{cms=settings;Object.assign(business,{nameAr:cms.nameAr,nameEn:cms.nameEn,whatsapp:cms.whatsapp});translate();}).catch(()=>{});
if(form){
 let requestKey=crypto.randomUUID();
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!form.reportValidity())return;
  const button=form.querySelector('[type=submit]'),status=document.getElementById('form-status');
  button.disabled=true;status.textContent=language==='ar'?'جارٍ إرسال الطلب…':'Sending your request…';
  try{const body=Object.fromEntries(new FormData(form));body.requestKey=requestKey;
   const response=await fetch('/api/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const result=await response.json();if(!response.ok)throw Error(result.error);
   status.textContent=(language==='ar'?'تم استلام طلبك. سنتواصل معك لتأكيد التفاصيل. رقم الطلب: ':'Request received. We will contact you to confirm details. Reference: ')+result.id;
   form.reset();requestKey=crypto.randomUUID();
  }catch{status.textContent=language==='ar'?'تعذر تأكيد استلام الطلب. حاول مرة أخرى أو اتصل بنا.':'We could not confirm your request. Try again or call us.';}
  finally{button.disabled=false;}
 });
}
