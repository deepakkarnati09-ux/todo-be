import jwt from 'jsonwebtoken';

export function signJwt(payload) {
  const secret = process.env.JWT_SECRET || 'dev_secret_change_in_production';
  return jwt.sign(payload, secret, { expiresIn: '7d' });
}

export function verifyJwt(token) {
  const secret = process.env.JWT_SECRET || 'dev_secret_change_in_production';
  return jwt.verify(token, secret);
}

export function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  
  if (!token) {
    return res.status(401).json({ error: 'Missing authentication token' });
  }
  
  try {
    const decoded = verifyJwt(token);
    req.user = decoded;
    next();
  } catch (error) {
    console.error('JWT verification failed:', error.message);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function computeBadge(task) {
  const now = new Date();
  const due = new Date(task.dueDate);
  const isDone = task.status === 'DONE';
  
  if (isDone) return 'Done';
  if (due.getTime() < now.getTime()) return 'Overdue';
  
  const ms24 = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
  if (due.getTime() - now.getTime() <= ms24) return 'At Risk';
  
  return 'On Track';
}