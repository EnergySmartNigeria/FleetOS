const { DataSource } = require('typeorm');
const dotenv = require('dotenv');
dotenv.config();
const myDataSource = new DataSource({
    type: "postgres",
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
});

myDataSource.initialize().then(async () => {
    const res = await myDataSource.query(`
        SELECT "id", "transactionDate", "createdAt" 
        FROM transactions 
        WHERE extract(month from "createdAt") = 7
          AND extract(day from "createdAt") <= 15
        ORDER BY "createdAt" DESC 
        LIMIT 10
    `);
    console.log(res);
    process.exit(0);
}).catch(err => {
    console.error(err);
    process.exit(1);
});
