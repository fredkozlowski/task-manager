using System.ComponentModel.DataAnnotations;

namespace TaskManager.Api.Contracts;

public record CreateTaskRequest
{
    // RequiredAttribute rejects null/empty/whitespace; StringLength caps at 200.
    [Required]
    [StringLength(200, MinimumLength = 1)]
    public required string Title { get; init; }

    // Optional. Bound as DateOnly; a malformed "yyyy-MM-dd" fails binding → 400.
    public DateOnly? DueDate { get; init; }
}

public record UpdateTaskRequest
{
    [Required]
    [StringLength(200, MinimumLength = 1)]
    public required string Title { get; init; }

    public DateOnly? DueDate { get; init; }

    public bool IsCompleted { get; init; }
}

public record TaskResponse(
    int Id,
    string Title,
    DateOnly? DueDate,
    bool IsCompleted,
    DateTime CreatedAt);
