require('dotenv').config();

const express = require('express');
const app = express();
const port = process.env.PORT || 5000;

const connectDB = require('./db/connect');

app.get('/', (req, res) => {
  res.send('E-Commerce API');
});

const start = async () => {
  try {
    await connectDB(process.env.MONGO_URL);

    app.listen(port, () => {
      console.log(`Server listening on port ${port}`);
    });
  } catch (error) {
    console.log(error);
  }
};

start();
