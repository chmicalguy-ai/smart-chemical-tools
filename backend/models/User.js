const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  fullName: {
    type: String,
    trim: true,
  },
  email: {
    type: String,
    unique: true,
    sparse: true, // sparse allows null/undefined to not violate unique index
  },
  passwordHash: {
    type: String,
    // not strictly required if logging in via Google
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user',
  },
  googleId: {
    type: String,
  },
  resetOTP: {
    type: String,
  },
  otpExpiration: {
    type: Date,
  },
  calculationHistory: {
    type: Array,
    default: [],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('User', userSchema);
