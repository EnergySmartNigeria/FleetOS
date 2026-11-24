import { DataSource } from "typeorm";
import { OnafriqCard } from "./src/onafriq/entities/onafriq-card.entity";

async function run() {
  const ds = new DataSource({
    type: "postgres",
    url: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/esn_db",
    entities: [__dirname + "/src/**/*.entity{.ts,.js}"],
  });
  await ds.initialize();
  const cards = await ds.getRepository(OnafriqCard).find();
  for (const c of cards) {
    console.log(`CardRef: ${c.cardReference}, Balance: ${c.metadata?.balance}, Status: ${c.status}, User: ${c.userId}, Company: ${c.companyId}`);
  }
  await ds.destroy();
}
run().catch(console.error);
