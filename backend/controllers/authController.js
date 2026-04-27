const User = require('../models/User');
const authService = require('../services/authService');
const emailService = require('../services/emailService');
const logService = require('../services/logService');

const pendingRegistrations = new Map();

exports.sendRegisterOTP = async (req, res) => {
  try {
    const { name, email, password, confirmPassword } = req.body;
    if (!email || !email.endsWith('@gmail.com')) {
      return res.status(400).json({ status: 'invalid', message: 'Only @gmail.com accounts are allowed' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ status: 'invalid', message: 'Passwords do not match' });
    }
    if (password.length < 6) {
      return res.status(400).json({ status: 'invalid', message: 'Password must be at least 6 characters' });
    }

    const user = await User.findOne({ $or: [{ email }, { username: email }] });
    if (user) {
      return res.status(400).json({ status: 'invalid', message: 'Email already registered' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await authService.hashPassword(otp);

    pendingRegistrations.set(email, {
      name, email, password, otpHash, expires: Date.now() + 15 * 60 * 1000
    });

    const htmlBody = `
      <div style="font-family:Arial,sans-serif;max-width:400px;margin:auto;padding:30px;background:#0B132B;color:#fff;border-radius:12px;">
        <h2 style="color:#47A8BD;text-align:center;">🧪 Verify Your Account</h2>
        <p>Hello ${name || 'Future Chemist'},</p>
        <p>Your 6-digit registration verification code is:</p>
        <div style="font-size:2.5rem;font-weight:bold;letter-spacing:12px;text-align:center;color:#47A8BD;padding:20px;background:rgba(255,255,255,0.05);border-radius:8px;">
          ${otp}
        </div>
      </div>
    `;

    await emailService.sendEmail(email, 'Verify your Smart Lab Account', htmlBody, true);
    res.json({ status: 'success', message: 'Verification code sent to your email.' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.register = async (req, res) => {
  try {
    const { email, otp } = req.body;
    const pending = pendingRegistrations.get(email);
    
    if (!pending || Date.now() > pending.expires) {
      return res.status(400).json({ status: 'invalid', message: 'Code expired or invalid. Please request a new one.' });
    }

    const isMatch = await authService.comparePassword(otp, pending.otpHash);
    if (!isMatch) {
      return res.status(400).json({ status: 'invalid', message: 'Invalid code. Please try again.' });
    }

    const passwordHash = await authService.hashPassword(pending.password);
    const user = new User({ 
      username: pending.email, 
      fullName: pending.name,
      email: pending.email, 
      passwordHash 
    });
    
    await user.save();
    pendingRegistrations.delete(email);

    await logService.logAction(user._id, 'register', req.ip);
    res.status(201).json({ status: 'success', message: 'Account created successfully! You can now log in.' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (username !== 'admin' && !username.endsWith('@gmail.com')) {
      return res.status(400).json({ status: 'invalid', message: 'Only @gmail.com accounts are allowed' });
    }

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(400).json({ status: 'invalid', message: 'Invalid credentials' });
    }

    const isMatch = await authService.comparePassword(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ status: 'invalid', message: 'Invalid credentials' });
    }

    const token = authService.generateToken(user);
    await logService.logAction(user._id, 'login', req.ip);

    res.json({
      status: 'success',
      data: { token, user: { id: user._id, username: user.username, role: user.role } },
      message: 'Logged in successfully'
    });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    // Always search by email field OR username (since username=email for gmail users)
    const user = await User.findOne({ $or: [{ email }, { username: email }] });

    // Always return same message (security: don't leak if email exists)
    const safeMessage = 'If that email is registered, you will receive a 6-digit code shortly.';

    if (!user) return res.json({ status: 'success', message: safeMessage });

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = await authService.hashPassword(otp);

    user.resetOTP = otpHash;
    user.otpExpiration = Date.now() + 30 * 60 * 1000; // 30 minutes
    await user.save();

    const htmlBody = `
      <div style="font-family:Arial,sans-serif;max-width:400px;margin:auto;padding:30px;background:#0B132B;color:#fff;border-radius:12px;">
        <h2 style="color:#47A8BD;text-align:center;">🔐 Password Reset</h2>
        <p>Your 6-digit verification code is:</p>
        <div style="font-size:2.5rem;font-weight:bold;letter-spacing:12px;text-align:center;color:#47A8BD;padding:20px;background:rgba(255,255,255,0.05);border-radius:8px;">
          ${otp}
        </div>
        <p style="font-size:0.85rem;opacity:0.6;margin-top:20px;">This code expires in <strong>30 minutes</strong>. Do not share it with anyone.</p>
        <p style="font-size:0.75rem;opacity:0.4;">If you did not request a password reset, ignore this email.</p>
      </div>
    `;

    await emailService.sendEmail(user.email || user.username, 'Your Reset Code – Smart Lab', htmlBody, true);

    res.json({ status: 'success', message: safeMessage });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.verifyOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;
    const user = await User.findOne({ $or: [{ email }, { username: email }] });

    if (!user || !user.resetOTP || !user.otpExpiration) {
      return res.status(400).json({ status: 'invalid', message: 'No OTP request found. Please request a new code.' });
    }

    if (Date.now() > user.otpExpiration) {
      return res.status(400).json({ status: 'invalid', message: 'Code expired. Please request a new one.' });
    }

    const isMatch = await authService.comparePassword(otp, user.resetOTP);
    if (!isMatch) {
      return res.status(400).json({ status: 'invalid', message: 'Invalid code. Please try again.' });
    }

    // OTP correct — issue a short-lived reset token
    const resetToken = authService.generateToken({ _id: user._id, role: user.role, username: user.username }, '15m');

    res.json({ status: 'success', message: 'Code verified!', resetToken });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { resetToken, newPassword, confirmPassword } = req.body;

    if (!newPassword || newPassword !== confirmPassword) {
      return res.status(400).json({ status: 'invalid', message: 'Passwords do not match.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ status: 'invalid', message: 'Password must be at least 6 characters.' });
    }

    // Verify the short-lived token
    const jwt = require('jsonwebtoken');
    let decoded;
    try {
      decoded = jwt.verify(resetToken, process.env.JWT_SECRET || 'fallback_secret_key_change_me');
    } catch {
      return res.status(401).json({ status: 'invalid', message: 'Reset session expired. Please start again.' });
    }

    const passwordHash = await authService.hashPassword(newPassword);
    await User.findByIdAndUpdate(decoded.id, {
      passwordHash,
      $unset: { resetOTP: '', otpExpiration: '' }
    });

    res.json({ status: 'success', message: 'Password updated successfully! You can now log in.' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

