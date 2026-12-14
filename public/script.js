const business = window.BUSINESS;
let language = 'ar';
try { language = localStorage.getItem('badr-language-v2') || 'ar'; } catch (_) {}
if (!['en','ar'].includes(language)) language = 'ar';
function translate() {
 document.documentElement.lang = language;
 document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
 window.applyCmsText?.();
 document.querySelectorAll('[data-en]').forEach(el => { el.innerHTML = el.dataset[language]; });
 document.querySelectorAll('[data-brand]').forEach(el => { el.textContent = language === 'ar' ? business.nameAr : business.nameEn; });
 document.getElementById('language-toggle').textContent = language === 'ar' ? 'English' : '\u0627\u0644\u0639\u0631\u0628\u064a\u0629';
 document.getElementById('language-toggle').lang = language === 'ar' ? 'en' : 'ar';
 const routeTitle = document.documentElement.getAttribute('data-title-' + language);
 document.title = (routeTitle || (language === 'ar' ? '\u0646\u0642\u0644 \u0627\u0644\u0633\u064a\u0627\u0631\u0627\u062a' : 'Vehicle Transport')) + ' | ' + (language === 'ar' ? business.nameAr : business.nameEn);
 document.querySelectorAll('[data-route-wa]').forEach(el => {
   el.href = 'https://wa.me/' + business.whatsapp + '?text=' + encodeURIComponent(el.getAttribute('data-message-' + language));
 });
 window.applyCmsDetails?.();
}
document.getElementById('language-toggle').addEventListener('click', () => { language = language === 'en' ? 'ar' : 'en'; try { localStorage.setItem('badr-language-v2', language); } catch (_) {} translate(); });
document.getElementById('menu-toggle').addEventListener('click', e => { const open = e.currentTarget.getAttribute('aria-expanded') !== 'true'; e.currentTarget.setAttribute('aria-expanded', String(open)); document.getElementById('navigation').classList.toggle('open', open); });
function whatsapp(message) {
 if (!/^[1-9]\d{7,14}$/.test(business.whatsapp)) {
 const text = language === 'ar' ? '\u0644\u0645 \u064a\u062a\u0645 \u0625\u0639\u062f\u0627\u062f \u0631\u0642\u0645 \u0627\u0644\u062a\u0648\u0627\u0635\u0644 \u0628\u0639\u062f. \u064a\u0631\u062c\u0649 \u0625\u0636\u0627\u0641\u0629 \u0631\u0642\u0645 \u0627\u0644\u0634\u0631\u0643\u0629 \u0641\u064a config.js.' : 'Contact number is not configured yet. Add the business number in config.js.';
 const status = document.getElementById('form-status'); if (status) status.textContent = text; else alert(text); return;
 }
 window.open('https://wa.me/' + business.whatsapp + '?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
}
document.querySelectorAll('[data-contact]').forEach(el => el.addEventListener('click', () => whatsapp(language === 'ar' ? '\u0623\u0631\u063a\u0628 \u0641\u064a \u0627\u0644\u0627\u0633\u062a\u0641\u0633\u0627\u0631 \u0639\u0646 \u0646\u0642\u0644 \u0633\u064a\u0627\u0631\u0629.' : 'Hello, I would like to enquire about vehicle transport.')));
const form = document.getElementById('quote-form');
if (form) {
 const route = new URLSearchParams(location.search).get('route'); if(route) { const parts = route.split(' to '); if(parts.length===2) {form.elements.pickup.value=parts[0];form.elements.delivery.value=parts[1];} }

}
const year = document.getElementById('year'); if (year) year.textContent = new Date().getFullYear(); translate();
