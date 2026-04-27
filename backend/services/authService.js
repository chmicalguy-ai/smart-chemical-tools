const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(password, salt);
};

const comparePassword = async (password, hash) => {
  if (!hash) return false;
  return await bcrypt.compare(password, hash);
};

const generateToken = (user, expiresIn = '1d') => {
  return jwt.sign(
    { id: user._id, role: user.role, username: user.username },
    process.env.JWT_SECRET || 'fallback_secret_key_change_me',
    { expiresIn }
  );
};

module.exports = { hashPassword, comparePassword, generateToken };
