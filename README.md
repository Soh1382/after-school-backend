## Database Configuration

The application uses MongoDB Atlas as its cloud-hosted database.

Database name: `afterschool`

### Collections

- `lesson`: Stores lesson topics, locations, prices, available spaces, icons and image filenames.
- `order`: Stores customer names, phone numbers, purchased lesson IDs and the total number of spaces purchased.
- `teacher`: Stores teacher first names, last names and an array of lesson IDs representing the lessons they teach.

Each lesson initially has five available spaces.

MongoDB automatically generates a unique ObjectId for each document.

### Teacher Functionality

The teacher collection uses a lessonIDs array to associate each teacher with one or more lessons. The lesson IDs are stored as strings referencing documents in the lesson collection.

The GET /teachers API endpoint retrieves all teacher documents from MongoDB and returns them in JSON format.

The Vue.js front-end uses these associations to filter the displayed lessons based on the selected teacher. It also displays the teacher's name on each lesson card.

### Enrolment Functionality

The `GET /enrolment/:lessonid` API endpoint returns the total number of purchased spaces for a specific lesson. It accepts a MongoDB lesson ID as a URL parameter.

The server validates the lesson ID and checks whether the lesson exists in the database. It then retrieves all orders containing that lesson ID and calculates the total enrolment.

The calculation counts every occurrence of the lesson ID within the `lessonIDs` arrays in the `order` collection, including repeated IDs when a customer purchases multiple spaces for the same lesson. This means enrolment is calculated using stored orders rather than subtracting the current availability from an assumed maximum capacity.

A successful response returns the lesson ID, subject and total enrolment in JSON format. If no spaces have been purchased, the enrolment value is zero.

#### HTTP Status Codes

Status Code & Description

- `200 OK`: Enrolment calculated successfully.
- `400 Bad Request`: The supplied lesson ID is invalid.
- `404 Not Found`: No lesson exists with the supplied ID.
- `500 Internal Server Error`: An error occurred while calculating enrolment.

### Environment Variables

Create a `.env` file using `.env.example` as a template.

- `MONGODB_URI`: MongoDB Atlas connection string.
- `DB_NAME`: Name of the database.
- `PORT`: Local server port.

## Image Credits

Lesson illustrations by OpenMoji (https://openmoji.org/).
Licensed under CC BY-SA 4.0
(https://creativecommons.org/licenses/by-sa/4.0/).
Images are unmodified apart from filenames.
