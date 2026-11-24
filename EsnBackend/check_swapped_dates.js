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
        SELECT "transactionDate", metadata->'onafriqData'->>'transactionDate' as raw_date, "createdAt"
        FROM transactions 
        WHERE "createdAt" >= '2026-07-01' AND "createdAt" < '2026-08-01'
        AND ("transactionDate" < '2026-07-01' OR "transactionDate" >= '2026-08-01')
        LIMIT 20
    `);
    console.log("Transactions created in July but transactionDate is outside July:");
    console.log(res);
    process.exit(0);
}).catch(err => {
    console.error(err);
    process.exit(1);
});
