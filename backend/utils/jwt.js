const jwt = require('jsonwebtoken');

// Generate Access Token
// `extra` carries claims some sessions need, such as actingAs when a director is using somebody else's account.
// Everything else passes three arguments as before.
const generateAccessToken = (userId, schoolId, role, extra = null) => {
  return jwt.sign(
    { userId, schoolId, role, ...(extra && typeof extra === 'object' ? extra : {}) },
    process.env.JWT_SECRET,
    { expiresIn: extra?.actingAs ? '2h' : (process.env.JWT_EXPIRE || '7d') }   // a spell in someone's account is short
  );
};

// Generate Refresh Token
const generateRefreshToken = (userId, schoolId, role) => {
  return jwt.sign(
    { userId, schoolId, role },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRE || '30d' }
  );
};

// Verify Token
const verifyToken = (token, secret = process.env.JWT_SECRET) => {
  try {
    return jwt.verify(token, secret);
  } catch (error) {
    return null;
  }
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyToken,
};
