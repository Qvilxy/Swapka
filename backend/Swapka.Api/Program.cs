using Microsoft.EntityFrameworkCore;
using Swapka.Api.Data;
using Swapka.Api.Hubs;

var builder = WebApplication.CreateBuilder(args);

// 1. Добавляем сервисы
builder.Services.AddControllers();

// SignalR: увеличенный лимит сообщений (фото в base64) + подробные ошибки
builder.Services.AddSignalR(options =>
{
    options.MaximumReceiveMessageSize = 10 * 1024 * 1024; // 10 МБ
    options.EnableDetailedErrors = true;
    options.ClientTimeoutInterval = TimeSpan.FromSeconds(60);
    options.KeepAliveInterval = TimeSpan.FromSeconds(15);
});

// 2. Подключение базы данных (SQLite) с увеличенным таймаутом команд
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(
        "Data Source=swapka.db",
        o => o.CommandTimeout(60)
    ));

// 3. Настройка CORS (разрешаем запросы отовсюду для Mini App)
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

var app = builder.Build();

// ============================================================
// ИНИЦИАЛИЗАЦИЯ БД: WAL-режим против "database is locked"
// ============================================================
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

    // Создаём таблицы, если их нет (страховка после очистки БД)
    try
    {
        db.Database.EnsureCreated();
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[DB] EnsureCreated: {ex.GetBaseException().Message}");
    }

    // WAL позволяет читать и писать одновременно — убирает блокировки
    try
    {
        db.Database.ExecuteSqlRaw("PRAGMA journal_mode=WAL;");
        db.Database.ExecuteSqlRaw("PRAGMA busy_timeout=5000;");
        db.Database.ExecuteSqlRaw("PRAGMA synchronous=NORMAL;");
        Console.WriteLine("[DB] WAL mode enabled");
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[DB] PRAGMA failed: {ex.GetBaseException().Message}");
    }
}

// 4. Middleware (порядок важен!)

app.UseCors("AllowAll");

// Раздача index.html и статики из wwwroot
app.UseDefaultFiles();
app.UseStaticFiles();

app.UseRouting();
app.UseAuthorization();

// 5. Маршрутизация
app.MapControllers();

// SignalR хаб
app.MapHub<ChatHub>("/chatHub");

// Запуск сервера
app.Run();