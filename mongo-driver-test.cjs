require("./backend/node_modules/dotenv").config({ path: "./backend/.env" });

const { MongoClient } = require("./backend/node_modules/mongodb");

async function test() {
  const client = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 12000,
    socketTimeoutMS: 45000,
    family: 4
  });

  try {
    await client.connect();
    console.log("DRIVER_CONNECTED");

    await client.db().command({ ping: 1 });
    console.log("PING_OK");
  } catch (error) {
    console.log("DRIVER_FAILED:", error.name, error.code || "");
    console.log("MESSAGE:", error.message);

    if (error.reason?.servers) {
      for (const [host, server] of error.reason.servers) {
        console.log("SERVER:", host, server.error?.code || server.error?.name);
        console.log("DETAIL:", server.error?.message);
      }
    }
  } finally {
    await client.close().catch(() => {});
  }
}

test();
