## Database Configuration

The application uses MongoDB Atlas as its cloud-hosted database.

Database name: `afterschool`

### Collections

- `lesson`: Stores lesson topics, locations, prices, available spaces, icons and image filenames.
- `order`: Stores customer names, phone numbers, purchased lesson IDs and the total number of spaces purchased.

Each lesson initially has five available spaces.

MongoDB automatically generates a unique ObjectId for each document.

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
