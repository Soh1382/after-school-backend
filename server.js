const path = require("path");
const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");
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
    origin: [
      "http://127.0.0.1:5500",
      "http://localhost:5500",
      "https://soh1382.github.io",
    ],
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

function matchesSearch(lesson, query) {
  const fields = [lesson.topic, lesson.location, lesson.price, lesson.space];

  return fields.some((value) => String(value).toLowerCase().includes(query));
}

app.get("/lessons/search", async (req, res) => {
  try {
    const rawQuery = req.query.q ?? "";

    if (typeof rawQuery !== "string") {
      return res.status(400).json({
        error: "Invalid search query",
      });
    }

    const query = rawQuery.trim().toLowerCase();

    const lessons = await db.collection("lesson").find({}).toArray();

    const results = lessons.filter((lesson) => matchesSearch(lesson, query));

    res.json(results);
  } catch (error) {
    console.error("Search failed:", error.name);
    res.status(500).json({ error: "Search failed" });
  }
});

app.get("/teachers", async (req, res) => {
  try {
    const teachers = await db.collection("teacher").find({}).toArray();

    res.status(200).json(teachers);
  } catch (error) {
    console.error("Failed to retrieve teachers:", error.name);

    res.status(500).json({
      error: "Failed to retrieve teachers",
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

    const quantities = new Map();

    for (const id of order.lessonIDs) {
      quantities.set(id, (quantities.get(id) || 0) + 1);
    }

    for (const [id, quantity] of quantities) {
      const lesson = await db
        .collection("lesson")
        .findOne({ _id: new ObjectId(id) });

      if (!lesson || lesson.space < quantity) {
        return res.status(409).json({
          error: "Insufficient lesson availability",
        });
      }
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

function isValidLessonUpdate(updates) {
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    return false;
  }

  const keys = Object.keys(updates);

  const allowedFields = [
    "topic",
    "location",
    "price",
    "space",
    "icon",
    "image",
  ];

  return (
    keys.length > 0 &&
    keys.every((key) => {
      if (!allowedFields.includes(key)) {
        return false;
      }

      if (key === "space") {
        return Number.isInteger(updates[key]) && updates[key] >= 0;
      }

      if (key === "price") {
        return Number.isFinite(updates[key]) && updates[key] >= 0;
      }

      return typeof updates[key] === "string" && updates[key].trim().length > 0;
    })
  );
}

app.put("/lessons/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const updates = req.body;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        error: "Invalid lesson ID",
      });
    }

    if (!isValidLessonUpdate(updates)) {
      return res.status(400).json({
        error: "Invalid lesson update",
      });
    }

    const result = await db
      .collection("lesson")
      .updateOne({ _id: new ObjectId(id) }, { $set: updates });

    if (result.matchedCount === 0) {
      return res.status(404).json({
        error: "Lesson not found",
      });
    }

    res.status(200).json({
      message: "Lesson updated successfully",
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error("Failed to update lesson:", error.name);

    res.status(500).json({
      error: "Failed to update lesson",
    });
  }
});

function calculateEnrolment(orders, lessonid) {
  let enrolment = 0;

  for (const order of orders) {
    for (const id of order.lessonIDs) {
      if (id === lessonid) {
        enrolment++;
      }
    }
  }

  return enrolment;
}

app.get("/enrolment/:lessonid", async (req, res) => {
  try {
    const lessonid = req.params.lessonid.toLowerCase();

    if (!ObjectId.isValid(lessonid)) {
      return res.status(400).json({
        error: "Invalid lesson ID",
      });
    }

    const lesson = await db
      .collection("lesson")
      .findOne({ _id: new ObjectId(lessonid) });

    if (!lesson) {
      return res.status(404).json({
        error: "Lesson not found",
      });
    }

    const orders = await db
      .collection("order")
      .find({ lessonIDs: lessonid })
      .toArray();

    const enrolment = calculateEnrolment(orders, lessonid);

    res.status(200).json({
      lessonid: lessonid,
      topic: lesson.topic,
      enrolment: enrolment,
    });
  } catch (error) {
    console.error("Enrolment calculation failed:", error.name);

    res.status(500).json({
      error: "Failed to calculate enrolment",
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("Server startup failed:", error.name);
  process.exit(1);
});
