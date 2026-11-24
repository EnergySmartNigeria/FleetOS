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
    // Look at transactionDate in the database
    const res = await myDataSource.query(`
        SELECT "id", "transactionDate", "createdAt" 
        FROM transactions 
        ORDER BY "createdAt" DESC 
        LIMIT 20
    `);
    console.log(res.map(r => ({ ...r, transactionDate: r.transactionDate ? r.transactionDate.toISOString().split('T')[0] : null, createdAt: r.createdAt.toISOString() })));
    process.exit(0);
}).catch(err => {
    console.error(err);
    process.exit(1);
});
