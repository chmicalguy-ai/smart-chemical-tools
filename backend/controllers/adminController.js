const User = require('../models/User');
const Log = require('../models/Log');
const socketService = require('../services/socketService');

exports.getDashboardStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    
    // logins today
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const loginsToday = await Log.countDocuments({ action: 'login', timestamp: { $gte: startOfDay } });
    
    const onlineUsers = socketService.getOnlineUsers().filter(u => u.status === 'online').length;

    res.json({
      status: 'success',
      data: { totalUsers, loginsToday, onlineUsers }
    });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.getUsers = async (req, res) => {
  try {
    const users = await User.find({}, '-passwordHash -resetOTP');
    res.json({ status: 'success', data: users });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.getLogs = async (req, res) => {
  try {
    const logs = await Log.find().populate('userId', 'username email').sort({ timestamp: -1 }).limit(100);
    res.json({ status: 'success', data: logs });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true });
    res.json({ status: 'success', data: { username: user.username, role: user.role } });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.forcePasswordReset = async (req, res) => {
  try {
    const { password } = req.body;
    if (!password) return res.status(400).json({ status: 'invalid', message: 'Password required' });

    const authService = require('../services/authService');
    const passwordHash = await authService.hashPassword(password);
    
    const user = await User.findByIdAndUpdate(req.params.id, { 
      passwordHash,
      resetOTP: null,
      otpExpires: null
    });
    
    if (!user) return res.status(404).json({ status: 'invalid', message: 'User not found' });
    
    res.json({ status: 'success', message: `Password successfully updated for ${user.username}` });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ status: 'invalid', message: 'User not found' });
    res.json({ status: 'success', message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};
