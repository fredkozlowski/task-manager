using System.ComponentModel.DataAnnotations;

namespace TaskManager.Api.Contracts;

public record RegisterRequest
{
    // RequiredAttribute trims + rejects empty/whitespace strings by default.
    [Required]
    [EmailAddress]
    [StringLength(256)]
    public required string Email { get; init; }

    // NIST 800-63B: length is the rule. Min 8 / max 128, no composition rules.
    [Required]
    [StringLength(128, MinimumLength = 8)]
    public required string Password { get; init; }
}

public record LoginRequest
{
    [Required]
    [EmailAddress]
    [StringLength(256)]
    public required string Email { get; init; }

    [Required]
    [StringLength(128, MinimumLength = 1)]
    public required string Password { get; init; }
}

public record UserResponse(string Email);
