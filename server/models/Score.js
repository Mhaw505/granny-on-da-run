const mongoose = require("mongoose");

const scoreSchema = new mongoose.Schema({
  playerName: { type: String, required: true },
  distance: { type: Number, required: true },
  coins: { type: Number, default: 0 },
  date: { type: Date, default: Date.now }
});

module.exports = mongoose.model("Score", scoreSchema);