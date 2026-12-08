const express = require("express");
const { MongoClient } = require("mongodb");

const app = express();
const PORT = process.env.PORT || 3000;

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || "afterschool";

let db;

app.get("/", (req, res) => {
  res.json({
    message: "AfterSchool Academy API is running",
  });
});

async function startServer() {
  if (!uri) {
    throw new Error("MONGODB_URI is missing");
  }

  const client = new MongoClient(uri);

  await client.connect();

  db = client.db(dbName);

  await db.command({ ping: 1 });

  console.log("Connected to MongoDB Atlas");

  const count = await db.collection("lesson").countDocuments();

  console.log(`Lessons in database: ${count}`);

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Server startup failed:", error.name);
  process.exit(1);
});
