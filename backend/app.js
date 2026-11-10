//Test Code taken from Geeks4Geeks, and tweaked
const express = require("express");
//const mysql = require('mysql');
//const cors = require('cors');

const app = express();
//app.use(cors());

const PORT = 3000;

app.get("/", (req, res) => {
  res.send("Hello, Express!");
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});


