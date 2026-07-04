using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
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

    private int CurrentUserId =>
        int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private static TaskResponse ToResponse(TaskItem t) =>
        new(t.Id, t.Title, t.DueDate, t.IsCompleted, t.CreatedAt);

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] TaskStatusFilter status = TaskStatusFilter.All,
        [FromQuery] TaskSort sort = TaskSort.DueDate)
    {
        var userId = CurrentUserId;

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

        var tasks = await query.Select(t => ToResponse(t)).ToListAsync();
        return Ok(tasks);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateTaskRequest request)
    {
        var task = new TaskItem
        {
            UserId = CurrentUserId,
            Title = request.Title.Trim(),
            DueDate = request.DueDate,
            IsCompleted = false,
            CreatedAt = DateTime.UtcNow,
        };

        _db.Tasks.Add(task);
        await _db.SaveChangesAsync();

        return CreatedAtAction(nameof(List), new { id = task.Id }, ToResponse(task));
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateTaskRequest request)
    {
        var userId = CurrentUserId;
        var task = await _db.Tasks
            .SingleOrDefaultAsync(t => t.Id == id && t.UserId == userId && t.DeletedAt == null);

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
        var userId = CurrentUserId;
        var task = await _db.Tasks
            .SingleOrDefaultAsync(t => t.Id == id && t.UserId == userId && t.DeletedAt == null);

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
        var userId = CurrentUserId;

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
