import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {createApp} from '../server/app.js';
import {hashPassword,verifyPassword} from '../server/security.js';
import {bookingSchema,settingsSchema,csvCell} from '../server/validation.js';
const origin='http://localhost:3000';
// In-memory SQL boundary double. Real MySQL deployment still requires an integration check.
async function fixture(){
 const settings=JSON.parse(await readFile(new URL('../server/defaults.json',import.meta.url)));
 const admin={id:1,username:'owner',password_hash:await hashPassword('test-password-long-enough')};
 const sessions=new Map(),bookings=new Map();let version=1,data=JSON.stringify(settings);
 const db={async execute(sql,args=[]){
  if(sql==='SELECT 1')return [[{ok:1}]];
  if(sql.startsWith('SELECT * FROM admins'))return [[...(args[0]===admin.username||args[0]===admin.id?[admin]:[])]];
  if(sql.startsWith('SELECT * FROM sessions'))return [[...sessions.values()].filter(s=>s.token_hash===args[0]&&s.expires>args[1])];
  if(sql.startsWith('INSERT INTO sessions')){sessions.set(args[0],{token_hash:args[0],admin_id:args[1],csrf:args[2],expires:args[3]});return [{}];}
  if(sql.startsWith('DELETE FROM sessions')){for(const [k,s]of sessions)if(sql.includes('expires')?s.expires<args[0]:sql.includes('admin_id')?s.admin_id===args[0]:k===args[0])sessions.delete(k);return [{}];}
  if(sql.startsWith('SELECT version'))return [[{version,data}]];
  if(sql.startsWith('UPDATE site_settings')){if(args[1]!==version)return [{affectedRows:0}];data=args[0];version++;return [{affectedRows:1}];}
  if(sql.startsWith('INSERT INTO bookings')){if(bookings.has(args[1]))throw Object.assign(Error(),{code:'ER_DUP_ENTRY'});bookings.set(args[1],{id:args[0],name:args[2],phone:args[3],pickup:args[4],delivery:args[5],vehicle:args[6],details:args[7],status:'new',created_at:new Date()});return [{}];}
  if(sql.startsWith('SELECT id FROM bookings'))return [[bookings.get(args[0])]];
  if(sql.startsWith('SELECT COUNT'))return [[{total:bookings.size}]];
  if(sql.startsWith('SELECT * FROM bookings'))return [[...bookings.values()]];
  if(sql.startsWith('UPDATE bookings')){const row=[...bookings.values()].find(r=>r.id===args[1]);if(row)row.status=args[0];return [{affectedRows:row?1:0}];}
  if(sql.startsWith('DELETE FROM bookings')){for(const[k,r]of bookings)if(r.id===args[0]){bookings.delete(k);return [{affectedRows:1}];}return [{affectedRows:0}];}
  if(sql.startsWith('UPDATE admins')){admin.password_hash=args[0];return [{}];}
  throw Error('Unexpected SQL in test: '+sql);
 }};
 const uploads=await mkdtemp(path.join(os.tmpdir(),'badr-test-'));
 const app=await createApp(db,{origin,uploads});
 return {app,uploads,bookings,cleanup:()=>rm(uploads,{recursive:true,force:true})};
}
async function login(app){const agent=request.agent(app);const r=await agent.post('/api/admin/login').set('Origin',origin).send({username:'owner',password:'test-password-long-enough'}).expect(200);return {agent,csrf:r.body.csrf,cookie:r.headers['set-cookie'][0]};}
test('passwords are salted and invalid credentials fail',async()=>{const a=await hashPassword('long enough password'),b=await hashPassword('long enough password');assert.notEqual(a,b);assert.equal(await verifyPassword('long enough password',a),true);assert.equal(await verifyPassword('incorrect',a),false);});
test('booking validation, sanitization and CSV formula safety',()=>{assert.throws(()=>bookingSchema.parse({}));assert.equal(csvCell('=SUM(1,2)'), '"\'=SUM(1,2)"');assert.equal(csvCell('normal'),'"normal"');});
test('unauthenticated access, cross-origin requests and CSRF are rejected',async()=>{const f=await fixture();try{await request(f.app).get('/api/admin/bookings').expect(401);await request(f.app).post('/api/admin/login').set('Origin','https://evil.example').send({}).expect(403);const {agent,csrf,cookie}=await login(f.app);assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);await agent.get('/api/admin/session').expect(200);await agent.post('/api/admin/logout').set('Origin',origin).expect(403);await agent.post('/api/admin/logout').set('Origin',origin).set('X-CSRF-Token',csrf).expect(200);await agent.get('/api/admin/bookings').expect(401);}finally{await f.cleanup();}});
test('booking creation is idempotent, admin can update and delete',async()=>{const f=await fixture();try{const payload={requestKey:crypto.randomUUID(),name:'مريم',phone:'+966539330427',pickup:'جدة',delivery:'الرياض',vehicle:'SUV',details:'Please call'};await request(f.app).post('/api/bookings').set('Origin',origin).send({...payload,phone:'invalid'}).expect(400);const a=await request(f.app).post('/api/bookings').set('Origin',origin).send(payload).expect(201);const b=await request(f.app).post('/api/bookings').set('Origin',origin).send(payload).expect(200);assert.equal(a.body.id,b.body.id);assert.equal(f.bookings.size,1);const {agent,csrf}=await login(f.app);const rows=await agent.get('/api/admin/bookings').expect(200);assert.equal(rows.body.rows[0].name,'مريم');await agent.patch('/api/admin/bookings/'+a.body.id).set('Origin',origin).set('X-CSRF-Token',csrf).send({status:'invented'}).expect(400);await agent.patch('/api/admin/bookings/'+a.body.id).set('Origin',origin).set('X-CSRF-Token',csrf).send({status:'confirmed'}).expect(200);assert.equal([...f.bookings.values()][0].status,'confirmed');await agent.delete('/api/admin/bookings/'+a.body.id).set('Origin',origin).set('X-CSRF-Token',csrf).expect(200);assert.equal(f.bookings.size,0);}finally{await f.cleanup();}});
test('content persists at boundary, blocks traversal/XSS, prevents lost updates',async()=>{const f=await fixture();try{const {agent,csrf}=await login(f.app);const initial=(await agent.get('/api/site')).body;const key=Object.keys(initial.settings.texts)[0];initial.settings.texts[key].ar='<script>alert(1)</script><b>مرحبا</b>';const saved=await agent.put('/api/admin/site').set('Origin',origin).set('X-CSRF-Token',csrf).send(initial).expect(200);assert.equal(saved.body.settings.texts[key].ar,'<b>مرحبا</b>');await agent.put('/api/admin/site').set('Origin',origin).set('X-CSRF-Token',csrf).send(initial).expect(409);const current=(await agent.get('/api/site')).body;current.settings.hero='../../.env';await agent.put('/api/admin/site').set('Origin',origin).set('X-CSRF-Token',csrf).send(current).expect(400);await request(f.app).get('/.env').expect(404);await request(f.app).get('/server/defaults.json').expect(404);}finally{await f.cleanup();}});
test('photo uploads require auth and valid image; password change revokes sessions',async()=>{const f=await fixture();try{const bytes=await sharp({create:{width:10,height:10,channels:3,background:'#123c2e'}}).png().toBuffer();await request(f.app).post('/api/admin/uploads').set('Origin',origin).attach('photo',bytes,'photo.png').expect(401);const {agent,csrf}=await login(f.app);await agent.post('/api/admin/uploads').set('Origin',origin).set('X-CSRF-Token',csrf).attach('photo',Buffer.from('<script>hi</script>'),'bad.jpg').expect(400);const up=await agent.post('/api/admin/uploads').set('Origin',origin).set('X-CSRF-Token',csrf).attach('photo',bytes,'photo.png').expect(201);assert.match(up.body.src,/^uploads\/[a-f0-9-]+\.jpg$/);await agent.get('/'+up.body.src).expect('Content-Type',/jpeg/).expect(200);await agent.post('/api/admin/password').set('Origin',origin).set('X-CSRF-Token',csrf).send({currentPassword:'wrong',newPassword:'new-password-long-enough'}).expect(400);await agent.post('/api/admin/password').set('Origin',origin).set('X-CSRF-Token',csrf).send({currentPassword:'test-password-long-enough',newPassword:'new-password-long-enough'}).expect(200);await agent.get('/api/admin/session').expect(401);}finally{await f.cleanup();}});
