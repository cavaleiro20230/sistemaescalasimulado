const mysql = require('mysql2/promise');
const fs = require('fs');

async function test() {
  const connection = await mysql.createConnection({
    host: '127.0.0.1',
    user: 'root',
    password: '',
    multipleStatements: true
  });
  
  await connection.query("DROP DATABASE IF EXISTS test_db_script; CREATE DATABASE test_db_script;");
  await connection.query("USE test_db_script;");
  
  const script = fs.readFileSync('backend/database.sql', 'utf8');
  try {
    await connection.query(script);
    console.log("Script executed successfully!");
    
    const [rows] = await connection.query("SELECT * FROM users;");
    console.log("Users:", rows);
  } catch (e) {
    console.error("Error executing script:", e.message);
  }
  
  await connection.end();
}
test();
