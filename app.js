const express = require("express");

const app = express();

app.get("/", (req, res) => {
    res.send("Server berjalan");
});

app.listen(3000, () => {
    console.log("Server aktif di port 3000");
});