const express = require("express");
const router = express.Router();
const Score = require("../models/Score");

// Save a new score
// Save or update a score (keep best per player)
router.post("/", async (req, res) => {
  try {
    const { playerName, distance, coins } = req.body;
    const existing = await Score.findOne({ playerName });

    if (existing) {
      if (distance > existing.distance) {
        existing.distance = distance;
        existing.coins = coins;
        existing.date = Date.now();
        await existing.save();
      }
      res.status(200).json(existing);
    } else {
      const score = new Score({ playerName, distance, coins });
      await score.save();
      res.status(201).json(score);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get top 10 scores
router.get("/top", async (req, res) => {
  try {
    const scores = await Score.find().sort({ distance: -1 }).limit(10);
    res.json(scores);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;