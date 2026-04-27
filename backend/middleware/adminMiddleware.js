const { verifyToken } = require('./authMiddleware');
const User = require('../models/User');

const isAdmin = async (req, res, next) => {
  try {
    // req.user is set by verifyToken middleware which must run before isAdmin
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        status: 'invalid',
        message: 'Authorization denied',
      });
    }

    const user = await User.findById(req.user.id);
    
    if (!user || user.role !== 'admin') {
      return res.status(403).json({
        status: 'invalid',
        message: 'Access denied: Requires admin privileges',
      });
    }

    next();
  } catch (error) {
    res.status(500).json({
      status: 'invalid',
      message: 'Server error while checking admin status',
    });
  }
};

module.exports = { isAdmin };
