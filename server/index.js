import 'dotenv/config';
import {connectDb} from './db.js';
import {createApp} from './app.js';
const db=connectDb();
await db.execute('SELECT 1');
const app=await createApp(db);
const server=app.listen(Number(process.env.PORT||3000),()=>console.log('Al Badr ready at '+(process.env.APP_ORIGIN||'http://localhost:3000')));
for(const event of ['SIGTERM','SIGINT'])process.on(event,()=>server.close(async()=>{await db.end();process.exit(0);}));
