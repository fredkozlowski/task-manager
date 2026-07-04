using Microsoft.AspNetCore.Identity;
using TaskManager.Api.Models;

namespace TaskManager.Api.Data;

public static class SeedData
{
    public static void EnsureSeeded(AppDbContext db, PasswordHasher<User> passwordHasher)
    {
        // Seed only when there are no users yet — never on top of real data.
        if (db.Users.Any())
        {
            return;
        }

        var demo = new User
        {
            Email = "demo@example.com",
            PasswordHash = string.Empty,
            CreatedAt = DateTime.UtcNow,
        };
        demo.PasswordHash = passwordHasher.HashPassword(demo, "password123");

        db.Users.Add(demo);
        db.SaveChanges();

        // Dates relative to today so "overdue" stays overdue over time.
        var today = DateOnly.FromDateTime(DateTime.Today);

        db.Tasks.AddRange(
            new TaskItem
            {
                UserId = demo.Id,
                Title = "Renew car insurance",
                DueDate = today.AddDays(-3),
                IsCompleted = false,
                CreatedAt = DateTime.UtcNow,
            },
            new TaskItem
            {
                UserId = demo.Id,
                Title = "Submit quarterly expense report",
                DueDate = today.AddDays(7),
                IsCompleted = false,
                CreatedAt = DateTime.UtcNow,
            },
            new TaskItem
            {
                UserId = demo.Id,
                Title = "File signed lease renewal",
                DueDate = today.AddDays(-1),
                IsCompleted = true,
                CreatedAt = DateTime.UtcNow,
            },
            new TaskItem
            {
                UserId = demo.Id,
                Title = "Organize home office filing",
                DueDate = null,
                IsCompleted = false,
                CreatedAt = DateTime.UtcNow,
            });

        db.SaveChanges();
    }
}
