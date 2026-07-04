using System.Net;
using System.Net.Http.Json;

namespace TaskManager.Api.Tests;

public class BehaviorTests
{
    [Fact]
    public async Task SoftDelete_HidesTask_RestoreBringsItBack()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();
        var task = await client.CreateTaskAsync("Disposable task");

        Assert.Single(await client.ListTasksAsync());

        var delete = await client.DeleteAsync($"/api/tasks/{task.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);
        Assert.Empty(await client.ListTasksAsync());

        var restore = await client.PostAsync($"/api/tasks/{task.Id}/restore", null);
        Assert.Equal(HttpStatusCode.OK, restore.StatusCode);

        var afterRestore = await client.ListTasksAsync();
        Assert.Single(afterRestore);
        Assert.Equal(task.Id, afterRestore[0].Id);
    }

    [Fact]
    public async Task Restore_OnActiveOwnTask_IsIdempotent200()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();
        var task = await client.CreateTaskAsync("Active task");

        var restore = await client.PostAsync($"/api/tasks/{task.Id}/restore", null);
        Assert.Equal(HttpStatusCode.OK, restore.StatusCode);
        Assert.Single(await client.ListTasksAsync());
    }

    [Fact]
    public async Task StatusFilter_SelectsActiveOrCompleted()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var active = await client.CreateTaskAsync("Active one");
        var toComplete = await client.CreateTaskAsync("Completed one");
        var complete = await client.PutAsJsonAsync($"/api/tasks/{toComplete.Id}",
            new { title = toComplete.Title, dueDate = (string?)null, isCompleted = true });
        complete.EnsureSuccessStatusCode();

        var all = await client.ListTasksAsync("?status=all");
        Assert.Equal(2, all.Count);

        var activeOnly = await client.ListTasksAsync("?status=active");
        Assert.Single(activeOnly);
        Assert.Equal(active.Id, activeOnly[0].Id);

        var completedOnly = await client.ListTasksAsync("?status=completed");
        Assert.Single(completedOnly);
        Assert.Equal(toComplete.Id, completedOnly[0].Id);
    }

    [Fact]
    public async Task InvalidStatusValue_Returns400()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var response = await client.GetAsync("/api/tasks?status=bogus");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task InvalidSortValue_Returns400()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var response = await client.GetAsync("/api/tasks?sort=bogus");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task DueDateSort_CompletedSink_NullsLast_ThenAscending()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        // Create out of natural order to prove the server sorts.
        var undated = await client.CreateTaskAsync("Undated", dueDate: null);
        var future = await client.CreateTaskAsync("Future", dueDate: "2999-01-01");
        var past = await client.CreateTaskAsync("Past", dueDate: "2000-01-01");
        var doneTask = await client.CreateTaskAsync("Done", dueDate: "1999-01-01");
        var done = await client.PutAsJsonAsync($"/api/tasks/{doneTask.Id}",
            new { title = doneTask.Title, dueDate = "1999-01-01", isCompleted = true });
        done.EnsureSuccessStatusCode();

        var tasks = await client.ListTasksAsync("?sort=dueDate");

        // Incomplete first (due asc, nulls last): past, future, undated; then completed.
        Assert.Equal(new[] { past.Id, future.Id, undated.Id, doneTask.Id }, tasks.Select(t => t.Id).ToArray());
        Assert.Equal("2000-01-01", tasks[0].DueDate);
        Assert.Null(tasks[2].DueDate);
    }

    [Fact]
    public async Task CreatedAtSort_CompletedSink_ThenNewestFirst()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        var first = await client.CreateTaskAsync("First");
        await Task.Delay(10);
        var second = await client.CreateTaskAsync("Second");
        await Task.Delay(10);
        var thirdTask = await client.CreateTaskAsync("Third-completed");
        var complete = await client.PutAsJsonAsync($"/api/tasks/{thirdTask.Id}",
            new { title = thirdTask.Title, dueDate = (string?)null, isCompleted = true });
        complete.EnsureSuccessStatusCode();

        var tasks = await client.ListTasksAsync("?sort=createdAt");

        // Incomplete newest-first (second, first), then the completed one sinks.
        Assert.Equal(new[] { second.Id, first.Id, thirdTask.Id }, tasks.Select(t => t.Id).ToArray());
    }

    [Fact]
    public async Task DueDate_SerializesAs_YyyyMmDd()
    {
        using var factory = new TestAppFactory();
        var client = await factory.RegisterAsync();

        await client.CreateTaskAsync("Dated", dueDate: "2026-03-09");
        var tasks = await client.ListTasksAsync();

        Assert.Single(tasks);
        Assert.Equal("2026-03-09", tasks[0].DueDate);
    }
}
