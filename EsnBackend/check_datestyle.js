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
    const res = await myDataSource.query(`SHOW DateStyle`);
    console.log("DateStyle:", res);
    
    // Also see what transactionDate::text produces!
    const textRes = await myDataSource.query(`
        SELECT "transactionDate", "transactionDate"::text as text_date 
        FROM transactions 
        WHERE "transactionDate" IS NOT NULL
        LIMIT 5
    `);
    console.log("text formats:", textRes);
    process.exit(0);
}).catch(err => {
    console.error(err);
    process.exit(1);
});
