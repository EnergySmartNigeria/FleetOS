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
    // 1. Find a user who has transactions in first half of July
    const userRes = await myDataSource.query(`
        SELECT "userId" 
        FROM transactions 
        WHERE COALESCE("transactionDate", "createdAt"::date) >= '2026-07-01' 
          AND COALESCE("transactionDate", "createdAt"::date) <= '2026-07-15'
        LIMIT 1
    `);
    
    if (userRes.length === 0) {
        console.log("No users found with transactions in first half of July");
        process.exit(0);
    }
    
    const userId = userRes[0].userId;
    console.log("Found userId:", userId);
    
    // 2. Run the exact query from findAllByUser
    let whereClause = `"userId" = $1`;
    const params = [userId];
    let paramIndex = 2;
    const limit = 1000;
    const offset = 0;
    
    const startDate = "2026-07-01";
    const endDate = "2026-08-01";
    whereClause += ` AND COALESCE("transactionDate", "createdAt"::date) >= $${paramIndex} AND COALESCE("transactionDate", "createdAt"::date) < $${paramIndex + 1}`;
    params.push(startDate, endDate);
    paramIndex += 2;
    
    const rows = await myDataSource.query(
        `SELECT "id", "transactionDate", "transactionTime", "createdAt" FROM transactions WHERE ${whereClause}
         ORDER BY COALESCE("transactionDate"::text, "createdAt"::date::text) DESC, "transactionTime" DESC NULLS LAST
         LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
        [...params, limit, offset]
    );
    
    console.log(`Total rows for user ${userId} in July:`, rows.length);
    // Find min and max dates
    let dates = rows.map(r => r.transactionDate ? new Date(r.transactionDate).toISOString().split('T')[0] : r.createdAt.toISOString().split('T')[0]);
    dates.sort();
    console.log("Earliest transaction date returned:", dates[0]);
    console.log("Latest transaction date returned:", dates[dates.length - 1]);
    
    // See how many from 1st to 15th
    const firstHalf = dates.filter(d => d <= "2026-07-15");
    console.log("Number of transactions in first half:", firstHalf.length);
    
    process.exit(0);
}).catch(err => {
    console.error(err);
    process.exit(1);
});
