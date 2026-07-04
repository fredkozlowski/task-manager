using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using TaskManager.Api.Auth;
using TaskManager.Api.Contracts;
using TaskManager.Api.Data;
using TaskManager.Api.Models;

namespace TaskManager.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/tasks")]
public class TasksController : ControllerBase
{
    private readonly AppDbContext _db;

    public TasksController(AppDbContext db)
    {
        _db = db;
    }

    private static TaskResponse ToResponse(TaskItem t) =>
        new(t.Id, t.Title, t.DueDate, t.IsCompleted, t.CreatedAt);

    // The owned-active-task lookup shared by GetById/Update/Delete. Restore keeps its
    // own query (it deliberately looks past the soft-delete filter).
    private Task<TaskItem?> FindOwnedTaskAsync(int id, int userId) =>
        _db.Tasks.SingleOrDefaultAsync(t => t.Id == id && t.UserId == userId && t.DeletedAt == null);

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] TaskStatusFilter status = TaskStatusFilter.All,
        [FromQuery] TaskSort sort = TaskSort.DueDate)
    {
        if (User.GetUserId() is not int userId)
        {
            return Unauthorized();
        }

        // Every task query is scoped to the caller and excludes soft-deleted rows.
        var query = _db.Tasks.Where(t => t.UserId == userId && t.DeletedAt == null);

        query = status switch
        {
            TaskStatusFilter.Active => query.Where(t => !t.IsCompleted),
            TaskStatusFilter.Completed => query.Where(t => t.IsCompleted),
            _ => query,
        };

        // Completed tasks always sink (IsCompleted asc). SQLite sorts NULLs first,
        // so order by "DueDate == null" to push undated tasks last.
        query = sort switch
        {
            TaskSort.CreatedAt => query
                .OrderBy(t => t.IsCompleted)
                .ThenByDescending(t => t.CreatedAt),
            _ => query
                .OrderBy(t => t.IsCompleted)
                .ThenBy(t => t.DueDate == null)
                .ThenBy(t => t.DueDate)
                .ThenBy(t => t.CreatedAt),
        };

        // Project in the query so EF selects only these columns server-side, with no
        // change tracking (a ToResponse method call would force client evaluation).
        var tasks = await query
            .Select(t => new TaskResponse(t.Id, t.Title, t.DueDate, t.IsCompleted, t.CreatedAt))
            .ToListAsync();
        return Ok(tasks);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        if (User.GetUserId() is not int userId)
        {
            return Unauthorized();
        }

        var task = await FindOwnedTaskAsync(id, userId);
        if (task is null)
        {
            return NotFound();
        }

        return Ok(ToResponse(task));
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateTaskRequest request)
    {
        if (User.GetUserId() is not int userId)
        {
            return Unauthorized();
        }

        var task = new TaskItem
        {
            UserId = userId,
            Title = request.Title.Trim(),
            DueDate = request.DueDate,
            IsCompleted = false,
            CreatedAt = DateTime.UtcNow,
        };

        _db.Tasks.Add(task);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(GetById), new { id = task.Id }, ToResponse(task));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateTaskRequest request)
    {
        if (User.GetUserId() is not int userId)
        {
            return Unauthorized();
        }

        var task = await FindOwnedTaskAsync(id, userId);
        if (task is null)
        {
            return NotFound();
        }

        task.Title = request.Title.Trim();
        task.DueDate = request.DueDate;
        task.IsCompleted = request.IsCompleted;
        await _db.SaveChangesAsync();

        return Ok(ToResponse(task));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        if (User.GetUserId() is not int userId)
        {
            return Unauthorized();
        }

        var task = await FindOwnedTaskAsync(id, userId);
        if (task is null)
        {
            return NotFound();
        }

        // Soft delete: mark the row, keep it for undo.
        task.DeletedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return NoContent();
    }

    [HttpPost("{id:int}/restore")]
    public async Task<IActionResult> Restore(int id)
    {
        if (User.GetUserId() is not int userId)
        {
            return Unauthorized();
        }

        // The one endpoint that looks past the soft-delete filter: match any own
        // row. Foreign or missing → 404; restoring an active own task → 200 idempotent.
        var task = await _db.Tasks
            .SingleOrDefaultAsync(t => t.Id == id && t.UserId == userId);

        if (task is null)
        {
            return NotFound();
        }

        if (task.DeletedAt is not null)
        {
            task.DeletedAt = null;
            await _db.SaveChangesAsync();
        }

        return Ok(ToResponse(task));
    }
}
