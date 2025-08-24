import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import helmet from 'helmet';
import morgan from 'morgan';
import authRouter from './routes/auth.js';
import tasksRouter from './routes/tasks.js';

dotenv.config();

const app = express();

// Middleware
app.use(helmet());
app.use(cors({
  origin: '*', // Allows all origins
  credentials: true // Note: this won't work with '*' in some cases
}));
app.use(express.json());
app.use(morgan('dev'));

// Routes
app.get('/health', (_req, res) => res.json({ ok: true, timestamp: new Date().toISOString() }));
app.use('/auth', authRouter);
app.use('/tasks', tasksRouter);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
  console.log(`🚀 Backend server running on port ${PORT}`);
  console.log(`📱 Health check: http://localhost:${PORT}/health`);
});

export default app;
