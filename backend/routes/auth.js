const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const User = require('../models/User');
const authService = require('../services/authService');
const logService = require('../services/logService');

// Google OAuth Setup
passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID || 'dummy_id',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || 'dummy_secret',
    callbackURL: "/api/auth/google/callback"
  },
  async function(accessToken, refreshToken, profile, cb) {
    try {
      const email = profile.emails[0].value;
      if (!email.endsWith('@gmail.com')) {
          return cb(new Error("Only @gmail.com accounts are allowed"), null);
      }
      let user = await User.findOne({ googleId: profile.id });
      if (!user) {
         user = await User.findOne({ email });
         if (user) {
            user.googleId = profile.id;
            await user.save();
         } else {
            user = new User({ 
              username: email, 
              email: email, 
              googleId: profile.id 
            });
            await user.save();
         }
      }
      return cb(null, user);
    } catch(err) {
      return cb(err, null);
    }
  }
));

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

router.post('/send-register-otp', authController.sendRegisterOTP);
router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/forgot-password', authController.forgotPassword);
router.post('/verify-otp', authController.verifyOTP);
router.post('/reset-password', authController.resetPassword);

router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

router.get('/google/callback', 
  passport.authenticate('google', { failureRedirect: '/' }),
  async function(req, res) {
    const token = authService.generateToken(req.user);
    await logService.logAction(req.user._id, 'google_login', req.ip);
    const role = req.user.role || 'user';
    const redirectUrl = role === 'admin' ? '/admin.html' : '/';
    
    res.send(`
      <script>
        localStorage.setItem('token', '${token}');
        localStorage.setItem('username', '${req.user.username}');
        localStorage.setItem('role', '${role}');
        window.location.href = '${redirectUrl}';
      </script>
    `);
  });

router.get('/me', async (req, res) => {
  // Simple check
  const authHeader = req.header('Authorization');
  if(!authHeader) return res.status(401).json({message: 'unauthorized'});
  try {
    const token = authHeader.split(' ')[1];
    const decoded = require('jsonwebtoken').verify(token, process.env.JWT_SECRET || 'fallback_secret');
    res.json({ username: decoded.username });
  } catch(e) {
    res.status(401).json({message: 'invalid token'});
  }
});

module.exports = router;
