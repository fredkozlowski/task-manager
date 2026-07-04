using System.ComponentModel.DataAnnotations;

namespace TaskManager.Api.Contracts;

public record RegisterRequest
{
    // RequiredAttribute trims + rejects empty/whitespace strings by default.
    // [EmailAddress] alone accepts "x@y" and embedded spaces, so add a deliberately
    // simple pattern requiring a dotted domain and no whitespace. This is a format
    // gate, not real verification — real verification is an email confirmation loop
    // (out of scope).
    [Required]
    [EmailAddress]
    [RegularExpression(@"^[^@\s]+@[^@\s]+\.[^@\s]+$",
        ErrorMessage = "Enter a valid email address.")]
    [StringLength(256)]
    public required string Email { get; init; }

    // NIST 800-63B: length is the rule. Min 8 / max 128, no composition rules.
    [Required]
    [StringLength(128, MinimumLength = 8)]
    public required string Password { get; init; }
}

public record LoginRequest
{
    // Only [Required] here — deliberately no format/length checks. Validating login
    // input shape would create a 400-vs-401 oracle (a well-formed unknown email 401s,
    // a malformed one 400s) that leaks nothing useful to a legitimate user.
    [Required]
    public required string Email { get; init; }

    [Required]
    public required string Password { get; init; }
}

public record UserResponse(string Email);
