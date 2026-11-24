import { DataSource } from "typeorm";
import { Transaction } from "./src/transactions/entities/transaction.entity";
import { Vehicle } from "./src/fleet/entities/vehicle.entity";
import { OnafriqCard } from "./src/onafriq/entities/onafriq-card.entity";

async function run() {
  const ds = new DataSource({
    type: "postgres",
    url: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/esn_db",
    entities: [__dirname + "/src/**/*.entity{.ts,.js}"],
  });
  await ds.initialize();
  console.log("DB Init Success");
  await ds.destroy();
}
run().catch(console.error);
