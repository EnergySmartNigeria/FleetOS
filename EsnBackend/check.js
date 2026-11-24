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
    const res = await myDataSource.query(`SELECT "id", "transactionDate", "createdAt" FROM transactions ORDER BY "createdAt" DESC LIMIT 5`);
    console.log(res);
    const colType = await myDataSource.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'transactionDate'`);
    console.log(colType);
    process.exit(0);
}).catch(err => {
    console.error(err);
    process.exit(1);
});
