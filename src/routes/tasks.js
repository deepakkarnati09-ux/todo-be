import { Router } from 'express';
import { prisma } from '../db.js';
import { authMiddleware, computeBadge } from '../utils/auth.js';

const router = Router();

// Apply authentication middleware to all routes
router.use(authMiddleware);

// Get all users (for assignee dropdown)
router.get('/users', async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, email: true }
    });
    res.json(users);
  } catch (error) {
    console.error('Failed to fetch users:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// List tasks (with optional filters: assigneeId, priority)
router.get('/', async (req, res) => {
  try {
    const { assigneeId, priority } = req.query;
    const where = {};
    
    if (assigneeId && assigneeId.trim() !== '') {
      where.assigneeId = assigneeId.trim();
    }
    if (priority && priority.trim() !== '') {
      where.priority = priority.trim();
    }
    
    console.log('Fetching tasks with filters:', where);
    
    const tasks = await prisma.task.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { assignee: { select: { id: true, email: true } } }
    });
    
    // Add computed badges to each task
    const tasksWithBadges = tasks.map(task => ({ 
      ...task, 
      badge: computeBadge(task) 
    }));
    
    console.log(`Found ${tasksWithBadges.length} tasks`);
    res.json(tasksWithBadges);
  } catch (error) {
    console.error('Failed to fetch tasks:', error);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

// Create a new task
router.post('/', async (req, res) => {
  try {
    const { title, description, priority, assigneeId, dueDate } = req.body;
    
    console.log('Creating task with data:', { title, description, priority, assigneeId, dueDate });
    
    // Validation
    if (!title || !description || !priority || !dueDate) {
      return res.status(400).json({ 
        error: 'Missing required fields: title, description, priority, and dueDate are required' 
      });
    }
    
    // Validate priority
    const validPriorities = ['LOW', 'MEDIUM', 'HIGH'];
    if (!validPriorities.includes(priority)) {
      return res.status(400).json({ 
        error: 'Invalid priority. Must be one of: LOW, MEDIUM, HIGH' 
      });
    }
    
    // Parse and validate assigneeId - now handling string IDs from Prisma
    let parsedAssigneeId = null;
    if (assigneeId && assigneeId.trim() !== '') {
      // For string-based IDs, just use the string directly
      parsedAssigneeId = assigneeId.trim();
      
      // Verify assignee exists
      const assignee = await prisma.user.findUnique({
        where: { id: parsedAssigneeId }
      });
      
      if (!assignee) {
        return res.status(400).json({ error: 'Assignee not found' });
      }
    }
    
    // Validate and parse dueDate
    console.log('Raw dueDate received:', dueDate, typeof dueDate);
    
    let parsedDueDate;
    try {
      if (!dueDate || dueDate.trim() === '') {
        return res.status(400).json({ error: 'Due date is required' });
      }
      
      parsedDueDate = new Date(dueDate);
      console.log('Parsed dueDate:', parsedDueDate);
      
      if (isNaN(parsedDueDate.getTime())) {
        return res.status(400).json({ error: 'Invalid due date format' });
      }
    } catch (error) {
      console.error('Date parsing error:', error);
      return res.status(400).json({ error: 'Invalid due date format' });
    }
    
    const taskData = {
      title: title.trim(),
      description: description.trim(),
      priority,
      assigneeId: parsedAssigneeId,
      dueDate: parsedDueDate,
      status: 'BACKLOG'
    };
    
    console.log('Task data to create:', taskData);
    
    const task = await prisma.task.create({
      data: taskData,
      include: { assignee: { select: { id: true, email: true } } }
    });
    
    console.log('Task created successfully:', task);
    
    res.status(201).json({ 
      ...task, 
      badge: computeBadge(task) 
    });
  } catch (error) {
    console.error('Failed to create task - Full error:', error);
    res.status(500).json({ 
      error: 'Failed to create task',
      details: error.message
    });
  }
});

// Get a specific task by ID
router.get('/:id', async (req, res) => {
  try {
    const taskId = req.params.id;
    
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      include: { assignee: { select: { id: true, email: true } } }
    });
    
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    res.json({ 
      ...task, 
      badge: computeBadge(task) 
    });
  } catch (error) {
    console.error('Failed to fetch task:', error);
    res.status(500).json({ error: 'Failed to fetch task' });
  }
});

// Update a task
router.put('/:id', async (req, res) => {
  try {
    const taskId = req.params.id;
    const { title, description, priority, assigneeId, dueDate, status } = req.body;
    
    // Build update data object
    const data = {};
    
    if (title !== undefined) {
      data.title = title.trim();
    }
    if (description !== undefined) {
      data.description = description.trim();
    }
    if (priority !== undefined) {
      const validPriorities = ['LOW', 'MEDIUM', 'HIGH'];
      if (!validPriorities.includes(priority)) {
        return res.status(400).json({ 
          error: 'Invalid priority. Must be one of: LOW, MEDIUM, HIGH' 
        });
      }
      data.priority = priority;
    }
    if (assigneeId !== undefined) {
      if (assigneeId === null || assigneeId === '') {
        data.assigneeId = null;
      } else {
        const parsedId = parseInt(assigneeId);
        if (isNaN(parsedId)) {
          return res.status(400).json({ error: 'Invalid assignee ID' });
        }
        data.assigneeId = parsedId;
      }
    }
    if (dueDate !== undefined) {
      let parsedDueDate;
      try {
        parsedDueDate = new Date(dueDate);
        if (isNaN(parsedDueDate.getTime())) {
          return res.status(400).json({ error: 'Invalid due date format' });
        }
        data.dueDate = parsedDueDate;
      } catch (error) {
        return res.status(400).json({ error: 'Invalid due date format' });
      }
    }
    if (status !== undefined) {
      const validStatuses = ['BACKLOG', 'IN_PROGRESS', 'REVIEW', 'DONE'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ 
          error: 'Invalid status. Must be one of: BACKLOG, IN_PROGRESS, REVIEW, DONE' 
        });
      }
      data.status = status;
    }
    
    const task = await prisma.task.update({
      where: { id: taskId },
      data,
      include: { assignee: { select: { id: true, email: true } } }
    });
    
    res.json({ 
      ...task, 
      badge: computeBadge(task) 
    });
  } catch (error) {
    console.error('Failed to update task:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Task not found' });
    }
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// Delete a task
router.delete('/:id', async (req, res) => {
  try {
    const taskId = req.params.id;
    
    // Delete comments first (cascade delete)
    await prisma.comment.deleteMany({ 
      where: { taskId: taskId } 
    });
    
    // Delete the task
    await prisma.task.delete({ 
      where: { id: taskId } 
    });
    
    res.json({ ok: true, message: 'Task deleted successfully' });
  } catch (error) {
    console.error('Failed to delete task:', error);
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Task not found' });
    }
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

// Get comments for a specific task
router.get('/:id/comments', async (req, res) => {
  try {
    const taskId = req.params.id;
    
    // First check if task exists
    const task = await prisma.task.findUnique({
      where: { id: taskId }
    });
    
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const comments = await prisma.comment.findMany({
      where: { taskId: taskId },
      orderBy: { createdAt: 'asc' },
      include: { 
        author: { 
          select: { id: true, email: true } 
        } 
      }
    });
    
    res.json(comments);
  } catch (error) {
    console.error('Failed to fetch comments:', error);
    res.status(500).json({ error: 'Failed to fetch comments' });
  }
});

// Add a comment to a task
router.post('/:id/comments', async (req, res) => {
  try {
    const taskId = req.params.id;
    const { body } = req.body;
    
    // Validation
    if (!body || !body.trim()) {
      return res.status(400).json({ error: 'Comment body is required' });
    }
    
    // First check if task exists
    const task = await prisma.task.findUnique({
      where: { id: taskId }
    });
    
    if (!task) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const comment = await prisma.comment.create({
      data: {
        body: body.trim(),
        taskId: taskId,
        authorId: req.user.sub
      },
      include: { 
        author: { 
          select: { id: true, email: true } 
        } 
      }
    });
    
    res.status(201).json(comment);
  } catch (error) {
    console.error('Failed to add comment:', error);
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

export default router;