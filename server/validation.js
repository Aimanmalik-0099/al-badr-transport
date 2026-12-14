import {z} from 'zod';
import sanitize from 'sanitize-html';
const short=z.string().trim().min(1).max(100);
export const bookingSchema=z.object({requestKey:z.uuid(),name:short,phone:z.string().trim().regex(/^\+?[0-9 ()-]{7,25}$/),pickup:short,delivery:short,vehicle:short,details:z.string().trim().max(1500).default('')});
const media=z.string().regex(/^(assets\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)|uploads\/[a-f0-9-]+\.jpg)$/);
const content=z.string().max(6000).transform(s=>sanitize(s,{allowedTags:['br','strong','em','b'],allowedAttributes:{}}));
export const settingsSchema=z.object({nameAr:short,nameEn:short,call:z.string().regex(/^9665\d{8}$/),whatsapp:z.string().regex(/^9665\d{8}$/),hero:media,
 texts:z.record(z.string().regex(/^[a-z0-9-]+:text:\d+$/),z.object({ar:content,en:content,page:short})),
 images:z.record(z.string().regex(/^[a-z0-9-]+:image:\d+$/),z.object({src:media,alt:z.string().max(250),page:short})),
 gallery:z.array(z.object({id:z.string().max(100),src:media,ar:z.string().max(250),en:z.string().max(250)})).max(100)});
export const statuses=['new','contacted','confirmed','completed','cancelled'];
export function csvCell(value){let s=String(value??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
