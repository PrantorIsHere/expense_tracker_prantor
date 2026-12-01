const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');

const router = express.Router();

function createUser(fields) {
  const now = new Date().toISOString();
  const user = { ...fields, id: uuidv4(), created_at: now, updated_at: now };
  const state = db.getState();
  state.users.push(user);
  state.settings.push({
    id: uuidv4(), user_id: user.id, currency: 'USD', dateFormat: 'MM/DD/YYYY',
    theme: 'light', notifications: true, autoBackup: false, created_at: now, updated_at: now,
  });
  db.write();
  return user;
}

function sendSession(res, user, status, message) {
  const token = jwt.sign({ userId: user.id, username: user.username }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
  const { password_hash, social_subject, ...safeUser } = user;
  return res.status(status).set('Cache-Control', 'no-store').json({ message, token, user: safeUser });
}

router.post('/register', async (req, res) => {
  try {
    const { username, email, password, name } = req.body;
    if (!username || !email || !password || !name) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    const rounds = parseInt(process.env.BCRYPT_ROUNDS || '12', 10);
    const password_hash = await bcrypt.hash(password, rounds);
    const existing = db.get('users').find(u => u.username === username || u.email === email).value();
    if (existing) return res.status(400).json({ error: 'Username or email already exists' });
    sendSession(res, createUser({ username, email, name, password_hash }), 201, 'User created');
  } catch (e) {
    console.error('register error', e);
    res.status(500).json({ error: 'Failed to register' });
  }
});

router.post('/social/session', (req, res) => {
  const identity = req.socialIdentity;
  if (!identity) return res.status(401).json({ error: 'Start sign-in again.' });
  const users = db.get('users').value();
  const existing = users.find(user => user.social_subject === identity.subject);
  if (existing) return sendSession(res, existing, 200, 'Login successful');
  const email = identity.email.trim().toLowerCase();
  if (email && users.some(user => user.email?.toLowerCase() === email || user.username?.toLowerCase() === email)) {
    return res.status(409).json({ error: 'An account already uses this email. Sign in with your original method.' });
  }
  const base = (email.split('@')[0] || identity.name || 'member').replace(/[^a-z0-9_.-]/gi, '').slice(0, 40) || 'member';
  let username = base;
  while (users.some(user => user.username === username || user.email === username)) username = base + '-' + uuidv4().slice(0, 8);
  const user = createUser({ social_subject: identity.subject, username, email, name: identity.name || username });
  sendSession(res, user, 201, 'User created');
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    const user = db.get('users').find(u => u.username === username || u.email === username).value();
    if (!user?.password_hash) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    sendSession(res, user, 200, 'Login successful');
  } catch (e) {
    console.error('login error', e);
    res.status(500).json({ error: 'Failed to login' });
  }
});

// GET /api/auth/me
const { authenticateToken } = require('../middleware/auth');
router.get('/me', authenticateToken, (req, res) => res.json({ user: req.user }));

// PUT /api/auth/profile — change the signed-in user's username, email or name
router.put('/profile', authenticateToken, (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const email = String(req.body.email || '').trim();
    const name = req.body.name !== undefined ? String(req.body.name).trim() : undefined;
    if (!username || !email) {
      return res.status(400).json({ error: 'Username and email are required' });
    }
    const clash = db.get('users')
      .find(u => u.id !== req.user.id && (u.username === username || u.email === email))
      .value();
    if (clash) {
      return res.status(409).json({ error: 'That username or email is already in use' });
    }
    const user = db.get('users').find({ id: req.user.id }).value();
    const updated = { ...user, username, email, name: name || user.name, updated_at: new Date().toISOString() };
    db.get('users').find({ id: req.user.id }).assign(updated).write();
    const { password_hash: _ph, ...safeUser } = updated;
    res.json({ user: safeUser });
  } catch (e) {
    console.error('update profile error', e);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// POST /api/auth/change-password — requires the current password
router.post('/change-password', authenticateToken, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!new_password || String(new_password).length < 6) {
      return res.status(400).json({ error: 'The new password needs at least 6 characters' });
    }
    const user = db.get('users').find({ id: req.user.id }).value();
    if (!user.password_hash) return res.status(400).json({ error: 'Manage your password with your sign-in provider.' });
    const ok = await bcrypt.compare(String(current_password || ''), user.password_hash);
    if (!ok) {
      return res.status(400).json({ error: 'The current password is not correct' });
    }
    const rounds = parseInt(process.env.BCRYPT_ROUNDS || '12', 10);
    const password_hash = await bcrypt.hash(String(new_password), rounds);
    db.get('users').find({ id: req.user.id }).assign({ password_hash, updated_at: new Date().toISOString() }).write();
    res.json({ message: 'Password changed' });
  } catch (e) {
    console.error('change password error', e);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

module.exports = router;
