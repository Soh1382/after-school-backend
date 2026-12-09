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
