require("./backend/node_modules/dotenv").config({path:"./backend/.env"});
const {MongoClient}=require("./backend/node_modules/mongodb");

const old = new URL(process.env.MONGODB_URI);
const auth = `${old.username}:${old.password}@`;

const uri = `mongodb://${auth}ac-abbkdsd-shard-00-00.egqokaq.mongodb.net:27017,ac-abbkdsd-shard-00-01.egqokaq.mongodb.net:27017,ac-abbkdsd-shard-00-02.egqokaq.mongodb.net:27017/krikbuzz_live?ssl=true&replicaSet=atlas-11emzu-shard-0&authSource=admin`;

async function test(){
 const client=new MongoClient(uri,{serverSelectionTimeoutMS:15000,family:4});
 try {
  await client.connect();
  console.log("STANDARD_URI_CONNECTED");
  await client.db("krikbuzz_live").command({ping:1});
  console.log("PING_OK");
 } catch(e) {
  console.log("STANDARD_URI_FAILED:",e.name,e.message);
 } finally {
  await client.close().catch(()=>{});
 }
}
test();
