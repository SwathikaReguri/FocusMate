
import sqlite3
from pathlib import Path
from datetime import date

from flask import (
    Flask, render_template, request,
    redirect, url_for, abort
)

app = Flask(__name__)

DB_PATH = Path(__file__).with_name("focusmate.db")

PRIORITIES = ["High", "Medium", "Low"]


def connect_db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


# Create or upgrade the database safely
def init_db():
    connection = connect_db()

    try:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                deadline TEXT NOT NULL,
                completed INTEGER NOT NULL DEFAULT 0,
                subject TEXT NOT NULL DEFAULT 'General',
                priority TEXT NOT NULL DEFAULT 'Medium'
            )
        """)

        columns = {
            row["name"]
            for row in connection.execute(
                "PRAGMA table_info(tasks)"
            )
        }

        if "subject" not in columns:
            connection.execute("""
                ALTER TABLE tasks
                ADD COLUMN subject TEXT NOT NULL DEFAULT 'General'
            """)

        if "priority" not in columns:
            connection.execute("""
                ALTER TABLE tasks
                ADD COLUMN priority TEXT NOT NULL DEFAULT 'Medium'
            """)

        connection.commit()

    finally:
        connection.close()


@app.route("/", methods=["GET", "POST"])
def home():

    if request.method == "POST":
        title = request.form.get("task", "").strip()
        deadline = request.form.get("deadline", "").strip()
        subject = request.form.get("subject", "").strip()
        priority = request.form.get("priority", "Medium")

        if title and deadline and subject and priority in PRIORITIES:
            connection = connect_db()

            try:
                connection.execute("""
                    INSERT INTO tasks
                    (title, deadline, subject, priority)
                    VALUES (?, ?, ?, ?)
                """, (title, deadline, subject, priority))

                connection.commit()

            finally:
                connection.close()

        return redirect(url_for("home"))

    # Read all tasks
    connection = connect_db()

    try:
        all_tasks = connection.execute("""
            SELECT * FROM tasks
            ORDER BY completed ASC, deadline ASC, id DESC
        """).fetchall()

    finally:
        connection.close()

    today = date.today().isoformat()

    # Search and filter
    search = request.args.get("q", "").strip()
    status = request.args.get("status", "all")

    tasks = list(all_tasks)

    if search:
        search_lower = search.lower()

        tasks = [
            task for task in tasks
            if search_lower in task["title"].lower()
            or search_lower in task["subject"].lower()
        ]

    if status == "pending":
        tasks = [
            task for task in tasks
            if not task["completed"]
        ]

    elif status == "completed":
        tasks = [
            task for task in tasks
            if task["completed"]
        ]

    elif status == "overdue":
        tasks = [
            task for task in tasks
            if not task["completed"]
            and task["deadline"] < today
        ]

    # Dashboard statistics use all tasks
    total_tasks = len(all_tasks)

    completed_tasks = sum(
        task["completed"] for task in all_tasks
    )

    pending_tasks = total_tasks - completed_tasks

    overdue_tasks = sum(
        not task["completed"] and task["deadline"] < today
        for task in all_tasks
    )

    completion_percent = (
        round(completed_tasks / total_tasks * 100)
        if total_tasks else 0
    )

    return render_template(
        "index.html",
        tasks=tasks,
        today=today,
        search=search,
        status=status,
        total_tasks=total_tasks,
        completed_tasks=completed_tasks,
        pending_tasks=pending_tasks,
        overdue_tasks=overdue_tasks,
        completion_percent=completion_percent
    )


# Edit an existing task
@app.route("/edit/<int:task_id>", methods=["GET", "POST"])
def edit_task(task_id):

    connection = connect_db()

    task = connection.execute(
        "SELECT * FROM tasks WHERE id = ?",
        (task_id,)
    ).fetchone()

    if task is None:
        connection.close()
        abort(404)

    if request.method == "POST":

        title = request.form.get("task", "").strip()
        deadline = request.form.get("deadline", "").strip()
        subject = request.form.get("subject", "").strip()
        priority = request.form.get("priority", "Medium")

        if title and deadline and subject and priority in PRIORITIES:

            connection.execute("""
                UPDATE tasks
                SET title = ?, deadline = ?,
                    subject = ?, priority = ?
                WHERE id = ?
            """, (title, deadline, subject, priority, task_id))

            connection.commit()
            connection.close()

            return redirect(url_for("home"))

        error = "Please complete all fields correctly."
        connection.close()

        return render_template(
            "edit_task.html",
            task=task,
            priorities=PRIORITIES,
            error=error
        )

    connection.close()

    return render_template(
        "edit_task.html",
        task=task,
        priorities=PRIORITIES,
        error=None
    )


# Mark a task completed
@app.route("/complete/<int:task_id>", methods=["POST"])
def complete_task(task_id):

    connection = connect_db()

    try:
        connection.execute("""
            UPDATE tasks
            SET completed = 1
            WHERE id = ?
        """, (task_id,))

        connection.commit()

    finally:
        connection.close()

    return redirect(url_for("home"))


# Delete a task
@app.route("/delete/<int:task_id>", methods=["POST"])
def delete_task(task_id):

    connection = connect_db()

    try:
        connection.execute(
            "DELETE FROM tasks WHERE id = ?",
            (task_id,)
        )

        connection.commit()

    finally:
        connection.close()

    return redirect(url_for("home"))


# Initialize database when the application starts
init_db()

if __name__ == "__main__":
    app.run(debug=False)

