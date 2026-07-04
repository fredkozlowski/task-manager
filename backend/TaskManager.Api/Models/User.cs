namespace TaskManager.Api.Models;

public class User
{
    public int Id { get; set; }

    // Stored trimmed + lowercased (invariant); backed by a unique index.
    public required string Email { get; set; }

    public required string PasswordHash { get; set; }

    public DateTime CreatedAt { get; set; }

    public List<TaskItem> Tasks { get; set; } = new();
}
