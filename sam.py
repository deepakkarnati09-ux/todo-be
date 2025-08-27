import psycopg2
from psycopg2 import sql
import logging

# Set up logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# Database connection string
DATABASE_URL = "postgresql://testuser:JIQto1Vh8TbOawHe3BZhoE4XV1d3422y@dpg-d2natindiees73cdkfog-a.oregon-postgres.render.com/ttb_ki63"

# SQL script to execute
SQL_SCRIPT = """
drop table if exists user_details;
drop table if exists task;
drop table if exists comment;

-- Create user_details table
CREATE TABLE IF NOT EXISTS user_details(
    id TEXT NOT NULL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create task table
CREATE TABLE IF NOT EXISTS task (
    id TEXT NOT NULL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    priority TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'BACKLOG',
    due_date TIMESTAMP(3) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    assignee_id TEXT,
    FOREIGN KEY (assignee_id) REFERENCES user_details(id) ON DELETE SET NULL
);

-- Create comment table
CREATE TABLE IF NOT EXISTS comment (
    id TEXT NOT NULL PRIMARY KEY,
    body TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    task_id TEXT NOT NULL,
    author_id TEXT NOT NULL,
    FOREIGN KEY (task_id) REFERENCES task(id) ON DELETE CASCADE,
    FOREIGN KEY (author_id) REFERENCES user_details(id) ON DELETE CASCADE
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_task_status ON task(status);
CREATE INDEX IF NOT EXISTS idx_task_assignee ON task(assignee_id);
CREATE INDEX IF NOT EXISTS idx_task_created_at ON task(created_at);
CREATE INDEX IF NOT EXISTS idx_comment_task_id ON comment(task_id);
CREATE INDEX IF NOT EXISTS idx_comment_author_id ON comment(author_id);
"""

def execute_schema_cleanup():
    """
    Execute the schema cleanup SQL script on the PostgreSQL database.
    """
    connection = None
    cursor = None
    
    try:
        # Connect to the database
        logger.info("Connecting to database...")
        connection = psycopg2.connect(DATABASE_URL)
        cursor = connection.cursor()
        cursor.execute(SQL_SCRIPT)
        
        
    except psycopg2.Error as e:
        logger.error(f"Database error: {e}")
        raise
    except Exception as e:
        logger.error(f"Unexpected error: {e}")
        raise
    finally:
        # Clean up connections
        if cursor:
            cursor.close()
        if connection:
            connection.close()
        logger.info("Database connection closed")

execute_schema_cleanup()


