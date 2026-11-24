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
    const startDate = "2026-07-01";
    const endDate = "2026-08-01";
    const userId = "c1c1f7a0-07ea-46b5-9039-38b1d9ed3015"; // let's just count without userId first

    const res = await myDataSource.query(`
        SELECT COUNT(*)::int AS count 
        FROM transactions 
        WHERE COALESCE("transactionDate", "createdAt"::date) >= $1 
          AND COALESCE("transactionDate", "createdAt"::date) < $2
    `, [startDate, endDate]);
    console.log("Total for July:", res);
    
    const res1stHalf = await myDataSource.query(`
        SELECT COUNT(*)::int AS count 
        FROM transactions 
        WHERE COALESCE("transactionDate", "createdAt"::date) >= $1 
          AND COALESCE("transactionDate", "createdAt"::date) <= $2
    `, ["2026-07-01", "2026-07-15"]);
    console.log("Total for July 1-15:", res1stHalf);
    process.exit(0);
}).catch(err => {
    console.error(err);
    process.exit(1);
});
