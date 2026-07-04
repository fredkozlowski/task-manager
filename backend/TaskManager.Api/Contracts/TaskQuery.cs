namespace TaskManager.Api.Contracts;

// Bound from the ?status= query param. Invalid values fail enum binding → 400.
// Default (0) = All, matching the spec's default filter.
public enum TaskStatusFilter
{
    All,
    Active,
    Completed,
}

// Bound from the ?sort= query param. Default (0) = DueDate, the spec default.
public enum TaskSort
{
    DueDate,
    CreatedAt,
}
