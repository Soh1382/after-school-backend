// Import the modules required for the server, database connection and file handling.
const path = require("path");
const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");
const cors = require("cors");

// Create the Express application and use port 3000 if no port is provided.
const app = express();
const PORT = process.env.PORT || 3000;

// Read the database connection string and database name from environment variables.
// This keeps the database credentials separate from the source code.
const uri = process.env.MONGODB_URI;
const dbName = process.env.DB_NAME || "afterschool";

// Store the database reference so it can be accessed by the API routes.
let db;

// Logger middleware that records every incoming request in the server console.
// Each log includes the timestamp, HTTP method and requested path.
app.use((req, res, next) => {
  const timestamp = new Date().toISOString();

  console.log(`[${timestamp}] ${req.method} ${req.path}`);

  // Pass the request to the next middleware or route handler.
  next();
});

// Configure CORS to allow browser requests from the local development
// environment and the deployed GitHub Pages front-end.
app.use(
  cors({
    origin: [
      "http://127.0.0.1:5500",
      "http://localhost:5500",
      "https://soh1382.github.io",
    ],
  }),
);

// Parse incoming JSON request bodies so their data can be accessed through req.body.
app.use(express.json());

// Static file middleware that serves lesson images from the images folder.
// Use an absolute path to locate the folder regardless of where the server is started.
app.use("/images", express.static(path.join(__dirname, "images")));

// Return a 404 error if the requested image cannot be found.
// This middleware runs when the static file middleware cannot serve the image.
app.use("/images", (req, res) => {
  res.status(404).json({
    error: "Lesson image not found",
  });
});

// Provide a simple response to confirm that the API is running.
app.get("/", (req, res) => {
  res.json({
    message: "AfterSchool Academy API is running",
  });
});

// GET route that retrieves all lessons from the database.
app.get("/lessons", async (req, res) => {
  try {
    // Find all documents in the lesson collection and convert them into an array.
    const lessons = await db.collection("lesson").find({}).toArray();

    // Return the lessons as JSON with a successful HTTP status.
    res.status(200).json(lessons);
  } catch (error) {
    console.error("Failed to retrieve lessons:", error.name);

    // Return a server error if the lessons cannot be retrieved.
    res.status(500).json({
      error: "Failed to retrieve lessons",
    });
  }
});

// Check whether a lesson matches the supplied search query.
function matchesSearch(lesson, query) {
  // Include all four searchable lesson attributes.
  const fields = [lesson.topic, lesson.location, lesson.price, lesson.space];

  // Convert each field into a lowercase string so both text and numbers
  // can be searched without distinguishing between uppercase and lowercase.
  // Return true if at least one field contains the search query.
  return fields.some((value) => String(value).toLowerCase().includes(query));
}

// GET route that performs server-side searching and returns matching lessons.
app.get("/lessons/search", async (req, res) => {
  try {
    // Read the search query from the URL and use an empty string if none is supplied.
    const rawQuery = req.query.q ?? "";

    // Reject the request if the search query is not a string.
    if (typeof rawQuery !== "string") {
      return res.status(400).json({
        error: "Invalid search query",
      });
    }

    // Remove unnecessary spaces and convert the search query to lowercase.
    const query = rawQuery.trim().toLowerCase();

    // Retrieve all lessons from the database before applying the search filter.
    const lessons = await db.collection("lesson").find({}).toArray();

    // Keep only the lessons that match the search query.
    const results = lessons.filter((lesson) => matchesSearch(lesson, query));

    // Return the matching lessons to the front-end as JSON.
    res.json(results);
  } catch (error) {
    console.error("Search failed:", error.name);
    res.status(500).json({ error: "Search failed" });
  }
});

// GET route that retrieves all teachers and their associated lesson IDs.
app.get("/teachers", async (req, res) => {
  try {
    const teachers = await db.collection("teacher").find({}).toArray();

    // Return the teacher documents so the front-end can filter lessons
    // and display the names of teachers on lesson cards.
    res.status(200).json(teachers);
  } catch (error) {
    console.error("Failed to retrieve teachers:", error.name);

    res.status(500).json({
      error: "Failed to retrieve teachers",
    });
  }
});

// Validate the order information before allowing it to be saved in the database.
function isValidOrder(order) {
  // Check that the name contains only letters and the phone number contains
  // only digits. Ensure that at least one lesson ID has been supplied.
  return (
    typeof order.name === "string" &&
    /^[A-Za-z]+$/.test(order.name) &&
    typeof order.phone === "string" &&
    /^[0-9]+$/.test(order.phone) &&
    Array.isArray(order.lessonIDs) &&
    order.lessonIDs.length > 0 &&
    // Check that every lesson ID is a valid lowercase MongoDB ObjectId string.
    order.lessonIDs.every(
      (id) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id),
    ) &&
    // Ensure the total number of purchased spaces matches the number of lesson IDs.
    Number.isInteger(order.spaces) &&
    order.spaces === order.lessonIDs.length
  );
}

// POST route that validates and saves a new customer order.
app.post("/orders", async (req, res) => {
  try {
    // Retrieve the order information from the request body.
    const order = req.body;

    // Return a 400 error if the order contains missing or invalid information.
    if (!order || !isValidOrder(order)) {
      return res.status(400).json({
        error: "Invalid order information",
      });
    }

    // Use a Map to store the quantity requested for each unique lesson ID.
    const quantities = new Map();

    // Count repeated lesson IDs to determine how many spaces
    // the customer wants to purchase for each lesson.
    for (const id of order.lessonIDs) {
      quantities.set(id, (quantities.get(id) || 0) + 1);
    }

    // Check that every requested lesson exists and has enough available spaces.
    for (const [id, quantity] of quantities) {
      // Convert the lesson ID string into a MongoDB ObjectId before searching.
      const lesson = await db
        .collection("lesson")
        .findOne({ _id: new ObjectId(id) });

      // Reject the order with a 409 conflict if a lesson does not exist
      // or there are not enough spaces to fulfil the request.
      if (!lesson || lesson.space < quantity) {
        return res.status(409).json({
          error: "Insufficient lesson availability",
        });
      }
    }

    // Create an order document containing only the required information.
    const newOrder = {
      name: order.name,
      phone: order.phone,
      lessonIDs: order.lessonIDs,
      spaces: order.spaces,
    };

    // Insert the new order into the order collection.
    // MongoDB automatically generates a unique ObjectId for the document.
    const result = await db.collection("order").insertOne(newOrder);

    // Return a 201 status to confirm that the order was created successfully.
    // Include the generated order ID in the response.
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

// Validate the fields and values supplied when updating a lesson.
function isValidLessonUpdate(updates) {
  // Ensure the supplied updates form a valid object rather than an array.
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
    return false;
  }

  // Retrieve the names of all fields included in the update request.
  const keys = Object.keys(updates);

  // Define which lesson fields the API allows customers to update.
  // This prevents unwanted fields, including the document ID, from being changed.
  const allowedFields = [
    "topic",
    "location",
    "price",
    "space",
    "icon",
    "image",
  ];

  // Require at least one field and validate every supplied value.
  return (
    keys.length > 0 &&
    keys.every((key) => {
      // Reject fields that are not included in the allowed list.
      if (!allowedFields.includes(key)) {
        return false;
      }

      // Available spaces must be a whole number that is zero or greater.
      if (key === "space") {
        return Number.isInteger(updates[key]) && updates[key] >= 0;
      }

      // The price must be a finite number that is zero or greater.
      if (key === "price") {
        return Number.isFinite(updates[key]) && updates[key] >= 0;
      }

      // All remaining fields must contain non-empty strings.
      return typeof updates[key] === "string" && updates[key].trim().length > 0;
    })
  );
}

// PUT route that updates one or more attributes of a specific lesson.
app.put("/lessons/:id", async (req, res) => {
  try {
    // Retrieve the lesson ID from the URL and the updates from the request body.
    const id = req.params.id;
    const updates = req.body;

    // Check that the supplied lesson ID is a valid MongoDB ObjectId.
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        error: "Invalid lesson ID",
      });
    }

    // Reject the request if any of the supplied fields or values are invalid.
    if (!isValidLessonUpdate(updates)) {
      return res.status(400).json({
        error: "Invalid lesson update",
      });
    }

    // Find the lesson by its ObjectId and apply the supplied updates.
    // The $set operator changes only the specified fields and preserves
    // the remaining information in the document.
    const result = await db
      .collection("lesson")
      .updateOne({ _id: new ObjectId(id) }, { $set: updates });

    // Return a 404 error if no document matches the supplied lesson ID.
    if (result.matchedCount === 0) {
      return res.status(404).json({
        error: "Lesson not found",
      });
    }

    // Confirm that the update request was successful.
    // The modified count indicates whether the document was actually changed.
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

// Calculate the total number of purchased spaces for a particular lesson.
function calculateEnrolment(orders, lessonid) {
  // Start with zero purchased spaces.
  let enrolment = 0;

  // Loop through every order and examine each lesson ID within it.
  for (const order of orders) {
    for (const id of order.lessonIDs) {
      // Increase enrolment for every occurrence of the requested lesson ID.
      // Repeated IDs represent multiple spaces purchased for the same lesson.
      if (id === lessonid) {
        enrolment++;
      }
    }
  }

  // Return the total purchased spaces across all matching orders.
  // This calculation does not depend on the lesson's original capacity.
  return enrolment;
}

// GET route that returns the enrolment number for a specific lesson.
app.get("/enrolment/:lessonid", async (req, res) => {
  try {
    // Retrieve the lesson ID from the URL and convert it to lowercase
    // to match the format used by lesson IDs stored in orders.
    const lessonid = req.params.lessonid.toLowerCase();

    // Return a 400 error if the supplied lesson ID is invalid.
    if (!ObjectId.isValid(lessonid)) {
      return res.status(400).json({
        error: "Invalid lesson ID",
      });
    }

    // Retrieve the lesson document to confirm that the lesson exists.
    const lesson = await db
      .collection("lesson")
      .findOne({ _id: new ObjectId(lessonid) });

    // Return a 404 error if the requested lesson does not exist.
    if (!lesson) {
      return res.status(404).json({
        error: "Lesson not found",
      });
    }

    // Retrieve only orders containing the requested lesson ID.
    // Lesson IDs are stored as strings in the lessonIDs array.
    const orders = await db
      .collection("order")
      .find({ lessonIDs: lessonid })
      .toArray();

    // Count the total number of purchased spaces using the matching orders.
    const enrolment = calculateEnrolment(orders, lessonid);

    // Return the lesson ID, subject and calculated enrolment as JSON.
    // A lesson with no purchased spaces will have an enrolment value of zero.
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

// Connect to MongoDB Atlas before starting the Express server.
async function startServer() {
  // Stop the server from starting if the database connection string is missing.
  if (!uri) {
    throw new Error("MONGODB_URI is missing");
  }

  // Create a MongoDB client using the connection string.
  const client = new MongoClient(uri);

  // Wait for the connection to MongoDB Atlas to be established.
  await client.connect();

  // Select the database that contains the application collections.
  db = client.db(dbName);

  // Send a ping command to confirm that the database connection is working.
  await db.command({ ping: 1 });

  console.log("Connected to MongoDB Atlas");

  // Count the lesson documents to confirm that the expected data is accessible.
  const count = await db.collection("lesson").countDocuments();

  console.log(`Lessons in database: ${count}`);

  // Start accepting HTTP requests only after the database connection succeeds.
  // Listen on all available network interfaces so the server can run on Render.
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

// Start the server and handle any errors that occur during initialisation.
startServer().catch((error) => {
  console.error("Server startup failed:", error.name);

  // Exit with an error status if the server cannot start successfully.
  process.exit(1);
});
