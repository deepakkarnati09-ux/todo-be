import { Router } from 'express';
import { query, generateId } from '../db.js';
import bcrypt from 'bcryptjs';
import { signJwt } from '../utils/auth.js';

const router = Router();

router.post('/signup', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Validation
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }
    
    // Check if user already exists
    const existingUser = await query(
      'SELECT id FROM user_details WHERE email = $1',
      [email]
    );
    
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: 'User already exists with this email' });
    }
    
    // Hash password and create user
    const hash = await bcrypt.hash(password, 10);
    const userId = generateId();
    
    await query(
      'INSERT INTO user_details (id, email, password_hash) VALUES ($1, $2, $3)',
      [userId, email, hash]
    );
    
    // Generate JWT token
    const token = signJwt({ sub: userId, email });
    
    res.status(201).json({ 
      token, 
      user: { id: userId, email } 
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ error: 'Internal server error during signup' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Validation
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    
    // Find user
    const userResult = await query(
      'SELECT id, email, password_hash FROM user_details WHERE email = $1',
      [email]
    );
    
    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    
    const user = userResult.rows[0];
    
    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    
    // Generate JWT token
    const token = signJwt({ sub: user.id, email: user.email });
    
    res.json({ 
      token, 
      user: { id: user.id, email: user.email } 
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error during login' });
  }
});

export default router;