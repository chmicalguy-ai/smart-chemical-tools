const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const http = require('http');
const socketService = require('./services/socketService');
require('dotenv').config();

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/chemistryApp';

// Middleware
app.use(cors());
app.use(express.json());

const session = require('express-session');
const passport = require('passport');

app.use(session({ secret: 'chemistry_secret', resave: false, saveUninitialized: false }));
app.use(passport.initialize());
app.use(passport.session());

// Serve static files from the public directory
app.use(express.static(path.join(__dirname, 'public')));

// Initialize Socket.io
socketService.initSocket(server);

const { MongoMemoryServer } = require('mongodb-memory-server');

async function connectDB() {
  if (MONGO_URI && MONGO_URI !== 'mongodb://127.0.0.1:27017/chemistryApp') {
    await mongoose.connect(MONGO_URI);
    console.log('MongoDB connected successfully');
  } else {
    try {
      await mongoose.connect('mongodb://127.0.0.1:27017/chemistryApp', { serverSelectionTimeoutMS: 2000 });
      console.log('MongoDB connected to local instance successfully');
    } catch (err) {
      console.log('Local MongoDB not running. Starting In-Memory MongoDB Server for demonstration...');
      const mongoServer = await MongoMemoryServer.create();
      const mongoUri = mongoServer.getUri();
      await mongoose.connect(mongoUri);
      console.log('Connected to In-Memory MongoDB successfully!');
    }
  }
}
connectDB();

// Routes
const authRoutes = require('./routes/auth');
const historyRoutes = require('./routes/history');
const chemistryRoutes = require('./routes/chemistry');
const adminRoutes = require('./routes/admin');

app.use('/api/auth', authRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/chemistry', chemistryRoutes);
app.use('/api/admin', adminRoutes);

// Global Error Handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ status: 'error', message: 'Something went wrong!', explanation: err.message });
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
