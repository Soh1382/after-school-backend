const path = require("path");
const express = require("express");
const { MongoClient } = require("mongodb");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || "afterschool";

let db;

app.use((req, res, next) => {
  const timestamp = new Date().toISOString();

  console.log(`[${timestamp}] ${req.method} ${req.path}`);

  next();
});

app.use(
  cors({
    origin: ["http://127.0.0.1:5500", "http://localhost:5500"],
  }),
);

app.use(express.json());

app.use("/images", express.static(path.join(__dirname, "images")));

app.use("/images", (req, res) => {
  res.status(404).json({
    error: "Lesson image not found",
  });
});

app.get("/", (req, res) => {
  res.json({
    message: "AfterSchool Academy API is running",
  });
});

app.get("/lessons", async (req, res) => {
  try {
    const lessons = await db.collection("lesson").find({}).toArray();

    res.status(200).json(lessons);
  } catch (error) {
    console.error("Failed to retrieve lessons:", error.name);

    res.status(500).json({
      error: "Failed to retrieve lessons",
    });
  }
});

function isValidOrder(order) {
  return (
    typeof order.name === "string" &&
    /^[A-Za-z]+$/.test(order.name) &&
    typeof order.phone === "string" &&
    /^[0-9]+$/.test(order.phone) &&
    Array.isArray(order.lessonIDs) &&
    order.lessonIDs.length > 0 &&
    order.lessonIDs.every(
      (id) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id),
    ) &&
    Number.isInteger(order.spaces) &&
    order.spaces === order.lessonIDs.length
  );
}

app.post("/orders", async (req, res) => {
  try {
    const order = req.body;

    if (!order || !isValidOrder(order)) {
      return res.status(400).json({
        error: "Invalid order information",
      });
    }

    const newOrder = {
      name: order.name,
      phone: order.phone,
      lessonIDs: order.lessonIDs,
      spaces: order.spaces,
    };

    const result = await db.collection("order").insertOne(newOrder);

    res.status(201).json({
      message: "Order created successfully",
      orderId: result.insertedId,
    });
  } catch (error) {
    console.error("Failed to create order:", error.name);

    res.status(500).json({
      error: "Failed to create order",
    });
  }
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
