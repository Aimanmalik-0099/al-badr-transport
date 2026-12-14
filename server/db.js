import 'dotenv/config';
import mysql from 'mysql2/promise';
import {readFileSync} from 'node:fs';
export function connectDb(){
 return mysql.createPool({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME||'al_badr',charset:'utf8mb4',timezone:'Z',connectionLimit:5,
 ssl:process.env.DB_SSL==='true'?{rejectUnauthorized:true,...(process.env.DB_SSL_CA?{ca:readFileSync(process.env.DB_SSL_CA,'utf8')}:{})}:undefined});
}
export async function migrate(db){
 const statements=[
 `CREATE TABLE IF NOT EXISTS admins (id INT PRIMARY KEY AUTO_INCREMENT, username VARCHAR(100) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL)`,
 `CREATE TABLE IF NOT EXISTS sessions (token_hash CHAR(64) PRIMARY KEY, admin_id INT NOT NULL, csrf CHAR(64) NOT NULL, expires BIGINT NOT NULL, FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE)`,
 `CREATE TABLE IF NOT EXISTS site_settings (id INT PRIMARY KEY, version INT NOT NULL, data LONGTEXT NOT NULL)`,
 `CREATE TABLE IF NOT EXISTS bookings (id CHAR(36) PRIMARY KEY, request_key CHAR(36) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL, phone VARCHAR(25) NOT NULL, pickup VARCHAR(100) NOT NULL, delivery VARCHAR(100) NOT NULL, vehicle VARCHAR(100) NOT NULL, details TEXT NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'new', created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX (created_at))`
 ];
 for(const sql of statements) await db.execute(sql);
}
