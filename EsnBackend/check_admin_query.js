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

const { Transaction } = require('./src/transactions/entities/transaction.entity');
const { User } = require('./src/users/entities/user.entity');
const { Vehicle } = require('./src/fleet/entities/vehicle.entity');
const { OnafriqCard } = require('./src/onafriq/entities/onafriq-card.entity');

myDataSource.initialize().then(async () => {
    try {
        const qb = myDataSource.getRepository(Transaction).createQueryBuilder('tx');
        qb.andWhere(
          `COALESCE(tx.transactionDate, tx.createdAt::date) >= :startDate AND COALESCE(tx.transactionDate, tx.createdAt::date) < :endDate`,
          { startDate: '2026-07-01', endDate: '2026-08-01' },
        );
        qb.orderBy(`COALESCE(tx.transactionDate::text || ' ' || COALESCE(tx.transactionTime, '00:00:00'), tx.createdAt::text)`, 'DESC');
        qb.take(10);
        
        const res = await qb.getMany();
        console.log("Success! Found:", res.length);
        process.exit(0);
    } catch(err) {
        console.log("ERROR in QueryBuilder:");
        console.error(err.message);
        process.exit(1);
    }
}).catch(err => {
    console.error(err);
    process.exit(1);
});
