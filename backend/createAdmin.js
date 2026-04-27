const mongoose = require('mongoose');
const User = require('./models/User');
const authService = require('./services/authService');
require('dotenv').config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/chemistryApp';

async function createAdmin() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to DB');

    let admin = await User.findOne({ username: 'admin' });
    if (admin) {
      console.log('Admin already exists. Updating password and role to be sure...');
      admin.passwordHash = await authService.hashPassword('admin');
      admin.role = 'admin';
      await admin.save();
    } else {
      console.log('Creating new admin...');
      const passwordHash = await authService.hashPassword('admin');
      admin = new User({
        username: 'admin',
        passwordHash,
        role: 'admin'
      });
      await admin.save();
    }
    console.log('Admin user created/updated successfully with username "admin" and password "admin".');
    process.exit(0);
  } catch (error) {
    console.error('Error creating admin:', error);
    process.exit(1);
  }
}

createAdmin();
