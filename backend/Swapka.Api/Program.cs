using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Swapka.Api.Data;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(
        builder.Configuration.GetConnectionString("DefaultConnection")
        ?? "Data Source=/tmp/swapka.db"));

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
        policy.AllowAnyOrigin().AllowAnyMethod().AllowAnyHeader());
});

var builder_app = builder.Build();
var app = builder_app;

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.EnsureCreated();
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors("AllowAll");
// --- Раздача фронтенда ---
string frontendPath = Environment.GetEnvironmentVariable("FRONTEND_PATH")
    ?? Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", ".."));

Console.WriteLine($"[INFO] Frontend path: {frontendPath}");

if (Directory.Exists(frontendPath))
{
    var fileProvider = new PhysicalFileProvider(frontendPath);

    app.UseDefaultFiles(new DefaultFilesOptions
    {
        FileProvider = fileProvider,
        DefaultFileNames = { "index.html" }
    });

    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = fileProvider,
        RequestPath = ""
    });
}
else
{
    Console.WriteLine("[ERROR] Frontend directory NOT found!");
}

app.MapControllers();

app.Run();