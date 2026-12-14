import express from 'express';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import multer from 'multer';
import sharp from 'sharp';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile,mkdir,unlink,access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {bookingSchema,settingsSchema,statuses,csvCell} from './validation.js';
import {hashPassword,verifyPassword,hashToken} from './security.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export async function createApp(db,options={}){
 const app=express(), production=process.env.NODE_ENV==='production';
 const origin=options.origin||process.env.APP_ORIGIN||'http://localhost:3000';
 if(production&&!origin.startsWith('https://'))throw Error('APP_ORIGIN must use HTTPS in production');
 const uploads=options.uploads||path.resolve(process.env.UPLOAD_DIR||path.join(root,'uploads'));
 await mkdir(uploads,{recursive:true});
 app.disable('x-powered-by');
 if(process.env.TRUST_PROXY==='1')app.set('trust proxy',1);
 app.use(helmet({contentSecurityPolicy:{directives:{'default-src':["'self'"],'script-src':["'self'"],'style-src':["'self'","'unsafe-inline'"],'img-src':["'self'",'data:','blob:'],'font-src':["'self'"],'connect-src':["'self'"],'form-action':["'self'"],'upgrade-insecure-requests':production?[]:null}},strictTransportSecurity:production?undefined:false}));
 app.use(express.json({limit:'1mb'}));
 app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.get('origin')!==origin)return res.status(403).json({error:'Open this website from its configured address and try again.'});next();});
 const loginLimit=rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many login attempts. Please wait 15 minutes.'}});
 const bookingLimit=rateLimit({windowMs:60*60*1000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many requests. Please contact us by phone.'}});
 const auth=async(req,res,next)=>{
  const token=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('badr_session='))?.slice(13);
  if(!token||!/^[a-f0-9]{64}$/.test(token))return res.status(401).json({error:'Please sign in.'});
  const [rows]=await db.execute('SELECT * FROM sessions WHERE token_hash = ? AND expires > ?',[hashToken(token),Date.now()]);
  if(!rows.length)return res.status(401).json({error:'Session expired. Please sign in.'});
  req.session=rows[0];
  if(!['GET','HEAD'].includes(req.method)&&req.get('x-csrf-token')!==req.session.csrf)return res.status(403).json({error:'Refresh the page and try again.'});
  next();
 };
 const cookieOptions={httpOnly:true,secure:production,sameSite:'strict',path:'/',maxAge:8*60*60*1000};
 app.get('/api/health',async(req,res)=>{await db.execute('SELECT 1');res.json({ok:true});});
 async function getSettings(){const [rows]=await db.execute('SELECT version, data FROM site_settings WHERE id = 1');if(!rows.length)throw Error('Run npm run setup first.');return {version:rows[0].version,settings:JSON.parse(rows[0].data)};}
 app.get('/api/site',async(req,res)=>res.json(await getSettings()));
 app.post('/api/bookings',bookingLimit,async(req,res)=>{
  const data=bookingSchema.parse(req.body);const id=randomUUID();
  try{await db.execute('INSERT INTO bookings (id,request_key,name,phone,pickup,delivery,vehicle,details) VALUES (?,?,?,?,?,?,?,?)',[id,data.requestKey,data.name,data.phone,data.pickup,data.delivery,data.vehicle,data.details]);}
  catch(err){if(err.code!=='ER_DUP_ENTRY')throw err;const [rows]=await db.execute('SELECT id FROM bookings WHERE request_key = ?',[data.requestKey]);return res.json({id:rows[0].id});}
  res.status(201).json({id});
 });
 app.post('/api/admin/login',loginLimit,async(req,res)=>{
  const {username,password}=req.body||{};
  if(typeof username!=='string'||typeof password!=='string'||username.length>100||password.length>200)return res.status(400).json({error:'Check username and password.'});
  const [rows]=await db.execute('SELECT * FROM admins WHERE username = ?',[username]);
  const dummy='00000000000000000000000000000000:'+ '00'.repeat(64);
  const valid=await verifyPassword(password,rows[0]?.password_hash||dummy);
  if(!rows.length||!valid)return res.status(401).json({error:'Incorrect username or password.'});
  await db.execute('DELETE FROM sessions WHERE expires < ?',[Date.now()]);
  const token=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex');
  await db.execute('INSERT INTO sessions (token_hash,admin_id,csrf,expires) VALUES (?,?,?,?)',[hashToken(token),rows[0].id,csrf,Date.now()+8*60*60*1000]);
  res.cookie('badr_session',token,cookieOptions).json({csrf});
 });
 app.use('/api/admin',auth);
 app.get('/api/admin/session',(req,res)=>res.json({csrf:req.session.csrf}));
 app.post('/api/admin/logout',async(req,res)=>{await db.execute('DELETE FROM sessions WHERE token_hash = ?',[req.session.token_hash]);res.clearCookie('badr_session',{path:'/'}).json({ok:true});});
 app.post('/api/admin/password',loginLimit,async(req,res)=>{
  const {currentPassword,newPassword}=req.body||{};
  if(typeof currentPassword!=='string'||currentPassword.length>200||typeof newPassword!=='string'||newPassword.length<12||newPassword.length>200)return res.status(400).json({error:'New password must have 12–200 characters.'});
  const [rows]=await db.execute('SELECT * FROM admins WHERE id = ?',[req.session.admin_id]);
  if(!await verifyPassword(currentPassword,rows[0].password_hash))return res.status(400).json({error:'Current password is incorrect.'});
  await db.execute('UPDATE admins SET password_hash = ? WHERE id = ?',[await hashPassword(newPassword),req.session.admin_id]);
  await db.execute('DELETE FROM sessions WHERE admin_id = ?',[req.session.admin_id]);
  res.clearCookie('badr_session',{path:'/'}).json({ok:true});
 });
 app.get('/api/admin/bookings',async(req,res)=>{
  const page=Math.max(1,Math.min(100000,Number.parseInt(req.query.page)||1));
  const status=statuses.includes(req.query.status)?req.query.status:'';
  const search=String(req.query.search||'').slice(0,100);
  const where=' WHERE (? = \'\' OR status = ?) AND (name LIKE ? OR phone LIKE ? OR id = ?)';
  const params=[status,status,'%'+search+'%','%'+search+'%',search];
  const [rows]=await db.execute('SELECT * FROM bookings'+where+' ORDER BY created_at DESC LIMIT 50 OFFSET '+((page-1)*50),params);
  const [counts]=await db.execute('SELECT COUNT(*) AS total FROM bookings'+where,params);
  res.json({rows,total:counts[0].total,page});
 });
 app.get('/api/admin/export',async(req,res)=>{
  // A bounded export avoids loading an unbounded database into RAM.
  const [rows]=await db.execute('SELECT * FROM bookings ORDER BY created_at DESC LIMIT 10000');
  const keys=['id','name','phone','pickup','delivery','vehicle','details','status','created_at'];
  res.type('text/csv').attachment('bookings-latest-10000.csv').send('\uFEFF'+keys.map(csvCell).join(',')+'\r\n'+rows.map(r=>keys.map(k=>csvCell(r[k])).join(',')).join('\r\n'));
 });
 app.patch('/api/admin/bookings/:id',async(req,res)=>{
  if(!statuses.includes(req.body.status))return res.status(400).json({error:'Invalid booking status.'});
  const [r]=await db.execute('UPDATE bookings SET status = ? WHERE id = ?',[req.body.status,req.params.id]);res.status(r.affectedRows?200:404).json({ok:!!r.affectedRows});
 });
 app.delete('/api/admin/bookings/:id',async(req,res)=>{const [r]=await db.execute('DELETE FROM bookings WHERE id = ?',[req.params.id]);res.status(r.affectedRows?200:404).json({ok:!!r.affectedRows});});
 app.put('/api/admin/site',async(req,res)=>{
  const settings=settingsSchema.parse(req.body.settings);
  const current=await getSettings();
  if(!Number.isInteger(req.body.version))return res.status(400).json({error:'Missing content version.'});
  if(JSON.stringify(Object.keys(settings.texts).sort())!==JSON.stringify(Object.keys(current.settings.texts).sort())||JSON.stringify(Object.keys(settings.images).sort())!==JSON.stringify(Object.keys(current.settings.images).sort()))return res.status(400).json({error:'Content fields are missing. Reload this page.'});
  const paths=[settings.hero,...Object.values(settings.images).map(x=>x.src),...settings.gallery.map(x=>x.src)];
  for(const src of new Set(paths)){try{await access(src.startsWith('uploads/')?path.join(uploads,src.slice(8)):path.join(root,'public',src));}catch{return res.status(400).json({error:'Selected photo no longer exists.'});}}
  const [r]=await db.execute('UPDATE site_settings SET data = ?, version = version + 1 WHERE id = 1 AND version = ?',[JSON.stringify(settings),req.body.version]);
  if(!r.affectedRows)return res.status(409).json({error:'Another tab saved changes. Reload before editing again.'});
  res.json({version:req.body.version+1,settings});
 });
 const upload=multer({storage:multer.memoryStorage(),limits:{files:1,fileSize:10*1024*1024}});
 app.post('/api/admin/uploads',upload.single('photo'),async(req,res)=>{
  if(!req.file)return res.status(400).json({error:'Choose a JPG, PNG or WebP photo.'});
  const filename=randomUUID()+'.jpg',destination=path.join(uploads,filename);
  try{const img=sharp(req.file.buffer,{limitInputPixels:25000000});const meta=await img.metadata();if(!['jpeg','png','webp'].includes(meta.format))throw Error('format');await img.rotate().resize({width:2000,height:2000,fit:'inside',withoutEnlargement:true}).jpeg({quality:85}).toFile(destination);}
  catch{await unlink(destination).catch(()=>{});return res.status(400).json({error:'Photo must be a valid JPG, PNG or WebP, under 10 MB and 25 megapixels.'});}
  res.status(201).json({src:'uploads/'+filename});
 });
 app.use('/uploads',express.static(uploads,{dotfiles:'deny',maxAge:'1d',setHeaders:res=>res.set('X-Content-Type-Options','nosniff')}));
 app.use('/admin',express.static(path.join(root,'admin'),{setHeaders:res=>res.set('Cache-Control','no-store')}));
 app.use(express.static(path.join(root,'public'),{setHeaders:res=>res.set('Cache-Control','no-cache')}));
 app.use('/api',(req,res)=>res.status(404).json({error:'Not found.'}));
 app.use((err,req,res,next)=>{if(err.name==='ZodError')return res.status(400).json({error:'Please check the fields and try again.'});if(err instanceof multer.MulterError)return res.status(400).json({error:'One photo at a time, maximum 10 MB.'});if(err.type==='entity.parse.failed'||err.type==='entity.too.large')return res.status(400).json({error:'Invalid or oversized request.'});console.error('Request failed:',err.code||err.name);res.status(500).json({error:'Could not save right now. Please try again or call us.'});});
 return app;
}
