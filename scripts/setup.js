import 'dotenv/config';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {readFile} from 'node:fs/promises';
import {connectDb,migrate} from '../server/db.js';
import {hashPassword} from '../server/security.js';
const db=connectDb();
try{
 await migrate(db);
 const defaults=await readFile(new URL('../server/defaults.json',import.meta.url),'utf8');
 await db.execute('INSERT IGNORE INTO site_settings (id,version,data) VALUES (1,1,?)',[defaults]);
 const [rows]=await db.execute('SELECT id FROM admins LIMIT 1');
 if(rows.length&&!process.argv.includes('--reset')){console.log('Database ready. Existing admin and content preserved. Use npm run admin:reset to reset credentials.');}
 else{
  const rl=createInterface({input:process.stdin,output:process.stdout});
  const username=(await rl.question('Admin username: ')).trim();rl.close();
  if(!username||username.length>100)throw Error('Username must have 1–100 characters.');
  if(!process.stdin.isTTY)throw Error('Run setup in an interactive terminal to enter a hidden password.');
  process.stdout.write('Admin password (12+ characters, hidden): ');
  const hidden=new Writable({write(chunk,encoding,callback){callback();}});
  const secret=createInterface({input:process.stdin,output:hidden,terminal:true});
  const password=await secret.question('');secret.close();process.stdout.write('\n');
  if(password.length<12||password.length>200)throw Error('Password must have 12–200 characters.');
  const hash=await hashPassword(password);
  if(rows.length){await db.execute('UPDATE admins SET username = ?, password_hash = ? WHERE id = ?',[username,hash,rows[0].id]);await db.execute('DELETE FROM sessions WHERE admin_id = ?',[rows[0].id]);}
  else await db.execute('INSERT INTO admins (username,password_hash) VALUES (?,?)',[username,hash]);
  console.log('Setup complete. Run npm start and open /admin/ to sign in.');
 }
}finally{await db.end();}
