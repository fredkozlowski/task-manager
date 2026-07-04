using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using TaskManager.Api.Models;

namespace TaskManager.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();

    public DbSet<TaskItem> Tasks => Set<TaskItem>();

    // SQLite stores DateTime without a Kind, so values read back are Unspecified and
    // serialize without the trailing 'Z' that Kind=Utc values (fresh writes) emit.
    // Force Kind=Utc on read so every response uses the same UTC 'Z' format.
    private static readonly ValueConverter<DateTime, DateTime> UtcDateTime = new(
        v => v,
        v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    private static readonly ValueConverter<DateTime?, DateTime?> NullableUtcDateTime = new(
        v => v,
        v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<User>(user =>
        {
            user.Property(u => u.Email).IsRequired().HasMaxLength(256);
            user.HasIndex(u => u.Email).IsUnique();
            user.Property(u => u.PasswordHash).IsRequired();
        });

        modelBuilder.Entity<TaskItem>(task =>
        {
            task.Property(t => t.Title).IsRequired().HasMaxLength(200);
            // Composite index matching the real query predicate (UserId + DeletedAt).
            task.HasIndex(t => new { t.UserId, t.DeletedAt });
            task.Property(t => t.CreatedAt).HasConversion(UtcDateTime);
            task.Property(t => t.DeletedAt).HasConversion(NullableUtcDateTime);
            task.HasOne(t => t.User)
                .WithMany(u => u.Tasks)
                .HasForeignKey(t => t.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
