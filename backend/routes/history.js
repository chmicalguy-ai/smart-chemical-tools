const express = require('express');
const router = express.Router();
const User = require('../models/User');
const auth = require('../middleware/auth');

// Add a new calculation to user's history
router.post('/', auth, async (req, res) => {
  try {
    const { toolName, resultText } = req.body;
    
    if (!toolName || !resultText) {
      return res.status(400).json({ message: 'Missing toolName or resultText' });
    }

    const newHistoryItem = {
      toolName,
      resultText,
      timestamp: new Date()
    };

    const user = await User.findByIdAndUpdate(
      req.user,
      { $push: { calculationHistory: newHistoryItem } },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.status(201).json(newHistoryItem);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error adding history' });
  }
});

// Fetch user's entire history
router.get('/', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user.calculationHistory || []);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error fetching history' });
  }
});

// Clear user's calculation history
router.delete('/clear', auth, async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.user,
      { $set: { calculationHistory: [] } },
      { new: true }
    );
    if (user) {
      res.json({ message: 'History cleared successfully', history: [] });
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error clearing history' });
  }
});

module.exports = router;
