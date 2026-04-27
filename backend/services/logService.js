const Log = require('../models/Log');

const logAction = async (userId, action, ipAddress = null) => {
  try {
    if (!userId) return;
    const newLog = new Log({ userId, action, ipAddress });
    await newLog.save();
  } catch (error) {
    console.error('Failed to log action:', error);
  }
};

module.exports = { logAction };
