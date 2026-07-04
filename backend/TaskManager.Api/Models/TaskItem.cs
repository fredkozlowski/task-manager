namespace TaskManager.Api.Models;

// Named TaskItem (never Task) to avoid colliding with System.Threading.Tasks.Task.
public class TaskItem
{
    public int Id { get; set; }

    public int UserId { get; set; }

    public required string Title { get; set; }

    // Calendar date, not an instant. DateOnly serializes as "yyyy-MM-dd".
    public DateOnly? DueDate { get; set; }

    public bool IsCompleted { get; set; }

    public DateTime CreatedAt { get; set; }

    // Soft-delete marker: null = active, non-null = deleted. Powers undo/restore.
    public DateTime? DeletedAt { get; set; }

    public User? User { get; set; }
}
