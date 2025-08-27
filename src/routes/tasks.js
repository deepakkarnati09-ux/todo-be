import { Router } from 'express';
import { query, generateId } from '../db.js';
import { authMiddleware, computeBadge } from '../utils/auth.js';

const router = Router();

// Apply authentication middleware to all routes
router.use(authMiddleware);

// Get all users (for assignee dropdown)
router.get('/users', async (req, res) => {
  try {
    const result = await query('SELECT id, email FROM user_details ORDER BY email');
    res.json(result.rows);
  } catch (error) {
    console.error('Failed to fetch users:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// List tasks (with optional filters: assigneeId, priority)
router.get('/', async (req, res) => {
  try {
    const { assigneeId, priority } = req.query;
    let queryText = `
      SELECT t.*, u.email as assignee_email, u.id as assignee_id 
      FROM task t 
      LEFT JOIN user_details u ON t.assignee_id = u.id
    `;
    const params = [];
    const conditions = [];
    
    if (assigneeId && assigneeId.trim() !== '') {
      conditions.push(`t.assignee_id = $${params.length + 1}`);
      params.push(assigneeId.trim());
    }
    
    if (priority && priority.trim() !== '') {
      conditions.push(`t.priority = $${params.length + 1}`);
      params.push(priority.trim());
    }
    
    if (conditions.length > 0) {
      queryText += ' WHERE ' + conditions.join(' AND ');
    }
    
    queryText += ' ORDER BY t.created_at DESC';
    
    console.log('Fetching tasks with query:', queryText, 'params:', params);
    
    const result = await query(queryText, params);
    
    // Transform data to match frontend expectations
    const tasks = result.rows.map(row => ({
      id: row.id,
      title: row.title,
      description: row.description,
      priority: row.priority,
      status: row.status,
      dueDate: row.due_date,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      assignee: row.assignee_id ? { 
        id: row.assignee_id, 
        email: row.assignee_email 
      } : null,
      badge: computeBadge({
        status: row.status,
        dueDate: row.due_date
      })
    }));
    
    console.log(`Found ${tasks.length} tasks`);
    res.json(tasks);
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
    
    // Parse and validate assigneeId
    let parsedAssigneeId = null;
    if (assigneeId && assigneeId.trim() !== '') {
      parsedAssigneeId = assigneeId.trim();
      
      // Verify assignee exists
      const assigneeResult = await query(
        'SELECT id FROM user_details WHERE id = $1',
        [parsedAssigneeId]
      );
      
      if (assigneeResult.rows.length === 0) {
        return res.status(400).json({ error: 'Assignee not found' });
      }
    }
    
    // Validate and parse dueDate
    console.log('Raw dueDate received:', dueDate, typeof dueDate);
    
    let parsedDueDate;
    try {
      if (!dueDate || (typeof dueDate === 'string' && dueDate.trim() === '')) {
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
    
    const taskId = generateId();
    
    console.log('Task data to create:', {
      id: taskId,
      title: title.trim(),
      description: description.trim(),
      priority,
      assigneeId: parsedAssigneeId,
      dueDate: parsedDueDate,
      status: 'BACKLOG'
    });
    
    // Insert task
    await query(
      `INSERT INTO task (id, title, description, priority, status, due_date, assignee_id) 
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [taskId, title.trim(), description.trim(), priority, 'BACKLOG', parsedDueDate, parsedAssigneeId]
    );
    
    // Fetch the created task with assignee info
    const taskResult = await query(
      `SELECT t.*, u.email as assignee_email, u.id as assignee_id 
       FROM task t 
       LEFT JOIN user_details u ON t.assignee_id = u.id 
       WHERE t.id = $1`,
      [taskId]
    );
    
    const taskRow = taskResult.rows[0];
    const task = {
      id: taskRow.id,
      title: taskRow.title,
      description: taskRow.description,
      priority: taskRow.priority,
      status: taskRow.status,
      dueDate: taskRow.due_date,
      createdAt: taskRow.created_at,
      updatedAt: taskRow.updated_at,
      assignee: taskRow.assignee_id ? { 
        id: taskRow.assignee_id, 
        email: taskRow.assignee_email 
      } : null,
      badge: computeBadge({
        status: taskRow.status,
        dueDate: taskRow.due_date
      })
    };
    
    console.log('Task created successfully:', task);
    res.status(201).json(task);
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
    
    const result = await query(
      `SELECT t.*, u.email as assignee_email, u.id as assignee_id 
       FROM task t 
       LEFT JOIN user_details u ON t.assignee_id = u.id 
       WHERE t.id = $1`,
      [taskId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const taskRow = result.rows[0];
    const task = {
      id: taskRow.id,
      title: taskRow.title,
      description: taskRow.description,
      priority: taskRow.priority,
      status: taskRow.status,
      dueDate: taskRow.due_date,
      createdAt: taskRow.created_at,
      updatedAt: taskRow.updated_at,
      assignee: taskRow.assignee_id ? { 
        id: taskRow.assignee_id, 
        email: taskRow.assignee_email 
      } : null,
      badge: computeBadge({
        status: taskRow.status,
        dueDate: taskRow.due_date
      })
    };
    
    res.json(task);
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
    
    // Build update query dynamically
    const updates = [];
    const params = [];
    let paramCount = 1;
    
    if (title !== undefined) {
      updates.push(`title = $${paramCount++}`);
      params.push(title.trim());
    }
    if (description !== undefined) {
      updates.push(`description = $${paramCount++}`);
      params.push(description.trim());
    }
    if (priority !== undefined) {
      const validPriorities = ['LOW', 'MEDIUM', 'HIGH'];
      if (!validPriorities.includes(priority)) {
        return res.status(400).json({ 
          error: 'Invalid priority. Must be one of: LOW, MEDIUM, HIGH' 
        });
      }
      updates.push(`priority = $${paramCount++}`);
      params.push(priority);
    }
    if (assigneeId !== undefined) {
      if (assigneeId === null || assigneeId === '') {
        updates.push(`assignee_id = NULL`);
      } else {
        const trimmedId = String(assigneeId).trim();
        if (trimmedId) {
          // Verify assignee exists
          const assigneeResult = await query(
            'SELECT id FROM user_details WHERE id = $1',
            [trimmedId]
          );
          if (assigneeResult.rows.length === 0) {
            return res.status(400).json({ error: 'Assignee not found' });
          }
          updates.push(`assignee_id = $${paramCount++}`);
          params.push(trimmedId);
        } else {
          updates.push(`assignee_id = NULL`);
        }
      }
    }
    if (dueDate !== undefined) {
      let parsedDueDate;
      try {
        parsedDueDate = new Date(dueDate);
        if (isNaN(parsedDueDate.getTime())) {
          return res.status(400).json({ error: 'Invalid due date format' });
        }
        updates.push(`due_date = $${paramCount++}`);
        params.push(parsedDueDate);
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
      updates.push(`status = $${paramCount++}`);
      params.push(status);
    }
    
    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }
    
    // Add updated_at
    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    
    // Add task ID as the last parameter
    params.push(taskId);
    
    const updateQuery = `
      UPDATE task 
      SET ${updates.join(', ')} 
      WHERE id = $${paramCount}
    `;
    
    const updateResult = await query(updateQuery, params);
    
    if (updateResult.rowCount === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    // Fetch the updated task
    const result = await query(
      `SELECT t.*, u.email as assignee_email, u.id as assignee_id 
       FROM task t 
       LEFT JOIN user_details u ON t.assignee_id = u.id 
       WHERE t.id = $1`,
      [taskId]
    );
    
    const taskRow = result.rows[0];
    const task = {
      id: taskRow.id,
      title: taskRow.title,
      description: taskRow.description,
      priority: taskRow.priority,
      status: taskRow.status,
      dueDate: taskRow.due_date,
      createdAt: taskRow.created_at,
      updatedAt: taskRow.updated_at,
      assignee: taskRow.assignee_id ? { 
        id: taskRow.assignee_id, 
        email: taskRow.assignee_email 
      } : null,
      badge: computeBadge({
        status: taskRow.status,
        dueDate: taskRow.due_date
      })
    };
    
    res.json(task);
  } catch (error) {
    console.error('Failed to update task:', error);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// Delete a task
router.delete('/:id', async (req, res) => {
  try {
    const taskId = req.params.id;
    
    // Delete comments first (cascade delete)
    await query('DELETE FROM comment WHERE task_id = $1', [taskId]);
    
    // Delete the task
    const result = await query('DELETE FROM task WHERE id = $1', [taskId]);
    
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    res.json({ ok: true, message: 'Task deleted successfully' });
  } catch (error) {
    console.error('Failed to delete task:', error);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

// Get comments for a specific task
router.get('/:id/comments', async (req, res) => {
  try {
    const taskId = req.params.id;
    
    // First check if task exists
    const taskResult = await query('SELECT id FROM task WHERE id = $1', [taskId]);
    
    if (taskResult.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const result = await query(
      `SELECT c.*, u.email as author_email, u.id as author_id 
       FROM comment c 
       JOIN user_details u ON c.author_id = u.id 
       WHERE c.task_id = $1 
       ORDER BY c.created_at ASC`,
      [taskId]
    );
    
    const comments = result.rows.map(row => ({
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
      taskId: row.task_id,
      author: {
        id: row.author_id,
        email: row.author_email
      }
    }));
    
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
    const taskResult = await query('SELECT id FROM task WHERE id = $1', [taskId]);
    
    if (taskResult.rows.length === 0) {
      return res.status(404).json({ error: 'Task not found' });
    }
    
    const commentId = generateId();
    
    await query(
      'INSERT INTO comment (id, body, task_id, author_id) VALUES ($1, $2, $3, $4)',
      [commentId, body.trim(), taskId, req.user.sub]
    );
    
    // Fetch the created comment with author info
    const result = await query(
      `SELECT c.*, u.email as author_email, u.id as author_id 
       FROM comment c 
       JOIN user_details u ON c.author_id = u.id 
       WHERE c.id = $1`,
      [commentId]
    );
    
    const commentRow = result.rows[0];
    const comment = {
      id: commentRow.id,
      body: commentRow.body,
      createdAt: commentRow.created_at,
      taskId: commentRow.task_id,
      author: {
        id: commentRow.author_id,
        email: commentRow.author_email
      }
    };
    
    res.status(201).json(comment);
  } catch (error) {
    console.error('Failed to add comment:', error);
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

export default router;